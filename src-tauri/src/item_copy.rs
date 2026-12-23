//! Copies the item under the mouse, as the game itself does it: Ctrl + C.
//!
//! The rules of the game allow one action, and one read of the clipboard, for one key the user presses.
//! So Ctrl + C goes once, and the clipboard is read once. To know when, only its number is watched:
//! Windows adds to it at each copy, and gives it without anything being read. What was on the clipboard
//! isn't put back: the item stays there, as after a Ctrl + C of the user's own.

use std::thread::sleep;
use std::time::{Duration, Instant};

use windows::Win32::System::DataExchange::GetClipboardSequenceNumber;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput, VIRTUAL_KEY, VK_C, VK_CONTROL, VK_MENU, VK_SHIFT,
};

use crate::win::is_key_down;

/// Between two keys. The game looks at the keyboard once a frame: with none, it misses that Alt went up,
/// and the item's long description stays on the screen.
pub(crate) const KEY_GAP: Duration = Duration::from_millis(25);
/// How long the game has to answer. It says nothing when no item is under the mouse.
const PATIENCE: Duration = Duration::from_secs(1);
const LOOK_EVERY: Duration = Duration::from_millis(10);
/// A long item is written in several goes: read once nothing moved for this long.
const QUIET: Duration = Duration::from_millis(60);

/// `shortcut_keys`: those of the shortcuts that copy.
pub fn copy_hovered_item(shortcut_keys: &[u16]) -> Result<String, String> {
    let before = copies();
    crate::hotkeys::forget_released_keys();
    send(&keys_to_send(shortcut_keys, |key| is_key_down(VIRTUAL_KEY(key))));

    let start = Instant::now();
    let Some(took) = wait_for_copy(before, copies, || start.elapsed(), sleep) else {
        crate::log::line(format!("Item: the game copied nothing in {} ms.", PATIENCE.as_millis()));
        return Err("No item text on the clipboard (is the cursor over an item?)".into());
    };
    let text = arboard::Clipboard::new()
        .and_then(|mut clipboard| clipboard.get_text())
        .map_err(|error| format!("The clipboard couldn't be read ({error})"))?;
    if !is_item_text(&text) {
        // Its size and no more: it may be anything of the user's.
        return Err(format!("The game copied something that isn't an item's text ({} characters)", text.chars().count()));
    }
    crate::log::line(format!("Item: {} lines copied in {} ms.", text.lines().count(), took.as_millis()));
    Ok(text)
}

fn copies() -> u32 {
    // SAFETY: takes nothing.
    unsafe { GetClipboardSequenceNumber() }
}

/// When the copy was complete, or None. Time is given, for the tests to go fast.
fn wait_for_copy(before: u32, mut copies: impl FnMut() -> u32, now: impl Fn() -> Duration, pause: impl Fn(Duration)) -> Option<Duration> {
    let mut last = before;
    let mut moved = Duration::ZERO;
    loop {
        let (count, at) = (copies(), now());
        if count != last {
            (last, moved) = (count, at);
        }
        let copied = last != before;
        if copied && (at - moved >= QUIET || at >= 2 * PATIENCE) {
            return Some(at);
        }
        if !copied && at > PATIENCE {
            return None;
        }
        pause(LOOK_EVERY);
    }
}

#[derive(Debug, PartialEq)]
enum Step {
    /// A key the user still holds, let go for the game: with it, the game would see another shortcut
    /// (Ctrl + Alt + C), or move the character (D). hotkeys.rs remembers it is held all the same.
    LetGo(u16),
    Down(u16),
    Up(u16),
}

fn keys_to_send(shortcut_keys: &[u16], held: impl Fn(u16) -> bool) -> Vec<Step> {
    let mut steps: Vec<Step> = Vec::new();
    for &key in shortcut_keys.iter().chain(&[VK_SHIFT.0, VK_MENU.0]) {
        if held(key) && !steps.contains(&Step::LetGo(key)) {
            steps.push(Step::LetGo(key));
        }
    }
    let copy = [Step::Down(VK_C.0), Step::Up(VK_C.0)];
    if held(VK_CONTROL.0) {
        steps.extend(copy);
    } else {
        steps.push(Step::Down(VK_CONTROL.0));
        steps.extend(copy);
        steps.push(Step::Up(VK_CONTROL.0));
    }
    steps
}

