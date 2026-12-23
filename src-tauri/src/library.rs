//! The crafts and trades the user gave a name to. One file of their own, saved.json: the pages write
//! what is in each (src/trade/saved-work.ts), and here it is only put away. An entry this version makes
//! nothing of is counted, never thrown away: a newer one may have written it.

use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;
use std::{fs, thread};

use serde::Serialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};

use crate::log;

type Entry = Value;

/// Where what is shown was found.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Saved,
    /// The file was no good: this is how it was one change before.
    Backup,
    /// It was no good, and there is nothing else.
    Lost,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shelf {
    /// Of one kind, without their `data`: a list doesn't show it.
    pub entries: Vec<Entry>,
    pub unreadable: usize,
    pub source: Source,
}

struct Content {
    /// The whole file: what else a newer version put there is written back.
    root: Value,
    source: Source,
}

impl Content {
    fn entries(&mut self) -> &mut Vec<Entry> {
        if !self.root["entries"].is_array() {
            self.root = json!({ "version": 1, "entries": [] });
        }
        self.root["entries"].as_array_mut().expect("just made sure")
    }
}

enum Found {
    Good(Value),
    Damaged,
    Nothing,
}

/// Something is written there, and not only spaces.
fn text<'a>(entry: &'a Entry, key: &str) -> Option<&'a str> {
    entry.get(key)?.as_str().filter(|text| !text.trim().is_empty())
}
fn is_known(entry: &Entry) -> bool {
    text(entry, "id").is_some() && text(entry, "name").is_some() && matches!(text(entry, "kind"), Some("craft" | "trade"))
}
fn is(entry: &Entry, id: &str) -> bool {
    text(entry, "id") == Some(id)
}

const NO_NAME: &str = "This can't be saved: it has no name.";
const GONE: &str = "This saved entry is no longer there.";

/// The folder the files are in. Held while something is done there: two windows may both be saving.
struct Library<'a> {
    folder: PathBuf,
    _alone: MutexGuard<'a, ()>,
}

