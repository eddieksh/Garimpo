# Changelog

## 0.9.8

- An unidentified unique is no longer given the price of what it may be, on the ground or in the price check: it says "unidentified", and its price is the lowest asked for one of its base that is unidentified too. In the price check, what it may be is one click away.

## 0.9.7

- In demand shows what went: the last six items of each kind, with their base, modifiers and tiers, price, and how long they were on sale. It also says when it looks next, sorts by price, and has its place in Home.
- The market's table fits in a narrow window.
- In demand names modifiers only once eight or more of a kind are gone: of fewer, what they share is chance.

## 0.9.6

- In demand, a new page: which kinds of rare items leave the trade site fastest, at what price, and with which modifiers more than the others. It follows real offers over hours, a few requests at a time. Off until turned on.

## 0.9.5

- Craft profit can tell over the game, once, that a recipe became worth checking, with what to buy and sell it for. Off until ticked; it asks for prices only while the game is open.
- When no seller of the trade site asks near the real price, "Check" says so, instead of giving the averages as if they were the site's.
- The table of recipes fits in a window of any width.

## 0.9.4

- The game's data is that of 1.0.1: 26 new bases, new idols and essences, the renamed passives of amulets, the trade site's new modifiers. A material added by a patch no longer waits for a new version.
- Prices are asked at pathofexile2.com, and a login there is the one used for trips even when one of the old address is still saved. Options asks for the new login when only the old one is there.
- A trip that wasn't made says why, in the user's language, and no longer that prices are unavailable.

## 0.9.3

- The login on pathofexile2.com is saved again. Garimpo asked the site about it where the site now wants a token of its own page's too, so every login was refused, a pasted POESESSID as well. It asks for the trade settings instead, which take the cookie alone.
- The login window is looked at for as long as it is open, every session in it is tried, and closing it with nothing saved says so.
- The live profit opens on the recipe of the last price read.

## 0.9.2

- Live profit over the game: the floating bar holds one recipe with its Market Ratios, its profit and the whole numbers to type. The averages come again by themselves while the bar is seen; with the exchange open, the game's own Alt puts the real price in it, once for each press, and the panel goes to the recipe of what was read. It says how old each price is, and what to read next.

## 0.9.1

- The game's own price: with the currency exchange open, the key that reads the screen (Alt + B) reads the Market Ratio, says the profit over the game, and the craft page counts with it for half an hour. One press, one read.
- "Pays" is only said of prices read in the game. By the averages a recipe is at most "Check in the game", and one that isn't traded much needs 20 % of room: the averages told 2.03 chaos for what the game gave 1.60.
- Whole numbers to type in the exchange, to buy and to sell, that keep the profit after rounding. Prices are written as the game does (1.73 : 1).

## 0.9.0

- Craft profit is checked in each currency. In the game a thing has one price in chaos, another in divines and another in Exalted Orbs; the single price used until now showed profits that nobody could have. A recipe pays only when it does in every currency it is traded for; the others are told as tight or as a loss, with how many of the last 7 days they paid.
- Live prices: a recipe opened with Check asks the trade site for what its sellers ask, again each minute, weighs it against what the game's exchange pays, and says whether the margin went up or down. An ask far from the game's price doesn't count. The list asks poe.ninja again every ten minutes.
- The gold the exchange takes, for each recipe.
- Type the prices seen in the game's exchange, for a recipe and for each material of a craft; chaos is a currency of the page too.
- New recipes: Origin Core, and the essences.

## 0.8.1

Found by looking at every page with the real prices of the league.

- Craft profit puts first what much money can go through, not the best margin on a few trades a day. Home shows the best three.
- Home: Rising and Falling leave out materials that are hardly traded.
- Deal hunter: offers first the dear uniques with many on sale, where a price typed wrong is likelier.
- Numbers are written as in the user's language: 1.234,5 in Portuguese.

## 0.8.0

- Craft profit opens on what pays now: the recipes whose result is certain (three emotions or runes into the next one, shards, splinters), with their cost, sale price, profit, trend and how much is traded. What hardly anyone trades is left out. One click follows an idea.
- A craft followed can sell at the market's price of its result: no search to save, nothing to type.
- A narrow window no longer cuts wide pages at the right.

## 0.7.0

- Garimpo's own code replaces most of the code it started from. See CREDITOS.md for what remains.
- New pages: options, notepad and screen notes, help, the item over the game, the price check, the full trade search, the craft simulator, Wealth and the market's exchange.
- Craft: quality, sockets, augments, gems, the anvil and the corruption currencies are explained in short sentences, on the item page and in the simulator. Augments for foci, shields, swords and traps now match their items. Emotions of an amulet show what each costs.
- Wealth: a new reader of the currency tab, and the archive of the readings.
- Shortcuts: one listener for keys and mouse buttons; no key is reserved.
- Saved crafts and trades: a damaged entry says what couldn't be read, and never takes the others with it.
- Portuguese and English. French and Spanish are gone, in the interface as in the items read: the game has to be in English. Dates and numbers follow the language.
- Garimpo has its own identity on the computer (io.github.eddieksh.garimpo). Settings, saved searches and the trade site's login come along at the first start; the old folder is left as it was. Settings of LazyPoe2 itself, from before Garimpo, are no longer converted.
- The game's data is built in this repository, and downloaded from it.
- Ready for the Microsoft Store: a package of its own (loja/), in which Windows updates Garimpo and starts it with the session.

