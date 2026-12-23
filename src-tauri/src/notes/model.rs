//! A note as it is saved, next to its text (`Settings::notepad`, at the same place in the list).

use serde::{Deserialize, Serialize};

/// The window's width and height, in the screen's pixels: src/notes/note.ts has the same.
pub const SMALLEST: (i32, i32) = (160, 80);
pub const LARGEST: (i32, i32) = (1600, 1200);
/// In characters.
const LONGEST_TITLE: usize = 80;
/// Further than any set of monitors goes.
const FARTHEST: f64 = 100_000.0;

/// How a note looks on the screen, and where it is.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Appearance {
    /// On the screen.
    pub pinned: bool,
    pub font: String,
    pub size: f64,
    pub color: String,
    /// From 0, none, to 1.
    pub background: f64,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Default for Appearance {
    fn default() -> Self {
        Self {
            pinned: false,
            font: "sans-serif".into(),
            size: 20.0,
            color: "#e8e2d0".into(),
            background: 0.8,
            x: 80.0,
            y: 80.0,
            width: 320.0,
            height: 180.0,
        }
    }
}

/// A line of a list. `checked` is of a list of tasks alone.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct NoteLine {
    pub text: String,
    pub checked: bool,
    pub priority: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct NoteDetails {
    /// "text", "bullets" or "tasks". The lines are only of the last two.
    pub mode: String,
    pub lines: Vec<NoteLine>,
    pub appearance: Appearance,
    pub title: String,
    /// On the screen: the notepad always shows it.
    pub show_title: bool,
}

impl Default for NoteDetails {
    fn default() -> Self {
        Self { mode: "text".into(), lines: Vec::new(), appearance: Appearance::default(), title: String::new(), show_title: false }
    }
}

impl NoteDetails {
    /// What can be shown, whatever the file says: the style ends up in the note's CSS.
    pub fn sound(mut self) -> Self {
        let usual = Appearance::default();
        let look = &mut self.appearance;
        if !matches!(look.font.as_str(), "sans-serif" | "serif" | "monospace") {
            look.font = usual.font;
        }
        if !look.color.strip_prefix('#').is_some_and(|hex| hex.len() == 6 && hex.bytes().all(|digit| digit.is_ascii_hexdigit())) {
            look.color = usual.color;
        }
        for (value, usual, least, most) in [
            (&mut look.size, usual.size, 12.0, 72.0),
            (&mut look.background, usual.background, 0.0, 1.0),
            (&mut look.x, usual.x, -FARTHEST, FARTHEST),
            (&mut look.y, usual.y, -FARTHEST, FARTHEST),
            (&mut look.width, usual.width, SMALLEST.0.into(), LARGEST.0.into()),
            (&mut look.height, usual.height, SMALLEST.1.into(), LARGEST.1.into()),
        ] {
            *value = if value.is_finite() { value.clamp(least, most) } else { usual };
        }
        self.title = self.title.chars().filter(|c| !c.is_control()).take(LONGEST_TITLE).collect();
        self
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(json: &str) -> NoteDetails {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn what_a_file_lacks_has_its_usual_value() {
        assert_eq!(read("{}"), NoteDetails::default());
        let note = read(r#"{"mode":"tasks","lines":[{"text":"x","checked":true}],"appearance":{"pinned":true,"size":30}}"#);
        assert_eq!((note.title.as_str(), note.show_title, note.lines[0].checked), ("", false, true));
        assert_eq!(note.appearance, Appearance { pinned: true, size: 30.0, ..Default::default() });
    }

    #[test]
    fn it_is_read_back_as_it_was_saved() {
        let line = NoteLine { text: "vaal it".into(), checked: true, priority: "high".into() };
        let look = Appearance { pinned: true, font: "serif".into(), background: 0.0, x: -500.0, width: 500.0, ..Default::default() };
        let note = NoteDetails { mode: "tasks".into(), lines: vec![line], appearance: look, title: "Route".into(), show_title: true };
        let json = serde_json::to_string(&note).unwrap();
        assert!(json.contains(r#""showTitle":true"#));
        assert_eq!(read(&json), note);
        assert_eq!(note.clone().sound(), note);
    }

    #[test]
    fn nothing_unsound_gets_to_the_window() {
        let look = Appearance {
            font: "url(x)".into(),
            color: "red;display:none".into(),
            size: f64::NAN,
            background: 9.0,
            x: f64::INFINITY,
            y: -1e9,
            width: 20.0,
            height: 9000.0,
            pinned: true,
        };
        let sound = NoteDetails { appearance: look, title: format!("a\nb\t{}", "é".repeat(200)), ..Default::default() }.sound();
        let expected = Appearance { pinned: true, background: 1.0, y: -FARTHEST, width: 160.0, height: 1200.0, ..Default::default() };
        assert_eq!(sound.appearance, expected);
        assert_eq!(sound.title, format!("ab{}", "é".repeat(LONGEST_TITLE - 2)));
        for color in ["", "#", "#12345", "#1234567", "#12345g", "1234567", "#ééé"] {
            let look = Appearance { color: color.into(), ..Default::default() };
            assert_eq!(NoteDetails { appearance: look, ..Default::default() }.sound(), NoteDetails::default(), "{color}");
        }
    }
}
