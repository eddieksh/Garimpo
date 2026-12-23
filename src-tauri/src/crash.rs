//! An error nobody expected, in Rust or in a window: logged, then told in the main window, where the
//! user may report it. It is kept in a file until then, for it may have closed Garimpo, or come
//! during a fight, when no window should open.

use std::fs;
use std::panic;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::log;

/// An error that comes again and again is told once in this time.
const QUIET: Duration = Duration::from_secs(30);

struct Told {
    error: String,
    at: Instant,
}
static LAST: Mutex<Option<Told>> = Mutex::new(None);

/// Whether to tell this one, and remembers it if so.
fn is_news(last: &mut Option<Told>, error: &str, now: Instant) -> bool {
    let repeated = last.as_ref().is_some_and(|told| told.error == error && now.duration_since(told.at) < QUIET);
    if !repeated {
        *last = Some(Told { error: error.into(), at: now });
    }
    !repeated
}

fn waiting(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_log_dir().ok()?.join("crash.txt"))
}

fn tell(app: &AppHandle, error: &str, details: &str) {
    log::line(format!("[crash] {error}"));
    for line in details.lines() {
        log::line(format!("[crash]   {line}"));
    }
    if is_news(&mut LAST.lock().unwrap_or_else(PoisonError::into_inner), error, Instant::now()) {
        if let Some(file) = waiting(app) {
            let _ = fs::write(file, error);
        }
        let _ = app.emit_to(crate::tray::MAIN_LABEL, "app-crash", ());
    }
}

/// From now on, a panic of any thread is told.
pub fn install(app: &AppHandle) {
    let (app, before) = (app.clone(), panic::take_hook());
    panic::set_hook(Box::new(move |info| {
        let said = info.payload_as_str().unwrap_or("error without a message");
        let place = info.location().map_or(String::new(), |at| format!(" ({}:{})", at.file(), at.line()));
        tell(&app, &format!("{said}{place}"), &format!("thread: {}", std::thread::current().name().unwrap_or("unnamed")));
        before(info);
    }));
}

/// From the script of a window.
#[tauri::command]
pub fn report_crash(app: AppHandle, message: String, details: String) {
    let first = |text: &str, n: usize| text.chars().take(n).collect::<String>();
    tell(&app, &format!("[ui] {}", first(&message, 300)), &first(&details, 1500));
}

/// The error to tell, once.
#[tauri::command]
pub fn take_pending_crash(app: AppHandle) -> Option<String> {
    let file = waiting(&app)?;
    let error = fs::read_to_string(&file).ok()?;
    let _ = fs::remove_file(file);
    Some(error)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_same_error_again_and_again_is_told_once() {
        let (mut last, start) = (None, Instant::now());
        assert!(is_news(&mut last, "a", start));
        assert!(!is_news(&mut last, "a", start + QUIET / 2));
        assert!(is_news(&mut last, "b", start + QUIET / 2));
        assert!(is_news(&mut last, "b", start + QUIET * 2));
    }
}
