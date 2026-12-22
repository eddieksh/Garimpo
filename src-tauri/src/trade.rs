//! Price check results from the official trade site's public API (search, then fetch the
//! cheapest listings). Called from here and not from the webview, which the trade site doesn't
//! allow (no CORS). Only on the user's request (opening the price check, or its Search button),
//! two requests a check, within the limits the trade site sends back in its headers.
//!
//! With the user's trade-site login (opt-in, trade_session.rs), listings come with their
//! "Travel to Hideout" ticket, and one click sends it, as the trade site's button does.

use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tauri::AppHandle;
use tauri_plugin_http::reqwest;

/// The two addresses of the trade site for Path of Exile 2, each with its own login.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Site {
    /// www.pathofexile.com/trade2: still answers price checks, without a login too. Its live
    /// search ended with the game's 1.0.
    Old,
    /// pathofexile2.com/trade: the site since 1.0, for logged-in users only.
    Poe2,
}

impl Site {
    pub fn home(self) -> &'static str {
        match self {
            Site::Old => "https://www.pathofexile.com",
            Site::Poe2 => "https://pathofexile2.com",
        }
    }
    fn page(self) -> &'static str {
        match self {
            Site::Old => "/trade2",
            Site::Poe2 => "/trade",
        }
    }
    pub fn api(self, path: &str) -> String {
        format!("{}/api{}/{path}", self.home(), self.page())
    }
}

/// Where the price check asks: the old address, unless the only login saved is the new one's.
fn price_site(app: &AppHandle) -> Site {
    let saved = |site| crate::trade_session::get(app, site).is_some();
    if saved(Site::Poe2) && !saved(Site::Old) { Site::Poe2 } else { Site::Old }
}

/// The answer to a travel the site wants confirmed, others being after the same item.
pub const IN_DEMAND: &str = "This item is in demand: press again to confirm.";
/// The last such travel: its ticket, and what the site wants back with it.
static TO_CONFIRM: Mutex<Option<(String, Value)>> = Mutex::new(None);

fn travel_body(token: &str, to_confirm: &Option<(String, Value)>) -> Value {
    match to_confirm {
        Some((asked, answer)) if asked == token => json!({ "token": token, "continue": answer }),
        _ => json!({ "token": token }),
    }
}
/// Listings fetched in one request (the API's maximum).
pub const FETCH_MAX: usize = 10;

/// One limit: at most `max` requests in `period`.
#[derive(Clone, Copy)]
struct Rule {
    max: usize,
    period: Duration,
}

/// The limits of one kind of request (search or fetch), as the trade site last gave them.
struct Limiter {
    rules: Vec<Rule>,
    sent: VecDeque<Instant>,
    blocked_until: Option<Instant>,
}

impl Limiter {
    fn new(rules: &[(usize, u64)]) -> Self {
        Self {
            rules: rules.iter().map(|&(max, secs)| Rule { max, period: Duration::from_secs(secs) }).collect(),
            sent: VecDeque::new(),
            blocked_until: None,
        }
    }

    /// Seconds to wait before the next request, or None when it can go now.
    fn wait(&mut self, now: Instant) -> Option<u64> {
        if let Some(until) = self.blocked_until {
            if until > now {
                return Some((until - now).as_secs() + 1);
            }
            self.blocked_until = None;
        }
        let longest = self.rules.iter().map(|r| r.period).max().unwrap_or_default();
        while self.sent.front().is_some_and(|&t| now.duration_since(t) > longest) {
            self.sent.pop_front();
        }
        self.rules
            .iter()
            .filter_map(|rule| {
                let recent: Vec<_> = self.sent.iter().filter(|&&t| now.duration_since(t) < rule.period).collect();
                // One request of margin: other tools of the user (the trade site itself) count too.
                (recent.len() + 1 >= rule.max.max(2)).then(|| (rule.period - now.duration_since(*recent[0])).as_secs() + 1)
            })
            .max()
    }

    /// Reads the limits from a response: "X-Rate-Limit-Ip: 5:10:60,15:60:300" (max:period:penalty).
    fn learn(&mut self, headers: &reqwest::header::HeaderMap, now: Instant) {
        let text = |name: &str| headers.get(name).and_then(|v| v.to_str().ok()).map(str::to_string);
        let Some(policies) = text("x-rate-limit-rules") else { return };
        let mut rules = Vec::new();
        for policy in policies.split(',') {
            let parse = |s: String| -> Vec<Vec<u64>> {
                s.split(',').map(|r| r.split(':').filter_map(|n| n.parse().ok()).collect()).collect()
            };
            let limits = text(&format!("x-rate-limit-{policy}")).map(parse).unwrap_or_default();
            let states = text(&format!("x-rate-limit-{policy}-state")).map(parse).unwrap_or_default();
            for (i, limit) in limits.iter().enumerate() {
                let [max, period, ..] = limit[..] else { continue };
                rules.push(Rule { max: max as usize, period: Duration::from_secs(period) });
                // Already restricted (state's third number): wait as long as the site says.
                if let Some(&[_, _, restricted]) = states.get(i).map(|s| &s[..])
                    && restricted > 0
                {
                    self.blocked_until = Some(now + Duration::from_secs(restricted));
                }
            }
        }
        if !rules.is_empty() {
            self.rules = rules;
        }
    }
}

