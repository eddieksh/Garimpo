//! The shortcuts: keys and mouse buttons alike, seen in one place, before the game sees them.
//!
//! Windows shows every key to those who ask first (a "hook"), and each may keep it. Garimpo keeps the
//! press that is one of its shortcuts, where it is one: the game must not also cast a skill with it. All
//! the rest goes by untouched. A press does one thing, however long it is held.
//!
//! Windows waits for the hook at every key typed, in any program: it only looks things up. What is a
//! shortcut right now is worked out elsewhere, ten times a second (`refresh`).

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{LazyLock, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};
use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{VIRTUAL_KEY, VK_CONTROL, VK_LBUTTON, VK_MBUTTON, VK_MENU, VK_RBUTTON, VK_SHIFT, VK_XBUTTON1, VK_XBUTTON2};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetMessageW, HHOOK, KBDLLHOOKSTRUCT, LLKHF_INJECTED, MSG, MSLLHOOKSTRUCT, PostThreadMessageW, SetWindowsHookExW, UnhookWindowsHookEx,
    WH_KEYBOARD_LL, WH_MOUSE_LL, WM_APP, WM_KEYDOWN, WM_KEYUP, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_MOUSEHWHEEL, WM_MOUSEWHEEL,
    WM_RBUTTONDOWN, WM_RBUTTONUP, WM_SYSKEYDOWN, WM_SYSKEYUP, WM_XBUTTONDOWN, WM_XBUTTONUP,
};

use crate::names_key::{self, NamesKey};
use crate::settings::{self, Binding, Settings, Shortcuts};
use crate::win::{self, is_key_down};
use crate::item_check::{self, Show};
use crate::{debug, labels, overlay, screen_read};

/// On the keys Garimpo itself sends (item_copy.rs), which are not the user's. Those of a mouse's own
/// software are, though Windows says of both that no keyboard made them.
pub const OURS: usize = 0x6761_7269;
/// Held, a key comes again every few hundredths of a second, after half a second or one at first. Later
/// than this, it was let go unseen (the lock screen), and is a new press.
const FORGOTTEN: Duration = Duration::from_millis(1500);

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Action {
    /// Copies the item under the mouse, and shows it; `sticky`: until it is closed.
    Item { sticky: bool, show: Show },
    ScreenRead,
    CloseOverlay,
    BuyOffer,
    DismissOffer,
    Hideout,
    Notepad,
    ShowWindow,
}

impl Action {
    /// Opening the window does nothing in the game: the key goes on to whatever else it is for.
    fn is_shared(self, key: &Binding) -> bool {
        self == Self::ShowWindow && !key.is_mouse()
    }
}

// ---- Which are shortcuts now

/// What decides it, besides the settings.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Scene {
    game_in_front: bool,
    overlay_in_front: bool,
    overlay_shown: bool,
    offer_shown: bool,
}

/// In order: when two actions have the same key, the first one gets it. Escape, for one, puts away an
/// offer, then the overlay.
fn shortcuts(settings: &Settings, scene: Scene) -> Vec<(Binding, Action)> {
    let playing = scene.game_in_front || scene.overlay_in_front;
    let item = |sticky, show| Action::Item { sticky, show };
    let of = |keys: &Shortcuts| {
        [
            (playing && scene.offer_shown, &keys.buy_offer, Action::BuyOffer),
            (playing && scene.offer_shown, &keys.dismiss_offer, Action::DismissOffer),
            (playing, &keys.mod_check, item(false, Show::Item)),
            (playing, &keys.mod_check_sticky, item(true, Show::Item)),
            (playing, &keys.trade_search, item(true, Show::Price)),
            (playing, &keys.trade_site, item(false, Show::Site)),
            (playing, &keys.compare, item(true, Show::Compare)),
            (playing, &keys.advanced_crafting, item(true, Show::Craft)),
            (playing, &keys.advanced_trading, item(true, Show::Search)),
            (playing && settings.screen_read, &keys.screen_read, Action::ScreenRead),
            // Typed in the game's chat: only when it is the game that would get it.
            (scene.game_in_front && settings.chat_commands, &keys.hideout, Action::Hideout),
            (playing && scene.overlay_shown, &keys.close_overlay, Action::CloseOverlay),
            (true, &keys.notepad, Action::Notepad),
            (true, &keys.show_window, Action::ShowWindow),
        ]
        .into_iter()
        .filter(|(now, key, _)| *now && key.is_set())
        .map(|(_, key, action)| (key.clone(), action))
        .collect::<Vec<_>>()
    };
    [of(&settings.shortcuts), of(&settings.alt_shortcuts)].concat()
}