## 0.6.0

- Price alerts: the bell of an item in Market. Told once over the game when the price of poe.ninja gets there, then again only after it went back by 3 %. Works with the deal hunter off, and waits for the game to be in front. Uncertain prices (under 5 on sale) never trigger one.
- Maps page: the session read from Client.txt (read-only): maps finished, maps an hour, average time without the trips to the hideout, deaths and share of the time spent in maps.
- Waystone search for the stash or a vendor, made from the marks of the build profile: bricks (and dangers) left out, a lowest tier, wanted modifiers if asked. At most 250 characters; what doesn't fit is listed. English client only.
- Price check: the note to sell at the lowest or the typical price, copied with a click; an item with its own price is compared with the offers.
- Ideas from Exilium, Sextant, PoE2 Exalt Overlay and Exiled Exchange 2; the code is Garimpo's own.

## 0.5.5

- Updates: looked for at the project's new address (eddieksh/Garimpo). The update button says when no version is published yet.
- The installer is built on Windows with Microsoft's tools, carries the WebView2 installer instead of downloading it, and is scanned by Microsoft Defender before publishing.

## 0.5.4

- Price check redone on the model of Exiled Exchange 2: what is searched, filters to click, one list of the item's stats, then the offers with the cheapest and the typical price. A change puts the offers away until the next search, so the prices shown always belong to what is ticked.
- What is searched at first: defences or DPS, total life and resistances, movement speed, then the best modifiers up to four in all, from 90 % of the value. A modifier already counted in a total or in the DPS is no longer searched again. Runes, anointments and modifiers that rarely matter are hidden, with the reason.
- Uniques: their rolled values when there are three or fewer, else the name only; the margin is a share of the roll range. Waystones and flasks are compared by base. Corrupted items are compared with any state.
- Tabs for a similar item or the base for crafting; one offer per seller; "Accept lower values" when few are found.
- Saved settings change once: 100 % to 90 %, 10 offers to 20, no score colours.

## 0.5.3

- Values of the items on the ground: in Exalted and Chaos Orbs with two decimals, or in Divine Orbs from two up. Moving or clicking no longer hides them nor cancels the search on the trade site: they go on for 10 seconds as a list at the right of the screen. Letting go of Alt no longer hides them, and a missed release of the key no longer blocks the next presses.
- Deal hunter: it now asks pathofexile2.com, where Path of Exile 2's live search moved with the game's 1.0 (the old address closes the connection). That site has its own login, asked once. The price check keeps the old address, which still answers, unless the only login saved is the new one.
- Deal hunter: reconnects as the site's own page does (stops after five failures, waits when the account's limit is reached) and opens 40 live searches a day at most. The site's reason for closing is shown.
- Travel to Hideout: when the site says the item is in demand, a second press confirms it.
- Deal hunter: one line says whether it is watching and, if not, what is missing (login, item, switch, game, price), with the button that fixes it. The green dot of the menu and of the floating bar shows only while the trade site is really watched.

## 0.5.2

- Floating bar on the right edge of the game, with the icons of the views: a click opens the window on that view, resting the mouse shows the names, it folds down to the logo and can be dragged up or down. Minimising the window puts it away there. Options → Language and window turns it off.

## 0.5.1

- Update button always in the menu: it looks for a new version, then installs it and restarts.

## 0.5.0

- Items on the ground: pressing Alt, the game's key that shows their names, puts the icon of a currency and a value beside currency, uniques (unidentified ones too, by their base and colour) and exceptional bases. Uniques and exceptional bases get the lowest Instant Buyout price of the trade site. The screen is read once per press, as GGG's rules ask; the screen read shortcut does the same.
- Price check, with ideas from Exiled Exchange 2: a unique's market price and its last 7 days; which unique an unidentified item is; filters for sale type, listing age, quality, rune sockets, free prefixes and suffixes; Mirrored and Sanctified items left out; one line per seller and price; a warning when most prices are in odd currencies.
- The Runeshape tome's prices show the same way, in Divine or Exalted Orbs, whichever suits the value.
- Log in with Path of Exile: the official site opens in a window of its own and Garimpo takes the session from it. Pasting the POESESSID still works.

## 0.4.0

First version named Garimpo. What came before is in [CREDITOS.md](CREDITOS.md).

- New name, icon and look, with every view in a menu on the left.
- Home: Divine price, the week's biggest moves, items followed, deal hunter and the keys to use in game.
- Follow an item in the market with its star, and see how its price moved since.
- Updates from this repository's releases, signed with Garimpo's own key, checked at startup and once a day while it runs.
- Donation button, bar and supporter codes removed.
