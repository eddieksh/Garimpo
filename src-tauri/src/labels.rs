//! What the things on the screen are worth, over the game: a window of its own size that the mouse
//! goes through. The values stay for a while, or until the player does something: the page under
//! them may be another by then. Those of the items on the ground (`keep`) stay when the player goes
//! on, as a list at the side. Nothing here looks at the screen: that takes a press of a key
//! (screen_read.rs).

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::SeqCst};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GWL_EXSTYLE, GetWindowLongPtrW, HWND_TOPMOST, SW_HIDE, SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowLongPtrW, SetWindowPos,
    ShowWindow, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT,
};

use crate::{debug, win};

pub const LABELS: &str = "labels";
/// Long enough to read a list.
const STAY: Duration = Duration::from_secs(10);
/// How long the screen may still show a window that was hidden.
pub const FADES_IN: Duration = Duration::from_millis(60);
const LOOK: Duration = Duration::from_millis(15);

// ---- What the player does. Set for each key and click, before the game has it: nothing slower than this.

/// A key, a click or the wheel since the last read began; not which, nor how many.
static TOUCHED: AtomicBool = AtomicBool::new(false);
/// The names' key (names_key.rs) was pressed, and nothing since: it isn't the start of a shortcut.
static NAMES_KEY_ALONE: AtomicBool = AtomicBool::new(false);

pub fn note_input() {
    TOUCHED.store(true, SeqCst);
    NAMES_KEY_ALONE.store(false, SeqCst);
}
pub fn input_seen() -> bool {
    TOUCHED.load(SeqCst)
}
pub fn names_key_pressed() {
    NAMES_KEY_ALONE.store(true, SeqCst);
}
/// Once for each press.
pub fn take_names_key_press() -> bool {
    NAMES_KEY_ALONE.swap(false, SeqCst)
}

// ---- The reads, one after the other: what an older one finds isn't shown

static SESSION: AtomicU64 = AtomicU64::new(0);

fn next_session() -> u64 {
    SESSION.fetch_add(1, SeqCst) + 1
}
pub fn session_current(session: u64) -> bool {
    SESSION.load(SeqCst) == session
}
/// False: another has begun.
fn end_session(session: u64) -> bool {
    SESSION.compare_exchange(session, session + 1, SeqCst, SeqCst).is_ok()
}

/// The values of the last read go, and what the player does counts from here.
pub fn start_read(app: &AppHandle) -> u64 {
    if shown().is_some() {
        hide_labels(app.clone());
    }
    TOUCHED.store(false, SeqCst);
    next_session()
}

// ---- What is shown

/// One value, at the right of a line that was read. In the screen's pixels.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Label {
    pub x: i32,
    pub y: i32,
    pub height: i32,
    /// What the line is of.
    pub name: String,
    #[serde(default)]
    pub text: String,
    /// There is no value for it.
    #[serde(default)]
    pub muted: bool,
    /// Worth the most of them.
    #[serde(default)]
    pub best: bool,
    #[serde(default)]
    pub prices: Vec<Price>,
}

/// `unit` is written when there is no picture of the currency.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Price {
    pub amount: String,
    pub unit: String,
    #[serde(default)]
    pub icon: Option<String>,
}

/// For the window: the places are from its corner.
#[derive(Clone, Default, Serialize)]
struct LabelsEvent {
    labels: Vec<Label>,
    /// The player went on: beside the items no longer, but at the side.
    list: bool,
}

struct Shown {
    session: u64,
    since: Instant,
    event: LabelsEvent,
}

/// Never held while a window is asked something: the main thread may want it.
fn shown() -> MutexGuard<'static, Option<Shown>> {
    static SHOWN: Mutex<Option<Shown>> = Mutex::new(None);
    SHOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// When the window last went.
fn gone() -> MutexGuard<'static, Option<Instant>> {
    static GONE: Mutex<Option<Instant>> = Mutex::new(None);
    GONE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// So lately that a picture of the screen could have it.
pub fn just_cleared() -> bool {
    gone().is_some_and(|at| at.elapsed() < FADES_IN)
}

fn must_go(age: Duration, game_in_front: bool, touched: bool) -> bool {
    age >= STAY || !game_in_front || touched
}

fn send(app: &AppHandle, event: &LabelsEvent) {
    let _ = app.emit_to(LABELS, "labels", event);
}

