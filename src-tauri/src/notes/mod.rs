//! The notes on the screen, each in a window of its own over the game. Clicks go through them,
//! except while Garimpo's window is in use: a note can then be moved, resized, put away or opened
//! in the notepad. They never take the focus from the game.

mod model;
mod place;

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{GWL_EXSTYLE, GetWindowLongPtrW, SW_SHOWNOACTIVATE, SetWindowLongPtrW, ShowWindow, WS_EX_NOACTIVATE};

pub use model::NoteDetails;
use place::Held;

use crate::settings::{self, Settings};
use crate::win::{self, Rect};
use crate::{log, tray};

/// A note's window has its place in the notepad after it.
const LABEL: &str = "note-";
/// Between two looks at the settings, the monitors and the window in front.
const LOOK: Duration = Duration::from_millis(50);

fn label_of(place: usize) -> String {
    format!("{LABEL}{place}")
}

fn place_of(label: &str) -> Option<usize> {
    label.strip_prefix(LABEL).filter(|place| place.bytes().all(|digit| digit.is_ascii_digit()))?.parse().ok()
}

// ---- What is known of each window

#[derive(Clone, Copy, Default)]
struct Known {
    held: Option<Held>,
    /// What Windows was last told, when it took it: each time redraws the window.
    click_through: Option<bool>,
}

/// Never held while a window is asked something: that waits for the main thread, which may want this.
fn known() -> MutexGuard<'static, HashMap<String, Known>> {
    static KNOWN: LazyLock<Mutex<HashMap<String, Known>>> = LazyLock::new(Mutex::default);
    KNOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

fn hold(window: &WebviewWindow, held: Option<Held>) {
    known().entry(window.label().into()).or_default().held = held;
}

fn windows(app: &AppHandle) -> impl Iterator<Item = (usize, WebviewWindow)> {
    app.webview_windows().into_iter().filter_map(|(label, window)| Some((place_of(&label)?, window)))
}

fn is_in_front(window: &WebviewWindow) -> bool {
    window.hwnd().is_ok_and(|handle| handle.0 as isize == win::foreground())
}

/// A click on one may put it in front: Garimpo's window is still the one in use then.
pub fn note_in_front(app: &AppHandle) -> bool {
    windows(app).any(|(_, window)| is_in_front(&window))
}

/// Whether the notes take the mouse. In doubt they don't: the game must get its clicks.
fn unlocked(app: &AppHandle) -> bool {
    let Some(main) = app.get_webview_window(tray::MAIN_LABEL) else { return false };
    main.is_visible().unwrap_or(false) && !main.is_minimized().unwrap_or(true) && (is_in_front(&main) || note_in_front(app))
}

fn let_clicks_through(window: &WebviewWindow, through: bool) -> tauri::Result<()> {
    let told = known().get(window.label()).and_then(|known| known.click_through);
    if told == Some(through) {
        return Ok(());
    }
    let done = window.set_ignore_cursor_events(through);
    known().entry(window.label().into()).or_default().click_through = done.is_ok().then_some(through);
    done
}

/// Garimpo's window is no longer in use.
pub fn lock_all(app: &AppHandle) {
    for (_, window) in windows(app) {
        if let_clicks_through(&window, true).is_err() {
            let _ = window.hide();
        }
    }
}

fn move_to(window: &WebviewWindow, place: Rect) -> tauri::Result<()> {
    let position = PhysicalPosition::new(place.left, place.top);
    let size = PhysicalSize::new(place.width.unsigned_abs(), place.height.unsigned_abs());
    if window.outer_position()? != position {
        window.set_position(position)?;
    }
    if window.inner_size()? != size {
        window.set_size(size)?;
    }
    Ok(())
}

/// Puts it where it was saved, unless the mouse has it.
fn settle(window: &WebviewWindow, details: &NoteDetails) -> tauri::Result<()> {
    let saved = place::saved(&details.appearance);
    let place = {
        let mut known = known();
        let known = known.entry(window.label().into()).or_default();
        match known.held {
            Some(Held::Dragged) => return Ok(()),
            Some(Held::Left(place)) if place != saved => place,
            _ => {
                known.held = None;
                saved
            }
        }
    };
    let monitors: Vec<Rect> = window
        .available_monitors()?
        .iter()
        .map(|monitor| {
            let (position, size) = (monitor.position(), monitor.size());
            Rect { left: position.x, top: position.y, width: size.width.cast_signed(), height: size.height.cast_signed() }
        })
        .collect();
    move_to(window, place::on_a_monitor(place, &monitors))
}

// ---- The notes that are on the screen

/// The note at that place, if it is on the screen.
fn on_screen(settings: &mut Settings, place: usize) -> Result<&mut NoteDetails, String> {
    let there = place < settings.notepad.len();
    settings.note_details.get_mut(place).filter(|details| there && details.appearance.pinned).ok_or_else(|| "not on the screen".into())
}

/// Keeps the windows as the settings say, for as long as Garimpo runs.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        loop {
            keep(&app);
            thread::sleep(LOOK);
        }
    });
}

