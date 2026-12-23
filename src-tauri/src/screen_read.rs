//! Reads the names on the game's screen, for what can't be copied: the items on the ground, the
//! rewards of a page. The game's rules allow it once for each press of a key, so each press is one
//! picture of the screen, read by Windows' own reader. Nothing is sent to the game.

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Instant;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::win::Rect;
use crate::{debug, labels, log, names_key, ocr, overlay, settings, win};

/// Up to this height the game's letters are too small to be read as they are.
const SMALL_SCREEN: i32 = 1600;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Reading {
    session: u64,
    /// With the key that shows the items' names, and not the shortcut.
    auto: bool,
}

/// The read being made.
fn reading() -> MutexGuard<'static, Option<Reading>> {
    static READING: Mutex<Option<Reading>> = Mutex::new(None);
    READING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// For the overlay, which knows what the names are worth.
#[derive(Clone, Serialize)]
struct ScreenRead {
    session: u64,
    lines: Vec<ocr::Line>,
    error: Option<String>,
    /// Which overlay window is to answer.
    window: String,
    auto: bool,
}

/// The shortcut.
pub fn on_shortcut(app: &AppHandle) {
    if !settings::current(app).screen_read {
        return;
    }
    if win::is_game_focused() || overlay::is_focused(app) {
        start(app, false);
    } else {
        debug::line("[ocr] ignored: the game isn't in front");
    }
}

/// The game's own key that shows the items' names went down. Waits for them to be drawn.
pub fn on_names_shown(app: &AppHandle) {
    thread::sleep(names_key::DRAWN_AFTER);
    let settings = settings::current(app);
    let wanted = settings.screen_read && settings.ground_on_alt && settings.prices.enabled;
    // An open overlay would have to go for the picture.
    if labels::take_names_key_press() && wanted && win::is_game_focused() && !overlay::is_visible(app) {
        start(app, true);
    }
}

/// One at a time. A read whose page changed will show nothing: it gives way, as one made with the
/// names does to the shortcut.
fn gives_way(current: Reading, to_auto: bool, touched: bool) -> bool {
    touched || (current.auto && !to_auto)
}

fn start(app: &AppHandle, auto: bool) {
    let current = *reading();
    if current.is_some_and(|current| !gives_way(current, auto, labels::input_seen())) {
        debug::line("[ocr] ignored: a screen read is already in progress");
        return;
    }
    let Some(game) = win::game_client_rect() else {
        debug::line("[ocr] ignored: no game window");
        return;
    };
    let session = labels::start_read(app);
    *reading() = Some(Reading { session, auto });
    if !auto {
        overlay::set_anchor(app, overlay::Anchor { cursor: win::cursor_pos(), game, sticky: true, trade: false });
    }
    let app = app.clone();
    thread::spawn(move || {
        let began = Instant::now();
        let read = read(&app, game);
        reading().take_if(|current| current.session == session);
        if let Some(read) = read {
            tell(&app, Reading { session, auto }, read, began);
        }
    });
}

/// None: the player left the game meanwhile.
fn read(app: &AppHandle, game: Rect) -> Option<Result<Vec<ocr::Line>, String>> {
    let hidden = overlay::hide_for_capture(app);
    if !hidden.is_empty() || labels::just_cleared() {
        thread::sleep(labels::FADES_IN);
    }
    let picture = still_wanted(app).then(|| ocr::capture(game));
    overlay::show_after_capture(app, &hidden);
    let times = if game.height <= SMALL_SCREEN { 2 } else { 1 };
    picture.map(|picture| picture.and_then(|picture| ocr::read_both(&picture, times, (game.left, game.top))))
}

fn still_wanted(app: &AppHandle) -> bool {
    settings::current(app).screen_read && win::is_game_focused()
}

fn tell(app: &AppHandle, Reading { session, auto }: Reading, read: Result<Vec<ocr::Line>, String>, began: Instant) {
    // How much was read, never what. The names' key is pressed all the time: only for who records a problem.
    let note = match &read {
        Ok(lines) => format!("Screen read: {} lines read in {} ms.", lines.len(), began.elapsed().as_millis()),
        Err(error) => format!("Screen read: {error}"),
    };
    if auto { debug::line(note) } else { log::line(note) }
    if labels::session_current(session) && still_wanted(app) {
        let (lines, error) = read.map_or_else(|error| (Vec::new(), Some(error)), |lines| (lines, None));
        let _ = app.emit("screen-read", ScreenRead { session, lines, error, window: overlay::current_label(app), auto });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_read_gives_way_only_when_it_is_worth_less() {
        let (names, shortcut) = (Reading { session: 1, auto: true }, Reading { session: 1, auto: false });
        let of = |current, to_auto| [gives_way(current, to_auto, false), gives_way(current, to_auto, true)];
        assert_eq!(of(names, true), [false, true]);
        assert_eq!(of(names, false), [true, true]);
        assert_eq!(of(shortcut, true), [false, true]);
        assert_eq!(of(shortcut, false), [false, true]);
    }

    /// Every picture is taken in one place, and that place is only reached from a key.
    #[test]
    fn the_screen_is_pictured_in_one_place() {
        let code = include_str!("screen_read.rs").split("#[cfg(test)]").next().unwrap();
        assert_eq!(code.matches("ocr::capture(").count(), 1);
        assert_eq!(code.matches("tauri::command").count(), 0);
        assert!(!include_str!("labels.rs").split("#[cfg(test)]").next().unwrap().contains("ocr::"));
    }
}
