//! What the user set: settings.json, in the app's folder. One copy is in memory, and every change goes through here, one at a
//! time, so that none undoes another. The file is never lost without a word: see `load`.

mod keys;
mod model;

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread::sleep;
use std::time::Duration;

use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

use crate::{debug, log};

pub use keys::{Binding, Shortcuts};
pub use model::{DockSettings, MapProfile, Offset, Settings};

// ---- In memory

#[derive(Default)]
pub struct SettingsState {
    /// None until someone asks. A window can ask before the app is set up, and must not get the defaults: saved, they would
    /// take the place of the user's. The hooks take this at every key, so it is never held while something is slow.
    now: Mutex<Option<Settings>>,
    /// Held through a whole change, its file included.
    changing: Mutex<()>,
}

/// A thread that failed while holding it left nothing half done.
fn hold<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

impl SettingsState {
    fn get(&self, load: impl FnOnce() -> Settings) -> Settings {
        hold(&self.now).get_or_insert_with(load).clone()
    }

    /// All or nothing: without its file written, a change didn't happen. `tell` has them in the order they were made.
    fn change(
        &self,
        load: impl FnOnce() -> Settings,
        change: impl FnOnce(&mut Settings) -> Result<(), String>,
        write: impl FnOnce(&Settings) -> Result<(), String>,
        tell: impl FnOnce(&Settings),
    ) -> Result<Settings, String> {
        let _alone = hold(&self.changing);
        let mut changed = self.get(load);
        change(&mut changed)?;
        write(&changed)?;
        *hold(&self.now) = Some(changed.clone());
        tell(&changed);
        Ok(changed)
    }
}

pub fn current(app: &AppHandle) -> Settings {
    app.state::<SettingsState>().get(|| load(app))
}

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Settings {
    current(&app)
}

/// Only what a page changed: the rest may have changed since it read them. Returns all.
#[tauri::command]
pub fn save_settings(app: AppHandle, changes: Value) -> Result<Settings, String> {
    update(&app, |settings| apply(settings, changes))
}

pub fn update(app: &AppHandle, change: impl FnOnce(&mut Settings) -> Result<(), String>) -> Result<Settings, String> {
    update_with_write(app, change, |settings| persist(app, settings))
}

/// `write`: when more than the file goes with the change; it calls `persist`.
pub(crate) fn update_with_write(
    app: &AppHandle,
    change: impl FnOnce(&mut Settings) -> Result<(), String>,
    write: impl FnOnce(&Settings) -> Result<(), String>,
) -> Result<Settings, String> {
    /// Told once: a drag of a slider saves many times.
    static TOLD: AtomicBool = AtomicBool::new(false);

    let tell = |settings: &Settings| drop(app.emit("settings-changed", settings));
    let done = app.state::<SettingsState>().change(|| load(app), change, write, tell);
    match &done {
        Err(why) => log::line(format!("Settings NOT saved: {why}")),
        Ok(_) if !TOLD.swap(true, Ordering::Relaxed) => log::line("Settings saved."),
        Ok(_) if debug::on() => debug::line("[settings] saved"),
        Ok(_) => {}
    }
    done
}

pub(crate) fn persist(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    write(&file(app).ok_or("no config folder")?, settings)
}

// ---- Changes

/// As in JSON Merge Patch (RFC 7396), and as applyChanges in src/options/changes.ts: field by field, but lists whole; null takes
/// the field out, back to what it starts at.
fn merge(into: &mut Value, changes: Value) {
    match (into, changes) {
        (Value::Object(fields), Value::Object(changes)) => {
            for (name, change) in changes {
                if change.is_null() {
                    fields.remove(&name);
                } else {
                    merge(fields.entry(name).or_insert(Value::Null), change);
                }
            }
        }
        (into, changes @ Value::Object(_)) => {
            *into = Value::Object(Default::default());
            merge(into, changes);
        }
        (into, value) => *into = value,
    }
}

fn apply(settings: &mut Settings, changes: Value) -> Result<(), String> {
    if !changes.is_object() {
        return Err("no changed settings given".into());
    }
    let words = |error: serde_json::Error| error.to_string();
    let mut all = serde_json::to_value(&*settings).map_err(words)?;
    merge(&mut all, changes);
    let mut next: Settings = serde_json::from_value(all).map_err(words)?;
    // Forgotten, the same news would come again.
    if next.last_seen_version.is_empty() {
        next.last_seen_version.clone_from(&settings.last_seen_version);
    }
    *settings = next;
    Ok(())
}

// ---- The file

fn file(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("settings.json"))
}

