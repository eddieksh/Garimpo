//! Reads what the game only shows. One picture of its window, taken when the user presses the key, and
//! the text recognition of Windows itself: nothing to install, nothing sent anywhere.

use serde::Serialize;
use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::{OcrEngine, OcrLine};
use windows::Storage::Streams::DataWriter;
use windows::Win32::Graphics::Gdi::{
    BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BitBlt, CAPTUREBLT, CreateCompatibleDC, CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, GdiFlush, GetDC,
    ReleaseDC, SRCCOPY, SelectObject,
};
use windows::core::HSTRING;

use crate::unique_colour::{Area, is_unique};
use crate::win::Rect;

/// Where it is, in the screen's pixels.
#[derive(Clone, Debug, Serialize)]
pub struct Line {
    pub text: String,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    /// Two names side by side on the ground come as one line: the gap between the words tells.
    pub words: Vec<Word>,
    /// In the colour of the uniques (unique_colour.rs).
    pub unique: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct Word {
    pub text: String,
    pub x: i32,
    pub width: i32,
}

/// Four bytes a pixel (blue, green, red, opacity), from the top.
pub struct Image {
    pub width: i32,
    pub height: i32,
    pub pixels: Vec<u8>,
}

/// This part of the screen, as the user sees it.
pub fn capture(area: Rect) -> Result<Image, String> {
    let (width, height) = (area.width, area.height);
    if width <= 0 || height <= 0 {
        return Err("Nothing to capture.".into());
    }
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            biHeight: -height, // From the top.
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    // SAFETY: Windows makes a picture of `width` × `height` pixels of four bytes and says where it is; it
    // is copied from there before being deleted. Everything made here is given back.
    let pixels = unsafe {
        let screen = GetDC(None);
        let paper = CreateCompatibleDC(Some(screen));
        let mut start = std::ptr::null_mut();
        let picture = CreateDIBSection(Some(screen), &info, DIB_RGB_COLORS, &mut start, None, 0);
        let pixels = picture.and_then(|picture| {
            let blank = SelectObject(paper, picture.into());
            let drawn = BitBlt(paper, 0, 0, width, height, Some(screen), area.left, area.top, SRCCOPY | CAPTUREBLT);
            let _ = GdiFlush();
            let pixels = drawn.map(|()| std::slice::from_raw_parts(start.cast::<u8>(), width as usize * height as usize * 4).to_vec());
            SelectObject(paper, blank);
            let _ = DeleteObject(picture.into());
            pixels
        });
        let _ = DeleteDC(paper);
        ReleaseDC(None, screen);
        pixels
    };
    let mut pixels = pixels.map_err(|error| format!("Screen capture failed: {error}"))?;
    // The screen has no opacity: it comes as 0, which would be nothing at all.
    pixels.iter_mut().skip(3).step_by(4).for_each(|opacity| *opacity = 255);
    Ok(Image { width, height, pixels })
}

/// English, which the game is in. Failing that, whatever Windows has: the letters are the same.
fn recogniser() -> Result<OcrEngine, String> {
    ["en-US", "en-GB", "en"]
        .into_iter()
        .filter_map(|tag| Language::CreateLanguage(&HSTRING::from(tag)).ok())
        .find_map(|language| OcrEngine::TryCreateFromLanguage(&language).ok())
        .or_else(|| OcrEngine::TryCreateFromUserProfileLanguages().ok())
        .ok_or_else(|| "Windows has no text recognition for your language: add English in Windows' language settings.".into())
}

/// Reads the picture `times` larger, for small letters, then as it is, for the lines missed that way:
/// it does miss some at one size that it reads at the other. `corner`: where the picture is on the screen.
pub fn read_both(image: &Image, times: u32, corner: (i32, i32)) -> Result<Vec<Line>, String> {
    let recogniser = recogniser()?;
    let largest = OcrEngine::MaxImageDimension().unwrap_or(4096) as i32 / image.width.max(image.height).max(1);
    let times = (times as i32).min(largest).max(1);
    let mut lines = read(&recogniser, image, times, corner)?;
    if times > 1 {
        let again = read(&recogniser, image, 1, corner).unwrap_or_default();
        let missed: Vec<Line> = again.into_iter().filter(|line| !lines.iter().any(|known| same_place(known, line))).collect();
        lines.extend(missed);
        lines.sort_by_key(|line| (line.y, line.x));
    }
    Ok(lines)
}

fn read(recogniser: &OcrEngine, image: &Image, times: i32, corner: (i32, i32)) -> Result<Vec<Line>, String> {
    let found = picture(image, times)
        .and_then(|picture| recogniser.RecognizeAsync(&picture)?.join())
        .and_then(|result| result.Lines())
        .map_err(|error| format!("Text recognition failed: {error}"))?;
    Ok(found.into_iter().filter_map(|line| place(&line, image, times, corner).ok().flatten()).collect())
}

fn place(line: &OcrLine, image: &Image, times: i32, corner: (i32, i32)) -> windows::core::Result<Option<Line>> {
    let text = line.Text()?.to_string_lossy();
    let mut words = Vec::new();
    // Left, top, right, bottom, in the picture.
    let mut around: Option<[i32; 4]> = None;
    for word in line.Words()? {
        let at = word.BoundingRect()?;
        let [left, top, right, bottom] = [at.X, at.Y, at.X + at.Width, at.Y + at.Height].map(|edge| (edge / times as f32).round() as i32);
        words.push(Word { text: word.Text()?.to_string_lossy(), x: corner.0 + left, width: right - left });
        around = Some(around.map_or([left, top, right, bottom], |a| [a[0].min(left), a[1].min(top), a[2].max(right), a[3].max(bottom)]));
    }
    let Some([left, top, right, bottom]) = around.filter(|_| !text.trim().is_empty()) else { return Ok(None) };
    let area = Area { x: left, y: top, width: right - left, height: bottom - top };
    let unique = is_unique(&image.pixels, image.width, image.height, area);
    Ok(Some(Line { text, x: corner.0 + left, y: corner.1 + top, width: area.width, height: area.height, words, unique }))
}

/// The same line, read twice: more than half as high as either, side by side somewhere.
fn same_place(a: &Line, b: &Line) -> bool {
    let shared = |start: (i32, i32), length: (i32, i32)| (start.0 + length.0).min(start.1 + length.1) - start.0.max(start.1);
    shared((a.x, b.x), (a.width, b.width)) > 0 && 2 * shared((a.y, b.y), (a.height, b.height)) > a.height.min(b.height)
}

fn picture(image: &Image, times: i32) -> windows::core::Result<SoftwareBitmap> {
    let writer = DataWriter::new()?;
    if times == 1 {
        writer.WriteBytes(&image.pixels)?;
    } else {
        writer.WriteBytes(&enlarged(image, times as usize))?;
    }
    SoftwareBitmap::CreateCopyFromBuffer(&writer.DetachBuffer()?, BitmapPixelFormat::Bgra8, image.width * times, image.height * times)
}

/// Each pixel becomes a square.
fn enlarged(image: &Image, times: usize) -> Vec<u8> {
    let mut large = Vec::with_capacity(image.pixels.len() * times * times);
    for row in image.pixels.chunks_exact(image.width as usize * 4) {
        let start = large.len();
        row.chunks_exact(4).for_each(|pixel| (0..times).for_each(|_| large.extend_from_slice(pixel)));
        let end = large.len();
        (1..times).for_each(|_| large.extend_from_within(start..end));
    }
    large
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder};
    use windows::Storage::Streams::{Buffer, DataReader, InMemoryRandomAccessStream};
    use windows::core::Interface;

