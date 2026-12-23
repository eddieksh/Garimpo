//! Where a note's window goes.

use super::model::{Appearance, LARGEST, SMALLEST};
use crate::win::Rect;

/// What the mouse is doing with a note, or last did.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Held {
    /// The window is where the mouse takes it: nothing else moves it meanwhile.
    Dragged,
    /// Left there. A look at the settings from just before it was saved must not take it back.
    Left(Rect),
}

pub fn saved(look: &Appearance) -> Rect {
    Rect { left: look.x.round() as i32, top: look.y.round() as i32, width: look.width.round() as i32, height: look.height.round() as i32 }
}

/// Where a drag takes it. No size: the one it had.
pub fn dragged_to((x, y): (f64, f64), size: Option<(f64, f64)>, had: Rect) -> Option<Rect> {
    let (width, height) = size.unwrap_or((had.width.into(), had.height.into()));
    if ![x, y, width, height].iter().all(|value| value.is_finite()) {
        return None;
    }
    Some(Rect {
        left: x.round() as i32,
        top: y.round() as i32,
        width: (width.round() as i32).clamp(SMALLEST.0, LARGEST.0),
        height: (height.round() as i32).clamp(SMALLEST.1, LARGEST.1),
    })
}

/// All of it on one monitor: that which has most of it or, when none has any, the nearest.
pub fn on_a_monitor(note: Rect, monitors: &[Rect]) -> Rect {
    // From one to the other along a side; when negative, what they share.
    let gap = |a: i32, a_end: i32, b: i32, b_end: i32| i64::from(a.max(b)) - i64::from(a_end.min(b_end));
    let nearest = monitors.iter().min_by_key(|monitor| {
        let across = gap(note.left, note.right(), monitor.left, monitor.right());
        let down = gap(note.top, note.bottom(), monitor.top, monitor.bottom());
        (-(across.min(0) * down.min(0)), across.max(0).pow(2) + down.max(0).pow(2))
    });
    let Some(monitor) = nearest else { return note };
    let (width, height) = (note.width.min(monitor.width), note.height.min(monitor.height));
    Rect {
        left: note.left.clamp(monitor.left, monitor.right() - width),
        top: note.top.clamp(monitor.top, monitor.bottom() - height),
        width,
        height,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(left: i32, top: i32, width: i32, height: i32) -> Rect {
        Rect { left, top, width, height }
    }

    #[test]
    fn a_drag_keeps_the_size_and_a_resize_its_limits() {
        let had = rect(80, 80, 320, 180);
        assert_eq!(dragged_to((99.6, -40.2), None, had), Some(rect(100, -40, 320, 180)));
        assert_eq!(dragged_to((0.0, 0.0), Some((400.4, 250.6)), had), Some(rect(0, 0, 400, 251)));
        assert_eq!(dragged_to((0.0, 0.0), Some((10.0, 9999.0)), had), Some(rect(0, 0, 160, 1200)));
        assert_eq!(dragged_to((f64::NAN, 0.0), None, had), None);
        assert_eq!(dragged_to((0.0, 0.0), Some((f64::INFINITY, 100.0)), had), None);
    }

    #[test]
    fn it_stays_on_the_monitor_that_has_most_of_it() {
        // The main one, one on its left, and one above, on its right.
        let monitors = [rect(0, 0, 1920, 1080), rect(-2560, -200, 2560, 1440), rect(1920, -1080, 1920, 1080)];
        let put = |left, top| {
            let place = on_a_monitor(rect(left, top, 300, 200), &monitors);
            assert_eq!((place.width, place.height), (300, 200));
            (place.left, place.top)
        };
        for inside in [(100, 100), (-2000, -100), (2500, -900)] {
            assert_eq!(put(inside.0, inside.1), inside);
        }
        // Over an edge between two.
        assert_eq!((put(-200, 100), put(-100, 100)), ((-300, 100), (0, 100)));
        // Partly out of them all.
        assert_eq!((put(-2700, 300), put(3700, -500)), ((-2560, 300), (3540, -500)));
        // Wholly: a monitor was taken away.
        assert_eq!((put(-5000, 0), put(6000, -500), put(1000, 3000)), ((-2560, 0), (3540, -500), (1000, 880)));
    }

    #[test]
    fn one_larger_than_the_monitor_fills_it() {
        assert_eq!(on_a_monitor(rect(50, 50, 1600, 1200), &[rect(0, 0, 1280, 720)]), rect(0, 0, 1280, 720));
        assert_eq!(on_a_monitor(rect(50, 50, 300, 200), &[]), rect(50, 50, 300, 200));
    }
}