fn keep(app: &AppHandle) {
    let mut settings = settings::current(app);
    for (place, window) in windows(app) {
        if on_screen(&mut settings, place).is_err() {
            let _ = window.destroy();
        }
    }
    for place in 0..settings.notepad.len() {
        let Ok(details) = on_screen(&mut settings, place) else { continue };
        let details = details.clone().sound();
        let label = label_of(place);
        let Some(window) = app.get_webview_window(&label).or_else(|| open(app, &label)) else { continue };
        let free = unlocked(app);
        if !free {
            // Locked in the middle of a drag: the release won't reach the note.
            let mut known = known();
            if let Some(known) = known.get_mut(&label).filter(|known| matches!(known.held, Some(Held::Dragged))) {
                known.held = None;
            }
        }
        // One that could keep a click from the game is better not seen.
        if settle(&window, &details).and_then(|()| let_clicks_through(&window, !free)).is_err() {
            let _ = window.hide();
        }
    }
}

/// Not shown yet: `read_note` does, once the page is there to fill it.
fn open(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    known().remove(label);
    WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html?view=note".into()))
        .title("Garimpo - Nota")
        .visible(false)
        .focused(false)
        .focusable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .build()
        .inspect_err(|error| log::line(format!("a note's window was not made: {error}")))
        .ok()
}

fn show(window: &WebviewWindow) -> tauri::Result<()> {
    if window.is_visible()? {
        return Ok(());
    }
    let handle = HWND(window.hwnd()?.0);
    // SAFETY: the window is ours, and there: Tauri just gave its handle.
    unsafe {
        SetWindowLongPtrW(handle, GWL_EXSTYLE, GetWindowLongPtrW(handle, GWL_EXSTYLE) | WS_EX_NOACTIVATE.0 as isize);
        let _ = ShowWindow(handle, SW_SHOWNOACTIVATE);
    }
    Ok(())
}

// ---- What a note's window asks

#[derive(Serialize)]
pub struct Shown {
    text: String,
    details: NoteDetails,
    unlocked: bool,
}

fn own_place(window: &WebviewWindow) -> Result<usize, String> {
    place_of(window.label()).ok_or_else(|| "not a note".into())
}

/// Of a note that takes the mouse.
fn own_place_unlocked(app: &AppHandle, window: &WebviewWindow) -> Result<usize, String> {
    if unlocked(app) { own_place(window) } else { Err("locked".into()) }
}

/// What to show, with the place where the window really is. An error: nothing.
#[tauri::command]
pub fn read_note(app: AppHandle, window: WebviewWindow) -> Result<Shown, String> {
    let place = own_place(&window)?;
    let mut settings = settings::current(&app);
    let mut details = on_screen(&mut settings, place)?.clone().sound();
    let unlocked = unlocked(&app);
    let mut ready = || {
        settle(&window, &details)?;
        let at = window.outer_position()?;
        (details.appearance.x, details.appearance.y) = (at.x.into(), at.y.into());
        let_clicks_through(&window, !unlocked)?;
        show(&window)
    };
    ready().map_err(|error| error.to_string())?;
    Ok(Shown { text: settings.notepad.swap_remove(place), details, unlocked })
}

/// While the mouse drags the note (`done`: it was let go, and this is saved), or its edge (`size`).
#[tauri::command]
pub fn place_note(app: AppHandle, window: WebviewWindow, x: f64, y: f64, size: Option<(f64, f64)>, done: bool) -> Result<(), String> {
    let index = own_place_unlocked(&app, &window)?;
    let had = place::saved(&on_screen(&mut settings::current(&app), index)?.clone().sound().appearance);
    let to = place::dragged_to((x, y), size, had).ok_or("no such place")?;
    hold(&window, Some(if done { Held::Left(to) } else { Held::Dragged }));
    move_to(&window, to).map_err(|error| error.to_string())?;
    if !done || to == had {
        return Ok(());
    }
    let saved = settings::update(&app, |settings| {
        let look = &mut on_screen(settings, index)?.appearance;
        (look.x, look.y, look.width, look.height) = (to.left.into(), to.top.into(), to.width.into(), to.height.into());
        Ok(())
    });
    saved.map(drop).inspect_err(|_| hold(&window, None))
}

/// Off the screen: the notepad still has it, as it was.
#[tauri::command]
pub fn hide_note(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    let place = own_place_unlocked(&app, &window)?;
    settings::update(&app, |settings| {
        on_screen(settings, place)?.appearance.pinned = false;
        Ok(())
    })
    .map(drop)
}

/// Opens it in the notepad.
#[tauri::command]
pub fn edit_note(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    let place = own_place_unlocked(&app, &window)?;
    tray::show_main_window(&app);
    app.emit_to(tray::MAIN_LABEL, "open-notepad", place).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_is_of_the_note_in_its_label() {
        assert_eq!(place_of(&label_of(12)), Some(12));
        for label in ["note-", "note-+3", "note-7-3", "note-x", "overlay-3", "main", "note-99999999999999999999999"] {
            assert_eq!(place_of(label), None, "{label}");
        }
    }

    #[test]
    fn only_a_note_that_is_there_and_pinned_is_on_the_screen() {
        let note = |pinned| {
            let mut details = NoteDetails { title: "Route".into(), ..Default::default() };
            details.appearance.pinned = pinned;
            details
        };
        // The third has lost its text, the fourth its details.
        let mut settings = Settings { notepad: vec!["a".into(), "b".into()], note_details: vec![note(true), note(false), note(true)], ..Default::default() };
        let on: Vec<bool> = (0..4).map(|place| on_screen(&mut settings, place).is_ok()).collect();
        assert_eq!(on, [true, false, false, false]);
        // Taken off, it keeps the rest.
        on_screen(&mut settings, 0).unwrap().appearance.pinned = false;
        assert_eq!(settings.note_details[0], note(false));
    }
}