    /// A picture in a file.
    fn open(file: &[u8]) -> windows::core::Result<Image> {
        let stream = InMemoryRandomAccessStream::new()?;
        let writer = DataWriter::CreateDataWriter(&stream)?;
        writer.WriteBytes(file)?;
        writer.StoreAsync()?.cast::<windows_future::IAsyncOperation<u32>>()?.join()?;
        writer.DetachStream()?;
        stream.Seek(0)?;
        let decoded = BitmapDecoder::CreateAsync(&stream)?.join()?.GetSoftwareBitmapConvertedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Ignore)?.join()?;
        let (width, height) = (decoded.PixelWidth()?, decoded.PixelHeight()?);
        let mut pixels = vec![0; (width * height * 4) as usize];
        let buffer = Buffer::Create(pixels.len() as u32)?;
        decoded.CopyToBuffer(&buffer)?;
        DataReader::FromBuffer(&buffer)?.ReadBytes(&mut pixels)?;
        Ok(Image { width, height, pixels })
    }

    #[test]
    fn enlarges_both_ways() {
        let two = Image { width: 2, height: 1, pixels: vec![1, 1, 1, 1, 2, 2, 2, 2] };
        let row = [[1; 8], [2; 8]].concat();
        assert_eq!(enlarged(&two, 2), [row.clone(), row].concat());
    }

    #[test]
    fn a_line_read_twice_is_one_line() {
        let line = |x, y, width, height| Line { text: String::new(), x, y, width, height, words: vec![], unique: false };
        let name = line(100, 50, 80, 20);
        assert!(same_place(&name, &line(105, 53, 90, 18)));
        assert!(!same_place(&name, &line(100, 72, 80, 20)), "the next one");
        assert!(!same_place(&name, &line(200, 50, 80, 20)), "beside it");
    }

    /// From the game: an exceptional base on the ground, its description open beside it.
    #[test]
    fn reads_a_name_on_the_ground() {
        let image = open(include_bytes!("../fixtures/ground-exceptional.png")).unwrap();
        for times in [1, 2] {
            let lines = match read_both(&image, times, (0, 0)) {
                Ok(lines) => lines,
                Err(why) => return println!("skipped, for this Windows can't read: {why}"),
            };
            assert!(lines.iter().any(|line| line.x < 200 && line.text.to_lowercase().contains("exceptional vile robe")), "{times}: {lines:#?}");
        }
    }

    /// From the game: the currency exchange, with what is wanted, what is given, and the ratio.
    #[test]
    fn reads_the_currency_exchange() {
        let pictures: [(&[u8], [&str; 3]); 2] = [
            (include_bytes!("../fixtures/exchange-buy.png"), ["1.73", "liquid envy", "chaos orb"]),
            (include_bytes!("../fixtures/exchange-sell.png"), ["1.60", "chaos orb", "liquid disgust"]),
        ];
        for (file, expected) in pictures {
            let image = open(file).unwrap();
            let lines = match read_both(&image, 2, (0, 0)) {
                Ok(lines) => lines,
                Err(why) => return println!("skipped, for this Windows can't read: {why}"),
            };
            println!("EXCHANGE {}", serde_json::to_string(&lines).unwrap());
            let all = lines.iter().map(|line| line.text.to_lowercase()).collect::<Vec<_>>().join("\n");
            for text in expected {
                assert!(all.contains(text), "{text}: {all}");
            }
        }
    }

    /// OCR_IMAGE=<file> cargo test ocr -- --ignored --nocapture
    #[test]
    #[ignore = "reads a picture of one's own"]
    fn reads_a_picture() {
        let file = std::fs::read(std::env::var("OCR_IMAGE").unwrap()).unwrap();
        for line in read_both(&open(&file).unwrap(), 2, (0, 0)).unwrap() {
            println!("{:>5} {:>5}  {}", line.x, line.y, line.text);
        }
    }
}
