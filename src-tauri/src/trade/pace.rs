//! How often the trade site may be asked. It says so in each answer, by kind of request; one that
//! goes over is refused, and so are the next ones for a while.

use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Kind {
    Search,
    Fetch,
    Exchange,
    Travel,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Limit {
    most: usize,
    within: Duration,
}

#[derive(Debug)]
pub struct Pace {
    limits: Vec<Limit>,
    /// The requests made, oldest first: this copy's, and the others the site has counted.
    made: Vec<Instant>,
    barred_until: Option<Instant>,
}

impl Pace {
    /// Until the site says: what it allowed when this was written.
    pub fn new(kind: Kind) -> Self {
        let limits: &[(usize, u64)] = match kind {
            Kind::Search => &[(5, 10), (15, 60), (30, 300)],
            Kind::Fetch => &[(12, 4), (16, 12)],
            Kind::Exchange => &[(5, 15), (10, 90), (30, 300)],
            Kind::Travel => &[(10, 10)],
        };
        let limits = limits.iter().map(|&(most, seconds)| Limit { most, within: Duration::from_secs(seconds) }).collect();
        Self { limits, made: Vec::new(), barred_until: None }
    }

    /// How long before the next request may go. None: now. The last one each limit allows is left to
    /// the user, who may have the site open.
    pub fn wait(&self, now: Instant) -> Option<Duration> {
        let full = self.limits.iter().filter_map(|limit| {
            let ours = limit.most.max(2) - 1;
            let first_to_leave = self.made.len().checked_sub(ours)?;
            Some(self.made[first_to_leave] + limit.within)
        });
        full.chain(self.barred_until).max()?.checked_duration_since(now).filter(|wait| !wait.is_zero())
    }

    pub fn one_goes(&mut self, now: Instant) {
        let longest = self.limits.iter().map(|limit| limit.within).max().unwrap_or_default();
        self.made.retain(|&made| now.duration_since(made) < longest);
        self.made.push(now);
    }

    pub fn bar(&mut self, now: Instant, wait: Duration) {
        self.barred_until = self.barred_until.max(Some(now + wait));
    }

    /// What an answer says: "ip,account" in X-Rate-Limit-Rules; for each, in X-Rate-Limit-Ip,
    /// "5:10:60,15:60:300" (at most 5 in 10 seconds, or be refused for 60; and so on), and in
    /// X-Rate-Limit-Ip-State the same for what was done: "2:10:0", or how long is left of a refusal.
    pub fn learn<'a>(&mut self, header: impl Fn(&str) -> Option<&'a str>, now: Instant) {
        let numbers = |name: &str| -> Vec<Vec<u64>> {
            let text = header(name).unwrap_or_default();
            text.split(',').map(|one| one.split(':').filter_map(|number| number.trim().parse().ok()).collect()).collect()
        };
        let mut limits = Vec::new();
        for rule in header("x-rate-limit-rules").unwrap_or_default().split(',').map(str::trim) {
            let done = numbers(&format!("x-rate-limit-{rule}-state"));
            for (place, limit) in numbers(&format!("x-rate-limit-{rule}")).iter().enumerate() {
                let &[most, seconds, ..] = limit.as_slice() else { continue };
                let limit = Limit { most: usize::try_from(most).unwrap_or(usize::MAX), within: Duration::from_secs(seconds) };
                limits.push(limit);
                let Some(&[counted, _, refused]) = done.get(place).map(Vec::as_slice) else { continue };
                if refused > 0 {
                    self.bar(now, Duration::from_secs(refused));
                }
                let known = self.made.iter().filter(|&&made| now.duration_since(made) < limit.within).count();
                let counted = usize::try_from(counted).unwrap_or(usize::MAX).min(limit.most);
                self.made.extend(std::iter::repeat_n(now, counted.saturating_sub(known)));
            }
        }
        if !limits.is_empty() {
            self.limits = limits;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn seconds(count: u64) -> Duration {
        Duration::from_secs(count)
    }
    fn told<'a>(headers: &'a [(&'a str, &'a str)]) -> impl Fn(&str) -> Option<&'a str> {
        move |name| headers.iter().find(|(header, _)| header.eq_ignore_ascii_case(name)).map(|(_, value)| *value)
    }

    #[test]
    fn one_is_left_of_each_limit() {
        let start = Instant::now();
        let mut pace = Pace::new(Kind::Search);
        for second in 0..4 {
            assert_eq!(pace.wait(start + seconds(second)), None);
            pace.one_goes(start + seconds(second));
        }
        // The first of the four leaves the ten seconds.
        assert_eq!(pace.wait(start + seconds(4)), Some(seconds(6)));
        assert_eq!(pace.wait(start + seconds(10)), None);
        pace.one_goes(start + seconds(10));
        assert_eq!(pace.wait(start + seconds(10)), Some(seconds(1)));
    }

    #[test]
    fn the_longest_wait_counts() {
        let start = Instant::now();
        let mut pace = Pace::new(Kind::Search);
        for four in 0..3 {
            (0..4).for_each(|_| pace.one_goes(start + seconds(12 * four)));
        }
        (0..2).for_each(|_| pace.one_goes(start + seconds(36)));
        // Two in 10 seconds, but 14 of the 15 in a minute.
        assert_eq!(pace.wait(start + seconds(36)), Some(seconds(24)));
    }

    #[test]
    fn it_does_as_the_site_says() {
        let now = Instant::now();
        let mut pace = Pace::new(Kind::Search);
        pace.one_goes(now);
        pace.learn(told(&[("X-Rate-Limit-Rules", "Ip,Account"), ("X-Rate-Limit-Ip", "8:10:60,60:300:1800"), ("X-Rate-Limit-Ip-State", "1:10:0,1:300:0"), ("X-Rate-Limit-Account", "3:5:60")]), now);
        let limit = |most, within| Limit { most, within: seconds(within) };
        assert_eq!(pace.limits, [limit(8, 10), limit(60, 300), limit(3, 5)]);
        assert_eq!(pace.wait(now), None);
        pace.one_goes(now);
        assert_eq!(pace.wait(now), Some(seconds(5)));
        // An answer without them, or with nonsense, changes nothing.
        pace.learn(told(&[]), now);
        pace.learn(told(&[("x-rate-limit-rules", "ip"), ("x-rate-limit-ip", "x:y")]), now);
        assert_eq!(pace.limits.len(), 3);
    }

    #[test]
    fn what_others_asked_counts_too() {
        let now = Instant::now();
        let mut pace = Pace::new(Kind::Search);
        pace.one_goes(now);
        let headers = [("x-rate-limit-rules", "ip"), ("x-rate-limit-ip", "5:10:60"), ("x-rate-limit-ip-state", "4:10:0")];
        pace.learn(told(&headers), now);
        assert_eq!(pace.made.len(), 4);
        assert_eq!(pace.wait(now), Some(seconds(10)));
        // Said again, they aren't counted twice.
        pace.learn(told(&headers), now);
        assert_eq!(pace.made.len(), 4);
    }

    #[test]
    fn a_refusal_lasts_as_long_as_said() {
        let now = Instant::now();
        let mut pace = Pace::new(Kind::Travel);
        pace.learn(told(&[("x-rate-limit-rules", "ip"), ("x-rate-limit-ip", "10:10:60"), ("x-rate-limit-ip-state", "0:10:40")]), now);
        assert_eq!(pace.wait(now), Some(seconds(40)));
        pace.bar(now, seconds(5));
        assert_eq!(pace.wait(now), Some(seconds(40)));
        assert_eq!(pace.wait(now + seconds(40)), None);
    }
}
