//! The floating bar: Garimpo minimised on the right edge of the game, one click from each view.
//! It is shown while the game (or Garimpo over it) is in front, and never takes the focus.
//! The page (DockView.vue) says how large its content is; this file places it.

use std::sync::{Mutex, MutexGuard};

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GWL_EXSTYLE, GetWindowLongPtrW, HWND_TOPMOST, SW_HIDE, SWP_NOACTIVATE, SWP_SHOWWINDOW, SetWindowLongPtrW, SetWindowPos, ShowWindow,
    WS_EX_NOACTIVATE,
};

use crate::win::{self, Rect};
use crate::{debug, settings, tray};

const WINDOW: &str = "dock";

struct Dock {
    /// The content's size, in logical pixels; None until the page has said it.
    size: Option<(f64, f64)>,
    /// Where the window is on screen (left, top, width, height); None: hidden.
    placed: Option<(i32, i32, i32, i32)>,
    /// Being dragged: the cursor's height when it began, and the bar's top then.
    drag: Option<(i32, i32)>,
}

static DOCK: Mutex<Dock> = Mutex::new(Dock { size: None, placed: None, drag: None });

fn lock() -> MutexGuard<'static, Dock> {
    DOCK.lock().unwrap_or_else(|e| e.into_inner())
}

/// Against the game's right edge, its top at `top`, kept inside the game.
fn bounds(game: Rect, size: (i32, i32), top: i32) -> (i32, i32, i32, i32) {
    let (width, height) = (size.0.clamp(1, game.width.max(1)), size.1.clamp(1, game.height.max(1)));
    let top = top.clamp(game.top, (game.top + game.height - height).max(game.top));
    (game.left + game.width - width, top, width, height)
}

/// The bar's top, from the share of the game's height kept in the settings.
fn top_of(game: Rect, share: f64) -> i32 {
    let share = if share.is_finite() { share.clamp(0.0, 1.0) } else { settings::DockSettings::default().top };
    game.top + (game.height as f64 * share).round() as i32
}

/// The game is on screen and the user wants the bar: the main window can be put away in it.
pub fn serves(app: &AppHandle) -> bool {
    settings::current(app).dock.enabled && win::is_game_minimized() == Some(false)
}

/// Ten times a second, with the shortcuts: the bar comes, follows the game's window and leaves with it.
pub fn tick(app: &AppHandle) {
    let wanted = serves(app) && (win::is_game_focused() || win::foreground_is_ours());
    if !wanted {
        if lock().placed.take().is_some() {
            lock().drag = None;
            if let Some(hwnd) = handle(app) {
                // SAFETY: a live window handle of this app.
                let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
            }
            let _ = app.emit_to(WINDOW, "dock-shown", false);
        }
        return;
    }
    if let Err(e) = place(app) {
        debug::line(format!("[dock] {e}"));
    }
}

fn handle(app: &AppHandle) -> Option<HWND> {
    app.get_webview_window(WINDOW)?.hwnd().ok().map(|h| HWND(h.0 as _))
}

fn place(app: &AppHandle) -> Result<(), String> {
    let (size, drag, placed) = {
        let dock = lock();
        (dock.size, dock.drag, dock.placed)
    };
    let Some((width, height)) = size else { return Ok(()) }; // Its page isn't loaded yet.
    let game = win::game_client_rect().ok_or("no game window")?;
    let window = app.get_webview_window(WINDOW).ok_or("no window")?;
    let hwnd = handle(app).ok_or("no window handle")?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = ((width * scale).ceil() as i32, (height * scale).ceil() as i32);
    let top = match drag {
        Some((from, top)) => top + win::cursor_pos().1 - from,
        None => top_of(game, settings::current(app).dock.top),
    };
    let to = bounds(game, size, top);
    if placed == Some(to) {
        return Ok(());
    }
    // SAFETY: a live window handle of this app. In one call, so that it never shows half resized;
    // WS_EX_NOACTIVATE keeps the game in front when the bar is clicked.
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        if style & WS_EX_NOACTIVATE.0 as isize == 0 {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | WS_EX_NOACTIVATE.0 as isize);
        }
        SetWindowPos(hwnd, Some(HWND_TOPMOST), to.0, to.1, to.2, to.3, SWP_NOACTIVATE | SWP_SHOWWINDOW).map_err(|e| e.to_string())?;
    }
    lock().placed = Some(to);
    if placed.is_none() {
        // What it keeps up to date is only asked for while it is seen.
        let _ = app.emit_to(WINDOW, "dock-shown", true);
    }
    Ok(())
}