fn send(steps: &[Step]) {
    for (i, step) in steps.iter().enumerate() {
        if i > 0 {
            sleep(KEY_GAP);
        }
        let input = match *step {
            Step::LetGo(code) => {
                crate::hotkeys::released_by_copy(code);
                key(VIRTUAL_KEY(code), true)
            }
            Step::Down(code) => key(VIRTUAL_KEY(code), false),
            Step::Up(code) => key(VIRTUAL_KEY(code), true),
        };
        // SAFETY: one keyboard event, whole, and its size.
        unsafe { SendInput(&[input], size_of::<INPUT>() as i32) };
    }
}

pub(crate) fn key(code: VIRTUAL_KEY, up: bool) -> INPUT {
    let flags = if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) };
    INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: code, dwFlags: flags, dwExtraInfo: crate::hotkeys::OURS, ..Default::default() } } }
}

/// The first line of any item, in English, the one language read (src/item/item.ts).
fn is_item_text(text: &str) -> bool {
    text.starts_with("Item Class: ")
}

/// The price check's note, for the user to paste on an item. The overlay is never in front, so its page
/// may not write on the clipboard; and it may write nothing but a price.
#[tauri::command]
pub fn copy_price_note(note: String) -> Result<(), String> {
    if !is_price_note(&note) {
        return Err("Not a price note".into());
    }
    clipboard_win::set_clipboard_string(&note).map_err(|_| "Clipboard is busy".into())
}

/// "~b/o 5 divine".
fn is_price_note(note: &str) -> bool {
    match note.split(' ').collect::<Vec<_>>()[..] {
        ["~b/o", amount, "exalted" | "divine"] => (1..=7).contains(&amount.len()) && amount.bytes().all(|c| c.is_ascii_digit()),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    const V: u16 = 0x56;

    /// The number after each look, 10 ms apart; the last one stays.
    fn wait(numbers: &[u32]) -> Option<u128> {
        let looks = Cell::new(0);
        let number = || {
            looks.set(looks.get() + 1);
            numbers[(looks.get() - 1).min(numbers.len() - 1)]
        };
        let clock = Cell::new(Duration::ZERO);
        wait_for_copy(7, number, || clock.get(), |time| clock.set(clock.get() + time)).map(|took| took.as_millis())
    }

    #[test]
    fn waits_until_the_game_is_done_writing() {
        assert_eq!(wait(&[7, 7, 8]), Some(80));
        // 8 at 10 ms, 9 at 50 ms, then quiet.
        assert_eq!(wait(&[7, 8, 8, 8, 8, 9]), Some(110));
    }

    #[test]
    fn gives_up_when_nothing_is_copied() {
        assert_eq!(wait(&[7]), None);
    }

    #[test]
    fn a_clipboard_that_never_rests_is_read_all_the_same() {
        let without_end: Vec<u32> = (8..400).collect();
        assert_eq!(wait(&without_end), Some(2000));
    }

    #[test]
    fn what_the_shortcut_holds_is_let_go_before_the_copy() {
        let steps = keys_to_send(&[V, V, 0x44], |key| [V, VK_MENU.0].contains(&key));
        assert_eq!(steps, [Step::LetGo(V), Step::LetGo(VK_MENU.0), Step::Down(VK_CONTROL.0), Step::Down(VK_C.0), Step::Up(VK_C.0), Step::Up(VK_CONTROL.0)]);
    }

    #[test]
    fn a_ctrl_the_user_holds_is_used_and_left_down() {
        assert_eq!(keys_to_send(&[], |key| key == VK_CONTROL.0), [Step::Down(VK_C.0), Step::Up(VK_C.0)]);
    }

    #[test]
    fn only_an_item_is_an_item() {
        assert!(is_item_text(include_str!("../../src/item/fixtures/rare-waystone-t1.txt")));
        for text in ["", "hello", "Item Class", "Classe do item: Daggers"] {
            assert!(!is_item_text(text), "{text}");
        }
    }

    #[test]
    fn only_a_price_is_a_price_note() {
        assert!(is_price_note("~b/o 5 divine") && is_price_note("~b/o 620 exalted"));
        for text in ["", "/hideout", "~b/o divine", "~b/o 5 mirror", "~b/o -5 divine", "~b/o 12345678 divine", "~b/o 5 divine\n/kick", "~b/o 5  divine"] {
            assert!(!is_price_note(text), "{text}");
        }
    }
}
