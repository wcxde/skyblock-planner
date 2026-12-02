# wCxde SkyBlock Planner

A private, non-monetized progress planner for my own Hypixel SkyBlock profiles (IGN **wCxde**). **Not affiliated with or endorsed by Hypixel.**

It tracks my own goals: skill and collection progress, Heart of the Mountain, forge timers, attribute shards, and the monthly Bingo card. Only I use it, and it only requests data for my own UUID. Nobody else's stats are looked up, stored or shown.

## How it uses the Hypixel API

| Endpoint | Key | Why |
|---|---|---|
| `/v2/skyblock/profiles?uuid=<my UUID>` | yes | My own skills, collections, forge, powder and items |
| `/v2/skyblock/bazaar` | no | Prices for the items my plans need (filtered in the browser) |
| `/v2/resources/skyblock/election` | no | Current mayor, for event timers |
| `/v2/resources/skyblock/skills` | no | XP tables to turn skill XP into levels |

During a Bingo event I also occasionally read `/v2/skyblock/bingo` for my own UUID and the public `/v2/resources/skyblock/bingo` card.

**How often:** a sync runs only when I ask for one, or once a week on a schedule. Each sync makes **one** keyed request plus three keyless ones. There is no continuous polling.

**Caching:** each sync's results are saved to a private page that only I can open. The planner reads that saved copy, so it never re-requests data it already has.

## Key handling

- The key is stored only in my own browser's `localStorage` on the `api.hypixel.net` origin.
- It is sent only to `api.hypixel.net`, in the `API-Key` header, and never in a URL.
- It is never hardcoded, committed, shared, or used in any hosted or public service. This repository contains no key.
- The sync code returns only the extracted stats, never the key.

## How a sync runs

1. A browser tab on my own computer opens `https://api.hypixel.net/`, so requests are same-origin.
2. [`sync/sync.js`](sync/sync.js) runs in that tab, pulls my profile, keeps only the fields my plans use, and builds a trimmed summary.
3. The summary is saved to my private planner page.

[`sync/bookmarklet.js`](sync/bookmarklet.js) does the same pull as a bookmark I can run myself; [`sync/syncpage.js`](sync/syncpage.js) is the planner's page that imports it. [`sync/build_sync.py`](sync/build_sync.py) minifies the bookmarklet.

I use an AI assistant (Claude) to run the syncs through my own browser and to turn the data into grind plans.

## Files

```
sync/sync.js         sync script run on api.hypixel.net
sync/bookmarklet.js  the same pull as a browser bookmark
sync/syncpage.js     the planner page's Sync screen
sync/build_sync.py   minifies the bookmarklet
```