/// The bar's content changed size (logical pixels): opened, folded, another language.
#[tauri::command]
pub fn dock_fit(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    if !(width.is_finite() && height.is_finite() && width >= 1.0 && height >= 1.0) {
        return Err("invalid size".into());
    }
    let shown = {
        let mut dock = lock();
        dock.size = Some((width.min(600.0), height.min(2000.0)));
        dock.placed.is_some()
    };
    // Hidden: the next tick shows it, if it is wanted.
    if shown { place(&app) } else { Ok(()) }
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Drag {
    Start,
    Move,
    End,
}

/// The user drags the bar up or down along the edge; where they leave it is kept.
#[tauri::command]
pub fn dock_drag(app: AppHandle, phase: Drag) -> Result<(), String> {
    if phase == Drag::Start {
        let mut dock = lock();
        dock.drag = dock.placed.map(|placed| (win::cursor_pos().1, placed.1));
        return Ok(());
    }
    let Some((_, before)) = lock().drag else { return Ok(()) };
    place(&app)?;
    if phase == Drag::End {
        let placed = lock().placed;
        if let (Some((_, top, ..)), Some(game)) = (placed, win::game_client_rect())
            && top != before
        {
            settings::update(&app, |s| {
                s.dock.top = share_of(game, top);
                Ok(())
            })?;
        }
        lock().drag = None;
    }
    Ok(())
}

fn share_of(game: Rect, top: i32) -> f64 {
    (top - game.top) as f64 / game.height.max(1) as f64
}

/// A click on the bar: the main window, on that view. On the logo (no view): the window as it was
/// left, or, when it is already there, away again.
#[tauri::command]
pub fn dock_open(app: AppHandle, view: Option<String>) {
    if view.is_none() && main_in_use(&app) {
        tray::minimize_main_window(app);
        return;
    }
    tray::show_main_window(&app);
    if let Some(view) = view {
        let _ = app.emit_to(tray::MAIN_LABEL, "go-to", view);
    }
}

/// The main window is on screen, in front or pinned above the game.
fn main_in_use(app: &AppHandle) -> bool {
    let Some(window) = app.get_webview_window(tray::MAIN_LABEL) else { return false };
    let on = |r: tauri::Result<bool>| r.unwrap_or(false);
    let front = window.hwnd().is_ok_and(|h| h.0 as isize == win::foreground());
    on(window.is_visible()) && !on(window.is_minimized()) && (front || on(window.is_always_on_top()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAME: Rect = Rect { left: 100, top: 50, width: 1920, height: 1080 };

    #[test]
    fn stays_on_the_right_edge_and_inside_the_game() {
        assert_eq!(bounds(GAME, (44, 330), 350), (1976, 350, 44, 330));
        // Opened with its names, it grows to the left.
        assert_eq!(bounds(GAME, (180, 330), 350), (1840, 350, 180, 330));
        assert_eq!(bounds(GAME, (44, 330), -500).1, 50);
        assert_eq!(bounds(GAME, (44, 330), 5000).1, 50 + 1080 - 330);
        // A game window smaller than the bar.
        let small = Rect { left: 0, top: 0, width: 30, height: 100 };
        assert_eq!(bounds(small, (44, 330), 40), (0, 0, 30, 100));
    }

    #[test]
    fn its_height_is_kept_in_another_resolution() {
        let share = share_of(GAME, top_of(GAME, 0.4));
        assert!((share - 0.4).abs() < 0.001);
        assert_eq!(top_of(Rect { left: 0, top: 0, width: 3840, height: 2160 }, share), 864);
        assert_eq!(top_of(GAME, f64::NAN), top_of(GAME, settings::DockSettings::default().top));
        assert_eq!(top_of(GAME, 7.0), 50 + 1080);
    }
}
