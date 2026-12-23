//! The main window lives in the notification area: Garimpo starts without showing it, and closing it
//! only puts it away. It leaves the screen three ways: into the tray, minimised, or into the
//! floating bar when the game is there.

use serde::Serialize;
use tauri::menu::{MenuBuilder, MenuEvent};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, WebviewWindow, Window, WindowEvent};
use windows::Win32::UI::WindowsAndMessaging::SetForegroundWindow;

use crate::{dock, labels, note_overlay, overlay, win};

pub const MAIN_LABEL: &str = "main";

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(MAIN_LABEL)
}

pub fn show_main_window(app: &AppHandle) {
    let Some(window) = main_window(app) else { return };
    let _ = window.unminimize().and_then(|()| window.show()).and_then(|()| window.set_focus());
}

fn put_away(app: &AppHandle) {
    note_overlay::lock_all(app);
    if let Some(window) = main_window(app) {
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn minimize_main_window(app: AppHandle) {
    if dock::serves(&app) {
        // Before the game is in front, which closes the window (hotkeys.rs).
        put_away(&app);
        if let Some(game) = win::find_game_window() {
            // SAFETY: a window handle just found; a stale one makes the call fail, nothing more.
            let _ = unsafe { SetForegroundWindow(game) };
        }
    } else if let Some(window) = main_window(&app) {
        let _ = window.minimize();
    }
}

/// With the main window opened by the overlay, "Back" returns to the overlay, and puts the window
/// away unless it was there before.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenedFrom {
    from_overlay: bool,
    was_visible: bool,
}

fn open_from_overlay(app: &AppHandle, event: &str) {
    let was_visible = main_window(app).is_some_and(|window| window.is_visible().unwrap_or(false));
    show_main_window(app);
    let _ = app.emit_to(MAIN_LABEL, event, OpenedFrom { from_overlay: true, was_visible });
}

/// `search`: the option to show.
#[tauri::command]
pub fn open_options(app: AppHandle, search: Option<String>) {
    open_from_overlay(&app, "open-options");
    if let Some(text) = search {
        let _ = app.emit_to(MAIN_LABEL, "options-search", text);
    }
}

#[tauri::command]
pub fn open_help(app: AppHandle) {
    open_from_overlay(&app, "open-help");
}

#[tauri::command]
pub fn back_to_overlay(app: AppHandle, hide_main: bool) {
    if hide_main {
        put_away(&app);
    }
    overlay::reopen(&app);
}

fn on_menu(app: &AppHandle, event: MenuEvent) {
    match event.id().as_ref() {
        "open" => show_main_window(app),
        "quit" => app.exit(0),
        _ => {}
    }
}

fn on_icon(icon: &TrayIcon, event: TrayIconEvent) {
    if matches!(event, TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }) {
        show_main_window(icon.app_handle());
    }
}

pub fn create(app: &App) -> tauri::Result<()> {
    let portuguese = crate::settings::current(app.handle()).in_portuguese();
    let [open, quit] = if portuguese { ["Abrir o Garimpo", "Sair"] } else { ["Open Garimpo", "Quit"] };
    let menu = MenuBuilder::new(app).text("open", open).text("quit", quit).build()?;
    let icon = TrayIconBuilder::with_id("main").tooltip("Garimpo").menu(&menu).show_menu_on_left_click(false);
    let icon = match app.default_window_icon() {
        Some(image) => icon.icon(image.clone()),
        None => icon,
    };
    icon.on_menu_event(on_menu).on_tray_icon_event(on_icon).build(app)?;
    Ok(())
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != MAIN_LABEL {
        return;
    }
    let app = window.app_handle();
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            labels::hide_labels(app.clone());
            put_away(app);
        }
        // The screen notes can be moved while this window is in use; clicking one is still using it.
        WindowEvent::Focused(false) if !note_overlay::note_in_front(app) => note_overlay::lock_all(app),
        WindowEvent::Destroyed => note_overlay::lock_all(app),
        _ => {}
    }
}
