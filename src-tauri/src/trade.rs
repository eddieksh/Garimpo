//! What Garimpo asks the official trade site, always for something the user did: a search and its
//! listings, the sellers of a currency, and the trip to a seller's hideout, which needs the user's
//! login (trade_session.rs). From here and not from the page, which the site doesn't answer.

mod pace;

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tauri::AppHandle;
use tauri_plugin_http::reqwest::{self, RequestBuilder, StatusCode};

use crate::{debug, hunter_core, trade_session};
use pace::{Kind, Pace};

/// Its two addresses, each with a login of its own.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Site {
    /// Has no live search since the game's 1.0.
    Old,
    /// The game's own site since then. It tells prices to visitors too.
    Poe2,
}

impl Site {
    pub fn home(self) -> &'static str {
        match self {
            Self::Old => "https://www.pathofexile.com",
            Self::Poe2 => "https://pathofexile2.com",
        }
    }
    /// The first part of the trade pages' addresses.
    fn section(self) -> &'static str {
        match self {
            Self::Old => "trade2",
            Self::Poe2 => "trade",
        }
    }
    pub fn api(self, path: &str) -> String {
        format!("{}/api/{}/{path}", self.home(), self.section())
    }

    fn for_prices(app: &AppHandle) -> Self {
        let logged_in = |site| trade_session::get(app, site).is_some();
        Self::with_logins(logged_in(Self::Old), logged_in(Self::Poe2))
    }
    /// Where prices are asked: at the old address only for who has a login there alone, as a price's
    /// trip goes with the login of the site that told it.
    fn with_logins(old: bool, new: bool) -> Self {
        if old && !new { Self::Old } else { Self::Poe2 }
    }
}

/// As many listings as one request may ask for.
pub const FETCH_MAX: usize = 10;
/// The site no longer knows the saved login. Read by src/hunter/state.ts.
pub const LOGIN_REFUSED: &str = "pathofexile2.com refused the login: log in again.";
/// The site wants a second press, others being after the same item.
pub const IN_DEMAND: &str = "This item is in demand: press again to confirm.";

// ---- One request

fn client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: LazyLock<Result<reqwest::Client, String>> = LazyLock::new(|| {
        let client = reqwest::Client::builder().user_agent(crate::USER_AGENT).timeout(Duration::from_secs(15));
        client.build().map_err(|error| error.to_string())
    });
    CLIENT.as_ref().map_err(Clone::clone)
}

fn with_login(app: &AppHandle, site: Site, request: RequestBuilder) -> RequestBuilder {
    match trade_session::get(app, site) {
        Some(session) => request.header("Cookie", format!("POESESSID={session}")),
        None => request,
    }
}

fn with_json(request: RequestBuilder, body: &Value) -> RequestBuilder {
    request.header("Content-Type", "application/json").body(body.to_string())
}

fn paces() -> MutexGuard<'static, HashMap<Kind, Pace>> {
    static PACES: LazyLock<Mutex<HashMap<Kind, Pace>>> = LazyLock::new(Mutex::default);
    PACES.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The pages count it down.
fn told_to_wait(wait: Duration) -> String {
    format!("wait:{}", wait.as_secs() + u64::from(wait.subsec_nanos() > 0))
}

/// The answer, unless it is too soon to ask: the request then doesn't go.
async fn ask(kind: Kind, request: RequestBuilder) -> Result<Value, String> {
    {
        let now = Instant::now();
        let mut paces = paces();
        let pace = paces.entry(kind).or_insert_with(|| Pace::new(kind));
        if let Some(wait) = pace.wait(now) {
            return Err(told_to_wait(wait));
        }
        pace.one_goes(now);
    }
    let answer = request.send().await.map_err(|error| error.to_string())?;
    let status = answer.status();
    let refused = {
        let now = Instant::now();
        let header = |name: &str| answer.headers().get(name)?.to_str().ok();
        let refused = (status == StatusCode::TOO_MANY_REQUESTS)
            .then(|| Duration::from_secs(header("retry-after").and_then(|seconds| seconds.parse().ok()).unwrap_or(60)));
        let mut paces = paces();
        let pace = paces.entry(kind).or_insert_with(|| Pace::new(kind));
        pace.learn(header, now);
        if let Some(wait) = refused {
            pace.bar(now, wait);
        }
        refused
    };
    if let Some(wait) = refused {
        return Err(told_to_wait(wait));
    }
    let body = answer.bytes().await.map_err(|error| error.to_string())?;
    read(status, &body)
}

