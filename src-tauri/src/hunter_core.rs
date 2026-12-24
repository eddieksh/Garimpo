//! Deal hunter, the part without Windows nor network: what the live search says, and the offers
//! waiting for the player. One offer is on screen at a time and is never swapped for another under
//! the player's finger: the next one shows only once this one is taken, put away or expired.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A press this soon after an offer appeared was meant for the one before it.
const SETTLE: Duration = Duration::from_millis(300);
const QUEUE_MAX: usize = 5;
const SEEN_MAX: usize = 300;

/// A message of the trade site's live search.
#[derive(Debug, PartialEq)]
pub enum Live {
    Auth(bool),
    /// What to ask the listings with: listing ids, or one ticket for them all.
    New(Vec<String>),
    Other,
}

/// `{"auth":true}`, then `{"new":["id",…]}` or `{"result":"ticket","count":1}`.
pub fn parse_live(text: &str) -> Live {
    let Ok(message) = serde_json::from_str::<Value>(text) else { return Live::Other };
    if let Some(ok) = message["auth"].as_bool() {
        return Live::Auth(ok);
    }
    let ids: Vec<String> = match (&message["new"], &message["result"]) {
        (Value::Array(ids), _) | (_, Value::Array(ids)) => ids.iter().filter_map(|id| id.as_str().map(String::from)).collect(),
        (_, Value::String(ticket)) => vec![ticket.clone()],
        _ => Vec::new(),
    };
    let ids: Vec<String> = ids.into_iter().filter(|id| valid_id(id)).collect();
    if ids.is_empty() { Live::Other } else { Live::New(ids) }
}

/// Goes in an address: letters, digits, "-", "_" and single dots (tickets are "aaa.bbb.ccc").
pub fn valid_id(id: &str) -> bool {
    !id.is_empty() && !id.starts_with('.') && !id.contains("..") && id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// Wait before connecting again after `failures` failures in a row, or None to give up: the trade
/// site's own page stops after five too.
pub fn backoff(failures: u32) -> Option<Duration> {
    [10, 30, 60, 120, 300].get(failures as usize).map(|&secs| Duration::from_secs(secs))
}

/// What the site means by closing a live search, as its own page reads it.
#[derive(Debug, PartialEq)]
pub enum Closed {
    /// The account's limit.
    Limited,
    Restarting,
    Other,
}

pub fn closed(code: Option<u16>) -> Closed {
    match code {
        Some(1013) => Closed::Limited,
        Some(1012) => Closed::Restarting,
        _ => Closed::Other,
    }
}

/// Live searches opened in a day: the site is said to allow an account 50, failed ones and those of
/// its own page included, so some are left to the user.
const OPENS_MAX: usize = 40;
const DAY: Duration = Duration::from_secs(24 * 3600);

/// Counts one more, or says how many seconds until one may be opened.
pub fn open_live(opens: &mut VecDeque<Instant>, now: Instant) -> Result<(), u64> {
    while opens.front().is_some_and(|&at| now.duration_since(at) >= DAY) {
        opens.pop_front();
    }
    if let Some(&oldest) = opens.front().filter(|_| opens.len() >= OPENS_MAX) {
        return Err((DAY - now.duration_since(oldest)).as_secs() + 1);
    }
    opens.push_back(now);
    Ok(())
}

/// What a refused request means for a watch.
#[derive(Debug, PartialEq)]
pub enum Refusal {
    /// The site's limit: the seconds to wait.
    Wait(u64),
    /// The login or the search itself: trying again would only insist.
    Stop,
    Retry,
}

pub fn refusal(error: &str) -> Refusal {
    if let Some(secs) = error.strip_prefix("wait:").and_then(|s| s.parse().ok()) {
        return Refusal::Wait(secs);
    }
    let status = error.split("answered ").nth(1).and_then(|s| s.get(..3)).and_then(|s| s.parse::<u16>().ok());
    if error == crate::trade::LOGIN_REFUSED || matches!(status, Some(400 | 403 | 404)) { Refusal::Stop } else { Refusal::Retry }
}

/// An offer worth buying, as the main window found it. `token`: the ticket of Travel to Hideout.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    pub id: String,
    pub title: String,
    pub detail: String,
    pub price: String,
    pub market: String,
    pub off: String,
    #[serde(skip_serializing)]
    pub token: String,
    /// A price reached in the market, not a listing: there is nowhere to travel.
    #[serde(default)]
    pub alert: bool,
}

/// The alert window must be shown, hidden or drawn again. `something`: an offer or a note to show.
pub fn out_of_step(changed: bool, something: bool, game_focused: bool, visible: bool) -> bool {
    changed || (something && game_focused) != visible
}

