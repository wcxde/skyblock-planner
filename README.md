# wCxde SkyBlock Planner

A private, non-monetized progress planner for my own Hypixel SkyBlock profiles (IGN **wCxde**). **Not affiliated with or endorsed by Hypixel.**

It tracks my own goals: skill and collection progress, Heart of the Mountain, forge timers, attribute shards, and the monthly Bingo card. Only I use it, and it only requests data for my own UUID. Nobody else's stats are looked up, stored or shown.

**Why it needs a key:** my profile data (`/v2/skyblock/profiles`) is only available with a key. Everything else it reads is keyless.

## Endpoints

| Endpoint | Key | Why |
|---|---|---|
| `/v2/skyblock/profiles?uuid=<my UUID>` | yes | My own skills, collections, forge, powder and items |
| `/v2/skyblock/bazaar` | no | Prices for the items my plans need |
| `/v2/resources/skyblock/election` | no | Current mayor, for event timers |
| `/v2/resources/skyblock/skills` | no | XP tables to turn skill XP into levels |

During a Bingo event I also occasionally read `/v2/skyblock/bingo` for my own UUID and the public `/v2/resources/skyblock/bingo` card.

## Technical details

**Architecture**
- There is no server and no public website. The sync is plain JavaScript that runs in my own browser, on my own computer, in a tab at `https://api.hypixel.net/`, so requests are same-origin.
- The results go to a private planner page on my account that only I can open. No page served to anyone else ever holds the key or calls the API.
- `sync/build_sync.py` only minifies the bookmarklet; nothing server-side calls the API.

**Request volume**
- One sync = **1 keyed request** (`profiles`), then the 3 keyless requests together.
- A sync runs only when I ask for one, or once a week on a schedule: usually 1 to 3 a week, so about **3 to 10 keyed requests a week**.
- No polling, no background loops, no requests for other players.

**Rate limits and errors**
- `429`: the sync stops and tells me to wait. It doesn't retry automatically.
- `403` (expired or invalid key): the sync stops with nothing saved. The bookmark version also clears the stored key and asks me for a new one.
- Any other error stops the sync with nothing saved.

**Caching**
- Each sync's results are saved to the private planner page, and the planner reads that saved copy, never the API.
- The scheduled sync is skipped if the last sync is under 2 hours old.
- Bazaar prices and mayor data are kept from the last sync until the next one.

**Data kept**
- Only the fields my plans use: skill XP, collections, Heart of the Mountain and Forest trees, powder, forge slots, attribute shards, and the counts of plan-relevant items. Inventories are decoded in the browser and trimmed to those items before saving.
- A dated snapshot per sync, for my own progress charts.
- Only my own data; nothing is shared or published.

## Key handling

- Stored only in my own browser's `localStorage` on the `api.hypixel.net` origin, typed in by me.
- Sent only to `api.hypixel.net`, in the `API-Key` header, never in a URL.
- Replaced with `***` in any error message, and the bookmarklet checks the key isn't in its output before copying it.
- Never hardcoded, committed, shared, or used in a hosted or public service. This repository contains no key.

## How a sync runs

1. I open `https://api.hypixel.net/` in my browser.
2. [`sync/sync.js`](sync/sync.js) (or the same code as a bookmark, [`sync/bookmarklet.js`](sync/bookmarklet.js)) pulls my profile, keeps only the fields above, and builds a trimmed summary.
3. The summary is saved to my private planner page; [`sync/syncpage.js`](sync/syncpage.js) is the page's Sync screen that imports it.

I use an AI assistant (Claude) to run the syncs through my own browser and to turn the data into grind plans.

## Files

```
sync/sync.js         sync script run on api.hypixel.net
sync/bookmarklet.js  the same pull as a browser bookmark
sync/syncpage.js     the planner page's Sync screen
sync/build_sync.py   minifies the bookmarklet
```
