# Caçador, Mercado e Lucro Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline).

**Goal:** Add a one-key deal hunter, a market tracker and a craft-profit panel to LazyPoe2, in Portuguese.
**Architecture:** `hunter_core.rs` (pure: protocol, alert queue) + `hunter.rs` (live connections, window, sound). `src/hunter`, `src/market`, `src/craft` hold pure tested logic; one panel each in the main window; a click-through `offer` window.
**Tech Stack:** Tauri 2, Rust, Vue 3, Vitest, tokio-tungstenite (rustls).
**Spec:** ../specs/2026-12-22-cacador-mercado-lucro-design.md

## Global Constraints
- One key press = at most one travel request. Hunter off by default. Max 10 watches on. Default discount 50%.
- Every new command declared in build.rs, lib.rs and the capability of the window that calls it.
- New UI text goes through t(); Portuguese in i18n-pt.ts, listed in i18n-pending.ts for FR/ES.

## Review Focus
- Listing in an unknown currency or without a price: no alert.
- Market price missing or stale for a watch: no alert, shown as "no market price".
- Two offers at once: F6 travels to the one shown, never the queued one.
- Login refused (401/403): stops, says so, no retry loop.
- Same listing announced twice: one alert.

### Task 1: Identity and updater
- [ ] tauri.conf product/identifier; `createUpdaterArtifacts` false; update checks off. Test: `updates.test.ts` — `checkForUpdate` never calls the updater.
### Task 2: `src-tauri/src/hunter_core.rs`
- [ ] `parse_live(&str) -> Live`, `Alerts::{push,shown,take,dismiss,tick}`, `backoff(u32) -> Duration`; unit tests incl. queue and 300 ms guard.
### Task 3: settings and shortcuts
- [ ] `HunterSettings`, `HunterWatch`; bindings `buyOffer` (F6), `dismissOffer` (Esc), active only while an alert is shown.
### Task 4: `src-tauri/src/hunter.rs`
- [ ] commands `hunter_sync`, `hunter_alert`, `hunter_current`; events `hunter-status`, `hunter-listings`, `hunter-offer`.
### Task 5: `src/market/uniques.ts`, `src/market/rows.ts` + tests; `unique_overview` command; MarketPanel.
### Task 6: `src/hunter/hunter.ts`, `service.ts` + tests; HunterPanel; OfferView.
### Task 7: `src/craft/profit.ts` + tests; CraftProfitPanel.
### Task 8: `src/i18n-pt.ts`, language picker, `auto` picks Portuguese; coverage test.
### Task 9: README, full tests, Windows build, screenshots.