static ACTIVE: Mutex<Vec<(Binding, Action)>> = Mutex::new(Vec::new());

fn active() -> MutexGuard<'static, Vec<(Binding, Action)>> {
    ACTIVE.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// Works out the shortcuts there are now. pulse.rs calls it.
pub fn refresh(app: &AppHandle) {
    static BEFORE: Mutex<Option<Scene>> = Mutex::new(None);
    let scene = Scene {
        game_in_front: win::is_game_focused(),
        overlay_in_front: overlay::is_focused(app),
        overlay_shown: overlay::is_visible(app),
        offer_shown: crate::hunter::showing(),
    };
    let now = shortcuts(&settings::current(app), scene);
    *active() = now;
    let before = BEFORE.lock().unwrap_or_else(|broken| broken.into_inner()).replace(scene);
    if before == Some(scene) {
        return;
    }
    debug::line(format!("[keys] {scene:?}"));
    if scene.game_in_front && !before.is_some_and(|before| before.game_in_front) {
        ask_again();
    }
}

/// For the recording of a problem.
pub fn log_registered(_app: &AppHandle) {
    let list: Vec<String> = active().iter().map(|(key, action)| format!("{} ({action:?})", key.label)).collect();
    debug::line(format!("[keys] shortcuts now: {}", list.join(", ")));
}

// ---- What is held

struct Held {
    last: Instant,
    /// A shortcut kept from the other programs: its repeats are too.
    kept: bool,
}

/// By Windows' number for the key, or the mouse button.
#[derive(Default)]
struct Keys {
    held: HashMap<u32, Held>,
    /// Let go by the item copy, for the game, while the user still holds them.
    let_go: HashSet<u32>,
}

#[derive(Debug, Default, PartialEq)]
struct Answer {
    act: Option<Action>,
    /// Not for the other programs.
    keep: bool,
    /// The user did something to the page the price labels are on: they may be wrong from now on.
    touches_page: bool,
}

impl Keys {
    fn down(&mut self, key: u32, now: Instant, shortcut: impl FnOnce() -> Option<(Action, bool)>) -> Answer {
        if let Some(held) = self.held.get_mut(&key)
            && now.duration_since(held.last) <= FORGOTTEN
        {
            held.last = now;
            return Answer { keep: held.kept, ..Answer::default() };
        }
        let found = shortcut();
        let kept = found.is_some_and(|(_, shared)| !shared);
        self.held.insert(key, Held { last: now, kept });
        let act = found.map(|(action, _)| action);
        Answer { act, keep: kept, touches_page: act != Some(Action::ScreenRead) && !is_modifier(key) }
    }

    /// True: its press was kept, so nobody else knows of it.
    fn up(&mut self, key: u32) -> bool {
        self.let_go.remove(&either_side(key));
        self.held.remove(&key).is_some_and(|held| held.kept)
    }
}

/// Ctrl, Alt and Shift come with their side; a shortcut has neither.
fn either_side(key: u32) -> u32 {
    match key {
        0xA0..=0xA5 => 0x10 + (key - 0xA0) / 2,
        _ => key,
    }
}

/// Alone, these do nothing to a page. The last two are the Windows keys.
fn is_modifier(key: u32) -> bool {
    matches!(either_side(key), 0x10..=0x12 | 0x5B | 0x5C)
}

static KEYS: LazyLock<Mutex<Keys>> = LazyLock::new(Mutex::default);

fn keys() -> MutexGuard<'static, Keys> {
    KEYS.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// By the user: Windows only knows of what reached it. Ctrl, Alt and Shift: either one.
pub fn key_held(key: u16) -> bool {
    let known = {
        let keys = keys();
        let key = u32::from(key);
        keys.let_go.contains(&key) || keys.held.get(&key).is_some_and(|held| held.kept)
    };
    known || is_key_down(VIRTUAL_KEY(key))
}

/// The item copy is about to let go of this key.
pub fn released_by_copy(key: u16) {
    // Without the hook, nothing would tell when the user lets go of it.
    if HOOK_THREAD.load(Ordering::SeqCst) != 0 {
        keys().let_go.insert(u32::from(key));
    }
}

pub fn forget_released_keys() {
    keys().let_go.clear();
}

// ---- Listening