fn write(path: &Path, settings: &Settings) -> Result<(), String> {
    write_file(path, &serde_json::to_string_pretty(settings).map_err(|error| error.to_string())?)
}

/// Tries while another program, an antivirus most of all, has the file.
fn insist<T>(times: u32, wait: u64, mut attempt: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    for _ in 1..times {
        match attempt() {
            Err(error) if error.kind() != ErrorKind::NotFound => sleep(Duration::from_millis(wait)),
            done => return done,
        }
    }
    attempt()
}

/// Whole or not at all: beside it first, then in its place.
pub(crate) fn write_file(path: &Path, json: &str) -> Result<(), String> {
    let beside = path.with_extension("json.tmp");
    let write = || {
        path.parent().map_or(Ok(()), fs::create_dir_all)?;
        fs::write(&beside, json)?;
        insist(11, 100, || fs::rename(&beside, path))
    };
    write().map_err(|error: std::io::Error| error.to_string())
}

/// `Err`: why not, for the log.
fn read(path: &Path) -> Result<Settings, String> {
    let text = insist(5, 150, || fs::read_to_string(path)).map_err(|error| match error.kind() {
        ErrorKind::NotFound => "missing".into(),
        _ => format!("can't be read ({error})"),
    })?;
    let mut settings: Settings = serde_json::from_str(&text).map_err(|error| format!("unreadable ({error})"))?;
    if settings.catch_up() && let Err(why) = write(path, &settings) {
        // They are good all the same: it is for the next start.
        log::line(format!("Settings: not written as this version has them yet ({why})."));
    }
    Ok(settings)
}

/// A file that can't be used is kept as settings.broken.json, and the user has what a save that was cut left, or else the copy
/// made at the last good start. The log tells which.
fn load(app: &AppHandle) -> Settings {
    // A window can come here before the app is set up.
    log::init(app);
    let Some(path) = file(app) else {
        log::line("Settings: no config folder, defaults used.");
        return Settings::default();
    };
    let first_start = !path.exists();
    let (settings, told) = recover(&path);
    for line in told {
        log::line(line);
    }
    settings.unwrap_or_else(|| {
        let version = app.package_info().version.to_string();
        // Nothing is new to who just installed it.
        Settings { last_seen_version: if first_start { version } else { String::new() }, ..Default::default() }
    })
}

/// With what the log is told.
fn recover(path: &Path) -> (Option<Settings>, Vec<String>) {
    let copy = path.with_file_name("settings.backup.json");
    let mut told = vec![];
    match read(path) {
        Ok(settings) => {
            let _ = fs::copy(path, copy);
            return (Some(settings), vec!["Settings loaded.".into()]);
        }
        Err(why) => told.push(format!("Settings: settings.json {why}.")),
    }
    if fs::copy(path, path.with_file_name("settings.broken.json")).is_ok() {
        told.push("Settings: settings.json kept as settings.broken.json.".into());
    }
    for (name, path) in [("settings.json.tmp", path.with_extension("json.tmp")), ("settings.backup.json", copy)] {
        if let Ok(settings) = read(&path) {
            told.push(format!("Settings restored from {name}."));
            return (Some(settings), told);
        }
    }
    told.push("Settings: defaults used.".into());
    (None, told)
}

#[cfg(test)]
mod tests {
    use std::thread;

    use serde_json::json;

    use super::*;

