//! What the user can set, with what each starts at. The names are those of settings.json: changed, a user's choice is lost.
//! src/options/settings.ts has the same for the pages.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use super::keys::{Shortcuts, second_keys};
use crate::notes::NoteDetails;

/// Structures where whatever the file lacks starts at the value beside it.
macro_rules! saved {
    ($($(#[$about:meta])* $name:ident { $($(#[$note:meta])* $field:ident: $kind:ty = $start:expr;)* })*) => { $(
        $(#[$about])*
        #[derive(Clone, Debug, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase", default)]
        pub struct $name { $($(#[$note])* pub $field: $kind,)* }

        impl Default for $name {
            fn default() -> Self {
                Self { $($field: $start,)* }
            }
        }
    )* };
}

saved! {
    Settings {
        /// "garimpo" or "minimal".
        theme: String = "garimpo".into();
        /// "en", "pt" or "auto", the language of Windows; so is any other.
        language: String = "auto".into();

        // Keys and windows
        shortcuts: Shortcuts = Shortcuts::default();
        #[serde(deserialize_with = "second_keys")]
        alt_shortcuts: Shortcuts = Shortcuts::none();
        overlay: OverlaySettings = Default::default();
        hot_corner: HotCorner = Default::default();
        dock: DockSettings = Default::default();
        text_colors: TextColors = Default::default();

        // The user's own words: they never leave this computer, nor go in a log.
        notepad: Vec<String> = vec![];
        note_details: Vec<NoteDetails> = vec![];

        // Reading the screen
        screen_read: bool = true;
        /// Also when the game's own key shows the names on the ground: once for each press.
        ground_on_alt: bool = true;
        /// The label worth the most in a colour of its own.
        screen_read_best: bool = true;
        screen_read_best_color: String = "#2fd6a6".into();

        // Items and crafting
        /// How likely each modifier is.
        show_chances: bool = true;
        /// Ticked on every item they work on: those that only add.
        default_currencies: Vec<String> = ["transmute", "aug", "regal", "alch", "exalted"].map(Into::into).into();
        /// More than one ticked at a time.
        currency_multi: bool = false;
        item_check: ItemCheck = Default::default();
        /// With the builds' profiles.
        map_check: MapCheck = Default::default();
        /// What the user wears: the copied text of each, by its place.
        my_gear: HashMap<String, String> = HashMap::new();

        // Market
        prices: PriceSettings = Default::default();
        trade: TradeSettings = Default::default();
        hunter: HunterSettings = Default::default();
        followed: Vec<FollowedItem> = vec![];

        // One key that writes a whole line in the chat isn't what GGG's rules allow: the user's choice, each on its own.
        /// Tells over the game when a recipe begins to look good.
        craft_alert: bool = false;
        /// Follows offers of the trade site to tell what sells fast.
        demand_tracker: bool = false;
        chat_commands: bool = false;
        played_command: bool = false;

        // Garimpo itself
        check_updates: bool = true;
        /// In seconds since 1970.
        last_update_check: u64 = 0;
        /// The version whose news were seen; "": of before they were kept.
        last_seen_version: String = String::new();
        quit_with_game: bool = false;
    }

    OverlaySettings {
        /// Of its usual size.
        scale: f64 = 1.0;
        /// Where the user put it; None: beside the game's panels.
        position: Option<Offset> = None;
        /// From 0.3 to 1.
        opacity: f64 = 0.95;
        /// "dps", "possible", "enchants", "essences", "source".
        hidden_sections: Vec<String> = vec![];
        /// Taller than the game: prefixes beside suffixes, rather than a scroll.
        two_columns: bool = true;
        currency_bar: bool = true;
        /// A pinned overlay keeps its item, and the next one opens another.
        pinned_stays: bool = true;
        /// What a currency would remove is struck through too.
        strike_removed: bool = true;
    }

    /// "#rrggbb" each.
    TextColors {
        current_mods: String = "#8888ff".into();
        possible_mods: String = "#c9c2ad".into();
        can_roll: String = "#7bc67b".into();
        /// "Can roll", where something of the item goes first.
        destructive: String = "#e05a4f".into();
        price_bars: String = "#4f8f7b".into();
    }

    /// The mouse left in a corner of any screen opens Garimpo.
    HotCorner {
        enabled: bool = true;
        /// Or "topLeft".
        corner: String = "topRight".into();
        delay_ms: u32 = 2000;
        /// Also from the game.
        in_game: bool = true;
    }

    /// The bar at the right of the game (dock.rs).
    DockSettings {
        enabled: bool = true;
        /// Its logo alone, until the mouse is on it.
        folded: bool = false;
        /// The live craft profit is in it.
        craft: bool = false;
        /// Where it starts, of the game's height: under the quests, above the inventory's grid.
        top: f64 = 0.27;
    }

    PriceSettings {
        enabled: bool = true;
        /// As poe.ninja calls it; "": the current one.
        league: String = String::new();
        /// Of "exalted", "chaos" and "divine".
        units: Vec<String> = vec!["exalted".into()];
    }

    MapCheck {
        /// Without it, a waystone is an item as any other.
        enabled: bool = true;
        /// Its place among them.
        active: usize = 0;
        profiles: Vec<MapProfile> = vec![MapProfile::default()];
    }

    /// What one build wants. Modifiers are texts with "#" for their numbers.
    MapProfile {
        name: String = "Default".into();
        /// Can't be run.
        brick: Vec<String> = vec![];
        danger: Vec<String> = vec![];
        wanted: Vec<String> = vec![];
        items: ItemRules = Default::default();
    }

    ItemRules {
        /// "global", "perType", or "exceptions": global but for some types.
        mode: String = "global".into();
        rules: Vec<ItemRule> = vec![];
    }

    /// For one modifier. Each colour has the first and last of its tiers; none: all of them.
    ItemRule {
        /// "": any.
        r#type: String = String::new();
        item_class: String = String::new();
        #[serde(skip_serializing_if = "Option::is_none")]
        good: Option<Vec<u32>> = None;
        #[serde(skip_serializing_if = "Option::is_none")]
        fair: Option<Vec<u32>> = None;
        #[serde(skip_serializing_if = "Option::is_none")]
        low: Option<Vec<u32>> = None;
        /// The points of its first tier, from which those of the others come…
        #[serde(skip_serializing_if = "Option::is_none")]
        score: Option<f64> = None;
        /// …but for those the user wrote.
        #[serde(skip_serializing_if = "Option::is_none")]
        scores: Option<Vec<Option<f64>>> = None;
    }

    ItemCheck {
        enabled: bool = true;
        show_score: bool = true;
        /// Buttons to keep an item as one's own, and to compare with it.
        compare: bool = true;
        /// Worst first.
        levels: Vec<ScoreLevel> = vec![
            ScoreLevel { max: Some(300.0), label: "Bad gear".into(), color: "#ff8a8a".into(), listing: "dim".into(), ..Default::default() },
            ScoreLevel { min: Some(300.0), max: Some(420.0), label: "Good gear".into(), color: "#f0a65a".into(), listing: "normal".into() },
            ScoreLevel { min: Some(420.0), label: "Awesome gear".into(), color: "#8fd6a8".into(), listing: "highlight".into(), ..Default::default() },
        ];
        /// The offers of the price check too.
        trade_verdicts: bool = false;
        /// Where the overlay has the colour of most of the item's tiers, and that of its score: "title", "border" or "none".
        grade_frame: String = "none".into();
        score_frame: String = "none".into();
        /// Item types that have no score, and those whose offers have none.
        score_skip: Vec<String> = unscored();
        trade_skip: Vec<String> = unscored();
        /// "swap": only the set in use counts. "both": the two.
        weapon_sets: String = "swap".into();
        /// 1 or 2.
        active_set: u8 = 1;
    }

    /// What a score is called. No `min` or no `max`: no end on that side.
    ScoreLevel {
        min: Option<f64> = None;
        max: Option<f64> = None;
        label: String = String::new();
        /// "": by its place among them.
        color: String = String::new();
        /// "highlight", "normal" or "dim"; "": by its place too.
        listing: String = String::new();
    }

    TradeSettings {
        /// Only offers of the same base, or of all its kind.
        same_base: bool = false;
        /// Of each of the item's values, in %: the least asked for.
        min_percent: u32 = 90;
        /// As the site calls it: "securable", "available", "onlineleague", "online" or "any".
        sale_type: String = "securable".into();
        /// Ticked at first: the modifiers of these tiers…
        tick_tier_min: u32 = 1;
        tick_tier: u32 = 2;
        /// …and, where there are none, those of the item's so many best.
        best_tiers: u32 = 2;
        /// 10 for each request.
        listings: u32 = 20;
        /// "rolled", "all" or "none".
        unique_ticks: String = "rolled".into();
        /// "settings", as said above, or "all" or "none".
        start_ticks: String = "settings".into();
        /// "Name#1234": one's own offers are no price.
        account: String = String::new();
        /// "none": all but uniques. "item": that of the item.
        rarity_filter: String = "none".into();
        /// See Settings::catch_up; not in a file of before 0.5.4.
        #[serde(default)]
        model_migrated: bool = true;
    }

    /// Told of what is sold far below its price.
    HunterSettings {
        enabled: bool = false;
        /// How far, in %.
        discount: f64 = 50.0;
        sound: bool = true;
        show_seconds: u64 = 20;
        watches: Vec<HunterWatch> = vec![];
    }

    HunterWatch {
        id: String = String::new();
        /// "unique", whose price the market tells, or "search", one that was saved.
        kind: String = String::new();
        name: String = String::new();
        base: String = String::new();
        #[serde(skip_serializing_if = "Option::is_none")]
        query: Option<serde_json::Value> = None;
        /// Instead of the hunter's.
        #[serde(skip_serializing_if = "Option::is_none")]
        discount: Option<f64> = None;
        /// The most to pay, whatever the market says; a search has no other.
        #[serde(skip_serializing_if = "Option::is_none")]
        max_exalted: Option<f64> = None;
        enabled: bool = false;
    }

    FollowedItem {
        name: String = String::new();
        /// A unique's.
        base: String = String::new();
        /// Its price when it was added, and when that was, in ms.
        exalted: f64 = 0.0;
        since: u64 = 0;
        #[serde(skip_serializing_if = "Option::is_none")]
        alert: Option<PriceAlert> = None;
    }

    PriceAlert {
        exalted: f64 = 0.0;
        /// Told when the price is above it, not below.
        above: bool = false;
        /// Not again before the price has been on the other side.
        told: bool = false;
    }
}

/// In the screen's own dots, from the game's top left corner.
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Offset {
    pub x: i32,
    pub y: i32,
}

/// Few modifiers, or ones no rule fits: they would always look bad.
fn unscored() -> Vec<String> {
    ["Unique", "Charms", "Life Flasks", "Mana Flasks", "Coins", "Tablets", "Relics"].map(Into::into).into()
}

impl Settings {
    /// The language Garimpo speaks; src/i18n/i18n.ts decides the same way for the windows.
    pub fn in_portuguese(&self) -> bool {
        const PORTUGUESE: u16 = 0x16;
        match self.language.as_str() {
            "pt" => true,
            "en" => false,
            // SAFETY: takes nothing. The low ten bits are the language, the others the country.
            _ => PORTUGUESE == 0x3ff & unsafe { windows::Win32::Globalization::GetUserDefaultUILanguage() },
        }
    }

    /// What an older version saved, as this one wants it. True: something changed.
    pub fn catch_up(&mut self) -> bool {
        let old_theme = !["garimpo", "minimal"].contains(&self.theme.as_str());
        if old_theme {
            self.theme = "garimpo".into();
        }
        // Up to 0.5.4 a price check asked for at least all the item had, 10 offers in the colours of their score: too few to tell
        // a price. Once: what the user sets next stays.
        let old_check = !std::mem::replace(&mut self.trade.model_migrated, true);
        if old_check {
            self.trade.min_percent = if self.trade.min_percent < 100 { self.trade.min_percent } else { 90 };
            self.trade.listings = if self.trade.listings == 10 { 20 } else { self.trade.listings };
            self.item_check.trade_verdicts = false;
        }
        old_theme || old_check
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{from_value, json, to_value};

    use super::*;

    fn read(file: serde_json::Value) -> Settings {
        from_value(file).unwrap()
    }

    #[test]
    fn a_file_of_an_older_version_keeps_all_it_has() {
        let settings = read(json!({
            "shortcuts": { "modCheck": { "code": "KeyD", "vk": 68, "label": "Alt + D" } },
            "overlay": { "scale": 1.3, "position": { "x": 40, "y": 80 } },
            "language": "pt", "showChances": false, "ofAnotherVersion": 1,
        }));
        assert_eq!((settings.shortcuts.mod_check.vk, settings.shortcuts.trade_search.vk), (68, 0x46));
        assert_eq!((settings.overlay.scale, settings.overlay.position.unwrap().y, settings.overlay.opacity), (1.3, 80, 0.95));
        assert_eq!((settings.language.as_str(), settings.show_chances, settings.check_updates), ("pt", false, true));
    }

    #[test]
    fn a_shortcut_the_file_lacks_has_no_second_key() {
        let settings = read(json!({ "altShortcuts": { "modCheck": { "code": "F8", "vk": 119, "label": "F8" } } }));
        assert!(settings.alt_shortcuts.mod_check.is_set());
        assert!(!settings.alt_shortcuts.hideout.is_set() && !settings.alt_shortcuts.buy_offer.is_set());
        assert!(!read(json!({})).alt_shortcuts.mod_check.is_set());
    }

    #[test]
    fn saved_and_read_again_it_is_the_same() {
        let mut settings = read(json!({
            "mapCheck": { "profiles": [{ "name": "Monk", "items": { "rules": [{ "type": "+# to maximum Life", "good": [], "scores": [null, 80] }] } }] },
            "hunter": { "watches": [{ "id": "1", "kind": "search", "query": { "a": [1] }, "maxExalted": 5 }] },
            "followed": [{ "name": "Headhunter", "alert": { "exalted": 9, "above": true } }],
        }));
        settings.notepad = vec!["  é漢🙂\t\"\\d+\" ".into()];
        let file = to_value(&settings).unwrap();
        assert_eq!(to_value(read(file.clone())).unwrap(), file);
        assert_eq!(file["mapCheck"]["profiles"][0]["items"]["rules"][0], json!({ "type": "+# to maximum Life", "itemClass": "", "good": [], "scores": [null, 80.0] }));
    }

    #[test]
    fn nothing_against_the_rules_unless_the_user_says_so() {
        for (file, both) in [(json!({}), (false, false)), (json!({ "chatCommands": true }), (true, false)), (json!({ "playedCommand": true }), (false, true))] {
            let settings = read(file);
            assert_eq!((settings.chat_commands, settings.played_command), both);
        }
        assert!(!Settings::default().hunter.enabled);
    }

    #[test]
    fn an_old_price_check_changes_once() {
        let mut settings = read(json!({ "trade": { "minPercent": 100, "listings": 10, "saleType": "any" }, "itemCheck": { "tradeVerdicts": true } }));
        assert!(settings.catch_up());
        assert_eq!((settings.trade.min_percent, settings.trade.listings, settings.trade.sale_type.as_str(), settings.item_check.trade_verdicts), (90, 20, "any", false));
        settings.trade.min_percent = 100;
        settings.item_check.trade_verdicts = true;
        let mut again = read(to_value(&settings).unwrap());
        assert!(!again.catch_up());
        assert_eq!((again.trade.min_percent, again.item_check.trade_verdicts), (100, true));
        let mut own = read(json!({ "trade": { "minPercent": 80 } }));
        own.catch_up();
        assert_eq!(own.trade.min_percent, 80);
        assert!(!Settings::default().catch_up());
    }

    #[test]
    fn a_theme_that_is_gone_becomes_ours() {
        for (saved, now) in [("obsidian", "garimpo"), ("minimal", "minimal"), ("garimpo", "garimpo")] {
            let mut settings = Settings { theme: saved.into(), ..Default::default() };
            assert_eq!(settings.catch_up(), saved != now);
            assert_eq!(settings.theme, now);
        }
    }
}
