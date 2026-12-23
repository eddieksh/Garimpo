//! What someone helping with a problem needs to know: versions, the game's window, the settings that
//! change what Garimpo does, and the end of the log. Nothing that says who the user is.

use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use windows::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
use windows::core::{HSTRING, w};

use crate::settings::{self, Binding, Shortcuts};
use crate::trade::Site;
use crate::{install, log, trade_session, win};

/// A text of the registry about this Windows.
fn about_windows(name: &str) -> String {
    let mut text = [0u16; 128];
    let mut bytes = size_of_val(&text) as u32;
    // SAFETY: `bytes` is the size of `text`, which outlives the call.
    let read = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            w!(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"),
            &HSTRING::from(name),
            RRF_RT_REG_SZ,
            None,
            Some(text.as_mut_ptr().cast()),
            Some(&mut bytes),
        )
    };
    match read.is_ok() {
        true => String::from_utf16_lossy(&text[..bytes as usize / 2]).trim_end_matches('\0').into(),
        false => "?".into(),
    }
}

fn windows_name() -> String {
    let build = about_windows("CurrentBuildNumber");
    // Windows 11 calls itself 10 there.
    let name = if build.parse().is_ok_and(|n: u32| n >= 22_000) { "Windows 11" } else { "Windows 10" };
    format!("{name} {} (build {build})", about_windows("DisplayVersion"))
}

/// "mod check Alt + V (KeyV, 86)", for the keys that are set.
fn keys(shortcuts: &Shortcuts) -> String {
    let all: [(&str, &Binding); 13] = [
        ("mod check", &shortcuts.mod_check),
        ("stays open", &shortcuts.mod_check_sticky),
        ("screen read", &shortcuts.screen_read),
        ("price check", &shortcuts.trade_search),
        ("trade site", &shortcuts.trade_site),
        ("compare", &shortcuts.compare),
        ("keep open", &shortcuts.keep_open),
        ("close", &shortcuts.close_overlay),
        ("show window", &shortcuts.show_window),
        ("notepad", &shortcuts.notepad),
        ("advanced crafting", &shortcuts.advanced_crafting),
        ("advanced trading", &shortcuts.advanced_trading),
        ("hideout", &shortcuts.hideout),
    ];
    let set: Vec<_> = all.iter().filter(|(_, key)| key.is_set()).map(|(name, key)| format!("{name} {} ({}, {})", key.label, key.code, key.vk)).collect();
    if set.is_empty() { "none".into() } else { set.join("; ") }
}

pub fn summary(app: &AppHandle) -> String {
    let s = settings::current(app);
    let on = |on: bool| if on { "on" } else { "off" };
    let login = |site| if trade_session::get(app, site).is_some() { "saved" } else { "none" };
    let game = win::game_client_rect().map_or("not running".into(), |r| format!("{}x{}", r.width, r.height));
    let lines = [
        ("Garimpo", format!("{} ({:?})", app.package_info().version, install::source())),
        ("Windows", windows_name()),
        ("Game window", game),
        ("Language", s.language.clone()),
        ("Keys", keys(&s.shortcuts)),
        ("Second keys", keys(&s.alt_shortcuts)),
        ("Overlay", format!("scale {:.2}, {}", s.overlay.scale, if s.overlay.position.is_some() { "moved" } else { "where it was" })),
        ("Currencies shown first", s.default_currencies.join(", ")),
        ("Daily update check", on(s.check_updates).into()),
        ("Trade site login", format!("pathofexile2.com {}, www.pathofexile.com {}", login(Site::Poe2), login(Site::Old))),
        ("Chat commands", format!("shortcuts {}, /played {}", on(s.chat_commands), on(s.played_command))),
    ];
    lines.map(|(name, value)| format!("{name}: {value}")).join("\n")
}

#[tauri::command]
pub fn diagnostic_info(app: AppHandle) -> String {
    format!("{}\n\n--- End of the log ---\n{}", summary(&app), log::tail(60))
}

#[tauri::command]
pub fn open_log(app: AppHandle) -> Result<(), String> {
    log::line("Log opened.");
    let file = log::path().ok_or("There is no log.")?;
    app.opener().open_path(install::path_for_others(file), None::<&str>).map_err(|e| e.to_string())
}
