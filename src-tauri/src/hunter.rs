//! Deal hunter: the trade site's live searches for the items the user chose, and the alert shown
//! over the game when one is sold far under its price (found by the main window, src/hunter).
//!
//! Nothing here travels, buys or types by itself. An alert only waits for the user's key: one press,
//! one request to travel to that seller's hideout, as the trade site's own button sends. The user
//! buys the item themselves in the game.
//!
//! Off by default, needs the user's trade-site login, and only searches while the game is open.

use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tokio_tungstenite::tungstenite::{self, Message, client::IntoClientRequest, http::HeaderValue};
use windows::Win32::Foundation::HWND;
use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_MEMORY, SND_NODEFAULT};
use windows::Win32::UI::WindowsAndMessaging::{
    GWL_EXSTYLE, GetWindowLongPtrW, HWND_TOPMOST, SW_HIDE, SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT,
};
use windows::core::PCWSTR;

use crate::hunter_core::{Alerts, Closed, Live, Offer, Refusal, backoff, closed, open_live, out_of_step, parse_live, refusal};
use crate::trade::Site;
use crate::{debug, settings, trade, trade_session, win};

/// The live search left www.pathofexile.com with the game's 1.0: that address still accepts the
/// connection, then closes it.
const SITE: Site = Site::Poe2;
const LOGIN_NEEDED: &str = "Log in to pathofexile2.com first.";
/// Read by src/hunter/state.ts.
const LOGIN_REFUSED: &str = "pathofexile2.com refused the login: log in again.";
const GAVE_UP: &str = "The trade site keeps closing the connection. Untick the item and tick it again to retry.";
/// The account's limit, when the site doesn't say for how long: an hour, as players report.
const LIMITED_FOR: u64 = 3600;
const WINDOW: &str = "offer";
/// Live searches at once (the site allows about twenty).
const WATCHES_MAX: usize = 10;
const PING_EVERY: Duration = Duration::from_secs(30);
/// Nothing heard for this long, not even the answer to a ping: the connection is dead.
const SILENCE_MAX: Duration = Duration::from_secs(100);
const NOTE_FOR: Duration = Duration::from_secs(5);
/// The alert's size, in logical pixels (as in tauri.conf.json).
const SIZE: (f64, f64) = (460.0, 132.0);

static ALERTS: Mutex<Alerts> = Mutex::new(Alerts::new());
/// How the last travel went, shown a moment in the alert's place.
static NOTE: Mutex<Option<(String, Instant)>> = Mutex::new(None);
static VISIBLE: AtomicBool = AtomicBool::new(false);
static CHIME: &[u8] = include_bytes!("../sounds/offer.wav");

/// When live searches were opened, the failed ones too.
static OPENS: Mutex<VecDeque<Instant>> = Mutex::new(VecDeque::new());

/// The running live searches, by watch id, each with what it searches.
type Tasks = HashMap<String, (String, JoinHandle<()>)>;
static TASKS: Mutex<Option<Tasks>> = Mutex::new(None);

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

/// What to search for one watch.
#[derive(Clone, Deserialize)]
pub struct WatchQuery {
    id: String,
    query: Value,
}

#[derive(Clone, Serialize)]
struct Status<'a> {
    id: &'a str,
    /// "connecting", "watching", "paused" (game closed), "waiting" (site's limit), "retrying" or "stopped".
    state: &'a str,
    message: String,
    /// What the site gave as a reason, as is.
    detail: String,
}

fn status(app: &AppHandle, id: &str, state: &str, message: impl Into<String>) {
    status_with(app, id, state, message, String::new());
}

fn status_with(app: &AppHandle, id: &str, state: &str, message: impl Into<String>, detail: String) {
    let message = message.into();
    debug::line(format!("[hunter] {id}: {state} {message} {detail}"));
    let _ = app.emit_to("main", "hunter-status", Status { id, state, message, detail });
}

/// Makes the running live searches those given: the others stop, the new ones start, and the ones
/// that didn't change keep their connection. An empty list stops them all.
#[tauri::command]
pub fn hunter_sync(app: AppHandle, league: String, watches: Vec<WatchQuery>) -> Result<(), String> {
    if watches.len() > WATCHES_MAX {
        return Err(format!("at most {WATCHES_MAX} items at once"));
    }
    let mut tasks = lock(&TASKS);
    let tasks = tasks.get_or_insert_with(HashMap::new);
    let key = |w: &WatchQuery| format!("{league}\n{}", w.query);
    tasks.retain(|id, (running, task)| {
        let keep = watches.iter().any(|w| w.id == *id && key(w) == *running) && !task.inner().is_finished();
        if !keep {
            task.abort();
        }
        keep
    });
    if watches.is_empty() {
        lock(&ALERTS).clear();
    }
    for watch in watches {
        if tasks.contains_key(&watch.id) {
            continue;
        }
        let task = tauri::async_runtime::spawn(run(app.clone(), league.clone(), watch.clone()));
        tasks.insert(watch.id.clone(), (key(&watch), task));
    }
    Ok(())
}

