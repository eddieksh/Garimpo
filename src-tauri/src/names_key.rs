//! The key that shows the items' names in the game (left Alt), watched to read their values at the
//! same time. GGG's rule: "Reading from the screen […] may only be performed once per manual key
//! press." So one press gives one read; its repeats while held, or time passing, give none.

use std::time::{Duration, Instant};

/// Left Alt. The right one is AltGr on many keyboards.
pub const NAMES_KEY: u32 = 0xA4;
/// Time for the game to draw the names, and to tell Alt alone from a shortcut (Alt + V…).
pub const DRAWN_AFTER: Duration = Duration::from_millis(150);
/// Held this long: the names were shown by the hold, and go when it ends. Shorter, it is a tap.
const HOLD: Duration = Duration::from_millis(400);

#[derive(Default)]
pub struct NamesKey {
    since: Option<Instant>,
}

impl NamesKey {
    pub const fn new() -> Self {
        Self { since: None }
    }
    /// The key went down; true for a press, false for its repeats.
    pub fn down(&mut self, now: Instant) -> bool {
        let press = self.since.is_none();
        self.since.get_or_insert(now);
        press
    }
    /// The key went up; true after a hold: the names went with it.
    pub fn up(&mut self, now: Instant) -> bool {
        self.since.take().is_some_and(|since| now.duration_since(since) >= HOLD)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_press_one_read_whatever_the_repeats() {
        let (mut key, start) = (NamesKey::new(), Instant::now());
        assert!(key.down(start));
        for i in 1..50 {
            assert!(!key.down(start + Duration::from_millis(30 * i)));
        }
        key.up(start + Duration::from_secs(2));
        assert!(key.down(start + Duration::from_secs(3)));
    }
    #[test]
    fn the_values_go_with_a_hold_and_stay_after_a_tap() {
        let (mut key, start) = (NamesKey::new(), Instant::now());
        key.down(start);
        assert!(!key.up(start + Duration::from_millis(120)));
        key.down(start);
        assert!(key.up(start + Duration::from_millis(900)));
        assert!(!key.up(start + Duration::from_millis(950))); // an up without its down
    }
}