static APP: OnceLock<AppHandle> = OnceLock::new();
/// Windows' number for the thread that listens; 0: none does.
static HOOK_THREAD: AtomicU32 = AtomicU32::new(0);

/// The thread is only there to listen: Windows calls it for each key, wherever it is typed.
pub fn start(app: AppHandle) {
    let _ = APP.set(app);
    std::thread::spawn(|| {
        let mut hooks = listen();
        if hooks.is_empty() {
            return;
        }
        // SAFETY: takes nothing.
        HOOK_THREAD.store(unsafe { GetCurrentThreadId() }, Ordering::SeqCst);
        let mut message = MSG::default();
        // SAFETY: `message` is written to. The hooks are this thread's own.
        while unsafe { GetMessageW(&mut message, None, 0, 0) }.as_bool() {
            if message.message == WM_APP {
                let old = std::mem::replace(&mut hooks, listen());
                old.into_iter().for_each(|hook| drop(unsafe { UnhookWindowsHookEx(hook) }));
            }
        }
    });
}

fn listen() -> Vec<HHOOK> {
    let hook = |name, made: windows::core::Result<HHOOK>| made.inspect_err(|error| crate::log::line(format!("Shortcuts: no {name} ({error})."))).ok();
    // SAFETY: both functions are here for as long as the program is.
    let made = unsafe { [hook("keys", SetWindowsHookExW(WH_KEYBOARD_LL, Some(on_keyboard), None, 0)), hook("mouse", SetWindowsHookExW(WH_MOUSE_LL, Some(on_mouse), None, 0))] };
    made.into_iter().flatten().collect()
}

/// Windows stops asking, and says nothing, once an answer took too long: a computer busy starting the
/// game is enough. And the last to ask is told first. So Garimpo asks anew when the game comes in front.
fn ask_again() {
    let thread = HOOK_THREAD.load(Ordering::SeqCst);
    if thread != 0 {
        // SAFETY: numbers only.
        let _ = unsafe { PostThreadMessageW(thread, WM_APP, WPARAM(0), LPARAM(0)) };
    }
}

const KEPT: LRESULT = LRESULT(1);

unsafe extern "system" fn on_keyboard(code: i32, message: WPARAM, about: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: what Windows gives with a key, for the time of this call.
        let (key, flags, from) = unsafe {
            let about = &*(about.0 as *const KBDLLHOOKSTRUCT);
            (about.vkCode, about.flags, about.dwExtraInfo)
        };
        let by_hand = !flags.contains(LLKHF_INJECTED);
        if from != OURS {
            match message.0 as u32 {
                WM_KEYDOWN | WM_SYSKEYDOWN => {
                    if by_hand && key == names_key::NAMES_KEY {
                        names_shown();
                    }
                    if pressed(key) {
                        return KEPT;
                    }
                }
                WM_KEYUP | WM_SYSKEYUP => {
                    if by_hand && key == names_key::NAMES_KEY {
                        names_key().up();
                    }
                    // Goes on even when its press was kept: a key let go twice harms nothing, and one never
                    // let go is stuck.
                    keys().up(key);
                }
                _ => {}
            }
        }
    }
    // SAFETY: as it came.
    unsafe { CallNextHookEx(None, code, message, about) }
}

unsafe extern "system" fn on_mouse(code: i32, message: WPARAM, about: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: what Windows gives with the mouse, for the time of this call.
        let (data, from) = unsafe {
            let about = &*(about.0 as *const MSLLHOOKSTRUCT);
            (about.mouseData >> 16, about.dwExtraInfo)
        };
        let side = if data == 1 { VK_XBUTTON1 } else { VK_XBUTTON2 };
        let (button, down) = match message.0 as u32 {
            WM_LBUTTONDOWN => (Some(VK_LBUTTON), true),
            WM_RBUTTONDOWN => (Some(VK_RBUTTON), true),
            WM_MBUTTONDOWN => (Some(VK_MBUTTON), true),
            WM_XBUTTONDOWN => (Some(side), true),
            WM_LBUTTONUP => (Some(VK_LBUTTON), false),
            WM_RBUTTONUP => (Some(VK_RBUTTON), false),
            WM_MBUTTONUP => (Some(VK_MBUTTON), false),
            WM_XBUTTONUP => (Some(side), false),
            _ => (None, false),
        };
        if matches!(message.0 as u32, WM_MOUSEWHEEL | WM_MOUSEHWHEEL) {
            labels::note_input();
        }
        if let Some(button) = button.filter(|_| from != OURS) {
            let button = u32::from(button.0);
            // A button has no repeats: one that is down again was let go unseen.
            let kept = if down { keys().held.remove(&button); pressed(button) } else { keys().up(button) };
            if kept {
                return KEPT;
            }
        }
    }
    // SAFETY: as it came.
    unsafe { CallNextHookEx(None, code, message, about) }
}