/// Why a connection ended.
enum End {
    Stop(String),
    Wait(u64),
    /// Why, and the site's own reason.
    Retry(String, String),
    Restarting,
    GameClosed,
}

fn retry(why: impl Into<String>) -> End {
    End::Retry(why.into(), String::new())
}

fn ended(error: String) -> End {
    match refusal(&error) {
        Refusal::Wait(secs) => End::Wait(secs),
        Refusal::Stop if error.contains("answered 401") => End::Stop(LOGIN_REFUSED.into()),
        Refusal::Stop => End::Stop(error),
        Refusal::Retry => retry(error),
    }
}

async fn run(app: AppHandle, league: String, watch: WatchQuery) {
    let id = &watch.id;
    let mut failures = 0;
    loop {
        if win::find_game_window().is_none() {
            status(&app, id, "paused", "");
            while win::find_game_window().is_none() {
                tokio::time::sleep(Duration::from_secs(3)).await;
            }
        }
        let started = Instant::now();
        match connect_and_listen(&app, &league, &watch).await {
            End::GameClosed => {}
            End::Stop(error) => return status(&app, id, "stopped", error),
            End::Wait(secs) => {
                status(&app, id, "waiting", secs.to_string());
                tokio::time::sleep(Duration::from_secs(secs + 1)).await;
            }
            End::Restarting => {
                status(&app, id, "retrying", "the trade site is restarting");
                tokio::time::sleep(Duration::from_secs(30)).await;
            }
            End::Retry(why, detail) => {
                // A connection that held was a good one: the count starts again.
                if started.elapsed() > Duration::from_secs(120) {
                    failures = 0;
                }
                let Some(pause) = backoff(failures) else { return status_with(&app, id, "stopped", GAVE_UP, detail) };
                status_with(&app, id, "retrying", why, detail);
                tokio::time::sleep(pause).await;
                failures += 1;
            }
        }
    }
}

async fn connect_and_listen(app: &AppHandle, league: &str, watch: &WatchQuery) -> End {
    let id = &watch.id;
    status(app, id, "connecting", "");
    let Some(session) = trade_session::get(app, SITE) else {
        return End::Stop(LOGIN_NEEDED.into());
    };
    let search_id = match trade::search(app, SITE, league, &watch.query).await {
        Ok(found) => found["id"].as_str().unwrap_or_default().to_string(),
        Err(e) => return ended(e),
    };
    if !crate::hunter_core::valid_id(&search_id) {
        return retry("the trade site gave no search");
    }
    let request = match live_request(league, &search_id, &session) {
        Ok(request) => request,
        Err(e) => return End::Stop(e),
    };
    if let Err(secs) = open_live(&mut lock(&OPENS), Instant::now()) {
        return End::Wait(secs);
    }
    let mut socket = match tokio::time::timeout(Duration::from_secs(15), tokio_tungstenite::connect_async(request)).await {
        Err(_) => return retry("the trade site didn't answer"),
        Ok(Ok((socket, _))) => socket,
        Ok(Err(tungstenite::Error::Http(response))) => {
            let secs = response.headers().get("retry-after").and_then(|v| v.to_str().ok()?.parse().ok());
            return if response.status().as_u16() == 429 {
                End::Wait(secs.unwrap_or(LIMITED_FOR))
            } else {
                ended(format!("the trade site answered {}", response.status()))
            };
        }
        Ok(Err(e)) => return retry(e.to_string()),
    };
    // Watching once the site says so, or if it keeps the connection without a word.
    let mut watching = false;
    let settled = tokio::time::sleep(Duration::from_secs(10));
    tokio::pin!(settled);
    let mut heard = Instant::now();
    let mut ping = tokio::time::interval_at(tokio::time::Instant::now() + PING_EVERY, PING_EVERY);
    loop {
        tokio::select! {
            _ = &mut settled, if !watching => {
                watching = true;
                status(app, id, "watching", "");
            }
            _ = ping.tick() => {
                if win::find_game_window().is_none() {
                    let _ = socket.close(None).await;
                    return End::GameClosed;
                }
                if heard.elapsed() > SILENCE_MAX || socket.send(Message::Ping(Default::default())).await.is_err() {
                    return retry("connection lost");
                }
            }
            message = socket.next() => {
                heard = Instant::now();
                match message {
                    Some(Ok(Message::Text(text))) => match parse_live(&text) {
                        Live::Auth(false) => return End::Stop(LOGIN_REFUSED.into()),
                        Live::New(ids) => fetch(app, id, &search_id, ids).await,
                        Live::Auth(true) if !watching => {
                            watching = true;
                            status(app, id, "watching", "");
                        }
                        Live::Auth(true) | Live::Other => {}
                    },
                    Some(Ok(Message::Close(frame))) => {
                        let code = frame.as_ref().map(|f| u16::from(f.code));
                        return match closed(code) {
                            Closed::Limited => End::Wait(LIMITED_FOR),
                            Closed::Restarting => End::Restarting,
                            Closed::Other => End::Retry("connection closed by the trade site".into(), frame.map(|f| format!("{} {}", u16::from(f.code), f.reason).trim().chars().take(80).collect()).unwrap_or_default()),
                        };
                    }
                    None => return retry("connection closed by the trade site"),
                    Some(Ok(_)) => {}
                    Some(Err(e)) => return retry(e.to_string()),
                }
            }
        }
    }
}

