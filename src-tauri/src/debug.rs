//! "Record a problem": while the user makes something go wrong again, Garimpo notes what it does in
//! a file of its own (shortcuts received, the game's window, items read, what was shown), to be sent
//! as one report. Never the keys typed. It ends by itself, and Garimpo never starts recording.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_opener::OpenerExt;

use crate::{diagnostics, hotkeys, install, log};

const LONGEST: Duration = Duration::from_secs(15 * 60);
/// Something that repeats without end must not fill the disk.
const FULL: u64 = 4 * 1024 * 1024;

struct Recording {
    since: Instant,
    file: fs::File,
    written: u64,
}
static NOW: Mutex<Option<Recording>> = Mutex::new(None);

fn now() -> std::sync::MutexGuard<'static, Option<Recording>> {
    NOW.lock().unwrap_or_else(PoisonError::into_inner)
}

/// To know before putting together a line that costs something.
pub fn on() -> bool {
    now().is_some()
}

fn report_file() -> Option<PathBuf> {
    Some(log::path()?.with_file_name("debug-report.txt"))
}

/// The folder of the user has their name.
fn without_name(text: &str) -> String {
    match std::env::var("USERPROFILE") {
        Ok(home) if home.len() > 3 => text.replace(&home, "%USERPROFILE%"),
        _ => text.into(),
    }
}

/// The line, when recording.
pub fn line(text: impl AsRef<str>) {
    let mut recording = now();
    let Some(r) = recording.as_mut() else { return };
    let line = format!("[{:>8.3}] {}\n", r.since.elapsed().as_secs_f32(), without_name(text.as_ref()));
    r.written += line.len() as u64;
    if r.file.write_all(line.as_bytes()).is_err() || r.written > FULL {
        *recording = None;
        log::line("Recording of a problem: full, stopped.");
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebugStatus {
    recording: bool,
    seconds_left: u64,
    lines: usize,
}

#[tauri::command]
pub fn debug_status() -> DebugStatus {
    let left = now().as_ref().map(|r| LONGEST.saturating_sub(r.since.elapsed()));
    let lines = report_file().and_then(|file| fs::File::open(file).ok()).map_or(0, |file| BufReader::new(file).lines().count());
    DebugStatus { recording: left.is_some(), seconds_left: left.unwrap_or_default().as_secs(), lines }
}

fn start(app: &AppHandle) {
    let Some(file) = report_file().and_then(|path| fs::File::create(path).ok()) else {
        log::line("Recording of a problem: the report can't be written.");
        return;
    };
    let since = Instant::now();
    *now() = Some(Recording { since, file, written: 0 });
    log::line("Recording of a problem: started.");
    line(diagnostics::summary(app));
    hotkeys::log_registered(app);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(LONGEST);
        // Not one started since.
        if now().as_ref().is_some_and(|r| r.since == since) {
            stop(&app);
        }
    });
}

fn stop(app: &AppHandle) {
    if now().take().is_some() {
        log::line("Recording of a problem: stopped.");
    }
    let _ = app.emit("debug-changed", debug_status());
}

#[tauri::command]
pub fn debug_record(app: AppHandle, recording: bool) -> DebugStatus {
    match recording {
        true => start(&app),
        false => stop(&app),
    }
    let status = debug_status();
    let _ = app.emit("debug-changed", status.clone());
    status
}

/// What a window understood and showed.
#[tauri::command]
pub fn debug_line(message: String) {
    line(format!("[ui] {}", message.chars().take(20_000).collect::<String>()));
}

#[tauri::command]
pub fn debug_report(app: AppHandle) -> String {
    let recorded = report_file().and_then(|file| fs::read_to_string(file).ok()).unwrap_or_default();
    format!("{}\n\n--- Recording ---\n{}", without_name(&diagnostics::summary(&app)), recorded.trim_end())
}

#[tauri::command]
pub fn open_debug_report(app: AppHandle) -> Result<(), String> {
    let file = report_file().filter(|file| file.exists()).ok_or("There is no report yet.")?;
    app.opener().open_path(install::path_for_others(&file), None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_report_does_not_carry_the_user_s_name() {
        let Ok(home) = std::env::var("USERPROFILE") else { return };
        assert_eq!(super::without_name(&format!(r"{home}\AppData\a.json is missing")), r"%USERPROFILE%\AppData\a.json is missing");
    }
}
