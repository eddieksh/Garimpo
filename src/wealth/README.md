# Wealth

What the user's Currency tabs are worth, how it grows, and how much is earned for each hour played.

| File | What it does |
| --- | --- |
| `WealthPanel.vue`, `wealth.ts` | The page, and what it has: the parts of it are `WealthSummary`, `TabChooser`, `ReadSteps`, `WealthChart`, `TabTable` |
| `refresh.ts` | A press on Refresh: one screen read, one point |
| `reader.ts` | The Currency tab, from a picture of the game: which cell has how many of what |
| `stash-cells.ts`, `stack-counts.ts`, `empty.ts` | Where the cells are, what is written on each, and which ones are empty |
| `archive.ts`, `worth.ts`, `rate.ts` | What is kept, what it is worth, and what is earned for each hour |
| `played.ts`, `window-return.ts` | The time played, as the game answers to `/played`, and the window that comes back after asking |

## The rules of the game

One press on Refresh reads the screen once. Nothing reads it by itself, there is no second try, no picture is kept, and nothing is sent to the game. Asking for `/played` is another button, off until the user turns it on in Options → Chat commands. A test checks this in the code.

Our windows aren't hidden for the read. `wealth.rs` has Windows leave them out of screen captures for about 0.1 s (Windows 10 2004 or later), so a screen recorder misses them then too. The game has to be on the screen, not in front.

## Reading the tab

The game has to be 1080 or 1440 pixels high. The league's Currency tab always has its cells in the same places, up to a few pixels: `currency-layout.json` has them, with the currency each one is for. The frames of the cells (`frames.json`) say if it is that tab. If they aren't there, nothing is saved.

A count is read with the shapes of its digits (`stack-digits.json`), in the size that most of the tab's cells have. When one sign isn't sure, or something else that looks like one follows, the count is **unknown**. It is never guessed, and unknown isn't zero: it is left out of the total, and said so. "21.6K" counts as 21,600. A cell is zero only when it looks like one of the known pictures of empty cells (`empty-templates.json`), which aren't there for all of them.

Measured on the seven public reference pictures, 245 of the 259 counts are read, and none is wrong. It is the same with less light, more noise or the tab moved a little. With the digits learned from half of the cells, the other half has no wrong one either. In drawn pictures with "K" and decimal points, none is wrong. No reference picture has a "K" at 1440 pixels, and this isn't a measure of the user's own game.

```
python3 scripts/wealth-fixtures.py <new directory>
WEALTH_FIXTURES=<that directory> npx vitest run src/wealth/reader
node scripts/wealth-digits.mjs <that directory>     # learns the 1440 digits again
node scripts/wealth-icons.mjs                       # icons.json, from the trade API
```

The places of the cells, the frames, the empty cells, the 1080 digits and the reference pictures come from other projects: see `THIRD_PARTY_NOTICES.md`.

## What is kept

In the window's own storage, `garimpo.wealth2`, the last 200 points of each league. A point has the tab just read, the league's other tabs as they were last read, and the prices of that moment. What it is worth never changes later. Something moved from a tab to another counts twice, or not at all, until both are read. Data that can't be read is never written over: the user can export it, and delete it.

## For each hour played

What the tab just read gained since the last time it was read, by the time played between the two. Only what was known both times is compared. The prices are those of each time, so a change of price is part of it.

The time is in the game's answer to `/played`, at the end of its log (`Client.txt`, only read; seen in an English game only):

```
2026/12/13 20:50:08 166149328 3ef23181 [INFO Client 13532] : You have played for 1 day, 6 hours, 48 minutes, and 50 seconds.
```

It has to come in the two minutes before the reading. It doesn't name the character. Another one is noticed when the time goes down, or up faster than the clock; one that happens to fit isn't. Where the rate can't be told, the page says why.
