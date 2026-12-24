//! Prices from poe.ninja's public PoE2 API (economy overviews). Fetched here and not in the
//! webview, which poe.ninja doesn't allow (no CORS). Read-only: its lists once an hour, and what is
//! on the craft page every ten minutes while it is open.

use serde_json::Value;
use tauri_plugin_http::reqwest;

const API: &str = "https://poe.ninja/poe2/api";
/// Overviews the app reads: every category of poe.ninja's PoE2 economy (currency, fragments,
/// abyssal bones, uncut and lineage gems, essences, soul cores, idols, runes, omens, expedition,
/// liquid emotions, catalysts, verisium, forgemarks).
const CATEGORIES: [&str; 15] = ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium", "Forgemarks"];

async fn get(url: reqwest::Url) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .user_agent(crate::USER_AGENT)
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("poe.ninja answered {}", response.status()));
    }
    let body = response.bytes().await.map_err(|e| e.to_string())?;
    serde_json::from_slice(&body).map_err(|e| e.to_string())
}

/// Trade leagues poe.ninja has prices for (current league, its hardcore version, Standard…).
#[tauri::command]
pub async fn price_leagues() -> Result<Value, String> {
    let url = reqwest::Url::parse(&format!("{API}/data/index-state")).map_err(|e| e.to_string())?;
    let state = get(url).await?;
    Ok(state.get("economyLeagues").cloned().unwrap_or(Value::Array(Vec::new())))
}

/// One price overview of a league: items, their value in the primary currency, and its rates.
#[tauri::command]
pub async fn price_overview(league: String, category: String) -> Result<Value, String> {
    if !CATEGORIES.contains(&category.as_str()) {
        return Err(format!("unknown price category {category}"));
    }
    let url = reqwest::Url::parse_with_params(
        &format!("{API}/economy/exchange/current/overview"),
        &[("league", league.as_str()), ("type", category.as_str())],
    )
    .map_err(|e| e.to_string())?;
    get(url).await
}

/// What one item is traded for in each currency, today and in the days before. In the game's exchange each
/// currency has its own price, and the overview only gives one.
#[tauri::command]
pub async fn price_pairs(league: String, category: String, id: String) -> Result<Value, String> {
    if !CATEGORIES.contains(&category.as_str()) || !is_item_id(&id) {
        return Err(format!("unknown item in {category}"));
    }
    let url = reqwest::Url::parse_with_params(
        &format!("{API}/economy/exchange/current/details"),
        &[("league", league.as_str()), ("type", category.as_str()), ("id", id.as_str())],
    )
    .map_err(|e| e.to_string())?;
    get(url).await
}

/// "concentrated-liquid-fear".
fn is_item_id(id: &str) -> bool {
    (1..=100).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
}

/// Lists of unique items poe.ninja follows from what is on sale.
const UNIQUES: [&str; 8] = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueJewels", "UniqueFlasks", "UniqueCharms", "UniqueTablets", "UniqueSanctumRelics"];

/// One list of unique items: their price, their last 7 days and how many are on sale.
#[tauri::command]
pub async fn unique_overview(league: String, category: String) -> Result<Value, String> {
    if !UNIQUES.contains(&category.as_str()) {
        return Err(format!("unknown list of uniques {category}"));
    }
    let url = reqwest::Url::parse_with_params(
        &format!("{API}/economy/stash/current/item/overview"),
        &[("league", league.as_str()), ("type", category.as_str())],
    )
    .map_err(|e| e.to_string())?;
    get(url).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_item_is_asked_for_by_its_id_alone() {
        assert!(is_item_id("concentrated-liquid-fear") && is_item_id("uncut-skill-gem-level-19"));
        for id in ["", "Liquid Fear", "a/../b", "a&type=b", "á"] {
            assert!(!is_item_id(id), "{id}");
        }
    }

    /// Reaches poe.ninja: run with `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn fetches_leagues_and_prices() {
        tauri::async_runtime::block_on(async {
            let leagues = price_leagues().await.expect("leagues");
            assert!(leagues.as_array().is_some_and(|l| !l.is_empty()));
            let overview = price_overview("Standard".into(), "Currency".into()).await.expect("overview");
            assert!(overview["lines"].as_array().is_some_and(|l| !l.is_empty()));
            assert!(price_overview("Standard".into(), "Other".into()).await.is_err());
        });
    }
}
