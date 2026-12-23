//! How long the character has been played: the game says it when asked with /played, and writes the
//! answer in its log. The user types it, or presses "Send /played" in the Wealth page if they turned that
//! button on (Options → Chat commands). A press asks once, and the answer is read from the log only.

use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::thread::sleep;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager};
use windows::Win32::UI::Input::KeyboardAndMouse::{VK_RETURN, VK_SPACE};
use windows::Win32::UI::WindowsAndMessaging::SetForegroundWindow;

use crate::client_log::{self, Line};
use crate::tray::MAIN_LABEL;
use crate::{chat_command, debug, settings, win};

/// Enough of the log for a long evening.
const END: u64 = 8 << 20;

#[derive(Debug, PartialEq, Serialize)]
pub struct Answer {
    /// The computer's own time: "2026/12/13 20:50:08".
    at: String,
    /// As the game says it: "1 day, 6 hours, 48 minutes, and 50 seconds."
    text: String,
}

fn answer(line: Line) -> Option<Answer> {
    let text = line.message.strip_prefix(": You have played for ")?;
    Some(Answer { at: line.at.into(), text: text.into() })
}

/// Oldest first. None when the log isn't found.
#[tauri::command(async)]
pub fn played_answers() -> Result<Vec<Answer>, String> {
    let Some(log) = client_log::find() else { return Ok(Vec::new()) };
    client_log::read(&log, 0, END, answer).map_err(|error| format!("The game's log can't be read: {error}"))
}

// ---- The button

/// The game, as far as asking goes. The tests have another.
trait Game {
    fn is_minimized(&self) -> Option<bool>;
    /// Where its log ends now: what comes after is newer.
    fn mark(&self) -> Option<(PathBuf, u64)>;
    fn comes_in_front(&self) -> bool;
    fn ask(&self) -> Result<(), String>;
    fn has_answered(&self, since: &(PathBuf, u64)) -> bool;
}

/// Nothing is typed unless all is as it should be, and never twice.
fn ask(game: &impl Game) -> Result<(), String> {
    match game.is_minimized() {
        None => return Err("Path of Exile 2 isn't running. Nothing was sent.".into()),
        Some(true) => return Err("The game is minimized. Nothing was sent.".into()),
        Some(false) => {}
    }
    let mark = game.mark().ok_or("The game's log wasn't found. Nothing was sent.")?;
    if !game.comes_in_front() {
        return Err("The game didn't come to the front. Nothing was sent.".into());
    }
    game.ask().map_err(|error| format!("/played wasn't sent: {error}."))?;
    game.has_answered(&mark).then_some(()).ok_or("/played was sent, but the game's log shows no answer.".into())
}

/// Looks again and again until it is so, or it takes too long.
fn wait_until(longest: Duration, every: Duration, mut it_is: impl FnMut() -> bool) -> bool {
    let start = Instant::now();
    loop {
        if it_is() {
            return true;
        }
        if start.elapsed() >= longest {
            return false;
        }
        sleep(every);
    }
}

struct RealGame;

impl Game for RealGame {
    fn is_minimized(&self) -> Option<bool> {
        win::is_game_minimized()
    }

    fn mark(&self) -> Option<(PathBuf, u64)> {
        let log = client_log::find()?;
        let end = log.metadata().ok()?.len();
        Some((log, end))
    }

    fn comes_in_front(&self) -> bool {
        let Some(game) = win::find_game_window().filter(|game| win::is_game_process(*game)) else { return false };
        // In front for a moment, it listens to the keys. The key that pressed the button has to be up, or
        // the game would have it too.
        let mut since = None;
        wait_until(Duration::from_millis(1500), Duration::from_millis(15), || {
            if win::foreground_is_ours() {
                // From us to the game, and never from another program.
                // SAFETY: a number, which Windows checks.
                let _ = unsafe { SetForegroundWindow(game) };
            }
            let ready = win::foreground() == game.0 as isize && ![VK_RETURN, VK_SPACE].into_iter().any(win::is_key_down);
            since = since.filter(|_| ready).or(ready.then(Instant::now));
            since.is_some_and(|since: Instant| since.elapsed() >= Duration::from_millis(120))
        })
    }

    fn ask(&self) -> Result<(), String> {
        chat_command::send("/played")
    }