/// The offer on screen, and those waiting.
#[derive(Default)]
pub struct Alerts {
    shown: Option<(Offer, Instant)>,
    waiting: VecDeque<(Offer, Instant)>,
    seen: VecDeque<String>,
}

impl Alerts {
    pub const fn new() -> Self {
        Self { shown: None, waiting: VecDeque::new(), seen: VecDeque::new() }
    }

    /// False for an offer already told.
    pub fn push(&mut self, offer: Offer, now: Instant) -> bool {
        if self.seen.contains(&offer.id) {
            return false;
        }
        self.seen.push_back(offer.id.clone());
        if self.seen.len() > SEEN_MAX {
            self.seen.pop_front();
        }
        if self.shown.is_none() {
            self.shown = Some((offer, now));
        } else {
            if self.waiting.len() == QUEUE_MAX {
                self.waiting.pop_front();
            }
            self.waiting.push_back((offer, now));
        }
        true
    }

    pub fn shown(&self) -> Option<&Offer> {
        self.shown.as_ref().map(|(offer, _)| offer)
    }

    pub fn waiting(&self) -> usize {
        self.waiting.len()
    }

    /// The offer on screen, for one travel: it can't be taken twice.
    pub fn take(&mut self, now: Instant, ttl: Duration) -> Option<Offer> {
        let (_, since) = self.shown.as_ref()?;
        if now.duration_since(*since) < SETTLE {
            return None;
        }
        let taken = self.shown.take().map(|(offer, _)| offer);
        self.next(now, ttl);
        taken
    }

    /// Back on screen, to be confirmed by another press.
    pub fn again(&mut self, offer: Offer, now: Instant) {
        if let Some(shown) = self.shown.replace((offer, now)) {
            self.waiting.push_back(shown);
        }
    }

    pub fn dismiss(&mut self, now: Instant, ttl: Duration) {
        self.shown = None;
        self.next(now, ttl);
    }

    /// Puts an expired offer away. True when what is on screen changed.
    pub fn tick(&mut self, now: Instant, ttl: Duration) -> bool {
        if !self.shown.as_ref().is_some_and(|(_, since)| now.duration_since(*since) >= ttl) {
            return false;
        }
        self.dismiss(now, ttl);
        true
    }

    /// A price alert that couldn't be seen yet (the game isn't in front) doesn't grow old.
    pub fn hold(&mut self, now: Instant) {
        for (offer, since) in self.shown.iter_mut().chain(self.waiting.iter_mut()) {
            if offer.alert {
                *since = now;
            }
        }
    }

    /// The hunt stopped: its offers go, the price alerts stay.
    pub fn clear(&mut self) {
        self.waiting.retain(|(offer, _)| offer.alert);
        if !self.shown.as_ref().is_some_and(|(offer, _)| offer.alert) {
            self.shown = self.waiting.pop_front();
        }
    }