impl Library<'_> {
    fn at(folder: PathBuf) -> Self {
        static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
        Library { folder, _alone: ONE_AT_A_TIME.lock().unwrap_or_else(|broken| broken.into_inner()) }
    }
    fn of(app: &AppHandle) -> Result<Self, String> {
        app.path().app_config_dir().map(Self::at).map_err(|error| error.to_string())
    }

    fn file(&self) -> PathBuf {
        self.folder.join("saved.json")
    }
    fn copy(&self) -> PathBuf {
        self.folder.join("saved.backup.json")
    }

    /// An antivirus or a backup may have the file for a moment. An error is not an empty library:
    /// whoever takes it for one would write over everything.
    fn look(&self, file: &PathBuf) -> Result<Found, String> {
        let mut tries = 5;
        loop {
            match fs::read(file) {
                Ok(bytes) => {
                    let root = serde_json::from_slice::<Value>(&bytes).ok().filter(|root| root["entries"].is_array());
                    return Ok(root.map_or(Found::Damaged, Found::Good));
                }
                Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Found::Nothing),
                Err(error) if tries == 1 => return Err(format!("saved.json can't be read ({error})")),
                Err(_) => tries -= 1,
            }
            thread::sleep(Duration::from_millis(150));
        }
    }

    fn open(&self) -> Result<Content, String> {
        let without = match self.look(&self.file())? {
            Found::Good(root) => return Ok(Content { root, source: Source::Saved }),
            Found::Nothing => Source::Saved,
            Found::Damaged => {
                fs::copy(self.file(), self.folder.join("saved.broken.json")).map_err(|error| error.to_string())?;
                log::line("Saved crafts and trades: saved.json unreadable, kept as saved.broken.json.");
                Source::Lost
            }
        };
        Ok(match self.look(&self.copy())? {
            Found::Good(root) => Content { root, source: Source::Backup },
            _ => Content { root: Value::Null, source: without },
        })
    }

    fn change<T>(&self, change: impl FnOnce(&mut Vec<Entry>) -> Result<T, String>) -> Result<T, String> {
        let mut content = self.open()?;
        let result = change(content.entries())?;
        // Only what was just read well takes the place of the last copy.
        if content.source == Source::Saved && self.file().exists() {
            fs::copy(self.file(), self.copy()).map_err(|error| error.to_string())?;
        }
        crate::settings::write_file(&self.file(), &content.root.to_string())?;
        Ok(result)
    }

    fn shelf(&self, kind: &str) -> Result<Shelf, String> {
        let mut content = self.open()?;
        let (known, unknown): (Vec<_>, Vec<_>) = std::mem::take(content.entries()).into_iter().partition(is_known);
        let mut entries: Vec<_> = known.into_iter().filter(|entry| text(entry, "kind") == Some(kind)).collect();
        for entry in entries.iter_mut().filter_map(Value::as_object_mut) {
            entry.remove("data");
        }
        Ok(Shelf { entries, unreadable: unknown.len(), source: content.source })
    }

    fn all(&self) -> Result<Vec<Entry>, String> {
        Ok(importable(&self.open()?.root["entries"]))
    }

    fn get(&self, id: &str) -> Result<Entry, String> {
        self.all()?.into_iter().find(|entry| is(entry, id)).ok_or(GONE.into())
    }

    /// In the place of the one with its id, if there is one.
    fn put(&self, entry: Entry) -> Result<(), String> {
        let id = text(&entry, "id").filter(|_| is_known(&entry)).ok_or(NO_NAME)?.to_owned();
        self.change(|entries| {
            match entries.iter().position(|old| is(old, &id)) {
                Some(place) => entries[place] = entry,
                None => entries.push(entry),
            }
            Ok(())
        })
    }

    fn rename(&self, id: &str, name: &str) -> Result<(), String> {
        let name = Some(name.trim()).filter(|name| !name.is_empty()).ok_or(NO_NAME)?;
        self.change(|entries| {
            let entry = entries.iter_mut().find(|entry| is_known(entry) && is(entry, id)).ok_or(GONE)?;
            entry["name"] = name.into();
            Ok(())
        })
    }

    fn delete(&self, id: &str) -> Result<(), String> {
        self.change(|entries| {
            entries.retain(|entry| !is(entry, id));
            Ok(())
        })
    }

    /// Nothing here is replaced. One that is here already isn't added; one that differs, but has the id
    /// of another, gets the next free: "a-2". Tells how many were added.
    fn add(&self, others: Vec<Entry>) -> Result<usize, String> {
        self.change(|entries| {
            let before = entries.len();
            for mut other in importable(&Value::Array(others)) {
                let id = text(&other, "id").unwrap_or_default().to_owned();
                let mut copies = 1;
                while entries.iter().any(|entry| entry["id"] == other["id"] && *entry != other) {
                    copies += 1;
                    other["id"] = format!("{id}-{copies}").into();
                }
                if !entries.contains(&other) {
                    entries.push(other);
                }
            }
            Ok(entries.len() - before)
        })
    }
}

// ---- To another computer, and from it (transfer.rs)

/// `without`: the user's own account, taken out of the searches.
pub fn export(app: &AppHandle, without: Option<&str>) -> Result<Vec<Entry>, String> {
    let mut entries = Library::of(app)?.all()?;
    if let Some(own) = without.map(account_name).filter(|own| !own.is_empty()) {
        entries.iter_mut().for_each(|entry| take_out(entry, &own));
    }
    Ok(entries)
}

pub fn import(app: &AppHandle, entries: Vec<Entry>) -> Result<(), String> {
    if !entries.is_empty() {
        let added = Library::of(app)?.add(entries)?;
        log::line(format!("Saved crafts and trades: {added} imported."));
        tell_windows(app);
    }
    Ok(())
}

