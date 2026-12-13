# The Lake That Remembers Your Casts — 24 species, 8 baits, 6 spots, one memory ledger

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/HirokiAkihiko/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/HirokiAkihiko/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Make the best fishing game** — make.fun bounty `best-fishing-game-20261213-1200` · $100 shared by the top 50 entries · deadline 2026-12-14T19:00:00+07:00.

Bounty: [best-fishing-game-20261213-1200 on make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200)

## The game

You fish a lake that keeps a ledger of everything you do to it. The parchment panel at the right is that memory, always on screen: the day's quests, what today was worth, the named legends still out there, and every stamped entry.

- **The lake remembers your casts** — each of the 6 spots learns pressure from your casts and catches. A wary spot bites slower, keeps its fish deep and faint, and hides its rare species. Rest a spot, or release fish there, and it calms down.
- **Escaped and released fish come back named** — Old Ledger, Auntie Deep, Sister Moon. A named legend grows every day, is worth nearly double, and refuses forever the bait that once hooked it. To land it you must offer a bait it has not learned.
- **24 species, 8 baits, 6 spots** — from Silver Bleak in the shallows to The First Fish in the Cold Eye at dusk, each with its own depth, fight, colour and price. Bait tags matter: predators want live bait, night fish want the Moon Moth.
- **A full day loop** — charge the cast, watch the bobber, strike on the dive, then reel against a tension meter that punishes greed. Keep fish in the basket or release them into legend. Sell at the Ledger Shop, restock bait, upgrade rod, line, reel and charm across 12 tiers, chase 3 quests a day, and close the day to see what it was worth.
- **Sound is synthesized** (WebAudio cast, splash, bite, reel, fanfare, shop bell) — no audio files, no network requests, plain static files under `game/`.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Hold mouse / Space to charge the cast, release to throw · strike on the dive · hold to reel, ease off in the red · 1-6 spot · Q/E bait · B shop · L species ledger · K keep · R release · P pause · M mute.

`?shot=cover|reel|shop|ledger|caught` stages a screenshot scene (the same states a player reaches by playing).
