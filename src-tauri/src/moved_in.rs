//! Up to 0.6 Garimpo kept its files under another identifier. The first start under its own one
//! brings them along: settings, saved searches and crafts, the trade site's login (still encrypted
//! for this Windows user) and what the windows remember. Copied, never moved: if anything goes
//! wrong, the old folder still has it all.

use std::path::Path;
use std::{env, fs, io};

const NOW: &str = "io.github.eddieksh.garimpo";
const BEFORE: &str = "com.lazypoe2.cacador";
const FILES: [&str; 5] = ["settings.json", "settings.backup.json", "saved.json", "trade-login.bin", "trade-login-poe2.bin"];
/// Where WebView2 keeps the localStorage of the windows.
const WINDOWS_MEMORY: &str = r"EBWebView\Default\Local Storage\leveldb";

/// To call before any window exists: they read their files as soon as they open. What was done, for the log.
pub fn run() -> Option<String> {
    let folder = |variable: &str| env::var_os(variable).map(std::path::PathBuf::from);
    let (roaming, local) = (folder("APPDATA")?, folder("LOCALAPPDATA")?);
    bring(&roaming, &local)
}

fn bring(roaming: &Path, local: &Path) -> Option<String> {
    let (old, new) = (roaming.join(BEFORE), roaming.join(NOW));
    // Settings are written at the first start: once there, this was done, or there was nothing to bring.
    if !old.join("settings.json").exists() || new.join("settings.json").exists() {
        return None;
    }
    let memory = |identifier: &str| WINDOWS_MEMORY.split('\\').fold(local.join(identifier), |path, part| path.join(part));
    let mut failed = Vec::new();
    if let Err(e) = copy_folder(&memory(BEFORE), &memory(NOW)) {
        failed.push(format!("windows' memory: {e}"));
    }
    // The settings last: they say that the rest is there.
    for name in FILES.iter().rev() {
        if let Err(e) = copy_file(&old.join(name), &new.join(name)) {
            failed.push(format!("{name}: {e}"));
        }
    }
    Some(match failed.is_empty() {
        true => "Files of the previous version brought over.".into(),
        false => format!("Files of the previous version brought over, except: {}.", failed.join("; ")),
    })
}

/// Nothing to copy is no error. Never over a file already there.
fn copy_file(from: &Path, to: &Path) -> io::Result<()> {
    if !from.exists() || to.exists() {
        return Ok(());
    }
    if let Some(folder) = to.parent() {
        fs::create_dir_all(folder)?;
    }
    fs::copy(from, to).map(|_| ())
}

fn copy_folder(from: &Path, to: &Path) -> io::Result<()> {
    if !from.is_dir() || to.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        // LOCK belongs to whoever has the folder open.
        if entry.file_type()?.is_file() && entry.file_name() != "LOCK" {
            copy_file(&entry.path(), &to.join(entry.file_name()))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(name: &str) -> (std::path::PathBuf, std::path::PathBuf) {
        let root = env::temp_dir().join(format!("garimpo-moved-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        (root.join("Roaming"), root.join("Local"))
    }
    fn write(path: std::path::PathBuf, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    #[test]
    fn everything_comes_along_and_the_old_folder_stays() {
        let (roaming, local) = place("all");
        write(roaming.join(BEFORE).join("settings.json"), "old settings");
        write(roaming.join(BEFORE).join("trade-login.bin"), "login");
        write(local.join(BEFORE).join(WINDOWS_MEMORY).join("000003.log"), "memory");
        write(local.join(BEFORE).join(WINDOWS_MEMORY).join("LOCK"), "");
        assert_eq!(bring(&roaming, &local).as_deref(), Some("Files of the previous version brought over."));
        assert_eq!(fs::read_to_string(roaming.join(NOW).join("settings.json")).unwrap(), "old settings");
        assert_eq!(fs::read_to_string(roaming.join(NOW).join("trade-login.bin")).unwrap(), "login");
        assert_eq!(fs::read_to_string(local.join(NOW).join(WINDOWS_MEMORY).join("000003.log")).unwrap(), "memory");
        assert!(!local.join(NOW).join(WINDOWS_MEMORY).join("LOCK").exists());
        assert!(roaming.join(BEFORE).join("settings.json").exists());
    }

    #[test]
    fn only_once_and_only_when_there_is_something() {
        let (roaming, local) = place("once");
        assert_eq!(bring(&roaming, &local), None);
        write(roaming.join(BEFORE).join("settings.json"), "old");
        write(roaming.join(NOW).join("settings.json"), "new");
        assert_eq!(bring(&roaming, &local), None);
        assert_eq!(fs::read_to_string(roaming.join(NOW).join("settings.json")).unwrap(), "new");
    }
}