    fn has_answered(&self, (log, end): &(PathBuf, u64)) -> bool {
        wait_until(Duration::from_secs(5), Duration::from_millis(100), || client_log::read(log, *end, END, answer).is_ok_and(|answers| !answers.is_empty()))
    }
}

/// It may wait for seconds: on a thread where nothing else does.
#[tauri::command]
pub async fn send_played(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || press(&app)).await.map_err(|error| error.to_string())?
}

fn press(app: &AppHandle) -> Result<(), String> {
    static ASKING: AtomicBool = AtomicBool::new(false);
    if !settings::current(app).played_command {
        return Err("Turn on the /played button in Options, Chat commands.".into());
    }
    let _asking = crate::Busy::start(&ASKING).ok_or("/played is already being sent.")?;
    let result = ask(&RealGame);
    debug::line(format!("[chat] /played button: {}", result.as_ref().err().map_or("answered", String::as_str)));
    result
}

/// The window makes way for the game while it is asked, and is `back` once it has answered. Nothing is
/// typed here.
#[tauri::command]
pub fn played_window(app: AppHandle, back: bool) {
    let Some(window) = app.get_webview_window(MAIN_LABEL) else { return };
    if !back {
        if !win::foreground_is_ours() {
            let _ = window.hide();
        }
        return;
    }
    // The user may be elsewhere by now, or have put the window away.
    let still_in_game = win::find_game_window().is_some_and(|game| win::foreground() == game.0 as isize && win::is_game_process(game));
    if still_in_game && !window.is_minimized().unwrap_or(true) {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    /// All goes well in it but for `trouble`. It writes down what it is asked.
    struct TestGame {
        trouble: &'static str,
        done: RefCell<Vec<&'static str>>,
    }
    impl TestGame {
        fn goes_well(&self, step: &'static str) -> bool {
            self.done.borrow_mut().push(step);
            self.trouble != step
        }
    }
    impl Game for TestGame {
        fn is_minimized(&self) -> Option<bool> {
            self.goes_well("running").then(|| !self.goes_well("on screen"))
        }
        fn mark(&self) -> Option<(PathBuf, u64)> {
            self.goes_well("log").then(|| ("log".into(), 7))
        }
        fn comes_in_front(&self) -> bool {
            self.goes_well("front")
        }
        fn ask(&self) -> Result<(), String> {
            self.goes_well("ask").then_some(()).ok_or("the keys are held".into())
        }
        fn has_answered(&self, since: &(PathBuf, u64)) -> bool {
            assert_eq!(since.1, 7);
            self.goes_well("answer")
        }
    }

    #[test]
    fn asks_once_and_stops_at_the_first_trouble() {
        let steps = ["running", "on screen", "log", "front", "ask", "answer"];
        let says = ["isn't running. Nothing", "minimized. Nothing", "wasn't found. Nothing", "to the front. Nothing", "wasn't sent: the keys are held.", "no answer"];
        for (place, (trouble, says)) in steps.into_iter().zip(says).enumerate() {
            let game = TestGame { trouble, done: RefCell::default() };
            let error = ask(&game).unwrap_err();
            assert!(error.contains(says), "{error}");
            assert_eq!(*game.done.borrow(), steps[..=place]);
        }
        let game = TestGame { trouble: "", done: RefCell::default() };
        assert_eq!(ask(&game), Ok(()));
        assert_eq!(*game.done.borrow(), steps);
    }

    #[test]
    fn waits_no_longer_than_it_has_to() {
        let mut looks = 0;
        assert!(wait_until(Duration::from_secs(60), Duration::ZERO, || { looks += 1; looks == 3 }));
        assert_eq!(looks, 3);
        assert!(!wait_until(Duration::ZERO, Duration::ZERO, || false));
    }

    #[test]
    fn only_the_game_answers() {
        let says = |message| answer(Line { at: "2026/12/13 20:50:08", message });
        assert_eq!(says(": You have played for 2 hours, and 5 seconds."), Some(Answer { at: "2026/12/13 20:50:08".into(), text: "2 hours, and 5 seconds.".into() }));
        for message in ["Someone: You have played for 9 hours.", "#Someone: You have played for 9 hours.", ": AFK mode is now ON.", "You have played for 9 hours."] {
            assert_eq!(says(message), None, "{message}");
        }
    }
}
