//! What Garimpo looks at ten times a second, for Windows tells of none of it: which window is in front,
//! whether the game is still there, and all that follows.

use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::tray::MAIN_LABEL;
use crate::{dock, game_exit, hotkeys, hunter, overlay, win};

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let mut ours_in_front = true;
        loop {
            overlay::dismiss_without_game(&app);
            hotkeys::refresh(&app);
            hunter::tick(&app);
            dock::tick(&app);
            game_exit::tick(&app, win::find_game_window().is_some());
            let were = std::mem::replace(&mut ours_in_front, win::foreground_is_ours());
            if were && !ours_in_front && main_window_shown(&app) {
                // The page decides: it may be pinned (src/shell/TitleBar.vue).
                let _ = app.emit_to(MAIN_LABEL, "outside-focused", ());
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    });
}

/// Put away already, there is nothing to tell it.
fn main_window_shown(app: &AppHandle) -> bool {
    app.get_webview_window(MAIN_LABEL).is_some_and(|window| window.is_visible().unwrap_or(true))
}
