//! Options → Backup: the settings to a file, and back. Either all of them, or the builds' profiles alone,
//! which are for others to use: nothing of the user can be in those, by the very shape of the file. In the
//! other kind, the account and its login are there only when the user asked. No log tells what a file has.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

use crate::settings::{self, MapProfile, Settings};
use crate::trade::Site;
use crate::{library, log, trade_session};

/// "LazyPoe2": in the files of before 0.7.
const NAMES: [&str; 2] = ["Garimpo", "LazyPoe2"];
const SITES: [Site; 2] = [Site::Old, Site::Poe2];

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Backup {
    app: String,
    #[serde(default)]
    version: String,
    #[serde(flatten)]
    content: Content,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Content {
    All(Box<Everything>),
    Profiles {
        #[serde(default)]
        profiles: Vec<MapProfile>,
    },
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Everything {
    settings: Value,
    /// The named crafts and trades (library.rs).
    #[serde(skip_serializing_if = "Value::is_null")]
    saved: Value,
    /// The login of www.pathofexile.com, then that of pathofexile2.com.
    #[serde(skip_serializing_if = "Option::is_none")]
    poesessid: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    poesessid2: Option<String>,
}

/// What is in a file, for the user to say yes or no.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    kind: &'static str,
    version: String,
    profiles: Vec<String>,
    login: bool,
    account: bool,
    /// How many crafts and trades.
    saved: usize,
}

impl Everything {
    fn of(settings: &Settings, personal: bool) -> Result<Self, String> {
        let mut settings = serde_json::to_value(settings).map_err(|error| error.to_string())?;
        let fields = settings.as_object_mut().ok_or("the settings aren't an object")?;
        // The notes stay on the computer they were written on, whatever the user asked; the rest is of no
        // use on another one.
        for field in ["notepad", "noteDetails", "lastUpdateCheck", "lastSeenVersion"] {
            fields.remove(field);
        }
        if !personal && let Some(account) = settings.pointer_mut("/trade/account") {
            *account = "".into();
        }
        Ok(Everything { settings, ..Default::default() })
    }

    /// `here`: this computer's, which keeps what isn't in the file.
    fn over(&self, here: &Settings) -> Result<Settings, String> {
        if self.settings.is_null() {
            return Err("This file holds no settings.".into());
        }
        let mut next: Settings = serde_json::from_value(self.settings.clone()).map_err(|_| "This file's settings can't be read.")?;
        next.migrate_keys();
        if next.trade.account.is_empty() {
            next.trade.account.clone_from(&here.trade.account);
        }
        Ok(Settings {
            notepad: here.notepad.clone(),
            note_details: here.note_details.clone(),
            last_update_check: here.last_update_check,
            last_seen_version: here.last_seen_version.clone(),
            ..next
        })
    }

    /// Those that look like one.
    fn logins(&self) -> Vec<(Site, &str)> {
        let is_login = |id: &&str| id.len() >= 16 && id.bytes().all(|byte| byte.is_ascii_hexdigit());
        SITES.into_iter().zip([&self.poesessid, &self.poesessid2]).filter_map(|(site, id)| Some((site, id.as_deref().filter(is_login)?))).collect()
    }
}

impl Backup {
    fn read(text: &str) -> Result<Self, String> {
        serde_json::from_str::<Backup>(text).ok().filter(|backup| NAMES.contains(&backup.app.as_str())).ok_or("This isn't a Garimpo settings file.".into())
    }

    fn over(&self, here: &Settings) -> Result<Settings, String> {
        match &self.content {
            Content::All(all) => all.over(here),
            Content::Profiles { profiles } => {
                let mut next = here.clone();
                for profile in profiles {
                    let name = free_name(&profile.name, &next.map_check.profiles);
                    next.map_check.profiles.push(MapProfile { name, ..profile.clone() });
                }
                Ok(next)
            }
        }
    }

    fn summary(&self) -> Result<Summary, String> {
        let names = |profiles: &[MapProfile]| profiles.iter().map(|profile| profile.name.clone()).collect();
        let version = self.version.clone();
        Ok(match &self.content {
            Content::Profiles { profiles } => Summary { kind: "profiles", version, profiles: names(profiles), login: false, account: false, saved: 0 },
            Content::All(all) => {
                let settings = all.over(&Settings::default())?;
                Summary {
                    kind: "all",
                    version,
                    profiles: names(&settings.map_check.profiles),
                    login: !all.logins().is_empty(),
                    account: !settings.trade.account.is_empty(),
                    saved: library::importable(&all.saved).len(),
                }
            }
        })
    }
}

/// "Ranger", or "Ranger (2)" when there is one.
fn free_name(name: &str, among: &[MapProfile]) -> String {
    let numbered = (2..).map(|n| format!("{name} ({n})"));
    std::iter::once(name.to_owned()).chain(numbered).find(|name| among.iter().all(|other| other.name != *name)).expect("they never end")
}

fn make(app: &AppHandle, profiles_only: bool, personal: bool) -> Result<Backup, String> {
    let settings = settings::current(app);
    let content = if profiles_only {
        Content::Profiles { profiles: settings.map_check.profiles }
    } else {
        let login = |site| personal.then(|| trade_session::get(app, site)).flatten();
        let without = (!personal).then_some(settings.trade.account.as_str());
        Content::All(Box::new(Everything {
            saved: library::export(app, without)?.into(),
            poesessid: login(Site::Old),
            poesessid2: login(Site::Poe2),
            ..Everything::of(&settings, personal)?
        }))
    };
    Ok(Backup { app: NAMES[0].into(), version: app.package_info().version.to_string(), content })
}

// ---- For the page (src/options/BackupSettings.vue)

fn dialog(app: &AppHandle, window: &WebviewWindow) -> FileDialogBuilder<tauri::Wry> {
    app.dialog().file().set_parent(window).add_filter("Garimpo settings", &["json"])
}

/// False: the user chose no place for it.
#[tauri::command]
pub async fn export_settings(app: AppHandle, window: WebviewWindow, profiles_only: bool, personal: bool) -> Result<bool, String> {
    let backup = make(&app, profiles_only, personal)?;
    let name = if profiles_only { "Garimpo-profiles.json" } else { "Garimpo-settings.json" };
    let Some(path) = dialog(&app, &window).set_file_name(name).blocking_save_file().and_then(|file| file.into_path().ok()) else { return Ok(false) };
    let text = serde_json::to_string_pretty(&backup).map_err(|error| error.to_string())?;
    std::fs::write(path, text).map_err(|error| error.to_string())?;
    log::line(format!("Settings exported (profiles only: {profiles_only}, personal data: {})", personal && !profiles_only));
    Ok(true)
}

/// Read, and waiting for the user's yes.
static PICKED: Mutex<Option<Backup>> = Mutex::new(None);

/// None: the user chose no file.
#[tauri::command]
pub async fn import_pick(app: AppHandle, window: WebviewWindow) -> Result<Option<Summary>, String> {
    let Some(path) = dialog(&app, &window).blocking_pick_file().and_then(|file| file.into_path().ok()) else { return Ok(None) };
    let text = std::fs::read_to_string(path).map_err(|_| "This file can't be read.")?;
    let backup = Backup::read(&text)?;
    let summary = backup.summary()?;
    *PICKED.lock().unwrap_or_else(|broken| broken.into_inner()) = Some(backup);
    Ok(Some(summary))
}

#[tauri::command]
pub fn import_apply(app: AppHandle, apply: bool) -> Result<(), String> {
    let picked = PICKED.lock().unwrap_or_else(|broken| broken.into_inner()).take();
    let backup = picked.ok_or("No file to import.")?;
    if !apply {
        return Ok(());
    }
    let mut logins = Vec::new();
    if let Content::All(all) = &backup.content {
        // Before the rest: these are only added, so nothing is half done if what follows fails.
        library::import(&app, library::importable(&all.saved))?;
        logins = all.logins().into_iter().map(|(site, id)| (site, Some(id.to_owned()))).collect();
    }
    let before = logins.iter().map(|(site, _)| (*site, trade_session::get(&app, *site))).collect();
    settings::update_with_write(
        &app,
        |settings| {
            *settings = backup.over(settings)?;
            Ok(())
        },
        |settings| all_or_nothing(before, logins, |site, login| trade_session::store(&app, site, login), || settings::persist(&app, settings)),
    )?;
    log::line("Settings imported.");
    Ok(())
}

type Logins = Vec<(Site, Option<String>)>;

/// The logins, then the settings. Should one fail, the logins are again those of before.
fn all_or_nothing(before: Logins, after: Logins, store: impl Fn(Site, Option<String>) -> Result<(), String>, write: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
    let keep = |logins: Logins| logins.into_iter().try_for_each(|(site, login)| store(site, login));
    let Err(error) = keep(after).and_then(|()| write()) else { return Ok(()) };
    keep(before).map_err(|_| "Import failed and the previous login could not be restored. Check your saved login in Options.")?;
    Err(error)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::cell::RefCell;

    const LOGIN: &str = "0123456789abcdef0123456789abcdef";

    fn read(file: Value) -> Backup {
        Backup::read(&file.to_string()).unwrap()
    }
    /// A file with all of these settings, and what `more` adds.
    fn everything(settings: &Settings, more: Value) -> Backup {
        let mut file = json!({ "app": "Garimpo", "version": "0.7.0", "kind": "all", "settings": settings });
        file.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        read(file)
    }
    fn with_profiles(names: &[&str]) -> Settings {
        let mut settings = Settings::default();
        settings.map_check.profiles = names.iter().map(|name| MapProfile { name: (*name).into(), ..Default::default() }).collect();
        settings
    }
    fn names(settings: &Settings) -> Vec<&str> {
        settings.map_check.profiles.iter().map(|profile| profile.name.as_str()).collect()
    }

    #[test]
    fn only_our_own_files_are_read() {
        for text in ["", "no", "{}", r#"{"app":"Other","kind":"all"}"#, r#"{"app":"Garimpo","kind":"songs"}"#, r#"{"app":"Garimpo"}"#] {
            assert!(Backup::read(text).is_err(), "{text}");
        }
        for name in NAMES {
            read(json!({ "app": name, "kind": "profiles", "profiles": [] }));
        }
        assert!(read(json!({ "app": "Garimpo", "kind": "all" })).summary().is_err(), "no settings in it");
    }

    #[test]
    fn profiles_are_added_to_those_here() {
        let backup = read(json!({ "app": "Garimpo", "kind": "profiles", "profiles": [{ "name": "Ranger" }, { "name": "Ranger" }, { "name": "Witch" }] }));
        assert_eq!(names(&backup.over(&with_profiles(&["Ranger"])).unwrap()), ["Ranger", "Ranger (2)", "Ranger (3)", "Witch"]);
    }

    #[test]
    fn nothing_personal_can_come_with_profiles() {
        let file = json!({
            "app": "LazyPoe2", "version": "0.3.23", "kind": "profiles", "profiles": [{ "name": "Monk" }],
            "settings": { "trade": { "account": "Other#9999" } }, "poesessid": LOGIN, "saved": [{ "id": "a", "kind": "craft", "name": "A" }],
        });
        let backup = read(file);
        let summary = backup.summary().unwrap();
        assert_eq!((summary.kind, summary.version.as_str(), summary.profiles.as_slice()), ("profiles", "0.3.23", &["Monk".to_string()][..]));
        assert!(!summary.login && !summary.account && summary.saved == 0);
        let written = serde_json::to_string(&backup).unwrap();
        assert!(!written.contains(LOGIN) && !written.contains("Other"));
    }

    #[test]
    fn a_file_that_is_written_is_read_back() {
        let settings = with_profiles(&["Monk"]);
        let content = Content::All(Box::new(Everything { poesessid2: Some(LOGIN.into()), ..Everything::of(&settings, true).unwrap() }));
        let written = serde_json::to_value(Backup { app: "Garimpo".into(), version: "1".into(), content }).unwrap();
        assert_eq!((&written["kind"], &written["poesessid2"], written.get("poesessid")), (&json!("all"), &json!(LOGIN), None));
        let backup = read(written);
        assert_eq!(names(&backup.over(&Settings::default()).unwrap()), ["Monk"]);
        let Content::All(all) = &backup.content else { panic!("all of them") };
        assert!(matches!(all.logins()[..], [(Site::Poe2, LOGIN)]));
    }

    #[test]
    fn what_is_of_this_computer_or_of_the_user_isnt_written() {
        let mut settings = Settings { notepad: vec!["my text".into()], last_seen_version: "0.6".into(), ..Default::default() };
        settings.note_details = vec![crate::note_overlay::NoteDetails { title: "my title".into(), ..Default::default() }];
        settings.trade.account = "Me#1234".into();
        let written = |personal| Everything::of(&settings, personal).unwrap().settings.to_string();
        for text in ["my text", "my title", "lastSeenVersion"] {
            assert!(!written(true).contains(text), "{text}");
        }
        assert!(written(true).contains("Me#1234") && !written(false).contains("Me#1234"));
    }

    #[test]
    fn what_isnt_in_the_file_stays_as_it_is_here() {
        let mut here = Settings { notepad: vec!["mine".into()], note_details: vec![Default::default()], last_seen_version: "0.6".into(), ..Default::default() };
        here.trade.account = "Me#1234".into();
        let theirs = Settings { notepad: vec!["theirs".into()], language: "en".into(), ..Default::default() };
        let next = everything(&theirs, json!({})).over(&here).unwrap();
        assert_eq!((next.language.as_str(), &next.notepad, &next.note_details), ("en", &here.notepad, &here.note_details));
        assert_eq!((next.trade.account.as_str(), next.last_seen_version.as_str()), ("Me#1234", "0.6"));
    }

    #[test]
    fn the_user_is_told_what_is_in_it() {
        let mut settings = with_profiles(&["Monk"]);
        settings.trade.account = "Me#1234".into();
        let saved = json!([{ "id": "a", "kind": "craft", "name": "Gloves" }, 5]);
        let summary = everything(&settings, json!({ "saved": saved, "poesessid": LOGIN })).summary().unwrap();
        assert!(summary.login && summary.account);
        assert_eq!((summary.saved, summary.profiles), (1, vec!["Monk".to_string()]));
        // Neither a login nor a list.
        let summary = everything(&Settings::default(), json!({ "saved": "?", "poesessid": "not a login at all" })).summary().unwrap();
        assert!(!summary.login && !summary.account && summary.saved == 0);
    }

    #[test]
    fn a_failure_leaves_the_logins_of_before() {
        let logins = |id: &str| vec![(Site::Old, Some(format!("{id} 1"))), (Site::Poe2, Some(format!("{id} 2")))];
        // Which one fails, and what is stored in the end.
        for (failing, error, kept) in [
            ("nothing", None, "new 1, new 2, written"),
            ("new 2", Some("failed"), "new 1, old 1, old 2"),
            ("written", Some("failed"), "new 1, new 2, old 1, old 2"),
        ] {
            let done = RefCell::new(Vec::new());
            let does = |what: String| if what == failing { Err("failed".to_string()) } else { done.borrow_mut().push(what); Ok(()) };
            let result = all_or_nothing(logins("old"), logins("new"), |_, login| does(login.unwrap()), || does("written".into()));
            assert_eq!((result.err().as_deref(), done.borrow().join(", ").as_str()), (error, kept));
        }
        let worst = all_or_nothing(logins("old"), logins("new"), |_, _| Err("failed".into()), || Ok(()));
        assert!(worst.unwrap_err().contains("could not be restored"));
    }
}