/// True: nobody else gets it.
fn pressed(key: u32) -> bool {
    // Before `keys()` is taken, which this looks at too.
    let held = [VK_CONTROL, VK_MENU, VK_SHIFT].map(|modifier| key_held(modifier.0));
    let answer = keys().down(key, Instant::now(), || find(&active(), key, held));
    if answer.touches_page {
        labels::note_input();
    }
    if let (Some(action), Some(app)) = (answer.act, APP.get()) {
        debug::line(format!("[keys] {action:?}"));
        let app = app.clone();
        std::thread::spawn(move || run(&app, action));
    }
    answer.keep
}

/// `held`: Ctrl, Alt, Shift. All those of the shortcut, and no other. Tells whether the key is shared.
fn find(active: &[(Binding, Action)], key: u32, held: [bool; 3]) -> Option<(Action, bool)> {
    active.iter().find(|(binding, _)| binding.vk == key && ["Ctrl", "Alt", "Shift"].map(|name| binding.has(name)) == held).map(|(binding, action)| (*action, action.is_shared(binding)))
}

fn names_key() -> MutexGuard<'static, NamesKey> {
    static NAMES: Mutex<NamesKey> = Mutex::new(NamesKey::new());
    NAMES.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// The key that shows the names of the items on the ground: the game's own, only watched.
fn names_shown() {
    if let Some(app) = APP.get().filter(|_| names_key().down(Instant::now())) {
        labels::names_key_pressed();
        std::thread::spawn(|| screen_read::on_names_shown(app));
    }
}