fn read(status: StatusCode, body: &[u8]) -> Result<Value, String> {
    let answer: Option<Value> = serde_json::from_slice(body).ok();
    match answer {
        Some(answer) if status.is_success() => Ok(answer),
        _ if status == StatusCode::UNAUTHORIZED => Err(LOGIN_REFUSED.into()),
        Some(answer) => Err(format!("the trade site answered {status}: {}", answer["error"]["message"].as_str().unwrap_or("error"))),
        None => Err(format!("the trade site answered {status}")),
    }
}

/// For a part of an address.
pub fn urlencode(text: &str) -> String {
    let plain = |byte: u8| byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte);
    text.bytes().map(|byte| if plain(byte) { char::from(byte).to_string() } else { format!("%{byte:02X}") }).collect()
}

// ---- What can be asked

/// `{ id, total, result }`: the listings' ids, the cheapest first.
#[tauri::command]
pub async fn trade_search(app: AppHandle, league: String, query: Value) -> Result<Value, String> {
    search(&app, Site::for_prices(&app), &league, &query).await
}

pub async fn search(app: &AppHandle, site: Site, league: &str, query: &Value) -> Result<Value, String> {
    debug::line(format!("[trade] search in {league}"));
    let request = with_json(client()?.post(site.api(&format!("search/poe2/{}", urlencode(league)))), query);
    // The old address needs no login to search: it isn't told whose it is.
    let request = if site == Site::Poe2 { with_login(app, site, request) } else { request };
    let found = ask(Kind::Search, request).await?;
    debug::line(format!("[trade] {} results", found["total"]));
    Ok(found)
}

/// The price, the seller and the item of some of a search's results. With a login, the ticket to the seller's hideout too.
#[tauri::command]
pub async fn trade_fetch(app: AppHandle, search_id: String, ids: Vec<String>) -> Result<Value, String> {
    fetch_listings(&app, Site::for_prices(&app), &search_id, &ids).await
}

pub async fn fetch_listings(app: &AppHandle, site: Site, search_id: &str, ids: &[String]) -> Result<Value, String> {
    let sound = (1..=FETCH_MAX).contains(&ids.len()) && hunter_core::valid_id(search_id) && ids.iter().all(|id| hunter_core::valid_id(id));
    if !sound {
        return Err("bad listing ids".into());
    }
    let game = if site == Site::Poe2 { "&realm=poe2" } else { "" };
    let address = site.api(&format!("fetch/{}?query={search_id}{game}", ids.join(",")));
    let mut found = ask(Kind::Fetch, with_login(app, site, client()?.get(address))).await?;
    Ok(found["result"].take())
}

/// Who sells what is sold by the piece: `{ total, result: { id: listing } }`, the cheapest first.
#[tauri::command]
pub async fn trade_exchange(app: AppHandle, league: String, query: Value) -> Result<Value, String> {
    debug::line(format!("[trade] exchange in {league}"));
    let site = Site::for_prices(&app);
    let request = with_json(client()?.post(site.api(&format!("exchange/poe2/{}", urlencode(&league)))), &query);
    let found = ask(Kind::Exchange, with_login(&app, site, request)).await?;
    debug::line(format!("[trade] {} exchange offers", found["total"]));
    Ok(found)
}

/// Takes the user to the seller's hideout, as the site's own button does. `hunter`: the ticket is of a live search.
#[tauri::command]
pub async fn trade_travel(app: AppHandle, token: String, hunter: Option<bool>) -> Result<(), String> {
    let site = if hunter == Some(true) { Site::Poe2 } else { Site::for_prices(&app) };
    travel(&app, site, &token).await
}

/// A trip the site wants confirmed: its ticket, and what is to be sent back with it.
type Unconfirmed = Option<(String, Value)>;

pub async fn travel(app: &AppHandle, site: Site, ticket: &str) -> Result<(), String> {
    static UNCONFIRMED: Mutex<Unconfirmed> = Mutex::new(None);
    let unconfirmed = || UNCONFIRMED.lock().unwrap_or_else(PoisonError::into_inner);

    if trade_session::get(app, site).is_none() {
        return Err("No trade-site login: add it in Options → Price check.".into());
    }
    debug::line("[trade] travel to hideout requested");
    let body = trip(ticket, &unconfirmed());
    // The site only takes it from its own pages.
    let request = with_json(client()?.post(site.api("whisper")), &body)
        .header("X-Requested-With", "XMLHttpRequest")
        .header("Origin", site.home())
        .header("Referer", format!("{}/{}", site.home(), site.section()));
    let answer = ask(Kind::Travel, with_login(app, site, request)).await;
    let done = answer.and_then(|answer| {
        *unconfirmed() = to_confirm(&answer).map(|with| (ticket.to_owned(), with));
        arrived(&answer)
    });
    done.inspect_err(|error| debug::line(format!("[trade] travel failed: {error}")))
}

