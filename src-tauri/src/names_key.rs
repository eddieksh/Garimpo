//! The key that shows the items' names in the game (left Alt), watched to read their values at the
//! same time. GGG's rule: "Reading from the screen […] may only be performed once per manual key
//! press." So one press gives one read; its repeats while held, or time passing, give none.

use std::time::{Duration, Instant};

/// Left Alt. The right one is AltGr on many keyboards.
pub const NAMES_KEY: u32 = 0xA4;
/// Time for the game to draw the names, and to tell Alt alone from a shortcut (Alt + V…).
pub const DRAWN_AFTER: Duration = Duration::from_millis(150);
/// Longer than Windows ever waits between two repeats of a held key: the release was missed (it
/// went to a secure screen…), and this is a new press.
const MISSED: Duration = Duration::from_millis(1500);

#[derive(Default)]
pub struct NamesKey {
    last_down: Option<Instant>,
}

impl NamesKey {
    pub const fn new() -> Self {
        Self { last_down: None }
    }
    /// The key went down; true for a press, false for its repeats.
    pub fn down(&mut self, now: Instant) -> bool {
        let press = self.last_down.is_none_or(|last| now.duration_since(last) > MISSED);
        self.last_down = Some(now);
        press
    }
    pub fn up(&mut self) {
        self.last_down = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_press_one_read_whatever_the_repeats() {
        let (mut key, start) = (NamesKey::new(), Instant::now());
        assert!(key.down(start));
        for i in 1..200 {
            assert!(!key.down(start + Duration::from_millis(30 * i)));
        }
        key.up();
        assert!(key.down(start + Duration::from_millis(6100)));
    }
    #[test]
    fn a_missed_release_does_not_block_the_next_presses() {
        let (mut key, start) = (NamesKey::new(), Instant::now());
        assert!(key.down(start));
        assert!(!key.down(start + Duration::from_secs(1))); // the slowest first repeat
        assert!(key.down(start + Duration::from_secs(5)));
    }
}