fn live_request(league: &str, search_id: &str, session: &str) -> Result<tungstenite::handshake::client::Request, String> {
    let address = SITE.api(&format!("live/poe2/{}/{search_id}", trade::urlencode(league))).replacen("https", "wss", 1);
    let mut request = address.into_client_request().map_err(|e| e.to_string())?;
    let mut cookie = HeaderValue::from_str(&format!("POESESSID={session}")).map_err(|_| "bad login".to_string())?;
    cookie.set_sensitive(true);
    let headers = request.headers_mut();
    headers.insert("Cookie", cookie);
    headers.insert("Origin", HeaderValue::from_static(SITE.home()));
    headers.insert("User-Agent", HeaderValue::from_static(crate::USER_AGENT));
    Ok(request)
}

/// The listings just announced, sent to the main window, which knows the prices.
async fn fetch(app: &AppHandle, id: &str, search_id: &str, ids: Vec<String>) {
    for chunk in ids.chunks(trade::FETCH_MAX) {
        let mut answer = trade::fetch_listings(app, SITE, search_id, chunk).await;
        // A short wait is worth it; past that, the item is likely gone.
        if let Err(Refusal::Wait(secs @ 0..=4)) = answer.as_ref().map_err(|e| refusal(e)) {
            tokio::time::sleep(Duration::from_secs(secs)).await;
            answer = trade::fetch_listings(app, SITE, search_id, chunk).await;
        }
        match answer {
            Ok(listings) => {
                let _ = app.emit_to("main", "hunter-listings", json!({ "id": id, "listings": listings }));
            }
            Err(e) => debug::line(format!("[hunter] {id}: new listings not read: {e}")),
        }
    }
}

// --- The alert ---------------------------------------------------------------------------------

