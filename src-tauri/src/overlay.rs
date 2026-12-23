//! The overlay: what Garimpo shows over the game about an item. It never takes the game's place in
//! front, opens beside the inventory or the stash the mouse is on, and goes away by itself: a click
//! elsewhere, the mouse gone, another program in front, the game closed.
//!
//! Pinned, it stays. The next item then opens in another window (Options → Overlay), made ready
//! beforehand; from then on the pinned one is on its own, until it is unpinned or closed.

use std::collections::HashSet;
use std::sync::{Mutex, MutexGuard};
use std::thread::{sleep, spawn};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Input::KeyboardAndMouse::{VK_LBUTTON, VK_RBUTTON};
use windows::Win32::UI::WindowsAndMessaging::{
    GWL_EXSTYLE, GetWindowLongPtrW, HWND_TOPMOST, IsWindowVisible, SW_HIDE, SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetForegroundWindow,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, WS_EX_NOACTIVATE,
};

use crate::settings::{self, Binding, Settings, Shortcuts};
use crate::win::{self, Rect};

/// The first overlay window; the others are "overlay-1", "overlay-2"…
const FIRST: &str = "overlay";
/// How far the mouse may go before the overlay closes, at a scale of 100 %.
const LEASH: f64 = 40.0;
const LOOK_EVERY: Duration = Duration::from_millis(16);

/// The moment the shortcut was pressed.
#[derive(Clone, Copy)]
pub struct Anchor {
    pub cursor: (i32, i32),
    pub game: Rect,
    /// The mouse may go anywhere.
    pub sticky: bool,
    /// Opened with a price check shortcut.
    pub trade: bool,
}

pub struct OverlayState(Mutex<Now>);

struct Now {
    /// The window items open in.
    current: String,
    /// The one that takes over when `current` is pinned.
    spare: Option<String>,
    /// Those whose page has loaded, and can be told of an item.
    ready: HashSet<String>,
    made: u32,
    anchor: Option<Anchor>,
    visible: bool,
    pinned: bool,
    /// Another number each time the overlay opens or closes: what was watching it then stops.
    showing: u64,
}

impl Default for OverlayState {
    fn default() -> Self {
        Self(Mutex::new(Now {
            current: FIRST.into(),
            spare: None,
            ready: HashSet::new(),
            made: 0,
            anchor: None,
            visible: false,
            pinned: false,
            showing: 0,
        }))
    }
}

impl Now {
    fn closed(&mut self) {
        self.showing += 1;
        self.visible = false;
        self.pinned = false;
    }

    /// The pinned window is left alone, and the spare one takes its place. False: none is ready.
    fn move_on(&mut self) -> bool {
        let Some(spare) = self.spare.take_if(|spare| self.ready.contains(spare)) else { return false };
        self.current = spare;
        self.closed();
        true
    }

    /// False when there was nothing of a game's to close.
    fn game_gone(&mut self) -> bool {
        let had = self.anchor.take().is_some();
        if had {
            self.closed();
        }
        had
    }
}

/// Never kept while a window is asked anything: windows answer on another thread, which may be waiting
/// for this.
fn now(app: &AppHandle) -> MutexGuard<'_, Now> {
    app.state::<OverlayState>().inner().0.lock().unwrap_or_else(|broken| broken.into_inner())
}

fn say(text: impl std::fmt::Display) {
    crate::debug::line(format!("[overlay] {text}"));
}

// ---- Its windows

pub fn current_label(app: &AppHandle) -> String {
    now(app).current.clone()
}

fn is_current(app: &AppHandle, window: &WebviewWindow) -> bool {
    now(app).current == window.label()
}

fn all(app: &AppHandle) -> Vec<WebviewWindow> {
    app.webview_windows().into_values().filter(|window| window.label().starts_with(FIRST)).collect()
}

fn handle(window: &WebviewWindow) -> Option<HWND> {
    window.hwnd().ok().map(|handle| HWND(handle.0 as _))
}

