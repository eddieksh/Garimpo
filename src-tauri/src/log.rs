//! garimpo.log: what happened, one dated line each, for whoever has to find out why something went
//! wrong. Never what an item, a chat or a login says. Two files at most, of half a megabyte.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock, PoisonError};

use tauri::{AppHandle, Manager};
use windows::Win32::System::SystemInformation::GetLocalTime;

const FULL: u64 = 512 * 1024;
/// A line of the interface can't fill the log by itself.
const LONGEST: usize = 500;

static FILE: OnceLock<PathBuf> = OnceLock::new();
static WRITING: Mutex<()> = Mutex::new(());

pub fn init(app: &AppHandle) {
    if let Ok(folder) = app.path().app_log_dir() {
        let _ = fs::create_dir_all(&folder);
        let _ = FILE.set(folder.join("garimpo.log"));
    }
}

pub fn path() -> Option<&'static PathBuf> {
    FILE.get()
}

/// Adds the line. When it doesn't fit, the file becomes the old one and another starts.
fn add(file: &Path, line: &str, full: u64) -> io::Result<()> {
    let size = fs::metadata(file).map_or(0, |data| data.len());
    if size > 0 && size + line.len() as u64 + 1 > full {
        fs::rename(file, file.with_extension("old.log"))?;
    }
    writeln!(fs::OpenOptions::new().create(true).append(true).open(file)?, "{line}")
}

fn now() -> String {
    // SAFETY: takes nothing, returns the time by value.
    let time = unsafe { GetLocalTime() };
    let [year, month, day, hour, minute, second] = [time.wYear, time.wMonth, time.wDay, time.wHour, time.wMinute, time.wSecond];
    format!("{year}-{month:02}-{day:02} {hour:02}:{minute:02}:{second:02}")
}

pub fn line(text: impl AsRef<str>) {
    let line = format!("{} {}", now(), text.as_ref());
    if cfg!(debug_assertions) {
        eprintln!("{line}");
    }
    if let Some(file) = FILE.get() {
        let _one_at_a_time = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
        let _ = add(file, &line, FULL);
    }
}

/// The end of the log, for a report.
pub fn tail(lines: usize) -> String {
    let text = FILE.get().and_then(|file| fs::read_to_string(file).ok()).unwrap_or_default();
    let skipped = text.lines().count().saturating_sub(lines);
    text.lines().skip(skipped).collect::<Vec<_>>().join("\n")
}

#[tauri::command]
pub fn log_message(message: String) {
    let end = message.char_indices().nth(LONGEST).map_or(message.len(), |(at, _)| at);
    line(format!("[ui] {}", &message[..end]));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_last_two_files_and_no_more() {
        let folder = std::env::temp_dir().join(format!("garimpo-log-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        let (file, old) = (folder.join("garimpo.log"), folder.join("garimpo.old.log"));
        let read = |path: &Path| fs::read_to_string(path).unwrap();
        for n in 1..=4 {
            add(&file, &format!("line {n}"), 15).unwrap(); // two lines of 7 bytes
        }
        assert_eq!((read(&old), read(&file)), ("line 1\nline 2\n".into(), "line 3\nline 4\n".into()));
        add(&file, "line 5", 15).unwrap();
        assert_eq!((read(&old), read(&file)), ("line 3\nline 4\n".into(), "line 5\n".into()));
        // Longer than a whole file: written anyway, alone.
        add(&file, &"x".repeat(40), 15).unwrap();
        assert_eq!(read(&file).len(), 41);
    }
}
