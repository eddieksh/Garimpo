//! What Garimpo asks Windows: where the game's window is, which window is in front, where the mouse
//! is and what is held down. Questions only, and none to the game itself.

use windows::Win32::Foundation::{CloseHandle, HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{ClientToScreen, GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromPoint};
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VIRTUAL_KEY};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowW, GA_ROOTOWNER, GetAncestor, GetClientRect, GetCursorPos, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsIconic,
};
use windows::core::w;

/// A part of the screen, in real pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

impl Rect {
    pub fn right(self) -> i32 {
        self.left + self.width
    }
    pub fn bottom(self) -> i32 {
        self.top + self.height
    }
    pub fn holds(self, (x, y): (i32, i32)) -> bool {
        (self.left..self.right()).contains(&x) && (self.top..self.bottom()).contains(&y)
    }
}

impl From<RECT> for Rect {
    fn from(r: RECT) -> Self {
        Self { left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top }
    }
}

pub fn find_game_window() -> Option<HWND> {
    // SAFETY: a literal, and no pointer of ours is kept.
    unsafe { FindWindowW(None, w!("Path of Exile 2")) }.ok()
}

/// The part of the game's window it draws in, without a frame.
pub fn game_client_rect() -> Option<Rect> {
    let game = find_game_window()?;
    let (mut inside, mut corner) = (RECT::default(), POINT::default());
    // SAFETY: both are written to, and outlive the calls.
    unsafe {
        GetClientRect(game, &mut inside).ok()?;
        ClientToScreen(game, &mut corner).as_bool().then_some(())?;
    }
    Some(Rect { left: corner.x, top: corner.y, width: inside.right, height: inside.bottom })
}

/// None: there is no game.
pub fn is_game_minimized() -> Option<bool> {
    // SAFETY: takes any handle, even one just closed.
    find_game_window().map(|game| unsafe { IsIconic(game).as_bool() })
}

/// The window in front, as a number: it can go to another thread, and be compared.
pub fn foreground() -> isize {
    // SAFETY: takes nothing.
    unsafe { GetForegroundWindow() }.0 as isize
}

pub fn is_game_focused() -> bool {
    find_game_window().is_some_and(|game| foreground() == game.0 as isize)
}

fn owner_of(window: HWND) -> u32 {
    let mut process = 0;
    // SAFETY: written to, and takes any handle.
    unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    process
}

/// One of Garimpo's own, or a dialog one of them opened.
pub fn foreground_is_ours() -> bool {
    // SAFETY: take any handle.
    let owner = unsafe { GetAncestor(GetForegroundWindow(), GA_ROOTOWNER) };
    owner_of(owner) == std::process::id()
}

/// Is it the game, or a folder or web page with the same title? Told by the name of its program, in
/// Windows' own list: the game's process isn't opened.
pub fn is_game_process(window: HWND) -> bool {
    let process = owner_of(window);
    let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
    // SAFETY: `entry` says its own size, as asked; the list is closed at the end.
    unsafe {
        let Ok(list) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return false };
        let mut found = Process32FirstW(list, &mut entry).is_ok();
        while found && entry.th32ProcessID != process {
            found = Process32NextW(list, &mut entry).is_ok();
        }
        let _ = CloseHandle(list);
        found && is_game_program(&String::from_utf16_lossy(&entry.szExeFile))
    }
}

/// PathOfExile.exe, PathOfExileSteam.exe, PathOfExile_x64…
fn is_game_program(file: &str) -> bool {
    file.get(..11).is_some_and(|start| start.eq_ignore_ascii_case("pathofexile"))
}

/// Empty for a window that is gone.
pub fn window_rect(window: isize) -> RECT {
    let mut rect = RECT::default();
    // SAFETY: written to; an old handle is an error, not a crash.
    let _ = unsafe { GetWindowRect(HWND(window as _), &mut rect) };
    rect
}

pub fn cursor_pos() -> (i32, i32) {
    let mut at = POINT::default();
    // SAFETY: written to.
    let _ = unsafe { GetCursorPos(&mut at) };
    (at.x, at.y)
}

/// The whole screen this point is on, or the nearest one.
pub fn monitor_rect(x: i32, y: i32) -> RECT {
    let mut screen = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    // SAFETY: `screen` says its own size, as asked.
    let _ = unsafe { GetMonitorInfoW(MonitorFromPoint(POINT { x, y }, MONITOR_DEFAULTTONEAREST), &mut screen) };
    screen.rcMonitor
}

/// A key or a mouse button, right now.
pub fn is_key_down(key: VIRTUAL_KEY) -> bool {
    // SAFETY: takes a number. Held is the sign bit; the lowest one is about the past.
    unsafe { GetAsyncKeyState(i32::from(key.0)) < 0 }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_game_is_told_from_what_has_its_title() {
        let game = ["PathOfExile.exe", "pathofexilesteam.EXE", "PathOfExile_x64Steam.exe"];
        let others = ["explorer.exe", "chrome.exe", "garimpo.exe", "path.exe", "", "não-é-o-jogo.exe"];
        assert!(game.iter().all(|file| is_game_program(file)));
        assert!(!others.iter().any(|file| is_game_program(file)));
    }

    #[test]
    fn a_point_on_the_far_edge_is_outside() {
        let r = Rect { left: -10, top: 0, width: 10, height: 5 };
        assert!(r.holds((-10, 0)) && r.holds((-1, 4)));
        assert!(!r.holds((0, 0)) && !r.holds((-5, 5)));
    }
}