/// Tauri would put the window in front. It doesn't see what is done here, so hiding is done here too.
fn set_shown(window: HWND, shown: bool) {
    // SAFETY: takes any handle.
    let _ = unsafe { ShowWindow(window, if shown { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
}

/// Off: a click on the window leaves the game in front, which would else mute itself.
fn set_takes_keyboard(window: HWND, on: bool) {
    // SAFETY: a window of this program; one bit of its style is changed.
    unsafe {
        let style = GetWindowLongPtrW(window, GWL_EXSTYLE);
        let never = WS_EX_NOACTIVATE.0 as isize;
        SetWindowLongPtrW(window, GWL_EXSTYLE, if on { style & !never } else { style | never });
    }
}

fn put_in_front(window: Option<HWND>) {
    if let Some(window) = window {
        // SAFETY: takes any handle. Windows may refuse, which changes nothing.
        let _ = unsafe { SetForegroundWindow(window) };
    }
}

/// The user clicked in an overlay.
pub fn is_focused(app: &AppHandle) -> bool {
    let front = win::foreground();
    all(app).iter().filter_map(handle).any(|window| window.0 as isize == front)
}

pub fn is_visible(app: &AppHandle) -> bool {
    now(app).visible
}

#[tauri::command]
pub fn overlay_ready(app: AppHandle, window: WebviewWindow) {
    now(&app).ready.insert(window.label().into());
}

/// Where the item just copied is to be shown.
pub fn target_for_new_item(app: &AppHandle) -> String {
    let keep_pinned = settings::current(app).overlay.pinned_stays;
    let mut now = now(app);
    if keep_pinned && now.pinned && now.visible {
        let moved = now.move_on();
        say(if moved { "the pinned one stays, another takes over" } else { "pinned, and no other is ready: used again" });
    }
    now.current.clone()
}

fn make_spare(app: &AppHandle) {
    let label = {
        let mut now = now(app);
        if now.spare.is_some() {
            return;
        }
        now.made += 1;
        let label = format!("{FIRST}-{}", now.made);
        now.spare = Some(label.clone());
        label
    };
    let app = app.clone();
    // A command that makes a window waits for the thread it is on.
    spawn(move || {
        // As the first one, which is in tauri.conf.json.
        let made = WebviewWindowBuilder::new(&app, label, WebviewUrl::App("index.html?view=overlay".into()))
            .title("Garimpo Overlay")
            .inner_size(460.0, 600.0)
            .min_inner_size(280.0, 120.0)
            .visible(false)
            .focused(false)
            .decorations(false)
            .shadow(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .build();
        if let Err(error) = made {
            say(format_args!("no other window could be made: {error}"));
            now(&app).spare = None;
        }
    });
}

// ---- Opening

pub fn set_anchor(app: &AppHandle, anchor: Anchor) {
    now(app).anchor = Some(anchor);
}

/// The height there is, in the page's pixels.
#[tauri::command]
pub fn overlay_max_height(app: AppHandle, window: WebviewWindow) -> Result<f64, String> {
    let game = now(&app).anchor.ok_or("no anchor")?.game;
    Ok(f64::from(game.height) / window.scale_factor().map_err(|e| e.to_string())?)
}

/// The page knows what it shows and how large that is, in its own pixels. `ocr_session`: it shows what was
/// read on the screen, which may be gone since.
#[tauri::command]
pub fn show_overlay(app: AppHandle, window: WebviewWindow, content_width: f64, content_height: f64, ocr_session: Option<u64>) -> Result<(), String> {
    // A pinned one left on the screen stays where the user put it.
    if ocr_session.is_some_and(|session| !crate::labels::session_current(session)) || !is_current(&app, &window) {
        return Ok(());
    }
    if win::find_game_window().is_none() {
        dismiss_without_game(&app);
        return Ok(());
    }
    let error = |e: tauri::Error| e.to_string();
    let me = handle(&window).ok_or("no overlay handle")?;
    let scale = window.scale_factor().map_err(error)?;
    let (anchor, pinned) = {
        let now = now(&app);
        (now.anchor.ok_or("no anchor")?, now.pinned)
    };
    if !pinned {
        let size = ((content_width * scale).round() as i32, (content_height * scale).ceil() as i32);
        let chosen = settings::current(&app).overlay.position.map(|at| (at.x, at.y));
        let others: Vec<Rect> = all(&app)
            .iter()
            .filter(|other| other.label() != window.label() && other.is_visible().unwrap_or(false))
            .filter_map(handle)
            .map(|other| win::window_rect(other.0 as isize).into())
            .collect();
        let at = place(size, &anchor, chosen, &others);
        say(format_args!("shown at {at:?}, for {content_width:.0} × {content_height:.0} at a scale of {scale}"));
        window.set_size(PhysicalSize::new(at.width, at.height)).map_err(error)?;
        window.set_position(PhysicalPosition::new(at.left, at.top)).map_err(error)?;
    }
    set_takes_keyboard(me, false);
    set_shown(me, true);
    // SAFETY: a window of this program, moved nowhere but above the others.
    let _ = unsafe { SetWindowPos(me, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE) };

    let showing = {
        let mut now = now(&app);
        now.visible = true;
        now.showing += 1;
        now.showing
    };
    let me = me.0 as isize; // A number can go to another thread.
    spawn(move || watch(&app, me, showing, anchor, scale));
    Ok(())
}

/// Where the user last left it (`chosen`, from the game's corner), else beside the panel the mouse is on;
/// then moved off the pinned ones, and always within the game.
fn place((width, height): (i32, i32), anchor: &Anchor, chosen: Option<(i32, i32)>, others: &[Rect]) -> Rect {
    let game = anchor.game;
    let (width, height) = (width.min(game.width).max(1), height.min(game.height).max(1));
    // The game draws the inventory and the stash 37/60 as wide as it is high.
    let panel = game.height * 37 / 60;
    let on_the_right = anchor.cursor.0 > game.left + game.width / 2;
    let (left, top) = match chosen {
        Some((x, y)) => (game.left + x, game.top + y),
        None if on_the_right => (game.right() - panel - width, game.top),
        None => (game.left + panel, game.top),
    };
    // A game being minimized has no size at all.
    let within = |at: i32, start: i32, room: i32| at.clamp(start, start + room.max(0));
    let mut at = Rect { left: within(left, game.left, game.width - width), top: within(top, game.top, game.height - height), width, height };
    for _ in others {
        let Some(under) = others.iter().find(|other| touch(at, **other)) else { break };
        let beside = if under.right() + width <= game.right() { under.right() } else { under.left - width };
        at.left = beside.max(game.left);
    }
    at
}

fn touch(a: Rect, b: Rect) -> bool {
    a.left < b.right() && b.left < a.right() && a.top < b.bottom() && b.top < a.bottom()
}

/// Back from the options, opened from the overlay: the last item again. The mouse is anywhere by then.
pub fn reopen(app: &AppHandle) {
    let label = {
        let mut now = now(app);
        let Some(anchor) = &mut now.anchor else { return };
        anchor.cursor = win::cursor_pos();
        anchor.sticky = true;
        now.current.clone()
    };
    put_in_front(win::find_game_window());
    let _ = app.emit_to(label, "reopen-overlay", ());
}

// ---- While it is open

/// The user moved it: there again next time.
#[tauri::command]
pub fn remember_overlay_position(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    if !is_current(&app, &window) {
        return Ok(());
    }
    let game = win::game_client_rect().ok_or("game window not found")?;
    let at = window.outer_position().map_err(|e| e.to_string())?;
    let from_corner = settings::Offset { x: at.x - game.left, y: at.y - game.top };
    settings::update(&app, |settings| {
        settings.overlay.position = Some(from_corner);
        Ok(())
    })
    .map(drop)
}

/// Something to type in was clicked in the overlay, or left: the keyboard goes to it, or back to the game.
#[tauri::command]
pub fn overlay_keyboard(window: WebviewWindow, on: bool) -> Result<(), String> {
    let me = handle(&window).ok_or("no overlay handle")?;
    set_takes_keyboard(me, on);
    put_in_front(if on { Some(me) } else { win::find_game_window() });
    Ok(())
}

/// A pinned one shows more, or less: only its height follows, down to the bottom of the game at most.
#[tauri::command]
pub fn fit_overlay_height(window: WebviewWindow, content_height: f64) -> Result<(), String> {
    let error = |e: tauri::Error| e.to_string();
    let (at, size) = (window.outer_position().map_err(error)?, window.outer_size().map_err(error)?);
    let room = win::game_client_rect().map_or(i32::MAX, |game| game.bottom() - at.y).max(1);
    let wanted = (content_height * window.scale_factor().map_err(error)?).ceil() as i32;
    let height = wanted.clamp(1, room) as u32;
    if height == size.height {
        return Ok(());
    }
    window.set_size(PhysicalSize::new(size.width, height)).map_err(error)
}

#[tauri::command]
pub fn set_overlay_pinned(app: AppHandle, window: WebviewWindow, pinned: bool) {
    if is_current(&app, &window) {
        now(&app).pinned = pinned;
        if pinned && settings::current(&app).overlay.pinned_stays {
            make_spare(&app);
        }
    } else if !pinned {
        // On its own, it has nothing else to show.
        discard(&app, &window);
    }
}

/// What the watching thread sees, each time it looks.
#[derive(Clone, Copy)]
struct Seen {
    mouse: (i32, i32),
    button: bool,
    overlay: Rect,
    /// The overlay is in front, or the game. Neither: another program is.
    overlay_in_front: bool,
    game_in_front: bool,
    pinned: bool,
    /// A key that keeps the overlay open is held.
    held: bool,
}

/// Decides when the overlay closes.
struct Watch {
    /// How far the mouse may go; None: anywhere.
    leash: Option<f64>,
    /// Where the mouse is measured from.
    from: (i32, i32),
    button: bool,
    /// The button went down on the overlay: it is being moved, or resized, past its edges at times.
    dragging: bool,
    overlay: Rect,
}

impl Watch {
    fn look(&mut self, seen: Seen) -> Option<&'static str> {
        let clicked = seen.button && !self.button;
        self.button = seen.button;
        // Refitted to what it shows, the overlay may leave a mouse that didn't move: measured anew.
        let refitted = std::mem::replace(&mut self.overlay, seen.overlay) != seen.overlay;
        if seen.pinned || refitted {
            self.from = seen.mouse;
        }
        if seen.pinned {
            return None;
        }
        if !seen.game_in_front && !seen.overlay_in_front {
            return Some("another window is in front");
        }
        let inside = seen.overlay.holds(seen.mouse);
        if clicked && !inside {
            return Some("a click elsewhere");
        }
        self.dragging = seen.button && (self.dragging || clicked);
        if self.dragging {
            self.from = seen.mouse;
            return None;
        }
        let far = || {
            let (x, y) = (seen.mouse.0 - self.from.0, seen.mouse.1 - self.from.1);
            self.leash.is_some_and(|leash| f64::from(x).hypot(f64::from(y)) > leash)
        };
        (!inside && !seen.overlay_in_front && !seen.held && far()).then_some("the mouse went away")
    }
}

fn watch(app: &AppHandle, me: isize, showing: u64, anchor: Anchor, scale: f64) {
    let settings = settings::current(app);
    let keep_open = keys_that_hold(&settings, &anchor);
    let button = || win::is_key_down(VK_LBUTTON) || win::is_key_down(VK_RBUTTON);
    let mut watch = Watch {
        leash: (!anchor.sticky).then_some(LEASH * scale),
        from: anchor.cursor,
        button: button(), // Down already: not a click.
        dragging: false,
        overlay: win::window_rect(me).into(),
    };
    loop {
        sleep(LOOK_EVERY);
        let pinned = {
            let now = now(app);
            if now.showing != showing {
                return;
            }
            now.pinned
        };
        let Some(game) = win::find_game_window() else { return dismiss_without_game(app) };
        let front = win::foreground();
        let why = watch.look(Seen {
            mouse: win::cursor_pos(),
            button: button(),
            overlay: win::window_rect(me).into(),
            overlay_in_front: front == me,
            game_in_front: front == game.0 as isize,
            pinned,
            held: crate::mod_check_repeating() || keep_open.iter().any(is_held),
        });
        if let Some(why) = why {
            say(format_args!("closes: {why}"));
            if now(app).showing == showing {
                hide(app);
            }
            return;
        }
    }
}

/// The key made for it, and the one that opened the overlay, for as long as it isn't let go.
fn keys_that_hold(settings: &Settings, anchor: &Anchor) -> Vec<Binding> {
    let openers = |keys: &Shortcuts| match (anchor.trade, anchor.sticky) {
        (true, true) => vec![keys.trade_search.clone()],
        (true, false) => vec![keys.trade_site.clone()],
        (false, false) => vec![keys.mod_check.clone()],
        (false, true) => [&keys.mod_check_sticky, &keys.compare, &keys.advanced_crafting, &keys.advanced_trading].map(Binding::clone).to_vec(),
    };
    [&settings.shortcuts, &settings.alt_shortcuts]
        .into_iter()
        .flat_map(|keys| [openers(keys), vec![keys.keep_open.clone()]].concat())
        .filter(Binding::is_set)
        .collect()
}

/// As hotkeys.rs has it: the copy lets go of keys the user still holds, and the game never sees a mouse
/// button used as a shortcut.
fn is_held(key: &Binding) -> bool {
    if key.is_mouse() { crate::hotkeys::action_button_held() } else { crate::hotkeys::key_held(key.vk as u16) }
}

// ---- Closing

#[tauri::command]
pub fn hide_overlay(app: AppHandle, window: WebviewWindow) {
    if is_current(&app, &window) {
        hide(&app);
    } else {
        discard(&app, &window);
    }
}

fn discard(app: &AppHandle, window: &WebviewWindow) {
    now(app).ready.remove(window.label());
    let _ = window.close();
}

pub fn hide(app: &AppHandle) {
    crate::labels::hide_labels(app.clone());
    let label = {
        let mut now = now(app);
        now.closed();
        now.current.clone()
    };
    let _ = app.emit("overlay-hidden", &label);
    if let Some(window) = app.get_webview_window(&label).as_ref().and_then(handle) {
        set_shown(window, false);
    }
}

/// The game has closed: nothing of it stays, not even what is pinned, which nothing watches.
pub fn dismiss_without_game(app: &AppHandle) {
    if win::find_game_window().is_some() || !now(app).game_gone() {
        return;
    }
    hide(app);
    all(app).iter().filter_map(handle).for_each(|window| set_shown(window, false));
    let _ = app.emit("overlay-hidden", None::<String>);
}

// ---- Out of the way of a screen read

/// What was put away, to be shown again.
pub struct HiddenCapture {
    windows: Vec<isize>,
    showing: u64,
}

impl HiddenCapture {
    pub fn is_empty(&self) -> bool {
        self.windows.is_empty()
    }
}

/// For the time of a picture of the screen, or Garimpo would read itself. Nothing else changes.
pub fn hide_for_capture(app: &AppHandle) -> HiddenCapture {
    let showing = now(app).showing;
    let mut over_the_game = all(app);
    over_the_game.extend(app.get_webview_window(crate::labels::LABELS));
    // SAFETY: takes any handle.
    let seen = over_the_game.iter().filter_map(handle).filter(|window| unsafe { IsWindowVisible(*window) }.as_bool());
    let windows = seen.inspect(|window| set_shown(*window, false)).map(|window| window.0 as isize).collect();
    HiddenCapture { windows, showing }
}

/// Unless the overlay was closed, or opened, meanwhile.
pub fn show_after_capture(app: &AppHandle, hidden: &HiddenCapture) {
    if now(app).showing != hidden.showing || win::find_game_window().is_none() {
        return;
    }
    // A pinned one may be gone: its number could be another window's by now.
    for window in app.webview_windows().values().filter_map(handle) {
        if hidden.windows.contains(&(window.0 as isize)) {
            set_shown(window, true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAME: Rect = Rect { left: 100, top: 50, width: 1920, height: 1080 };
    const OVERLAY: Rect = Rect { left: 800, top: 50, width: 400, height: 500 };
    const ON_ITEM: (i32, i32) = (1700, 600);

    fn anchor(x: i32) -> Anchor {
        Anchor { cursor: (x, 600), game: GAME, sticky: false, trade: false }
    }
    fn watching() -> Watch {
        Watch { leash: Some(LEASH), from: ON_ITEM, button: false, dragging: false, overlay: OVERLAY }
    }
    fn seen(mouse: (i32, i32)) -> Seen {
        Seen { mouse, button: false, overlay: OVERLAY, overlay_in_front: false, game_in_front: true, pinned: false, held: false }
    }

    #[test]
    fn opens_beside_the_panel_the_mouse_is_on() {
        let panel = 1080 * 37 / 60;
        assert_eq!(place((400, 500), &anchor(1700), None, &[]), Rect { left: 2020 - panel - 400, top: 50, width: 400, height: 500 });
        assert_eq!(place((400, 500), &anchor(300), None, &[]).left, 100 + panel);
    }

    #[test]
    fn stays_within_the_game_whatever_was_chosen() {
        assert_eq!(place((400, 500), &anchor(300), Some((5000, -30)), &[]), Rect { left: 1620, top: 50, width: 400, height: 500 });
        assert_eq!(place((4000, 4000), &anchor(300), Some((10, 10)), &[]), GAME);
        let minimized = Anchor { game: Rect { width: 0, height: 0, ..GAME }, ..anchor(300) };
        assert_eq!(place((400, 500), &minimized, None, &[]), Rect { width: 1, height: 1, ..GAME });
    }

    #[test]
    fn covers_no_pinned_one() {
        let at = |others: &[Rect]| place((400, 500), &anchor(300), Some((700, 0)), others).left;
        assert_eq!(at(&[OVERLAY]), 1200);
        // One more on its right: past both.
        assert_eq!(at(&[OVERLAY, Rect { left: 1200, ..OVERLAY }]), 1600);
        // No room on the right.
        assert_eq!(at(&[Rect { width: 1000, ..OVERLAY }]), 400);
    }

    #[test]
    fn closes_once_the_mouse_is_far_enough() {
        let mut watch = watching();
        assert_eq!(watch.look(seen((1720, 620))), None);
        assert_eq!(watch.look(seen((900, 100))), None, "on the overlay");
        assert!(watch.look(seen((1760, 600))).is_some());
    }

    #[test]
    fn the_mouse_may_go_when_a_key_is_held_or_the_overlay_was_opened_to_stay() {
        assert_eq!(watching().look(Seen { held: true, ..seen((300, 300)) }), None);
        assert_eq!(Watch { leash: None, ..watching() }.look(seen((300, 300))), None);
        assert_eq!(watching().look(Seen { overlay_in_front: true, game_in_front: false, ..seen((300, 300)) }), None);
    }

    #[test]
    fn a_click_elsewhere_closes_but_not_the_one_that_was_down_already() {
        let down = Seen { button: true, ..seen(ON_ITEM) };
        assert!(Watch { leash: None, ..watching() }.look(down).is_some());
        assert_eq!(Watch { button: true, ..watching() }.look(down), None);
        assert_eq!(watching().look(Seen { button: true, ..seen((900, 100)) }), None);
    }

    #[test]
    fn a_drag_may_leave_the_overlay_and_counts_from_where_it_ends() {
        let mut watch = watching();
        assert_eq!(watch.look(Seen { button: true, ..seen((810, 100)) }), None);
        assert_eq!(watch.look(Seen { button: true, ..seen((400, 100)) }), None);
        assert_eq!(watch.look(seen((410, 100))), None);
        assert!(watch.look(seen((500, 100))).is_some());
    }

    #[test]
    fn refitted_it_measures_from_where_the_mouse_is() {
        let mut watch = watching();
        assert_eq!(watch.look(seen((900, 500))), None);
        let shorter = Seen { overlay: Rect { height: 200, ..OVERLAY }, ..seen((900, 500)) };
        assert_eq!(watch.look(shorter), None);
        assert_eq!(watch.look(shorter), None);
        assert!(watch.look(Seen { mouse: (900, 550), ..shorter }).is_some());
    }

    #[test]
    fn pinned_it_stays_and_measures_from_where_it_is_unpinned() {
        let mut watch = watching();
        let elsewhere = Seen { pinned: true, game_in_front: false, button: true, ..seen((200, 900)) };
        assert_eq!(watch.look(elsewhere), None);
        assert_eq!(watch.look(seen((210, 900))), None);
    }

    #[test]
    fn another_program_in_front_closes_it() {
        assert!(watching().look(Seen { game_in_front: false, ..seen(ON_ITEM) }).is_some());
    }

    #[test]
    fn another_window_takes_over_only_when_it_is_ready() {
        let mut now = OverlayState::default().0.into_inner().unwrap();
        (now.visible, now.pinned, now.spare) = (true, true, Some("overlay-1".into()));
        assert!(!now.move_on());
        assert_eq!((now.current.as_str(), now.pinned, now.showing), (FIRST, true, 0));
        now.ready.insert("overlay-1".into());
        assert!(now.move_on());
        assert_eq!((now.current.as_str(), now.pinned, now.visible, now.spare.is_none(), now.showing), ("overlay-1", false, false, true, 1));
    }

    #[test]
    fn a_closed_game_closes_the_overlay_once() {
        let mut now = OverlayState::default().0.into_inner().unwrap();
        assert!(!now.game_gone());
        (now.anchor, now.visible, now.pinned) = (Some(anchor(0)), true, true);
        assert!(now.game_gone());
        assert_eq!((now.visible, now.pinned, now.showing), (false, false, 1));
        assert!(!now.game_gone());
    }
}
