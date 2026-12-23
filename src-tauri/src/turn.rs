//! For what can't be done twice at once: who comes while it is being done is turned away, not made to wait.

use std::sync::atomic::{AtomicBool, Ordering::SeqCst};

pub struct Door(AtomicBool);

/// Opens the door again when it goes, whatever ends it.
pub struct Turn(&'static Door);

impl Door {
    pub const fn new() -> Self {
        Self(AtomicBool::new(false))
    }
    pub fn enter(&'static self) -> Option<Turn> {
        self.0.compare_exchange(false, true, SeqCst, SeqCst).is_ok().then(|| Turn(self))
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        self.0.0.store(false, SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_at_a_time() {
        static DOOR: Door = Door::new();
        let first = DOOR.enter();
        assert!(first.is_some());
        // Being turned away, twice, doesn't open it.
        assert!(DOOR.enter().is_none() && DOOR.enter().is_none());
        drop(first);
        assert!(DOOR.enter().is_some());
    }

    #[test]
    fn it_opens_again_whatever_happens_inside() {
        static DOOR: Door = Door::new();
        let turn = DOOR.enter();
        let inside = std::thread::spawn(move || {
            let _turn = turn;
            panic!("part of this test");
        });
        assert!(inside.join().is_err());
        assert!(DOOR.enter().is_some());
    }
}
