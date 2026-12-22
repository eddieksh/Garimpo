//! The user's trade-site login (POESESSID), for "Travel to Hideout" from the overlay's price
//! check, as the trade site's own button does. Opt-in: the user logs in on the
//! official site (trade_login_window.rs) or pastes it, in Options → Price check.
//!
//! - Stored encrypted with Windows (DPAPI, this Windows user only), in its own file, never in
//!   settings.json, never sent to the frontend (only "set or not"), never written to the logs
//!   or the diagnostic info.
//! - Sent only to the site it is a login of: pathofexile2.com, or www.pathofexile.com for one saved
//!   before the game's trade site moved.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::Foundation::{HLOCAL, LocalFree};
use windows::Win32::Security::Cryptography::{CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData};

use crate::trade::Site;

/// The login of each site, loaded once, kept in memory while the app runs.
static SESSIONS: Mutex<[Option<Option<String>>; 2]> = Mutex::new([None, None]);

fn path(app: &AppHandle, site: Site) -> Option<PathBuf> {
    let file = match site {
        Site::Old => "trade-login.bin",
        Site::Poe2 => "trade-login-poe2.bin",
    };
    app.path().app_config_dir().ok().map(|dir| dir.join(file))
}

fn protect(data: &[u8], encrypt: bool) -> Option<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // SAFETY: valid input blob; the output is allocated by Windows and freed below.
    unsafe {
        let ok = if encrypt {
            CryptProtectData(&input, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        } else {
            CryptUnprotectData(&input, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        };
        ok.ok()?;
        let bytes = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData as _)));
        Some(bytes)
    }
}

/// The POESESSID of a site, if the user gave one.
pub fn get(app: &AppHandle, site: Site) -> Option<String> {
    let mut sessions = SESSIONS.lock().unwrap_or_else(|e| e.into_inner());
    sessions[site as usize]
        .get_or_insert_with(|| {
            let bytes = std::fs::read(path(app, site)?).ok()?;
            String::from_utf8(protect(&bytes, false)?).ok()
        })
        .clone()
}

/// Writes `bytes` to a temporary file, then moves it over `file`: a write that fails leaves the
/// login saved before as it was.
fn replace_file(file: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = file.with_extension("bin.tmp");
    let written = std::fs::write(&tmp, bytes).and_then(|()| std::fs::rename(&tmp, file));
    if written.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    written.map_err(|e| e.to_string())
}

fn remove_file_if_present(file: &Path) -> Result<(), String> {
    match std::fs::remove_file(file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

pub(crate) fn store(app: &AppHandle, site: Site, value: Option<String>) -> Result<(), String> {
    let file = path(app, site).ok_or("no settings folder")?;
    match &value {
        Some(id) => {
            let encrypted = protect(id.as_bytes(), true).ok_or("Windows could not encrypt it")?;
            if let Some(dir) = file.parent() {
                std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
            }
            replace_file(&file, &encrypted)?;
        }
        None => {
            remove_file_if_present(&file)?;
        }
    }
    SESSIONS.lock().unwrap_or_else(|e| e.into_inner())[site as usize] = Some(value);
    Ok(())
}

/// The value alone, if it looks like a POESESSID.
pub(crate) fn clean_id(id: &str) -> Option<String> {
    let id = id.trim().trim_start_matches("POESESSID=");
    (id.len() >= 16 && id.chars().all(|c| c.is_ascii_hexdigit())).then(|| id.to_string())
}

/// Whether a login is saved (the value itself never leaves the backend). `hunter`: the one the deal
/// hunter needs, of pathofexile2.com.
#[tauri::command]
pub fn trade_login_status(app: AppHandle, hunter: Option<bool>) -> bool {
    get(&app, Site::Poe2).is_some() || (!hunter.unwrap_or(false) && get(&app, Site::Old).is_some())
}

/// Saves the POESESSID the user pasted, unless the site says it isn't a logged-in one.
#[tauri::command]
pub async fn trade_login_set(app: AppHandle, id: String) -> Result<(), String> {
    let id = clean_id(&id).ok_or("This doesn't look like a POESESSID (32 letters and digits).")?;
    if crate::trade::check_login(&id).await == Some(false) {
        return Err("pathofexile2.com doesn't take this POESESSID: log in there, then copy the one of that site.".into());
    }
    store(&app, Site::Poe2, Some(id))?;
    crate::debug::line("[trade] login saved (value not logged)");
    let _ = app.emit("trade-login-changed", ());
    Ok(())
}

#[tauri::command]
pub fn trade_login_clear(app: AppHandle) -> Result<(), String> {
    store(&app, Site::Poe2, None)?;
    store(&app, Site::Old, None)?;
    crate::debug::line("[trade] login removed");
    let _ = app.emit("trade-login-changed", ());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{clean_id, protect, remove_file_if_present, replace_file};

    #[test]
    fn takes_only_what_looks_like_a_session() {
        let id = "0123456789abcdef0123456789abcdef";
        assert_eq!(clean_id(&format!(" POESESSID={id} ")).as_deref(), Some(id));
        for bad in ["", "deleted", "0123", "0123456789abcdef; other=1"] {
            assert_eq!(clean_id(bad), None);
        }
    }

    #[test]
    fn encrypts_for_this_windows_user_only() {
        let secret = b"0123456789abcdef0123456789abcdef";
        let encrypted = protect(secret, true).expect("encrypt");
        assert!(!encrypted.windows(secret.len()).any(|w| w == secret));
        assert_eq!(protect(&encrypted, false).expect("decrypt"), secret);
    }

    /// The write fails (injected: a folder where its temporary file goes): the saved login is untouched.
    #[test]
    fn a_failed_write_leaves_the_saved_login_as_it_was() {
        let dir = std::env::temp_dir().join(format!("lazypoe2-trade-login-write-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("trade-login.bin");
        std::fs::write(&file, b"synthetic old").unwrap();
        let blocker = file.with_extension("bin.tmp");
        std::fs::create_dir_all(&blocker).unwrap();
        assert!(replace_file(&file, b"synthetic new").is_err());
        assert_eq!(std::fs::read(&file).unwrap(), b"synthetic old");

        std::fs::remove_dir_all(&blocker).unwrap();
        assert!(replace_file(&file, b"synthetic new").is_ok());
        assert_eq!(std::fs::read(&file).unwrap(), b"synthetic new");
        assert!(!blocker.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn remove_file_treats_not_found_as_ok_and_propagates_other_errors() {
        let dir = std::env::temp_dir().join(format!("lazypoe2-trade-session-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("trade-login.bin");

        // Missing file is already cleared.
        assert!(remove_file_if_present(&file).is_ok());

        // Existing file is removed.
        std::fs::write(&file, b"secret").unwrap();
        assert!(remove_file_if_present(&file).is_ok());
        assert!(!file.exists());

        // Removing a directory fails with a non-NotFound error and must be propagated.
        let blocker = dir.join("blocker");
        std::fs::create_dir_all(&blocker).unwrap();
        assert!(remove_file_if_present(&blocker).is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