struct Limits {
    search: Limiter,
    fetch: Limiter,
    whisper: Limiter,
    exchange: Limiter,
}

/// The kinds of request, each with its own limits on the trade site.
#[derive(Clone, Copy)]
enum Kind {
    Search,
    Fetch,
    Whisper,
    Exchange,
}

static LIMITS: Mutex<Option<Limits>> = Mutex::new(None);

fn with_limiter<T>(kind: Kind, f: impl FnOnce(&mut Limiter) -> T) -> T {
    let mut limits = LIMITS.lock().unwrap_or_else(|e| e.into_inner());
    // Until the site tells its own: about what it allows today, on the safe side.
    let limits = limits.get_or_insert_with(|| Limits {
        search: Limiter::new(&[(5, 10), (15, 60), (30, 300)]),
        fetch: Limiter::new(&[(12, 4), (16, 12)]),
        whisper: Limiter::new(&[(10, 10)]),
        exchange: Limiter::new(&[(5, 15), (10, 90), (30, 300)]),
    });
    f(match kind {
        Kind::Search => &mut limits.search,
        Kind::Fetch => &mut limits.fetch,
        Kind::Whisper => &mut limits.whisper,
        Kind::Exchange => &mut limits.exchange,
    })
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(crate::USER_AGENT)
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())
}

/// Sends one request within the limits, or says how long to wait.
async fn send(kind: Kind, request: reqwest::RequestBuilder) -> Result<Value, String> {
    if let Some(secs) = with_limiter(kind, |l| l.wait(Instant::now())) {
        return Err(format!("wait:{secs}"));
    }
    with_limiter(kind, |l| l.sent.push_back(Instant::now()));
    let response = request.send().await.map_err(|e| e.to_string())?;
    let now = Instant::now();
    with_limiter(kind, |l| l.learn(response.headers(), now));
    let status = response.status();
    if status.as_u16() == 429 {
        let secs = response.headers().get("retry-after").and_then(|v| v.to_str().ok()?.parse().ok()).unwrap_or(60);
        with_limiter(kind, |l| l.blocked_until = Some(now + Duration::from_secs(secs)));
        return Err(format!("wait:{secs}"));
    }
    let body = response.bytes().await.map_err(|e| e.to_string())?;
    let json: Value = serde_json::from_slice(&body).map_err(|_| format!("the trade site answered {status}"))?;
    if !status.is_success() {
        let message = json["error"]["message"].as_str().unwrap_or("error");
        return Err(format!("the trade site answered {status}: {message}"));
    }
    Ok(json)
}

/// Searches the trade site: { id, total, result: [listing ids, cheapest first] }.
#[tauri::command]
pub async fn trade_search(app: AppHandle, league: String, query: Value) -> Result<Value, String> {
    search(&app, price_site(&app), &league, &query).await
}

pub async fn search(app: &AppHandle, site: Site, league: &str, query: &Value) -> Result<Value, String> {
    crate::debug::line(format!("[trade] search in {league}"));
    let mut request = client()?.post(site.api(&format!("search/poe2/{}", urlencode(league)))).header("Content-Type", "application/json").body(query.to_string());
    if site == Site::Poe2 {
        request = with_login(app, site, request);
    }
    let result = send(Kind::Search, request).await?;
    crate::debug::line(format!("[trade] {} results", result["total"]));
    Ok(result)
}

/// The sellers of a currency-like item on the trade site's exchange (cheapest first, up to 100,
/// with their offers): { total, result: { id: listing } }. With the user's login, the Instant
/// Buyout ones may carry a hideout ticket.
#[tauri::command]
pub async fn trade_exchange(app: AppHandle, league: String, query: Value) -> Result<Value, String> {
    let site = price_site(&app);
    let url = site.api(&format!("exchange/poe2/{}", urlencode(&league)));
    crate::debug::line(format!("[trade] exchange in {league}"));
    let request = client()?.post(url).header("Content-Type", "application/json").body(query.to_string());
    let result = send(Kind::Exchange, with_login(&app, site, request)).await?;
    crate::debug::line(format!("[trade] {} exchange offers", result["total"]));
    Ok(result)
}

/// The listings (price, seller, item) of up to 10 ids of a search.
#[tauri::command]
pub async fn trade_fetch(app: AppHandle, search_id: String, ids: Vec<String>) -> Result<Value, String> {
    fetch_listings(&app, price_site(&app), &search_id, &ids).await
}