    /// The newest one waiting first: the older ones are the likeliest to be sold.
    fn next(&mut self, now: Instant, ttl: Duration) {
        self.waiting.retain(|(_, at)| now.duration_since(*at) < ttl);
        self.shown = self.waiting.pop_back().map(|(offer, _)| (offer, now));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TTL: Duration = Duration::from_secs(20);
    const fn ms(n: u64) -> Duration {
        Duration::from_millis(n)
    }
    fn offer(id: &str) -> Offer {
        Offer { id: id.into(), token: format!("token-{id}"), ..Default::default() }
    }

    #[test]
    fn reads_both_forms_of_the_live_search() {
        assert_eq!(parse_live(r#"{"auth":true}"#), Live::Auth(true));
        assert_eq!(parse_live(r#"{"auth":false}"#), Live::Auth(false));
        assert_eq!(parse_live(r#"{"new":["ab12","cd34"]}"#), Live::New(vec!["ab12".into(), "cd34".into()]));
        assert_eq!(parse_live(r#"{"result":"eyJh.eyJi.x-_9","count":1}"#), Live::New(vec!["eyJh.eyJi.x-_9".into()]));
        for text in ["", "ping", "{}", r#"{"new":[]}"#, r#"{"new":["../x","a/b","a?b"]}"#, r#"{"result":5}"#] {
            assert_eq!(parse_live(text), Live::Other, "{text}");
        }
    }

    #[test]
    fn stops_when_refused_and_waits_when_limited() {
        assert_eq!(refusal("wait:42"), Refusal::Wait(42));
        assert_eq!(refusal("the trade site answered 403 Forbidden: Forbidden"), Refusal::Stop);
        assert_eq!(refusal("the trade site answered 400 Bad Request: Invalid query"), Refusal::Stop);
        assert_eq!(refusal(crate::trade::LOGIN_REFUSED), Refusal::Stop);
        assert_eq!(refusal("the trade site answered 502 Bad Gateway"), Refusal::Retry);
        assert_eq!(refusal("error sending request"), Refusal::Retry);
        assert_eq!((backoff(0), backoff(5)), (Some(Duration::from_secs(10)), None));
        assert_eq!((closed(Some(1013)), closed(Some(1012)), closed(None)), (Closed::Limited, Closed::Restarting, Closed::Other));
    }

    #[test]
    fn never_opens_more_live_searches_than_the_site_allows_in_a_day() {
        let (mut opens, start) = (VecDeque::new(), Instant::now());
        for _ in 0..OPENS_MAX {
            assert_eq!(open_live(&mut opens, start), Ok(()));
        }
        assert_eq!(open_live(&mut opens, start + Duration::from_secs(3600)), Err(23 * 3600 + 1));
        assert_eq!(open_live(&mut opens, start + DAY), Ok(()));
    }

    #[test]
    fn an_offer_to_confirm_comes_back_before_the_others() {
        let (mut alerts, start) = (Alerts::new(), Instant::now());
        alerts.push(offer("a"), start);
        alerts.push(offer("b"), start);
        let taken = alerts.take(start + ms(400), TTL).unwrap();
        assert_eq!(alerts.shown().unwrap().id, "b");
        alerts.again(taken, start + ms(900));
        assert_eq!((alerts.shown().unwrap().id.as_str(), alerts.waiting()), ("a", 1));
        assert!(alerts.take(start + ms(1000), TTL).is_none());
        assert_eq!(alerts.take(start + ms(1300), TTL).unwrap().id, "a");
    }

    #[test]
    fn a_press_travels_once_to_the_offer_on_screen() {
        let start = Instant::now();
        let mut alerts = Alerts::new();
        assert!(alerts.push(offer("a"), start));
        assert!(alerts.push(offer("b"), start + ms(100)));
        assert_eq!((alerts.shown().unwrap().id.as_str(), alerts.waiting()), ("a", 1));
        assert_eq!(alerts.take(start + ms(500), TTL).unwrap().token, "token-a");
        // The next one just appeared: a second press at once was not meant for it.
        assert_eq!(alerts.shown().unwrap().id, "b");
        assert_eq!(alerts.take(start + ms(600), TTL), None);
        assert_eq!(alerts.take(start + ms(900), TTL).unwrap().id, "b");
        assert_eq!(alerts.take(start + ms(2000), TTL), None);
    }

    #[test]
    fn an_emptied_alert_leaves_the_screen_with_the_game_in_front() {
        // The hunt stopped (no login, another league) while an offer was shown.
        assert!(out_of_step(false, false, true, true));
        assert!(out_of_step(false, true, false, true));
        assert!(out_of_step(false, true, true, false));
        assert!(!out_of_step(false, true, true, true));
        assert!(!out_of_step(false, false, true, false));
    }

    #[test]
    fn a_price_alert_waits_for_the_game() {
        let (mut alerts, start) = (Alerts::new(), Instant::now());
        alerts.push(Offer { alert: true, ..offer("price") }, start);
        alerts.push(offer("a"), start);
        alerts.hold(start + ms(60_000));
        assert!(!alerts.tick(start + ms(60_100), TTL));
        assert_eq!(alerts.shown().unwrap().id, "price");
        alerts.clear();
        assert_eq!((alerts.shown().unwrap().id.as_str(), alerts.waiting()), ("price", 0));
        // Seen, it goes away like the others.
        assert!(alerts.tick(start + ms(60_000) + TTL, TTL));
        assert!(alerts.shown().is_none());
    }

    #[test]
    fn the_same_listing_is_told_once() {
        let now = Instant::now();
        let mut alerts = Alerts::new();
        assert!(alerts.push(offer("a"), now));
        assert!(!alerts.push(offer("a"), now));
        alerts.dismiss(now, TTL);
        assert!(!alerts.push(offer("a"), now + ms(1000)));
        assert!(alerts.shown().is_none());
    }

    #[test]
    fn offers_expire_on_screen_and_while_waiting() {
        let start = Instant::now();
        let mut alerts = Alerts::new();
        alerts.push(offer("a"), start);
        alerts.push(offer("old"), start + ms(10));
        alerts.push(offer("new"), start + ms(15_000));
        assert!(!alerts.tick(start + ms(19_999), TTL));
        assert!(alerts.tick(start + ms(20_010), TTL));
        assert_eq!((alerts.shown().unwrap().id.as_str(), alerts.waiting()), ("new", 0));
    }

    #[test]
    fn the_ticket_never_reaches_the_offer_window() {
        assert!(!serde_json::to_string(&offer("a")).unwrap().contains("token"));
    }
}