fn trip(ticket: &str, unconfirmed: &Unconfirmed) -> Value {
    match unconfirmed {
        Some((asked, with)) if asked == ticket => json!({ "token": ticket, "continue": with }),
        _ => json!({ "token": ticket }),
    }
}

fn to_confirm(answer: &Value) -> Option<Value> {
    let with = answer.get("continue").filter(|with| !matches!(with, Value::Null | Value::Bool(false)))?;
    (answer["success"] != true).then(|| with.clone())
}

fn arrived(answer: &Value) -> Result<(), String> {
    if to_confirm(answer).is_some() {
        Err(IN_DEMAND.into())
    } else if answer["success"] == false {
        Err("The site refused the trip: the item is gone, or your login expired.".into())
    } else {
        Ok(())
    }
}

/// Whether the new address knows this login. None: it didn't say.
pub async fn check_login(session: &str) -> Option<bool> {
    // The user's own settings of the trade page, which the page too asks for with the cookie alone. Not
    // "data/leagues": that one also wants a token of the page's, and refuses every cookie without it.
    let request = client().ok()?.get(Site::Poe2.api("settings")).header("X-Requested-With", "XMLHttpRequest").header("Cookie", format!("POESESSID={session}"));
    let status = request.send().await.ok()?.status();
    debug::line(format!("[trade] login checked: the site answered {}", status.as_u16()));
    match status {
        StatusCode::OK => Some(true),
        StatusCode::UNAUTHORIZED => Some(false),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_address_has_its_own_pages() {
        assert_eq!(Site::Old.api("whisper"), "https://www.pathofexile.com/api/trade2/whisper");
        assert_eq!(Site::Poe2.api("search/poe2/Standard"), "https://pathofexile2.com/api/trade/search/poe2/Standard");
        assert_eq!(urlencode("Conquerors of Wraeclast/é"), "Conquerors%20of%20Wraeclast%2F%C3%A9");
    }

    #[test]
    fn prices_come_from_the_site_the_user_is_logged_in_to() {
        assert_eq!(Site::with_logins(false, false), Site::Poe2);
        assert_eq!(Site::with_logins(true, true), Site::Poe2);
        assert_eq!(Site::with_logins(true, false), Site::Old);
    }

    #[test]
    fn a_trip_is_confirmed_with_what_the_site_sent() {
        let answer = json!({ "success": false, "continue": "again" });
        assert_eq!((to_confirm(&answer), arrived(&answer)), (Some(json!("again")), Err(IN_DEMAND.into())));
        let unconfirmed = Some(("a.b.c".to_owned(), json!("again")));
        assert_eq!(trip("a.b.c", &unconfirmed), json!({ "token": "a.b.c", "continue": "again" }));
        // Another one starts anew.
        assert_eq!(trip("other", &unconfirmed), json!({ "token": "other" }));
        assert_eq!(trip("a.b.c", &None), json!({ "token": "a.b.c" }));
    }

    #[test]
    fn an_answer_says_whether_the_trip_was_made() {
        for made in [json!({ "success": true }), json!({}), json!({ "success": true, "continue": "x" }), json!({ "continue": false }), json!({ "continue": null })] {
            assert_eq!((to_confirm(&made), arrived(&made)), (None, Ok(())), "{made}");
        }
        assert!(arrived(&json!({ "success": false })).is_err_and(|error| error != IN_DEMAND));
    }

    #[test]
    fn an_error_says_what_the_site_said() {
        assert_eq!(read(StatusCode::OK, b"{\"total\":3}"), Ok(json!({ "total": 3 })));
        let error = |status, body: &str| read(status, body.as_bytes()).unwrap_err();
        assert_eq!(error(StatusCode::BAD_REQUEST, r#"{"error":{"message":"Invalid query"}}"#), "the trade site answered 400 Bad Request: Invalid query");
        assert_eq!(error(StatusCode::BAD_REQUEST, "{}"), "the trade site answered 400 Bad Request: error");
        assert_eq!(error(StatusCode::UNAUTHORIZED, r#"{"error":{"message":"Unauthorized"}}"#), LOGIN_REFUSED);
        assert_eq!(error(StatusCode::BAD_GATEWAY, "<html>"), "the trade site answered 502 Bad Gateway");
        assert_eq!(error(StatusCode::OK, "<html>"), "the trade site answered 200 OK");
    }

    #[test]
    fn a_wait_is_in_whole_seconds() {
        assert_eq!(told_to_wait(Duration::from_millis(1200)), "wait:2");
        assert_eq!(told_to_wait(Duration::from_secs(60)), "wait:60");
    }
}
