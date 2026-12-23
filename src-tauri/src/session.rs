//! The areas entered and the deaths, from the end of the game's log (Client.txt): read-only.
//! Only the area's own id, level and seed, and that someone died, leave this file: no name, no chat.

use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use serde::Serialize;

/// How much of the end of the log is read: hours of play.
const TAIL: u64 = 4 * 1024 * 1024;

#[derive(Debug, PartialEq, Serialize)]
pub struct Event {
    /// "2026/12/13 20:50:08", the log's local time.
    at: String,
    /// "area" or "death".
    kind: &'static str,
    area: String,
    level: u32,
    seed: String,
}

/// "<date> <time> <ms> <id> [DEBUG Client <pid>] Generating level 79 area "MapMesa" with seed 123",
/// the same in every language of the game, and "… [INFO Client <pid>] : <name> has been slain."
/// Chat has its sender before the colon, or a sign ("#", "@"…): nobody can write such lines.
fn event(line: &str) -> Option<Event> {
    let (head, rest) = line.split_once(" Client ")?;
    let (pid, message) = rest.split_once("] ")?;
    let (stamp, level) = head.rsplit_once(" [")?;
    let mut words = stamp.split(' ');
    let at = format!("{} {}", words.next()?, words.next()?);
    if words.count() != 2 || !matches!(level, "DEBUG" | "INFO") || pid.is_empty() || !pid.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if let Some(rest) = message.strip_prefix("Generating level ") {
        let (level, rest) = rest.split_once(" area \"")?;
        let (area, rest) = rest.split_once('"')?;
        let seed = rest.strip_prefix(" with seed ").unwrap_or_default().trim_end();
        return Some(Event { at, kind: "area", area: area.into(), level: level.parse().ok()?, seed: seed.into() });
    }
    // A name has no space or colon: "Ana: Bob has been slain." is something Ana wrote.
    let name = message.strip_prefix(": ")?.trim_end().strip_suffix(" has been slain.")?;
    (!name.is_empty() && !name.contains([' ', ':'])).then(|| Event { at, kind: "death", area: String::new(), level: 0, seed: String::new() })
}

fn events(path: &Path) -> std::io::Result<Vec<Event>> {
    let mut file = std::fs::File::open(path)?;
    let start = file.metadata()?.len().saturating_sub(TAIL);
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    file.take(TAIL).read_to_end(&mut bytes)?;
    Ok(String::from_utf8_lossy(&bytes).lines().filter_map(event).collect())
}

/// Oldest first; empty when the game's log isn't found.
#[tauri::command]
pub async fn session_events() -> Result<Vec<Event>, String> {
    tauri::async_runtime::spawn_blocking(|| match crate::played::client_log() {
        Some(path) => events(&path).map_err(|e| format!("The game's log can't be read: {e}")),
        None => Ok(Vec::new()),
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEAD: &str = "2026/12/22 18:00:05 123456 2caa1bbd";

    #[test]
    fn reads_the_areas_and_the_deaths() {
        let area = event(&format!("{HEAD} [DEBUG Client 4242] Generating level 79 area \"MapMesa\" with seed 2718281")).unwrap();
        assert_eq!(area, Event { at: "2026/12/22 18:00:05".into(), kind: "area", area: "MapMesa".into(), level: 79, seed: "2718281".into() });
        let death = event(&format!("{HEAD} [INFO Client 4242] : Someone has been slain.")).unwrap();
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
            assert_eq!(event(&format!("{HEAD} [INFO Client 4242] {message}")), None, "{message}");
        }
        assert_eq!(event("[INFO Client 4242] : Someone has been slain."), None);
        assert_eq!(event(""), None);
    }
}