pub async fn fetch_listings(app: &AppHandle, site: Site, search_id: &str, ids: &[String]) -> Result<Value, String> {
    if ids.is_empty() || ids.len() > FETCH_MAX || !ids.iter().map(String::as_str).chain([search_id]).all(crate::hunter_core::valid_id) {
        return Err("bad listing ids".into());
    }
    let realm = if site == Site::Poe2 { "&realm=poe2" } else { "" };
    let url = site.api(&format!("fetch/{}?query={search_id}{realm}", ids.join(",")));
    Ok(send(Kind::Fetch, with_login(app, site, client()?.get(url))).await?["result"].take())
}

/// Adds the user's login, if they gave one: the listings then carry their hideout ticket.
fn with_login(app: &AppHandle, site: Site, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    match crate::trade_session::get(app, site) {
        Some(id) => request.header("Cookie", format!("POESESSID={id}")),
        None => request,
    }
}

/// Travel to the seller's hideout: what the trade site's button sends, with the listing's ticket.
#[tauri::command]
pub async fn trade_travel(app: AppHandle, token: String, hunter: Option<bool>) -> Result<(), String> {
    // The site that gave the ticket.
    travel(&app, if hunter.unwrap_or(false) { Site::Poe2 } else { price_site(&app) }, &token).await
}

pub async fn travel(app: &AppHandle, site: Site, token: &str) -> Result<(), String> {
    if crate::trade_session::get(app, site).is_none() {
        return Err("No trade-site login: add it in Options → Price check.".into());
    }
    crate::debug::line("[trade] travel to hideout requested");
    let request = client()?
        .post(site.api("whisper"))
        .header("Content-Type", "application/json")
        .header("X-Requested-With", "XMLHttpRequest")
        .header("Origin", site.home())
        .header("Referer", format!("{}{}", site.home(), site.page()))
        .body(travel_body(token, &TO_CONFIRM.lock().unwrap_or_else(|e| e.into_inner())).to_string());
    let answer = send(Kind::Whisper, with_login(app, site, request)).await.map_err(|e| {
        crate::debug::line(format!("[trade] travel failed: {e}"));
        e
    })?;
    let confirm = answer.get("continue").filter(|c| !c.is_null() && **c != json!(false) && answer["success"].as_bool() != Some(true));
    *TO_CONFIRM.lock().unwrap_or_else(|e| e.into_inner()) = confirm.map(|answer| (token.to_string(), answer.clone()));
    if confirm.is_some() {
        crate::debug::line("[trade] travel: in demand, to confirm");
        return Err(IN_DEMAND.into());
    }
    if answer["success"].as_bool() == Some(false) {
        return Err("the trade site refused (logged out, or the item is gone?)".into());
    }
    Ok(())
}

/// Whether Path of Exile 2's site takes this session as a logged-in one. None: it didn't say.
pub async fn check_login(id: &str) -> Option<bool> {
    // The trade site has nothing for visitors: they get 401.
    let request = client().ok()?.get(Site::Poe2.api("data/leagues")).header("Cookie", format!("POESESSID={id}"));
    let status = request.send().await.ok()?.status().as_u16();
    crate::debug::line(format!("[trade] login checked: the site answered {status}"));
    match status {
        200 => Some(true),
        401 => Some(false),
        _ => None,
    }
}

pub fn urlencode(text: &str) -> String {
    let mut out = String::new();
    for b in text.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_before_the_limit() {
        let now = Instant::now();
        let mut limiter = Limiter::new(&[(3, 10)]);
        assert_eq!(limiter.wait(now), None);
        limiter.sent.push_back(now);
        assert_eq!(limiter.wait(now), None);
        limiter.sent.push_back(now);
        // 2 sent of 3: the margin keeps the third for the user's own use of the site.
        assert_eq!(limiter.wait(now + Duration::from_secs(1)), Some(10));
        assert_eq!(limiter.wait(now + Duration::from_secs(11)), None);
    }

    #[test]
    fn asks_each_address_in_its_own_way() {
        assert_eq!(Site::Old.api("whisper"), "https://www.pathofexile.com/api/trade2/whisper");
        assert_eq!(Site::Poe2.api("search/poe2/Standard"), "https://pathofexile2.com/api/trade/search/poe2/Standard");
    }

    #[test]
    fn confirms_only_the_travel_the_site_asked_about() {
        let asked = Some(("ticket".to_string(), json!("again")));
        assert_eq!(travel_body("ticket", &asked), json!({ "token": "ticket", "continue": "again" }));
        assert_eq!(travel_body("other", &asked), json!({ "token": "other" }));
        assert_eq!(travel_body("ticket", &None), json!({ "token": "ticket" }));
    }

    #[test]
    fn encodes_the_league() {
        assert_eq!(urlencode("Conquerors of Wraeclast"), "Conquerors%20of%20Wraeclast");
    }
}
