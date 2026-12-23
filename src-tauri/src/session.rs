//! The areas entered and the deaths, from the end of the game's log (Client.txt): read-only.
//! Only the area's own id, level and seed, and that someone died, leave this file: no name, no chat.

use serde::Serialize;

use crate::client_log::{self, Line};

/// Hours of play.
const END: u64 = 4 << 20;

#[derive(Debug, PartialEq, Serialize)]
pub struct Event {
    /// The computer's own time: "2026/12/13 20:50:08".
    at: String,
    /// "area" or "death".
    kind: &'static str,
    area: String,
    level: u32,
    seed: String,
}

/// `Generating level 79 area "MapMesa" with seed 123`, whatever the language, or `: Name has been slain.`
fn event(line: Line) -> Option<Event> {
    let at = line.at.to_owned();
    if let Some(entered) = line.message.strip_prefix("Generating level ") {
        let [level, area, seed] = entered.split('"').collect::<Vec<_>>()[..] else { return None };
        let level = level.strip_suffix(" area ")?.parse().ok()?;
        return Some(Event { at, kind: "area", area: area.into(), level, seed: seed.strip_prefix(" with seed ").unwrap_or_default().into() });
    }
    // Someone's name, and nothing else: ": Ana: Bob has been slain." is Ana's.
    let name = line.message.strip_prefix(": ")?.strip_suffix(" has been slain.")?;
    (!name.is_empty() && !name.contains([' ', ':'])).then(|| Event { at, kind: "death", area: String::new(), level: 0, seed: String::new() })
}

/// Oldest first. None when the log isn't found.
#[tauri::command(async)]
pub fn session_events() -> Result<Vec<Event>, String> {
    let Some(log) = client_log::find() else { return Ok(Vec::new()) };
    client_log::read(&log, 0, END, event).map_err(|error| format!("The game's log can't be read: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEAD: &str = "2026/12/22 18:00:05 123456 2caa1bbd";

    fn read(line: &str) -> Option<Event> {
        event(Line::read(line)?)
    }

    #[test]
    fn reads_the_areas_and_the_deaths() {
        let area = read(&format!("{HEAD} [DEBUG Client 4242] Generating level 79 area \"MapMesa\" with seed 2718281")).unwrap();
        assert_eq!(area, Event { at: "2026/12/22 18:00:05".into(), kind: "area", area: "MapMesa".into(), level: 79, seed: "2718281".into() });
        let death = read(&format!("{HEAD} [INFO Client 4242] : Someone has been slain.")).unwrap();
        assert_eq!((death.kind, death.area.as_str()), ("death", ""));
    }

    #[test]
    fn nothing_a_player_wrote_counts() {
        for message in [
            ": Someone: Bob has been slain.",
            "#Someone: Generating level 79 area \"MapMesa\" with seed 1",
            "@From Someone: Bob has been slain.",
            ": You have entered Mesa.",
            "Connecting to instance server at 1.2.3.4:6112",
        ] {
            assert_eq!(read(&format!("{HEAD} [INFO Client 4242] {message}")), None, "{message}");
        }
        assert_eq!(read("[INFO Client 4242] : Someone has been slain."), None);
        assert_eq!(read(""), None);
    }
}