/// Shows an offer over the game, with its sound. It then waits for the user's key.
#[tauri::command]
pub fn hunter_alert(app: AppHandle, offer: Offer) {
    let hunter = settings::current(&app).hunter;
    // A price alert was asked for on the item itself: it doesn't need the hunter.
    if !(hunter.enabled || offer.alert) || !lock(&ALERTS).push(offer, Instant::now()) {
        return;
    }
    if hunter.sound {
        // SAFETY: a WAV file in static memory, which stays valid while it plays.
        let _ = unsafe { PlaySoundW(PCWSTR(CHIME.as_ptr() as *const u16), None, SND_MEMORY | SND_ASYNC | SND_NODEFAULT) };
    }
    refresh(&app);
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferView {
    offer: Option<Offer>,
    note: Option<String>,
    waiting: usize,
    buy_key: String,
    dismiss_key: String,
}

fn view(app: &AppHandle) -> OfferView {
    let keys = settings::current(app).shortcuts;
    let alerts = lock(&ALERTS);
    OfferView {
        offer: alerts.shown().cloned(),
        note: lock(&NOTE).as_ref().map(|(text, _)| text.clone()),
        waiting: alerts.waiting(),
        buy_key: keys.buy_offer.label,
        dismiss_key: keys.dismiss_offer.label,
    }
}

/// What the alert window shows now, when its page loads.
#[tauri::command]
pub fn hunter_current(app: AppHandle) -> OfferView {
    view(&app)
}

fn refresh(app: &AppHandle) {
    let now = view(app);
    let wanted = (now.offer.is_some() || now.note.is_some()) && win::is_game_focused();
    let _ = app.emit_to(WINDOW, "hunter-offer", now);
    if let Err(e) = place(app, wanted) {
        debug::line(format!("[hunter] alert window: {e}"));
    }
}

/// Top middle of the game, never taking the focus, the mouse going through.
fn place(app: &AppHandle, wanted: bool) -> Result<(), String> {
    let window = app.get_webview_window(WINDOW).ok_or("missing")?;
    let hwnd = HWND(window.hwnd().map_err(|e| e.to_string())?.0 as _);
    if !wanted {
        if VISIBLE.swap(false, Ordering::SeqCst) {
            // SAFETY: a live window handle of this app.
            let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
        }
        return Ok(());
    }
    let game = win::game_client_rect().ok_or("no game window")?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let (width, height) = ((SIZE.0 * scale) as i32, (SIZE.1 * scale) as i32);
    window.set_size(PhysicalSize::new(width, height)).map_err(|e| e.to_string())?;
    window.set_position(PhysicalPosition::new(game.left + (game.width - width) / 2, game.top + game.height / 12)).map_err(|e| e.to_string())?;
    // SAFETY: a live window handle of this app.
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let through = (WS_EX_NOACTIVATE.0 | WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0) as isize;
        if style & through != through {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | through);
        }
        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
    VISIBLE.store(true, Ordering::SeqCst);
    Ok(())
}

/// An offer is on screen: its keys are active.
pub fn showing() -> bool {
    VISIBLE.load(Ordering::SeqCst) && lock(&ALERTS).shown().is_some()
}

fn ttl(app: &AppHandle) -> Duration {
    Duration::from_secs(settings::current(app).hunter.show_seconds.clamp(5, 120))
}

/// Ten times a second, with the shortcuts: offers expire, and the alert leaves with the game.
pub fn tick(app: &AppHandle) {
    let now = Instant::now();
    let (changed, something) = {
        let mut alerts = lock(&ALERTS);
        let mut note = lock(&NOTE);
        if !VISIBLE.load(Ordering::SeqCst) {
            alerts.hold(now);
        }
        if alerts.shown().is_none() && note.is_none() && !VISIBLE.load(Ordering::SeqCst) {
            return;
        }
        let expired = note.as_ref().is_some_and(|(_, at)| now.duration_since(*at) > NOTE_FOR);
        if expired {
            *note = None;
        }
        (alerts.tick(now, ttl(app)) || expired, alerts.shown().is_some() || note.is_some())
    };
    if out_of_step(changed, something, win::is_game_focused(), VISIBLE.load(Ordering::SeqCst)) {
        refresh(app);
    }
}

/// The user's key: travels once, to the offer on screen.
pub fn buy(app: &AppHandle) {
    let Some(offer) = lock(&ALERTS).take(Instant::now(), ttl(app)) else { return };
    debug::line("[hunter] travel key pressed");
    *lock(&NOTE) = None;
    refresh(app);
    if offer.alert {
        return;
    }
    // The test alert of the options.
    if offer.token.is_empty() {
        *lock(&NOTE) = Some(("Test: a real offer would travel now.".into(), Instant::now()));
        return refresh(app);
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = trade::travel(&app, SITE, &offer.token).await;
        let _ = app.emit_to("main", "hunter-travel", json!({ "id": offer.id, "error": result.as_ref().err() }));
        if let Err(error) = result {
            if error == trade::IN_DEMAND {
                // Not sent again by itself: the offer comes back, for the user's second press.
                lock(&ALERTS).again(Offer { detail: error, ..offer }, Instant::now());
                return refresh(&app);
            }
            *lock(&NOTE) = Some((error, Instant::now()));
            refresh(&app);
        }
    });
}

pub fn dismiss(app: &AppHandle) {
    lock(&ALERTS).dismiss(Instant::now(), ttl(app));
    refresh(app);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_the_live_search_of_the_league_with_the_login() {
        let request = live_request("Conquerors of Wraeclast", "AbC123", "0123456789abcdef").unwrap();
        assert_eq!(request.uri().to_string(), "wss://pathofexile2.com/api/trade/live/poe2/Conquerors%20of%20Wraeclast/AbC123");
        assert_eq!(request.headers()["Cookie"], "POESESSID=0123456789abcdef");
        assert!(!format!("{:?}", request.headers()).contains("0123456789abcdef"));
    }
}