fn handle(window: &WebviewWindow) -> Option<HWND> {
    window.hwnd().ok().map(|handle| HWND(handle.0))
}

/// Shows what a read found; again, when it knows more. An error: it came too late.
#[tauri::command]
pub fn show_labels(app: AppHandle, labels: Vec<Label>, session: u64, keep: Option<bool>) -> Result<(), String> {
    const LATE: &str = "expired screen read";
    let (keep, touched) = (keep.unwrap_or(false), input_seen());
    if !session_current(session) || must_go(Duration::ZERO, win::is_game_focused(), touched && !keep) {
        return Err(LATE.into());
    }
    let window = app.get_webview_window(LABELS).ok_or("no labels window")?;
    let game = win::game_client_rect().ok_or("no game window")?;
    let placed = window.set_size(PhysicalSize::new(game.width, game.height)).and_then(|()| window.set_position(PhysicalPosition::new(game.left, game.top)));
    placed.map_err(|error| error.to_string())?;

    let labels = labels.into_iter().map(|label| Label { x: label.x - game.left, y: label.y - game.top, ..label }).collect();
    let event = LabelsEvent { labels, list: touched };
    send(&app, &event);
    let before = shown().replace(Shown { session, since: Instant::now(), event });
    show_over_the_game(handle(&window).ok_or("no labels window")?);
    // Ended meanwhile, by what would have hidden it.
    if !session_current(session) {
        hide_labels(app);
        return Err(LATE.into());
    }
    if before.is_none_or(|before| before.session != session) {
        debug::line("[labels] shown");
        thread::spawn(move || watch(&app, session, keep));
    }
    Ok(())
}

/// The game keeps the focus, and every click.
fn show_over_the_game(window: HWND) {
    let through = (WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED).0 as isize;
    // SAFETY: the window is Garimpo's own, and stays for as long as Garimpo runs.
    unsafe {
        let style = GetWindowLongPtrW(window, GWL_EXSTYLE);
        if style | through != style {
            SetWindowLongPtrW(window, GWL_EXSTYLE, style | through);
        }
        let _ = ShowWindow(window, SW_SHOWNOACTIVATE);
        let _ = SetWindowPos(window, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
}

fn watch(app: &AppHandle, session: u64, keep: bool) {
    while session_current(session) {
        let touched = input_seen();
        let (age, now_a_list) = {
            let mut shown = shown();
            let Some(shown) = shown.as_mut().filter(|shown| shown.session == session) else { return };
            let now_a_list = keep && touched && !shown.event.list;
            shown.event.list |= now_a_list;
            (shown.since.elapsed(), now_a_list.then(|| shown.event.clone()))
        };
        if must_go(age, win::is_game_focused(), touched && !keep) {
            if end_session(session) {
                clear(app);
            }
            return;
        }
        if let Some(event) = now_a_list {
            send(app, &event);
        }
        thread::sleep(LOOK);
    }
}

#[tauri::command]
pub fn hide_labels(app: AppHandle) {
    next_session();
    clear(&app);
}

fn clear(app: &AppHandle) {
    let was_there = shown().take().is_some();
    // The overlay is still asking for prices, maybe.
    let _ = app.emit("ocr-cancelled", ());
    let Some(window) = app.get_webview_window(LABELS) else { return };
    if let Some(window) = handle(&window) {
        // SAFETY: as in `show_over_the_game`.
        let _ = unsafe { ShowWindow(window, SW_HIDE) };
    }
    send(app, &LabelsEvent::default());
    if was_there {
        *gone() = Some(Instant::now());
        debug::line("[labels] hidden");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn they_go_with_time_or_what_the_player_does() {
        assert!(!must_go(STAY - Duration::from_millis(1), true, false));
        assert!(must_go(STAY, true, false));
        assert!(must_go(Duration::ZERO, false, false));
        assert!(must_go(Duration::ZERO, true, true));
    }

    #[test]
    fn an_older_read_neither_shows_nor_ends_a_newer_one() {
        let (old, new) = (next_session(), next_session());
        assert!(!session_current(old) && !end_session(old) && session_current(new));
        assert!(end_session(new) && !session_current(new));
    }

    /// "Once per manual key press", say the game's rules.
    #[test]
    fn a_press_of_the_names_key_is_for_one_read() {
        names_key_pressed();
        assert!(take_names_key_press() && !take_names_key_press());
        names_key_pressed();
        note_input();
        assert!(!take_names_key_press());
    }
}
