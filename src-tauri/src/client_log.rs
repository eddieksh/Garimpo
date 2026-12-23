//! The game's own log, Client.txt: only ever read, and only its end, for it can be over 100 MB. Who asks
//! keeps the few lines it knows (played.rs, session.rs); the rest, chat included, goes nowhere.

use std::fs::{self, File};
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use windows::Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_SZ, RegGetValueW};
use windows::core::HSTRING;

/// Of the game that wrote last, if it is installed more than once.
pub fn find() -> Option<PathBuf> {
    let logs = game_folders().into_iter().map(|folder| folder.join(r"logs\Client.txt"));
    logs.filter_map(|log| Some((fs::metadata(&log).ok()?.modified().ok()?, log))).max().map(|(_, log)| log)
}

fn game_folders() -> Vec<PathBuf> {
    let mut folders = Vec::new();
    // From its own site…
    folders.extend(user_registry(r"Software\GrindingGearGames\Path of Exile 2", "InstallLocation").map(PathBuf::from));
    folders.extend(std::env::var_os("ProgramFiles(x86)").map(|programs| Path::new(&programs).join(r"Grinding Gear Games\Path of Exile 2")));
    // … and from Steam, on whichever disk.
    if let Some(steam) = user_registry(r"Software\Valve\Steam", "SteamPath").map(PathBuf::from) {
        let list = fs::read_to_string(steam.join(r"steamapps\libraryfolders.vdf")).unwrap_or_default();
        let libraries = steam_libraries(&list);
        folders.extend(std::iter::once(steam).chain(libraries).map(|library| library.join(r"steamapps\common\Path of Exile 2")));
    }
    folders
}

/// Steam writes each on a line of its own: `"path"  "E:\\Games"`.
fn steam_libraries(list: &str) -> Vec<PathBuf> {
    let paths = list.lines().filter_map(|line| match line.split('"').collect::<Vec<_>>()[..] {
        [_, "path", _, path, _] => Some(path.replace(r"\\", r"\").into()),
        _ => None,
    });
    paths.collect()
}

fn user_registry(key: &str, name: &str) -> Option<String> {
    let mut text = [0u16; 1024];
    let mut bytes = size_of_val(&text) as u32;
    // SAFETY: Windows writes at most `bytes` there, and then how many it wrote.
    let read = unsafe { RegGetValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &HSTRING::from(name), RRF_RT_REG_SZ, None, Some(text.as_mut_ptr().cast()), Some(&mut bytes)) };
    read.is_ok().then(|| String::from_utf16_lossy(&text[..bytes as usize / 2]).trim_end_matches('\0').into())
}

/// What `keep` makes of the lines written after `from` bytes, within the last `most` bytes. Oldest first.
pub fn read<T>(log: &Path, from: u64, most: u64, keep: impl Fn(Line) -> Option<T>) -> io::Result<Vec<T>> {
    let mut file = File::open(log)?;
    let start = from.max(file.metadata()?.len().saturating_sub(most));
    file.seek(SeekFrom::Start(start))?;
    let mut end = Vec::new();
    file.take(most).read_to_end(&mut end)?;
    Ok(String::from_utf8_lossy(&end).lines().filter_map(Line::read).filter_map(keep).collect())
}

/// "2026/12/13 20:50:08 166149328 3ef23181 [INFO Client 13532] …"
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Line<'a> {
    /// The computer's own time: "2026/12/13 20:50:08".
    pub at: &'a str,
    /// What the game says by itself starts with ": ". Chat has who wrote it before the colon, or a sign:
    /// no player can write such a line.
    pub message: &'a str,
}

impl<'a> Line<'a> {
    pub fn read(line: &'a str) -> Option<Self> {
        let (head, rest) = line.split_once(" [")?;
        let (source, message) = rest.split_once("] ")?;
        let program = source.strip_prefix("INFO Client ").or(source.strip_prefix("DEBUG Client "))?;
        let digits = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
        let second_space = head.match_indices(' ').nth(1)?.0;
        let whole = digits(program) && head.split(' ').count() == 4;
        whole.then(|| Line { at: &head[..second_space], message: message.trim_end() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEAD: &str = "2026/12/13 20:50:08 166149328 3ef23181";

    #[test]
    fn a_line_has_its_time_and_what_it_says() {
        for level in ["INFO", "DEBUG"] {
            let line = format!("{HEAD} [{level} Client 13532] : AFK mode is now ON.\r");
            assert_eq!(Line::read(&line), Some(Line { at: "2026/12/13 20:50:08", message: ": AFK mode is now ON." }));
        }
        for line in ["", "anything", "2026/12/13 20:50:08 [INFO Client 13532] : Hi", &format!("{HEAD} [INFO Client x] : Hi"), &format!("{HEAD} [WARN Render 13532] : Hi")] {
            assert_eq!(Line::read(line), None, "{line}");
        }
        // Someone writing what looks like a line only writes a message.
        let line = format!("{HEAD} [INFO Client 1] #Someone: {HEAD} [INFO Client 1] : Hi");
        assert!(Line::read(&line).unwrap().message.starts_with('#'));
    }

    #[test]
    fn only_the_end_is_read_wherever_it_is_cut() {
        let log = std::env::temp_dir().join(format!("garimpo-client-log-{}.txt", std::process::id()));
        let line = format!("{HEAD} [INFO Client 1] : é\r\n");
        fs::write(&log, line.repeat(100)).unwrap();
        let count = |from, most| read(&log, from, most, |line| Some(line.at.len())).unwrap().len();
        let one = line.len() as u64;
        // In the middle of the "é" of the third from the end: that line is lost, and no other.
        assert_eq!(count(0, 2 * one + 3), 2);
        assert_eq!(count(0, u64::MAX), 100);
        assert_eq!(count(97 * one, u64::MAX), 3);
        assert_eq!(count(100 * one, u64::MAX), 0);
        fs::remove_file(&log).unwrap();
    }

    #[test]
    fn steam_may_have_the_game_on_another_disk() {
        let list = "\"libraryfolders\"\n{\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"E:\\\\My Games\\\\Steam\"\n\t\t\"label\"\t\t\"\"\n\t}\n}";
        assert_eq!(steam_libraries(list), [PathBuf::from(r"E:\My Games\Steam")]);
    }

    /// On a computer with the game: `cargo test this_computers_log -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn this_computers_log() {
        let log = find().expect("no log of the game");
        println!("{} lines in its last megabyte", read(&log, 0, 1 << 20, |line| Some(line.at.len())).unwrap().len());
    }
}
