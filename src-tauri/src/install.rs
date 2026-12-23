//! Where this copy of Garimpo came from, and what follows from it. From the Microsoft Store,
//! Windows updates it and starts it with the session (a "startup task" the package declares, which
//! the user can also switch in the Task Manager). From the installer, Garimpo does both itself.

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;
use windows::ApplicationModel::{StartupTask, StartupTaskState};
use windows::Win32::Foundation::APPMODEL_ERROR_NO_PACKAGE;
use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
use windows::Win32::UI::WindowsAndMessaging::{MB_ICONWARNING, MessageBoxW};
use windows::core::h;

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Store,
    Installer,
}

pub fn source() -> Source {
    let mut length = 0;
    // SAFETY: asks for the length only; no buffer is given.
    match unsafe { GetCurrentPackageFullName(&mut length, None) } {
        APPMODEL_ERROR_NO_PACKAGE => Source::Installer,
        _ => Source::Store,
    }
}

/// Garimpo draws its windows with WebView2, a part of Windows that few computers still lack. The
/// installer adds it; a Store app may not, so it says what is missing instead of closing in silence.
pub fn webview_ready() -> bool {
    let ready = tauri::webview_version().is_ok();
    if !ready {
        let text = h!("O Garimpo precisa do Microsoft Edge WebView2 Runtime. Instale-o pelo site da Microsoft e abra o Garimpo de novo.\n\nGarimpo needs the Microsoft Edge WebView2 Runtime. Install it from Microsoft's site, then open Garimpo again.");
        // SAFETY: two literals, and no window to belong to.
        unsafe { MessageBoxW(None, text, h!("Garimpo"), MB_ICONWARNING) };
    }
    ready
}

#[tauri::command]
pub fn install_source() -> Source {
    source()
}

/// Files of a Store app are kept apart by Windows: the path the app knows means nothing to another
/// program. This is the one it can open.
pub fn path_for_others(path: &std::path::Path) -> String {
    let real = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let text = real.to_string_lossy();
    text.strip_prefix(r"\\?\").unwrap_or(&text).to_string()
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Startup {
    on: bool,
    /// Switched off in Windows' own settings, or by the computer's administrator: only there can it
    /// be switched on again.
    locked: bool,
}

/// The TaskId of loja/AppxManifest.xml.
fn task() -> windows::core::Result<StartupTask> {
    StartupTask::GetAsync(h!("GarimpoStartup"))?.join()
}

fn of(state: StartupTaskState) -> Startup {
    Startup {
        on: matches!(state, StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy),
        locked: matches!(state, StartupTaskState::DisabledByUser | StartupTaskState::DisabledByPolicy | StartupTaskState::EnabledByPolicy),
    }
}

fn read(app: &AppHandle) -> Result<Startup, String> {
    match source() {
        Source::Store => task().and_then(|task| task.State()).map(of).map_err(|e| e.to_string()),
        Source::Installer => app.autolaunch().is_enabled().map(|on| Startup { on, locked: false }).map_err(|e| e.to_string()),
    }
}

/// Does Garimpo start with Windows?
#[tauri::command(async)]
pub fn startup_get(app: AppHandle) -> Result<Startup, String> {
    read(&app)
}

/// The answer is what Windows did, which may not be what was asked.
#[tauri::command(async)]
pub fn startup_set(app: AppHandle, on: bool) -> Result<Startup, String> {
    match source() {
        Source::Store => {
            let task = task().map_err(|e| e.to_string())?;
            if on {
                task.RequestEnableAsync().and_then(|asked| asked.join()).map_err(|e| e.to_string())?;
            } else {
                task.Disable().map_err(|e| e.to_string())?;
            }
        }
        // A development build would register itself, from the build folder.
        Source::Installer if on && cfg!(debug_assertions) => {}
        Source::Installer => {
            let startup = app.autolaunch();
            if on { startup.enable() } else { startup.disable() }.map_err(|e| e.to_string())?;
        }
    }
    read(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_plain_program_is_not_from_the_store() {
        assert_eq!(source(), Source::Installer);
    }

    #[test]
    fn what_the_user_switched_off_in_windows_is_said_to_be_locked() {
        let states = [StartupTaskState::Disabled, StartupTaskState::DisabledByUser, StartupTaskState::Enabled, StartupTaskState::EnabledByPolicy];
        assert_eq!(states.map(of).map(|s| (s.on, s.locked)), [(false, false), (false, true), (true, false), (true, true)]);
    }

    #[test]
    fn a_path_is_given_as_other_programs_write_it() {
        let path = std::env::temp_dir();
        let given = path_for_others(&path);
        assert!(!given.starts_with(r"\\?\"), "{given}");
        assert!(std::path::Path::new(&given).exists());
        assert_eq!(path_for_others(std::path::Path::new(r"C:\no\such\file")), r"C:\no\such\file");
    }
}
