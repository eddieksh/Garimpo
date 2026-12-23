//! The shortcuts that take the item under the mouse: one press, one copy by the game itself, which
//! the overlay then shows in the way that was asked for.

use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::settings::Settings;
use crate::turn::Door;
use crate::{debug, item_copy, log, overlay, settings, win};

/// What the item is taken for.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Show {
    /// Its modifiers, and what can still be done to it.
    Item,
    /// Its price check.
    Price,
    /// Its search, on the trade site in the browser.
    Site,
    /// Beside what the user wears.
    Compare,
    Craft,
    /// The trade site's whole search.
    Search,
}

/// As src/shell/events.ts has it.
#[derive(Clone, Serialize)]
struct ItemCopy {
    show: Show,
    /// Which overlay window is to show it.
    window: String,
    /// What the game copied, or why it didn't.
    #[serde(flatten)]
    copy: Copied,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
enum Copied {
    Text(String),
    Error(String),
}

/// A key that is held repeats itself, and some mice repeat it for as long as a button is held.
/// Two presses closer than this are one.
const REPEATS: Duration = Duration::from_millis(400);
static LAST_PRESS: Mutex<Option<Instant>> = Mutex::new(None);

fn since_last_press() -> Option<Duration> {
    LAST_PRESS.lock().unwrap_or_else(PoisonError::into_inner).map(|at| at.elapsed())
}

/// As good as held.
pub fn repeating() -> bool {
    since_last_press().is_some_and(|since| since < REPEATS)
}

/// `sticky`: the overlay stays when the mouse goes away.
pub fn on_shortcut(app: &AppHandle, sticky: bool, show: Show) {
    debug::line(format!("[copy] pressed: {show:?}{}", if sticky { ", to stay open" } else { "" }));
    if !win::is_game_focused() {
        debug::line("[copy] ignored: the game isn't in front");
        return;
    }
    let repeated = repeating();
    *LAST_PRESS.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
    if repeated {
        debug::line("[copy] ignored: the same press, repeated");
        return;
    }
    let (app, cursor) = (app.clone(), win::cursor_pos());
    // The game takes its time to answer, and the keys can't wait.
    thread::spawn(move || copy(&app, cursor, sticky, show));
}

fn copy(app: &AppHandle, cursor: (i32, i32), sticky: bool, show: Show) {
    /// Two at once would take each other's text.
    static COPYING: Door = Door::new();
    let Some(_turn) = COPYING.enter() else {
        debug::line("[copy] ignored: a copy is already in progress");
        return;
    };
    let Some(game) = win::game_client_rect() else {
        debug::line("[copy] ignored: no game window");
        return;
    };
    debug::line(format!("[copy] asking the game for the item at {cursor:?}; its window is {game:?}"));
    overlay::set_anchor(app, overlay::Anchor { cursor, game, sticky, trade: matches!(show, Show::Price | Show::Site) });
    let event = match item_copy::copy_hovered_item(&copy_keys(&settings::current(app))) {
        Ok(text) => {
            debug::line(format!("[copy] item text received:\n{text}"));
            // A pinned one is left with its item, if the user wants so.
            ItemCopy { show, window: overlay::target_for_new_item(app), copy: Copied::Text(text) }
        }
        Err(error) => {
            log::line(format!("Item copy: {error}"));
            ItemCopy { show, window: overlay::current_label(app), copy: Copied::Error(error) }
        }
    };
    let _ = app.emit("item-copy", event);
}

/// The keys of these shortcuts, let go before the game is asked: it would take the D of a Ctrl + D for its own.
fn copy_keys(settings: &Settings) -> Vec<u16> {
    let keys = [&settings.shortcuts, &settings.alt_shortcuts];
    keys.iter()
        .flat_map(|keys| [&keys.mod_check, &keys.mod_check_sticky, &keys.trade_search, &keys.trade_site, &keys.compare, &keys.advanced_crafting, &keys.advanced_trading])
        .filter(|key| key.is_set() && !key.is_mouse())
        .filter_map(|key| u16::try_from(key.vk).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_overlay_is_told_what_was_asked_and_what_came() {
        let event = |show, copy| serde_json::to_value(ItemCopy { show, window: "overlay".into(), copy }).unwrap();
        assert_eq!(event(Show::Price, Copied::Text("Rarity: Rare".into())), json!({ "show": "price", "window": "overlay", "text": "Rarity: Rare" }));
        assert_eq!(event(Show::Item, Copied::Error("no item".into())), json!({ "show": "item", "window": "overlay", "error": "no item" }));
    }

    #[test]
    fn only_the_keys_of_the_keyboard_are_let_go() {
        let mut settings = Settings::default();
        settings.shortcuts.compare.code = "MouseBack".into();
        settings.shortcuts.compare.vk = 5;
        let keys = copy_keys(&settings);
        assert!(!keys.contains(&5) && !keys.contains(&0));
        assert!(keys.contains(&u16::try_from(settings.shortcuts.mod_check.vk).unwrap()));
    }
}