/// Those of a list that can be shown.
pub fn importable(list: &Value) -> Vec<Entry> {
    list.as_array().into_iter().flatten().filter(|entry| is_known(entry)).cloned().collect()
}

/// "Name#1234", written in any case: the same account as "name".
fn account_name(account: &str) -> String {
    account.split('#').next().unwrap_or_default().trim().to_lowercase()
}
/// The trade site has the seller under "account": a name, or a filter that has it as its "input".
fn take_out(value: &mut Value, own: &str) {
    if let Value::Array(list) = value {
        list.iter_mut().for_each(|value| take_out(value, own));
    }
    for (key, value) in value.as_object_mut().into_iter().flatten() {
        if matches!(key.as_str(), "account" | "input") && value.as_str().is_some_and(|name| account_name(name) == own) {
            *value = "".into();
        }
        take_out(value, own);
    }
}

// ---- For the pages

fn tell_windows(app: &AppHandle) {
    let _ = app.emit("saved-changed", ());
}
fn changing(app: &AppHandle, change: impl FnOnce(Library) -> Result<(), String>) -> Result<(), String> {
    let result = Library::of(app).and_then(change);
    match &result {
        Ok(()) => tell_windows(app),
        Err(error) => log::line(format!("Saved crafts and trades: change NOT saved: {error}")),
    }
    result
}