    /// An empty folder of the test's own, gone with it.
    struct Folder(PathBuf);
    impl Folder {
        fn new(name: &str) -> Self {
            let folder = std::env::temp_dir().join(format!("garimpo-settings-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&folder);
            fs::create_dir_all(&folder).unwrap();
            Self(folder)
        }
        fn file(&self) -> PathBuf {
            self.0.join("settings.json")
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn save(state: &SettingsState, path: &Path, changes: Value) -> Result<Settings, String> {
        state.change(Settings::default, |settings| apply(settings, changes), |settings| write(path, settings), |_| {})
    }

    #[test]
    fn changes_made_at_once_are_all_kept() {
        let folder = Folder::new("at-once");
        let (state, path) = (SettingsState::default(), folder.file());
        thread::scope(|scope| {
            for writer in 0..8 {
                let (state, path) = (&state, &path);
                scope.spawn(move || {
                    for turn in 0..5 {
                        save(state, path, json!({ "myGear": { format!("{writer}.{turn}"): "an item" } })).unwrap();
                    }
                });
            }
        });
        save(&state, &path, json!({ "overlay": { "scale": 1.5 } })).unwrap();
        save(&state, &path, json!({ "overlay": { "opacity": 0.5 } })).unwrap();
        for settings in [state.get(|| unreachable!()), read(&path).unwrap()] {
            assert_eq!((settings.my_gear.len(), settings.overlay.scale, settings.overlay.opacity), (40, 1.5, 0.5));
        }
    }

    #[test]
    fn lists_are_replaced_and_null_takes_out() {
        let mut settings = Settings { last_seen_version: "0.7.0".into(), ..Default::default() };
        apply(&mut settings, json!({ "myGear": { "Gloves": "a", "Boots": "b" }, "overlay": { "position": { "x": 1, "y": 2 } }, "defaultCurrencies": ["chaos", "vaal"], "notepad": ["mine"] })).unwrap();
        assert_eq!(settings.overlay.position.unwrap().y, 2);
        apply(&mut settings, json!({ "myGear": { "Gloves": null }, "overlay": { "position": null }, "defaultCurrencies": ["regal"], "notepad": [], "lastSeenVersion": "" })).unwrap();
        assert_eq!(settings.my_gear.keys().collect::<Vec<_>>(), ["Boots"]);
        assert!(settings.overlay.position.is_none() && settings.notepad.is_empty());
        assert_eq!((settings.default_currencies.as_slice(), settings.last_seen_version.as_str()), (["regal".to_string()].as_slice(), "0.7.0"));
    }

    #[test]
    fn a_change_that_is_wrong_changes_nothing() {
        let mut settings = Settings::default();
        let before = serde_json::to_value(&settings).unwrap();
        for wrong in [json!(["a list"]), json!({ "overlay": { "scale": "wide" } })] {
            assert!(apply(&mut settings, wrong).is_err());
        }
        apply(&mut settings, json!({})).unwrap();
        assert_eq!(serde_json::to_value(&settings).unwrap(), before);
    }

    #[test]
    fn a_change_that_cant_be_written_didnt_happen() {
        let folder = Folder::new("unwritten");
        let (state, path) = (SettingsState::default(), folder.file());
        save(&state, &path, json!({ "language": "pt" })).unwrap();
        // A folder where the new file would go first.
        fs::create_dir(path.with_extension("json.tmp")).unwrap();
        let done = state.change(Settings::default, |settings| apply(settings, json!({ "language": "en" })), |settings| write(&path, settings), |_| panic!("told"));
        assert!(done.is_err());
        assert_eq!((state.get(|| unreachable!()).language, read(&path).unwrap().language), ("pt".into(), "pt".into()));
    }

    #[test]
    fn they_can_be_read_during_a_change() {
        let state = SettingsState::default();
        let free = || assert!(state.now.try_lock().is_ok());
        state.change(Settings::default, |_| { free(); Ok(()) }, |_| { free(); Ok(()) }, |_| free()).unwrap();
    }

    #[test]
    fn an_older_file_is_written_anew_when_it_can() {
        let folder = Folder::new("older");
        let path = folder.file();
        let old = r#"{"theme":"obsidian","notepad":["Keep"]}"#;
        fs::write(&path, old).unwrap();
        fs::create_dir(path.with_extension("json.tmp")).unwrap();
        let settings = read(&path).unwrap();
        assert_eq!((settings.theme.as_str(), settings.notepad), ("garimpo", vec!["Keep".to_string()]));
        assert_eq!(fs::read_to_string(&path).unwrap(), old);
        fs::remove_dir(path.with_extension("json.tmp")).unwrap();
        read(&path).unwrap();
        assert!(fs::read_to_string(&path).unwrap().contains(r#""theme": "garimpo""#));
    }

    #[test]
    fn a_damaged_file_is_kept_and_the_last_good_one_used() {
        let folder = Folder::new("damaged");
        let path = folder.file();
        assert!(recover(&path).0.is_none());
        write(&path, &Settings { language: "pt".into(), ..Default::default() }).unwrap();
        assert_eq!(recover(&path).0.unwrap().language, "pt");
        for damaged in ["", "{\"language\": \"e"] {
            fs::write(&path, damaged).unwrap();
            let (settings, told) = recover(&path);
            assert_eq!(settings.unwrap().language, "pt");
            assert_eq!(told.last().unwrap(), "Settings restored from settings.backup.json.");
            assert_eq!(fs::read_to_string(folder.0.join("settings.broken.json")).unwrap(), damaged);
        }
        // A save that was cut just before the end is newer than that copy.
        write(&path.with_extension("json.tmp"), &Settings { language: "en".into(), ..Default::default() }).unwrap();
        assert_eq!(recover(&path).0.unwrap().language, "en");
    }
}