fn run(app: &AppHandle, action: Action) {
    match action {
        Action::Item { sticky, show } => item_check::on_shortcut(app, sticky, show),
        Action::ScreenRead => screen_read::on_shortcut(app),
        Action::CloseOverlay => overlay::hide(app),
        Action::BuyOffer => crate::hunter::buy(app),
        Action::DismissOffer => crate::hunter::dismiss(app),
        Action::Hideout => {
            if let Err(error) = crate::chat_command::send("/hideout") {
                debug::line(format!("[chat] /hideout: {error}"));
            }
        }
        Action::ShowWindow => crate::tray::show_main_window(app),
        Action::Notepad => {
            crate::tray::show_main_window(app);
            let _ = app.emit_to(crate::tray::MAIN_LABEL, "open-notepad", ());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const V: u32 = 0x56;
    const ESCAPE: u32 = 0x1B;
    const PLAYING: Scene = Scene { game_in_front: true, overlay_in_front: false, overlay_shown: false, offer_shown: false };
    const ITEM: Action = Action::Item { sticky: false, show: Show::Item };
    const ALT: [bool; 3] = [false, true, false];
    const NONE: [bool; 3] = [false; 3];

    fn at(ms: u64) -> Instant {
        static START: LazyLock<Instant> = LazyLock::new(Instant::now);
        *START + Duration::from_millis(ms)
    }
    fn actions(settings: &Settings, scene: Scene) -> Vec<Action> {
        shortcuts(settings, scene).into_iter().map(|(_, action)| action).collect()
    }

    #[test]
    fn one_press_acts_once_and_its_repeats_reach_nobody() {
        let mut keys = Keys::default();
        assert_eq!(keys.down(V, at(0), || Some((ITEM, false))), Answer { act: Some(ITEM), keep: true, touches_page: true });
        // Alt was let go first: V alone, for Windows, and still the same press.
        for ms in [500, 530, 560] {
            assert_eq!(keys.down(V, at(ms), || panic!("not a new press")), Answer { keep: true, ..Answer::default() });
        }
        assert!(keys.up(V));
        assert_eq!(keys.down(V, at(600), || None), Answer { act: None, keep: false, touches_page: true });
        assert!(!keys.up(V));
    }

    #[test]
    fn a_key_let_go_unseen_is_not_stuck() {
        let mut keys = Keys::default();
        keys.down(V, at(0), || Some((ITEM, false)));
        assert_eq!(keys.down(V, at(5000), || Some((ITEM, false))).act, Some(ITEM));
        assert!(!keys.down(V, at(9000), || None).keep);
    }

    #[test]
    fn keys_are_held_each_on_its_own() {
        let mut keys = Keys::default();
        keys.down(V, at(0), || Some((ITEM, false)));
        keys.down(5, at(10), || Some((Action::ScreenRead, false)));
        assert!(keys.up(V));
        assert!(keys.up(5) && !keys.up(5));
    }

    #[test]
    fn what_the_copy_lets_go_is_held_until_either_side_is_up() {
        let mut keys = Keys::default();
        keys.let_go.insert(0x12);
        keys.up(V);
        assert!(keys.let_go.contains(&0x12));
        keys.up(0xA5);
        assert!(keys.let_go.is_empty());
    }

    #[test]
    fn a_key_that_opens_the_window_goes_on_to_the_others() {
        let mut settings = Settings::default();
        settings.shortcuts.show_window = Binding { code: "F5".into(), vk: 0x74, modifiers: vec![], label: "F5".into() };
        let active = shortcuts(&settings, Scene::default());
        assert_eq!(find(&active, 0x74, NONE), Some((Action::ShowWindow, true)));
        let mut keys = Keys::default();
        assert!(!keys.down(0x74, at(0), || find(&active, 0x74, NONE)).keep);
        assert_eq!(keys.down(0x74, at(500), || find(&active, 0x74, NONE)), Answer::default(), "held, it opens once");
        // A mouse button is kept: the click would land somewhere.
        settings.shortcuts.show_window = Binding { code: "MouseBack".into(), vk: 5, modifiers: vec![], label: String::new() };
        assert_eq!(find(&shortcuts(&settings, Scene::default()), 5, NONE), Some((Action::ShowWindow, false)));
    }

    #[test]
    fn a_shortcut_is_its_modifiers_and_no_other() {
        let active = shortcuts(&Settings::default(), PLAYING);
        assert_eq!(find(&active, V, ALT), Some((ITEM, false)));
        for held in [NONE, [true, true, false], [false, true, true], [true, false, false]] {
            assert_eq!(find(&active, V, held), None, "{held:?}");
        }
    }

    #[test]
    fn nothing_is_taken_from_other_programs() {
        assert_eq!(actions(&Settings::default(), Scene { overlay_shown: true, offer_shown: true, ..Scene::default() }), []);
    }

    #[test]
    fn escape_is_the_games_own_when_there_is_nothing_to_close() {
        let settings = Settings::default();
        let escape = |scene| find(&shortcuts(&settings, scene), ESCAPE, NONE).map(|(action, _)| action);
        assert_eq!(escape(PLAYING), None);
        assert_eq!(escape(Scene { overlay_shown: true, ..PLAYING }), Some(Action::CloseOverlay));
        assert_eq!(escape(Scene { overlay_shown: true, offer_shown: true, ..PLAYING }), Some(Action::DismissOffer));
    }

    #[test]
    fn chat_and_screen_reading_wait_to_be_turned_on() {
        let mut settings = Settings::default();
        (settings.chat_commands, settings.screen_read) = (false, false);
        let has = |settings: &Settings, scene| [Action::Hideout, Action::ScreenRead].map(|action| actions(settings, scene).contains(&action));
        assert_eq!(has(&settings, PLAYING), [false, false]);
        (settings.chat_commands, settings.screen_read) = (true, true);
        assert_eq!(has(&settings, PLAYING), [true, true]);
        assert_eq!(has(&settings, Scene { game_in_front: false, overlay_in_front: true, ..PLAYING }), [false, true], "the overlay has no chat");
    }

    #[test]
    fn the_second_keys_do_the_same() {
        let mut settings = Settings::default();
        settings.alt_shortcuts.mod_check = Binding { code: "MouseBack".into(), vk: 5, modifiers: vec!["Ctrl".into()], label: String::new() };
        assert_eq!(find(&shortcuts(&settings, PLAYING), 5, [true, false, false]), Some((ITEM, false)));
    }

    #[test]
    fn only_what_may_change_the_page_touches_it() {
        let touches = |key, action: Option<Action>| Keys::default().down(key, at(0), || action.map(|a| (a, false))).touches_page;
        for key in [ESCAPE, 0x09, 0x49, 0x74, 1, 2] {
            assert!(touches(key, None), "{key:#x}");
        }
        for key in [0x10, 0x11, 0x12, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5, 0x5B, 0x5C] {
            assert!(!touches(key, None), "{key:#x}");
        }
        assert!(!touches(0x42, Some(Action::ScreenRead)));
    }
}