#[tauri::command(async)]
pub fn saved_list(app: AppHandle, kind: String) -> Result<Shelf, String> {
    Library::of(&app)?.shelf(&kind)
}
#[tauri::command(async)]
pub fn saved_get(app: AppHandle, id: String) -> Result<Entry, String> {
    Library::of(&app)?.get(&id)
}
#[tauri::command(async)]
pub fn saved_put(app: AppHandle, entry: Entry) -> Result<(), String> {
    changing(&app, |library| library.put(entry))
}
#[tauri::command(async)]
pub fn saved_rename(app: AppHandle, id: String, name: String) -> Result<(), String> {
    changing(&app, |library| library.rename(&id, &name))
}
#[tauri::command(async)]
pub fn saved_delete(app: AppHandle, id: String) -> Result<(), String> {
    changing(&app, |library| library.delete(&id))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Runs with an empty folder, which is gone afterwards unless the test fails.
    fn with_library(name: &str, test: impl FnOnce(&Library)) {
        let folder = std::env::temp_dir().join(format!("garimpo-library-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        test(&Library::at(folder.clone()));
        fs::remove_dir_all(folder).unwrap();
    }
    fn craft(id: &str, name: &str) -> Entry {
        json!({ "id": id, "kind": "craft", "name": name, "version": 1, "data": { "steps": [1, 2] } })
    }
    fn crafts(library: &Library) -> Vec<String> {
        library.shelf("craft").unwrap().entries.iter().map(|entry| text(entry, "name").unwrap().into()).collect()
    }

    #[test]
    fn an_entry_goes_in_and_comes_out_whole() {
        with_library("whole", |library| {
            assert!(crafts(library).is_empty());
            library.put(craft("a", "Gloves")).unwrap();
            assert_eq!(library.get("a").unwrap(), craft("a", "Gloves"));
            assert_eq!(library.shelf("craft").unwrap().entries[0]["data"], Value::Null, "too much for a list");
            assert!(library.shelf("trade").unwrap().entries.is_empty());
        });
    }

    #[test]
    fn two_may_have_one_name_and_not_one_id() {
        with_library("names", |library| {
            for entry in [craft("a", "Gloves"), craft("b", "Gloves"), craft("a", "Boots")] {
                library.put(entry).unwrap();
            }
            assert_eq!(crafts(library), ["Boots", "Gloves"]);
        });
    }

    #[test]
    fn renames_and_deletes() {
        with_library("rename", |library| {
            library.put(craft("a", "Gloves")).unwrap();
            library.rename("a", " Good gloves ").unwrap();
            assert_eq!(library.get("a").unwrap(), craft("a", "Good gloves"));
            assert_eq!(library.rename("a", "  ").unwrap_err(), NO_NAME);
            library.delete("a").unwrap();
            assert_eq!(library.get("a").unwrap_err(), GONE);
            assert_eq!(library.rename("a", "Gloves").unwrap_err(), GONE);
        });
    }

    #[test]
    fn nothing_without_a_name_or_of_another_kind_goes_in() {
        with_library("refused", |library| {
            for entry in [json!({ "id": "a", "kind": "craft" }), json!({ "id": "a", "kind": "song", "name": "A" }), json!(5)] {
                assert_eq!(library.put(entry).unwrap_err(), NO_NAME);
            }
            assert!(!library.file().exists());
        });
    }

    #[test]
    fn what_a_newer_version_wrote_is_kept() {
        with_library("newer", |library| {
            let song = json!({ "id": "s", "kind": "song", "name": "S" });
            fs::write(library.file(), json!({ "version": 9, "theme": "dark", "entries": [song, 7, craft("a", "Gloves")] }).to_string()).unwrap();
            let shelf = library.shelf("craft").unwrap();
            assert_eq!((shelf.entries.len(), shelf.unreadable, shelf.source), (1, 2, Source::Saved));
            library.delete("a").unwrap();
            let file: Value = serde_json::from_slice(&fs::read(library.file()).unwrap()).unwrap();
            assert_eq!(file, json!({ "version": 9, "theme": "dark", "entries": [song, 7] }));
        });
    }

    #[test]
    fn a_damaged_file_is_put_aside_and_its_copy_read() {
        with_library("damaged", |library| {
            library.put(craft("a", "One")).unwrap();
            library.put(craft("b", "Two")).unwrap();
            fs::write(library.file(), "{ half").unwrap();
            let shelf = library.shelf("craft").unwrap();
            assert_eq!((crafts(library), shelf.source), (vec!["One".into()], Source::Backup));
            assert_eq!(fs::read_to_string(library.folder.join("saved.broken.json")).unwrap(), "{ half");
            // Written from the copy, which the damaged file must not replace.
            library.put(craft("c", "Three")).unwrap();
            assert_eq!(crafts(library), ["One", "Three"]);
            assert!(fs::read_to_string(library.copy()).unwrap().contains("One"));
        });
    }

    #[test]
    fn a_damaged_file_with_no_copy_is_said_to_be_lost() {
        with_library("lost", |library| {
            fs::write(library.file(), "[]").unwrap();
            assert_eq!(library.shelf("craft").unwrap().source, Source::Lost);
            library.put(craft("a", "One")).unwrap();
            assert_eq!((crafts(library), library.shelf("craft").unwrap().source), (vec!["One".into()], Source::Saved));
        });
    }

    #[test]
    fn what_comes_from_a_file_replaces_nothing() {
        with_library("import", |library| {
            library.put(craft("a", "Mine")).unwrap();
            let file = || vec![craft("a", "Mine"), craft("a", "Theirs"), craft("a", "Another"), craft("b", "New"), json!(3)];
            assert_eq!(library.add(file()), Ok(3));
            assert_eq!(crafts(library), ["Mine", "Theirs", "Another", "New"]);
            assert_eq!(library.get("a-3").unwrap()["name"], "Another");
            assert_eq!(library.add(file()), Ok(0), "the same file once more");
        });
    }

    #[test]
    fn the_users_account_is_taken_out_and_no_other() {
        let mut entry = json!({ "name": "Me", "data": [{ "account": { "input": "ME#1234" } }, { "account": "me" }, { "account": "Someone" }, { "input": "me too" }] });
        take_out(&mut entry, &account_name("Me#1234"));
        assert_eq!(entry, json!({ "name": "Me", "data": [{ "account": { "input": "" } }, { "account": "" }, { "account": "Someone" }, { "input": "me too" }] }));
    }
}
