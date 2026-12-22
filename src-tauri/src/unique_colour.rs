//! Whether a label read on screen is in the uniques' colour. An unidentified unique only shows its
//! base's name on the ground: the colour is what tells it from an ordinary item.

/// The game's colour for uniques. Item filters keep it, for the text, the frame or the background.
const UNIQUE: [i32; 3] = [175, 96, 37];
/// How far from it each of red, green and blue may be.
const NEAR: i32 = 22;
/// The share of the label's area in that colour from which it counts, in %.
const SHARE: usize = 4;

/// The label's box, in the image's pixels.
#[derive(Clone, Copy)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// `pixels`: BGRA, top row first. The box is the text's; its frame, just around it, counts too.
pub fn is_unique(pixels: &[u8], width: i32, height: i32, text: Area) -> bool {
    let margin = text.height / 2;
    let (x0, x1) = ((text.x - margin).max(0), (text.x + text.width + margin).min(width));
    let (y0, y1) = ((text.y - margin).max(0), (text.y + text.height + margin).min(height));
    if x0 >= x1 || y0 >= y1 || pixels.len() < (width as usize) * (height as usize) * 4 {
        return false;
    }
    let mut near = 0;
    for y in y0..y1 {
        for x in x0..x1 {
            let i = (y as usize * width as usize + x as usize) * 4;
            let [b, g, r] = [pixels[i], pixels[i + 1], pixels[i + 2]].map(i32::from);
            near += ((r - UNIQUE[0]).abs() <= NEAR && (g - UNIQUE[1]).abs() <= NEAR && (b - UNIQUE[2]).abs() <= NEAR) as usize;
        }
    }
    near * 100 >= (x1 - x0) as usize * (y1 - y0) as usize * SHARE
}

#[cfg(test)]
mod tests {
    use super::{Area, is_unique};

    const TEXT: Area = Area { x: 20, y: 20, width: 60, height: 10 };

    /// A dark 100 × 50 image; the pixels `paint` picks are in this colour (red, green, blue).
    fn image(rgb: [u8; 3], paint: impl Fn(i32, i32) -> bool) -> Vec<u8> {
        (0..50).flat_map(|y| (0..100).map(move |x| (x, y))).flat_map(|(x, y)| if paint(x, y) { [rgb[2], rgb[1], rgb[0], 255] } else { [10, 10, 10, 255] }).collect()
    }
    /// One pixel in four of the text's box, as thin letters are.
    fn letters(x: i32, y: i32) -> bool {
        (20..80).contains(&x) && (20..30).contains(&y) && (x + y) % 4 == 0
    }

    #[test]
    fn sees_text_in_the_uniques_colour() {
        assert!(is_unique(&image([175, 96, 37], letters), 100, 50, TEXT));
        assert!(is_unique(&image([165, 90, 40], letters), 100, 50, TEXT)); // smoothed edges
    }
    #[test]
    fn sees_a_background_in_that_colour() {
        assert!(is_unique(&image([175, 96, 37], |x, y| (16..84).contains(&x) && (16..34).contains(&y)), 100, 50, TEXT));
    }
    #[test]
    fn other_rarities_are_not_uniques() {
        for rgb in [[200, 200, 200], [136, 136, 255], [255, 255, 119], [170, 158, 130]] {
            assert!(!is_unique(&image(rgb, letters), 100, 50, TEXT));
        }
    }
    #[test]
    fn a_few_specks_or_the_colour_elsewhere_do_not_count() {
        assert!(!is_unique(&image([175, 96, 37], |x, y| x == 40 && y < 30), 100, 50, TEXT));
        assert!(!is_unique(&image([175, 96, 37], |_, y| y > 40), 100, 50, TEXT));
    }
    #[test]
    fn a_label_cut_by_the_screen_edge_is_safe() {
        assert!(!is_unique(&image([0, 0, 0], |_, _| false), 100, 50, Area { x: -30, y: 45, width: 60, height: 10 }));
        assert!(!is_unique(&[], 100, 50, TEXT));
        assert!(!is_unique(&image([0, 0, 0], |_, _| false), 100, 50, Area { x: 300, y: 300, width: 5, height: 5 }));
    }
}
