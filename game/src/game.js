// The Lake That Remembers Your Casts
// One persistent mechanic: the lake keeps a ledger. Every spot learns
// pressure from your casts and turns wary; every fish that escapes or
// is released comes back named, bigger, and refusing the bait that
// hooked it. The ledger panel on the right is that memory, on screen.
'use strict';

const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800, SCENE_W = 884, SURFACE = 336;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (n) => Math.round(n).toLocaleString('en-US');

function mulberry(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- state
const G = {
  mode: 'idle',            // idle | charging | flying | waiting | bite | reeling | caught | dayend
  overlay: null,           // null | shop | ledger
  day: 1,
  clock: 0,                // 0..1 across the day, 06:00 -> 20:00
  coins: 40,
  spot: 1,
  bait: 1,
  baitStock: [99, 12, 6, 4, 3, 2, 1, 0],
  gear: { rod: 0, line: 0, reel: 0, luck: 0 },
  basket: [],              // kept fish awaiting sale
  pressure: [0, 0, 0, 0, 0, 0],   // the lake remembering each spot
  castsAt: [0, 0, 0, 0, 0, 0],
  legends: [],             // named fish that remember your bait
  ledger: [],              // stamped lines, newest first
  speciesSeen: {},         // id -> {count, best}
  quests: [],
  today: null,
  charge: 0,
  chargeDir: 1,
  bobber: null,
  hook: null,              // fish on the line
  tension: 0,
  reelDist: 0,
  biteTimer: 0,
  biteWindow: 0,
  nibble: 0,
  message: 'Hold to charge a cast. The lake is listening.',
  messageT: 0,
  particles: [],
  ambient: [],
  ripples: [],
  caughtCard: null,
  paused: false,
  time: 0,
  daySummary: null,
  legendSeq: 0,
};

function freshToday() {
  return { catches: 0, releases: 0, escapes: 0, earned: 0, rare: 0, big: 0,
           legendHook: 0, spots: {}, bestName: '', bestSize: 0 };
}
G.today = freshToday();

function stamp(text, kind) {
  G.ledger.unshift({ day: G.day, text, kind: kind || 'note' });
  if (G.ledger.length > 40) G.ledger.pop();
}

function say(text) { G.message = text; G.messageT = 4.5; }

function gearStat(track, key) {
  const t = UPGRADES.find((u) => u.id === track);
  return t.tiers[G.gear[track]][key];
}

function pickQuests() {
  const pool = QUESTS.slice();
  G.quests = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const q = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    G.quests.push({ ...q, done: false });
  }
}
pickQuests();

function questValue(q) {
  if (q.measure === 'spots') return Object.keys(G.today.spots).length;
  return G.today[q.measure] || 0;
}

function checkQuests() {
  for (const q of G.quests) {
    if (!q.done && questValue(q) >= q.goal) {
      q.done = true;
      G.coins += q.reward;
      stamp(`Quest paid: ${q.text} (+${q.reward}c)`, 'gold');
      say(`Quest complete: ${q.text}  +${q.reward} coins`);
      Sound.coin();
    }
  }
}

// ------------------------------------------------------- fish generation
function rollSpecies(spotIdx) {
  const wary = G.pressure[spotIdx];
  const luck = gearStat('luck', 'luck');
  const bait = BAITS[G.bait];
  const night = G.clock > 0.82 || G.clock < 0.06;
  const candidates = SPECIES.filter((s) => s.spots.includes(spotIdx));
  let total = 0;
  const weights = candidates.map((s) => {
    let w = [26, 15, 7, 2.6, 0.55][s.rarity];
    const shared = s.tags.filter((t) => bait.tags.includes(t)).length;
    w *= 0.45 + shared * 0.85;
    w *= bait.pull;
    if (s.rarity >= 2) w *= (1 + luck * 0.55) * (1 - wary * 0.72);
    if (s.tags.includes('night')) w *= night ? 3.2 : 0.25;
    if (s.rarity === 4) w *= 0.35 + G.legends.length * 0.12;
    total += w;
    return w;
  });
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[0];
}

function makeFish(species, opts) {
  const o = opts || {};
  const size = o.size || Math.round(rand(species.size[0], species.size[1]) *
    (Math.random() < 0.12 ? rand(1.05, 1.22) : 1));
  const kg = Math.pow(size / 42, 3) * 0.55;
  const value = Math.max(1, Math.round(species.value * kg *
    (1 + species.rarity * 0.22) * (o.legend ? 1.8 : 1)));
  return {
    species, size, kg, value,
    legend: o.legend || null,
    x: 0, y: 0, vx: 0, phase: rand(0, 6.28), dir: 1,
    fightPhase: rand(0, 6.28), stamina: 1,
  };
}

function maybeLegendBites(spotIdx) {
  const here = G.legends.filter((l) => l.spot === spotIdx &&
    l.baitAvoid !== BAITS[G.bait].id);
  if (!here.length) return null;
  const wary = G.pressure[spotIdx];
  if (Math.random() < 0.16 + wary * 0.05) return pick(here);
  return null;
}

function nameLegend(fish, how) {
  const existing = fish.legend;
  if (existing) {
    existing.escapes += how === 'escaped' ? 1 : 0;
    existing.size = Math.round(existing.size * 1.06);
    existing.baitAvoid = BAITS[G.bait].id;
    stamp(`${existing.name} remembers the ${BAITS[G.bait].name}. It will not touch it again.`, 'legend');
    return existing;
  }
  const name = LEGEND_NAMES[G.legendSeq % LEGEND_NAMES.length] +
    (G.legendSeq >= LEGEND_NAMES.length ? ' II' : '');
  G.legendSeq++;
  const legend = {
    name, speciesId: fish.species.id, size: Math.round(fish.size * 1.12),
    baitAvoid: BAITS[G.bait].id, spot: G.spot, escapes: how === 'escaped' ? 1 : 0,
    released: how === 'released',
  };
  G.legends.push(legend);
  stamp(how === 'released'
    ? `You freed a ${fish.species.name}. The lake names it ${name}.`
    : `A ${fish.species.name} tore free. The lake names it ${name}.`, 'legend');
  return legend;
}

// ------------------------------------------------------------ cast cycle
function startCharge() {
  if (G.mode !== 'idle' || G.overlay) return;
  if (G.baitStock[G.bait] <= 0) {
    say(`No ${BAITS[G.bait].name} left. Press B for the shop, Q/E to change bait.`);
    Sound.denied();
    return;
  }
  G.mode = 'charging';
  G.charge = 0;
  G.chargeDir = 1;
  Sound.unlock();
}

function releaseCast() {
  if (G.mode !== 'charging') return;
  G.baitStock[G.bait]--;
  G.castsAt[G.spot]++;
  G.pressure[G.spot] = clamp(G.pressure[G.spot] + 0.045, 0, 1);
  G.today.spots[G.spot] = true;
  const power = 0.25 + G.charge * 0.75;
  G.bobber = {
    x: 196, y: SURFACE - 128, vx: 260 + power * 430, vy: -240 - power * 150,
    landed: false, sink: 0,
  };
  G.mode = 'flying';
  Sound.cast();
  checkQuests();
}

function landBobber() {
  const b = G.bobber;
  b.landed = true;
  b.y = SURFACE + 4;
  G.mode = 'waiting';
  const wary = G.pressure[G.spot];
  const legend = maybeLegendBites(G.spot);
  G.pendingLegend = legend;
  G.biteTimer = rand(2.2, 5.5) * (1 + wary * 1.5) / BAITS[G.bait].pull;
  if (legend) G.biteTimer *= 0.8;
  splash(b.x, SURFACE, 14);
  ripple(b.x);
  Sound.splash(false);
  say(wary > 0.55
    ? `${SPOTS[G.spot].name} is wary of you now. Bites come slow here.`
    : 'The bobber settles. Watch it. Strike when it dives.');
}

function triggerBite() {
  G.mode = 'bite';
  G.biteWindow = 0.85;
  const legend = G.pendingLegend;
  if (legend) {
    const species = SPECIES.find((s) => s.id === legend.speciesId);
    G.hook = makeFish(species, { size: legend.size, legend });
    G.today.legendHook++;
  } else {
    G.hook = makeFish(rollSpecies(G.spot));
  }
  G.hook.x = G.bobber.x;
  G.hook.y = SURFACE + 70 + G.hook.species.depth * 190;
  splash(G.bobber.x, SURFACE, 20);
  ripple(G.bobber.x);
  Sound.bite();
  say(G.hook.legend
    ? `${G.hook.legend.name} took the bait it did not remember! Strike!`
    : 'It dives! Strike now — click or Space!');
  checkQuests();
}

function strike() {
  if (G.mode !== 'bite') return;
  G.mode = 'reeling';
  G.tension = 0.35;
  G.reelDist = clamp((G.bobber.x - 210) / 560, 0.25, 1);
  G.hook.stamina = 1;
  Sound.splash(true);
  say('Hooked! Hold to reel. Ease off when the line screams red.');
}

function missBite() {
  G.mode = 'idle';
  G.hook = null;
  G.bobber = null;
  say('Too slow. The lake keeps that one, and the bait.');
  Sound.plip();
}

function escapeFish(reason) {
  const fish = G.hook;
  G.today.escapes++;
  nameLegend(fish, 'escaped');
  G.pressure[G.spot] = clamp(G.pressure[G.spot] + 0.09, 0, 1);
  G.mode = 'idle';
  G.hook = null;
  G.bobber = null;
  splash(330, SURFACE, 26);
  Sound.snap();
  say(reason === 'snap'
    ? 'The line snapped! That fish has a name now, and a grudge.'
    : 'It shook the hook. The ledger writes its name down.');
}

function landFish() {
  const fish = G.hook;
  G.mode = 'caught';
  G.caughtCard = fish;
  G.today.catches++;
  if (fish.species.rarity >= 2) G.today.rare++;
  if (fish.size > 60) G.today.big++;
  if (fish.size > G.today.bestSize) {
    G.today.bestSize = fish.size;
    G.today.bestName = fish.legend ? fish.legend.name : fish.species.name;
  }
  const seen = G.speciesSeen[fish.species.id] || { count: 0, best: 0 };
  seen.count++;
  seen.best = Math.max(seen.best, fish.size);
  G.speciesSeen[fish.species.id] = seen;
  G.pressure[G.spot] = clamp(G.pressure[G.spot] + 0.07, 0, 1);
  splash(250, SURFACE, 30);
  Sound.catchFanfare(fish.species.rarity);
  stamp(`Landed ${fish.legend ? fish.legend.name + ', ' : ''}${fish.species.name} ${fish.size} cm at ${SPOTS[G.spot].name}.`,
    fish.species.rarity >= 2 ? 'gold' : 'catch');
  checkQuests();
}

function keepFish() {
  if (G.mode !== 'caught') return;
  const fish = G.caughtCard;
  if (fish.legend) {
    G.legends = G.legends.filter((l) => l !== fish.legend);
    stamp(`${fish.legend.name} goes in the basket. A legend, sold by weight.`, 'legend');
  }
  G.basket.push(fish);
  G.caughtCard = null;
  G.hook = null;
  G.bobber = null;
  G.mode = 'idle';
  say(`${fish.species.name} in the basket (${fmt(fish.value)}c at the shop). Cast again, or B to sell.`);
  Sound.ui();
}

function releaseFish() {
  if (G.mode !== 'caught') return;
  const fish = G.caughtCard;
  G.today.releases++;
  nameLegend(fish, 'released');
  G.pressure[G.spot] = clamp(G.pressure[G.spot] - 0.12, 0, 1);
  G.caughtCard = null;
  G.hook = null;
  G.bobber = null;
  G.mode = 'idle';
  Sound.release();
  say('Released. It will grow, remember, and refuse that bait. The spot calms.');
  checkQuests();
}

function sellBasket() {
  if (!G.basket.length) { say('The basket is empty.'); Sound.denied(); return; }
  const total = G.basket.reduce((a, f) => a + f.value, 0);
  G.coins += total;
  G.today.earned += total;
  stamp(`Sold ${G.basket.length} fish for ${fmt(total)} coins.`, 'gold');
  G.basket = [];
  say(`Sold the day's basket for ${fmt(total)} coins.`);
  Sound.coin();
  checkQuests();
}

function endDay() {
  const total = G.basket.reduce((a, f) => a + f.value, 0);
  G.coins += total;
  G.today.earned += total;
  G.basket = [];
  G.daySummary = { day: G.day, ...G.today, sold: total, coins: G.coins,
                   legends: G.legends.length,
                   species: Object.keys(G.speciesSeen).length };
  G.mode = 'dayend';
  G.hook = null; G.bobber = null; G.overlay = null;
  stamp(`Day ${G.day} closed: ${G.today.catches} landed, ${fmt(G.today.earned)}c earned.`, 'gold');
  Sound.bell();
}

function nextDay() {
  G.day++;
  G.clock = 0;
  G.today = freshToday();
  G.pressure = G.pressure.map((p) => p * 0.45);
  for (const l of G.legends) l.size = Math.round(l.size * 1.03);
  pickQuests();
  G.mode = 'idle';
  G.daySummary = null;
  stamp(`Day ${G.day}. The lake read yesterday's page overnight.`, 'note');
  say(`Day ${G.day}. Pressure eased, legends grew. Three new quests in the ledger.`);
  Sound.bell();
}

// ------------------------------------------------------------- particles
function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({ x, y, vx: rand(-90, 90), vy: rand(-190, -40),
                       life: rand(0.35, 0.8), r: rand(1.5, 3.6) });
  }
}
function ripple(x) { G.ripples.push({ x, r: 6, life: 1 }); }

function seedAmbient() {
  G.ambient = [];
  const rng = mulberry(G.spot * 977 + G.day * 131);
  for (let i = 0; i < 14; i++) {
    const species = pick(SPECIES.filter((s) => s.spots.includes(G.spot)));
    G.ambient.push({
      species, x: 120 + rng() * 700, y: SURFACE + 60 + rng() * 330,
      dir: rng() < 0.5 ? -1 : 1, speed: 9 + rng() * 22,
      size: species.size[0] * (0.7 + rng() * 0.7), phase: rng() * 6.28,
      alpha: 0.25 + rng() * 0.4,
    });
  }
}
seedAmbient();

// ---------------------------------------------------------------- update
let holding = false;

function update(dt) {
  G.time += dt;
  if (G.messageT > 0) G.messageT -= dt;

  // day clock: a full day in four minutes, shop and ledger pause it
  if (!G.overlay && G.mode !== 'dayend' && !G.paused) {
    G.clock += dt / 240;
    if (G.clock >= 1) { G.clock = 1; endDay(); }
  }
  // pressure bleeds away slowly everywhere, faster where you are not
  for (let i = 0; i < 6; i++) {
    G.pressure[i] = clamp(G.pressure[i] - dt * (i === G.spot ? 0.0016 : 0.004), 0, 1);
  }

  for (const f of G.ambient) {
    f.x += f.dir * f.speed * dt;
    f.phase += dt * 3;
    if (f.x < 60) f.dir = 1;
    if (f.x > SCENE_W - 40) f.dir = -1;
  }
  G.particles = G.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
  G.ripples = G.ripples.filter((r) => (r.life -= dt * 0.7) > 0);
  for (const r of G.ripples) r.r += dt * 46;

  if (G.mode === 'charging') {
    G.charge += G.chargeDir * dt * 1.15;
    if (G.charge > 1) { G.charge = 1; G.chargeDir = -1; }
    if (G.charge < 0) { G.charge = 0; G.chargeDir = 1; }
  }

  if (G.mode === 'flying' && G.bobber) {
    const b = G.bobber;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += 640 * dt;
    if (b.y >= SURFACE + 4 && b.vy > 0) landBobber();
    if (b.x > SCENE_W - 30) { b.x = SCENE_W - 30; landBobber(); }
  }

  if (G.mode === 'waiting') {
    G.biteTimer -= dt;
    G.nibble = Math.max(0, G.nibble - dt);
    if (G.biteTimer < 1.1 && Math.random() < dt * 2.2 && G.nibble <= 0) {
      G.nibble = 0.28;
      ripple(G.bobber.x);
      Sound.plip();
    }
    if (G.biteTimer <= 0) triggerBite();
  }

  if (G.mode === 'bite') {
    G.biteWindow -= dt;
    if (G.biteWindow <= 0) missBite();
  }

  if (G.mode === 'reeling' && G.hook) {
    const fish = G.hook;
    fish.fightPhase += dt * (1.6 + fish.species.fight);
    const surge = Math.max(0, Math.sin(fish.fightPhase)) ** 2;
    const rodPower = gearStat('rod', 'power');
    const lineStrength = gearStat('line', 'strength');
    const reelSpeed = gearStat('reel', 'speed');
    if (holding) {
      G.reelDist -= dt * 0.16 * reelSpeed * rodPower / (0.6 + fish.species.fight);
      G.tension += dt * (0.34 + surge * 0.85 * fish.species.fight) / lineStrength;
      if (Math.random() < dt * 14) Sound.reelTick();
    } else {
      G.reelDist += dt * 0.045 * fish.species.fight * surge;
      G.tension -= dt * 0.55;
    }
    G.tension += dt * surge * 0.16 * fish.species.fight / lineStrength;
    G.tension = clamp(G.tension, 0, 1.15);
    fish.stamina -= dt * (holding && G.tension < 0.85 ? 0.05 : 0.012);
    const fx = 215 + G.reelDist * 560;
    fish.x = fx + Math.sin(fish.fightPhase * 2.3) * 26;
    fish.y = SURFACE + 66 + fish.species.depth * 200 -
      (1 - G.reelDist) * 60 + Math.cos(fish.fightPhase * 1.7) * 18;
    fish.dir = Math.cos(fish.fightPhase * 2.3) >= 0 ? 1 : -1;
    if (G.tension > 0.88 && Math.random() < dt * 5) Sound.strain();
    if (Math.random() < dt * (1 + surge * 3)) splash(fish.x, SURFACE, 3);
    if (G.tension >= 1.12) escapeFish('snap');
    else if (G.reelDist <= 0.02 || fish.stamina <= 0) landFish();
    else if (G.reelDist > 1.12) escapeFish('shook');
  }
}

// ----------------------------------------------------------------- input
function pressDown() {
  Sound.unlock();
  if (G.overlay || G.paused) return;
  if (G.mode === 'idle') startCharge();
  else if (G.mode === 'bite') strike();
  holding = true;
}
function pressUp() {
  holding = false;
  if (G.mode === 'charging') releaseCast();
}

canvas.addEventListener('mousedown', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width;
  const y = (e.clientY - r.top) * H / r.height;
  if (handleClick(x, y)) return;
  pressDown();
});
window.addEventListener('mouseup', pressUp);
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); pressDown(); }, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); pressUp(); }, { passive: false });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (!e.repeat) {
      if (G.mode === 'caught') keepFish();
      else if (G.mode === 'dayend') nextDay();
      else pressDown();
    }
    holding = true;
    return;
  }
  if (k >= '1' && k <= '6' && (G.mode === 'idle')) setSpot(Number(k) - 1);
  else if (k === 'q') cycleBait(-1);
  else if (k === 'e') cycleBait(1);
  else if (k === 'b') toggleOverlay('shop');
  else if (k === 'l') toggleOverlay('ledger');
  else if (k === 'r' && G.mode === 'caught') releaseFish();
  else if (k === 'k' && G.mode === 'caught') keepFish();
  else if (k === 's' && G.overlay === 'shop') sellBasket();
  else if (k === 'm') say(Sound.toggleMute() ? 'Sound off.' : 'Sound on.');
  else if (k === 'p') { G.paused = !G.paused; say(G.paused ? 'Paused. The lake waits.' : 'Resumed.'); }
  else if (k === 'escape') G.overlay = null;
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') pressUp();
});

function setSpot(i) {
  if (i === G.spot) return;
  G.spot = i;
  seedAmbient();
  Sound.ui();
  const wary = G.pressure[i];
  say(`${SPOTS[i].name}. ${SPOTS[i].note}${wary > 0.5 ? ' It remembers you: wary.' : ''}`);
}

function cycleBait(d) {
  G.bait = (G.bait + d + BAITS.length) % BAITS.length;
  Sound.ui();
  const refused = G.legends.filter((l) => l.baitAvoid === BAITS[G.bait].id).length;
  say(`Bait: ${BAITS[G.bait].name} (stock ${G.baitStock[G.bait]})` +
    (refused ? `. ${refused} named fish refuse this bait.` : '.'));
}

function toggleOverlay(name) {
  G.overlay = G.overlay === name ? null : name;
  Sound.ui();
}

// clickable regions rebuilt each frame by the renderer
let clickZones = [];
function handleClick(x, y) {
  for (const z of clickZones) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      z.fn();
      return true;
    }
  }
  return false;
}

function buyBait(i) {
  const bait = BAITS[i];
  if (bait.price === 0) { G.bait = i; say('Bread crumb is free and endless.'); return; }
  if (G.coins < bait.price * 5) { Sound.denied(); say('Not enough coins for a pack of five.'); return; }
  G.coins -= bait.price * 5;
  G.baitStock[i] += 5;
  G.bait = i;
  Sound.coin();
  say(`Bought 5 ${bait.name}. Stock ${G.baitStock[i]}.`);
}

function buyUpgrade(trackId) {
  const track = UPGRADES.find((u) => u.id === trackId);
  const tier = G.gear[trackId];
  if (tier >= 2) { say(`${track.name} is already the best the lake allows.`); return; }
  const next = track.tiers[tier + 1];
  if (G.coins < next.price) { Sound.denied(); say(`${next.name} costs ${next.price}c. The basket pays for it.`); return; }
  G.coins -= next.price;
  G.gear[trackId]++;
  stamp(`Bought ${next.name} for ${next.price} coins.`, 'gold');
  Sound.coin();
  say(`${next.name} equipped.`);
}

// -------------------------------------------------------------- rendering
function skyColors() {
  const t = G.clock;
  const stops = [
    [0.00, '#f2b880', '#f7d9a8'], [0.18, '#8fc7dd', '#d9eef2'],
    [0.55, '#79b5c9', '#cfe8ec'], [0.80, '#e8a06a', '#f6cf9e'],
    [0.93, '#4a4a72', '#8a6a8c'], [1.00, '#2c3350', '#565a7d'],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const f = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return [mix(stops[i - 1][1], stops[i][1], f), mix(stops[i - 1][2], stops[i][2], f)];
    }
  }
  return [stops.at(-1)[1], stops.at(-1)[2]];
}
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFishShape(x, y, sizePx, species, dir, alpha, phase, legend) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  const L = sizePx, Hh = sizePx * 0.34;
  const wag = Math.sin(phase) * 0.16;
  // tail
  ctx.fillStyle = species.color;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.lineTo(-L * 0.68, -Hh * (0.75 + wag));
  ctx.lineTo(-L * 0.62, 0);
  ctx.lineTo(-L * 0.68, Hh * (0.75 - wag));
  ctx.closePath(); ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -Hh, 0, Hh);
  grad.addColorStop(0, species.color);
  grad.addColorStop(0.62, species.color);
  grad.addColorStop(1, species.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, L * 0.5, Hh * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  // dorsal + pectoral fins
  ctx.fillStyle = species.color;
  ctx.beginPath();
  ctx.moveTo(-L * 0.12, -Hh * 0.6);
  ctx.quadraticCurveTo(L * 0.05, -Hh * 1.25, L * 0.22, -Hh * 0.55);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(L * 0.12, Hh * 0.3);
  ctx.quadraticCurveTo(L * 0.02, Hh * 0.95, -L * 0.1, Hh * 0.42);
  ctx.closePath(); ctx.fill();
  // stripes for perch-like species, spots for trout-like
  ctx.strokeStyle = 'rgba(20,40,40,0.35)';
  ctx.lineWidth = Math.max(1, L * 0.035);
  if (['perch', 'pike', 'zander', 'widow'].includes(species.id)) {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * L * 0.16, -Hh * 0.55);
      ctx.quadraticCurveTo(i * L * 0.16 + L * 0.05, 0, i * L * 0.16, Hh * 0.55);
      ctx.stroke();
    }
  }
  if (['trout', 'ember', 'koi'].includes(species.id)) {
    ctx.fillStyle = 'rgba(90,40,30,0.45)';
    const rng = mulberry(species.id.length * 733 + Math.round(L));
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc((rng() - 0.5) * L * 0.75, (rng() - 0.5) * Hh * 0.9, L * 0.03, 0, 7);
      ctx.fill();
    }
  }
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(20,40,40,0.4)';
  ctx.lineWidth = Math.max(1, L * 0.025);
  ctx.beginPath(); ctx.arc(L * 0.28, 0, Hh * 0.52, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#10222a';
  ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.18, Math.max(1.6, L * 0.035), 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(L * 0.39, -Hh * 0.22, Math.max(0.7, L * 0.014), 0, 7); ctx.fill();
  if (species.id === 'catfish' || species.id === 'silt') {
    ctx.strokeStyle = 'rgba(240,240,230,0.8)';
    ctx.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.46, s * Hh * 0.12);
      ctx.quadraticCurveTo(L * 0.66, s * Hh * 0.3, L * 0.78, s * Hh * 0.55);
      ctx.stroke();
    }
  }
  if (legend) {
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.ellipse(0, 0, L * 0.62, Hh * 1.05, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawScene() {
  const [skyTop, skyBot] = skyColors();
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, SCENE_W, SURFACE);

  // sun / moon travelling the day
  const sunX = 90 + G.clock * (SCENE_W - 180);
  const sunY = SURFACE - 40 - Math.sin(G.clock * Math.PI) * 210;
  const night = G.clock > 0.9;
  ctx.fillStyle = night ? '#e8ecf4' : '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, night ? 24 : 34, 0, 7); ctx.fill();
  if (!night) {
    ctx.fillStyle = 'rgba(255,240,180,0.35)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = skyTop;
    ctx.beginPath(); ctx.arc(sunX + 12, sunY - 6, 20, 0, 7); ctx.fill();
  }

  // far hills + pine shore, seeded per spot so each spot looks itself
  const rng = mulberry(4000 + G.spot * 613);
  ctx.fillStyle = 'rgba(70,110,105,0.55)';
  ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= SCENE_W; x += 44) ctx.lineTo(x, SURFACE - 58 - rng() * 74);
  ctx.lineTo(SCENE_W, SURFACE); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(38,84,66,0.9)';
  for (let x = 250; x < SCENE_W; x += 26 + rng() * 30) {
    const h = 44 + rng() * 62;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE - h); ctx.lineTo(x - 13, SURFACE); ctx.lineTo(x + 13, SURFACE);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 2, SURFACE - 8, 4, 10);
  }

  // water body
  const spot = SPOTS[G.spot];
  const water = ctx.createLinearGradient(0, SURFACE, 0, H);
  water.addColorStop(0, spot.hue);
  water.addColorStop(0.45, mix(spot.hue, '#123a4d', 0.55));
  water.addColorStop(1, '#0a2436');
  ctx.fillStyle = water;
  ctx.fillRect(0, SURFACE, SCENE_W, H - SURFACE);
  // light rays
  ctx.fillStyle = 'rgba(255,246,200,0.07)';
  for (let i = 0; i < 5; i++) {
    const rx = 180 + i * 150 + Math.sin(G.time * 0.3 + i) * 18;
    ctx.beginPath();
    ctx.moveTo(rx, SURFACE); ctx.lineTo(rx + 44, SURFACE);
    ctx.lineTo(rx + 110, H); ctx.lineTo(rx + 30, H);
    ctx.closePath(); ctx.fill();
  }
  // surface shimmer
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= SCENE_W; x += 14) {
    const y = SURFACE + Math.sin(x * 0.045 + G.time * 2.2) * 2.4;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${0.55 * r.life})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(r.x, SURFACE + 3, r.r, r.r * 0.24, 0, 0, 7); ctx.stroke();
  }

  // lake bed: stones, reeds, weed
  const bed = mulberry(900 + G.spot * 77);
  ctx.fillStyle = '#14303c';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= SCENE_W; x += 60) ctx.lineTo(x, H - 26 - bed() * 34);
  ctx.lineTo(SCENE_W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const x = bed() * SCENE_W, h = 40 + bed() * 110;
    ctx.strokeStyle = `rgba(70,160,110,${0.35 + bed() * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, H - 18);
    ctx.quadraticCurveTo(x + Math.sin(G.time + i) * 9, H - 18 - h * 0.6, x + Math.sin(G.time * 0.8 + i) * 14, H - 18 - h);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const x = bed() * SCENE_W;
    ctx.fillStyle = 'rgba(120,135,140,0.5)';
    ctx.beginPath(); ctx.ellipse(x, H - 22 - bed() * 16, 16 + bed() * 30, 9 + bed() * 10, 0, 0, 7); ctx.fill();
  }

  // ambient fish (the wary spot keeps them deep and faint)
  const wary = G.pressure[G.spot];
  for (const f of G.ambient) {
    const deepShift = wary * 70;
    drawFishShape(f.x, f.y + deepShift + Math.sin(f.phase) * 5,
      clamp(f.size * 1.5, 26, 110), f.species, f.dir,
      f.alpha * (1 - wary * 0.45), f.phase * 2, false);
  }

  drawDockAndAngler();
  drawLineAndBobber();

  // hooked fish, on the end of the line, impossible to miss
  if ((G.mode === 'reeling' || G.mode === 'bite') && G.hook) {
    const f = G.hook;
    drawFishShape(f.x, f.y, clamp(f.size * 1.7, 54, 230), f.species,
      f.dir, 1, G.time * 9, !!f.legend);
    if (f.legend) {
      ctx.font = 'bold 17px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd75e';
      ctx.strokeStyle = 'rgba(10,30,40,0.8)'; ctx.lineWidth = 4;
      ctx.strokeText(f.legend.name, f.x, f.y - clamp(f.size * 0.62, 42, 96));
      ctx.fillText(f.legend.name, f.x, f.y - clamp(f.size * 0.62, 42, 96));
    }
  }

  for (const p of G.particles) {
    ctx.fillStyle = `rgba(235,250,255,${clamp(p.life * 1.6, 0, 0.95)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
}

function rodTip() {
  const bend = G.mode === 'charging' ? G.charge * 46
    : G.mode === 'reeling' ? 26 + G.tension * 52
    : G.mode === 'bite' ? 34 : 8;
  return { x: 196 + bend * 0.55, y: SURFACE - 128 + bend, bend };
}

function drawDockAndAngler() {
  // dock planks
  ctx.fillStyle = '#6e4f30';
  ctx.fillRect(0, SURFACE - 6, 232, 14);
  ctx.fillStyle = '#7d5c38';
  for (let x = 4; x < 228; x += 28) ctx.fillRect(x, SURFACE - 6, 24, 5);
  ctx.fillStyle = '#543c24';
  ctx.fillRect(26, SURFACE + 6, 12, 92);
  ctx.fillRect(196, SURFACE + 6, 12, 92);
  // basket beside the angler, fish tails showing what the day holds
  ctx.fillStyle = '#8a6a3e';
  ctx.beginPath();
  ctx.moveTo(58, SURFACE - 6); ctx.lineTo(66, SURFACE - 34);
  ctx.lineTo(112, SURFACE - 34); ctx.lineTo(120, SURFACE - 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,18,0.6)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(62 + i * 3, SURFACE - 12 - i * 6);
    ctx.lineTo(116 - i * 3, SURFACE - 12 - i * 6); ctx.stroke();
  }
  G.basket.slice(-4).forEach((f, i) => {
    drawFishShape(76 + i * 11, SURFACE - 38, 34, f.species, i % 2 ? -1 : 1, 1, i * 2, false);
  });

  // angler: hat, coat, arms to the rod
  const ax = 152, ay = SURFACE - 6;
  ctx.strokeStyle = '#33424e'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay - 52); ctx.lineTo(ax - 8, ay); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax, ay - 52); ctx.lineTo(ax + 14, ay); ctx.stroke();
  ctx.strokeStyle = '#b8563a'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(ax, ay - 96); ctx.lineTo(ax + 3, ay - 50); ctx.stroke();
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(ax + 2, ay - 112, 14, 0, 7); ctx.fill();
  ctx.fillStyle = '#46686e';
  ctx.beginPath(); ctx.ellipse(ax + 2, ay - 122, 24, 7, 0, 0, 7); ctx.fill();
  ctx.fillRect(ax - 12, ay - 140, 28, 19);
  const tip = rodTip();
  ctx.strokeStyle = '#e8b98d'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(ax + 4, ay - 88); ctx.lineTo(ax + 34, ay - 72); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 4, ay - 84); ctx.lineTo(ax + 26, ay - 60); ctx.stroke();
  // rod, bending under charge and tension
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax + 16, ay - 58);
  ctx.quadraticCurveTo(196, SURFACE - 132, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(ax + 26, ay - 60, 8, 0, 7); ctx.fill();
}

function drawLineAndBobber() {
  const tip = rodTip();
  let end = null;
  if (G.bobber) end = { x: G.bobber.x, y: G.bobber.y };
  if (G.mode === 'reeling' && G.hook) end = { x: G.hook.x + G.hook.dir * G.hook.size * 0.8, y: G.hook.y };
  if (G.mode === 'bite' && G.hook) end = { x: G.hook.x, y: G.hook.y - 14 };
  if (!end) {
    end = { x: tip.x + 26, y: tip.y + 58 + Math.sin(G.time * 1.6) * 4 };
  }
  ctx.strokeStyle = G.mode === 'reeling' && G.tension > 0.85
    ? 'rgba(255,90,70,0.95)' : 'rgba(240,248,250,0.85)';
  ctx.lineWidth = G.mode === 'reeling' ? 2.2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  const sag = G.mode === 'reeling' ? 6 : 42;
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y);
  ctx.stroke();

  if (G.bobber && G.mode !== 'reeling') {
    const b = G.bobber;
    const dip = G.mode === 'bite' ? 13 : G.nibble > 0 ? 6 : Math.sin(G.time * 2.4) * 2.5;
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.arc(b.x, b.y + dip, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#d84a3a';
    ctx.beginPath(); ctx.arc(b.x, b.y + dip, 9, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a2c22'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b.x, b.y + dip - 9); ctx.lineTo(b.x, b.y + dip - 19); ctx.stroke();
    if (G.mode === 'bite') {
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd75e';
      ctx.strokeStyle = 'rgba(10,30,40,0.85)'; ctx.lineWidth = 6;
      ctx.strokeText('!', b.x, b.y - 34);
      ctx.fillText('!', b.x, b.y - 34);
    }
  }
}

function clockText() {
  const mins = 360 + G.clock * 840;
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function bar(x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(10,28,36,0.55)';
  roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2); ctx.fill(); }
  if (label) {
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 10, y + h - 5);
  }
}

function drawHud() {
  ctx.fillStyle = 'rgba(9,30,40,0.72)';
  roundRect(14, 12, SCENE_W - 28, 58, 12); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('The Lake That Remembers Your Casts', 30, 38);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#cfe4ea';
  const basketValue = G.basket.reduce((a, f) => a + f.value, 0);
  ctx.fillText(
    `Day ${G.day}  ${clockText()}   Coins ${fmt(G.coins)}   Basket ${G.basket.length} fish (${fmt(basketValue)}c)   ` +
    `Landed today ${G.today.catches}   Species ${Object.keys(G.speciesSeen).length}/24   Legends ${G.legends.length}`,
    30, 60);
  bar(SCENE_W - 252, 22, 220, 12, G.clock, '#f2b880', '');
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = 'right';
  ctx.fillText('daylight', SCENE_W - 252 + 220, 50);

  // spot tabs: pressure is the lake's memory, drawn as a red fill
  clickZones = clickZones.filter((z) => z.keep);
  SPOTS.forEach((s, i) => {
    const x = 14 + i * 145, y = 78, w = 137, h = 44;
    const active = i === G.spot;
    ctx.fillStyle = active ? 'rgba(255,233,176,0.94)' : 'rgba(9,30,40,0.66)';
    roundRect(x, y, w, h, 9); ctx.fill();
    ctx.fillStyle = `rgba(216,74,58,${0.25 + G.pressure[i] * 0.65})`;
    if (G.pressure[i] > 0.02) { roundRect(x + 3, y + h - 11, (w - 6) * G.pressure[i], 7, 3); ctx.fill(); }
    ctx.fillStyle = active ? '#21333c' : '#e6f0f2';
    ctx.font = 'bold 14.5px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1} ${s.name}`, x + 9, y + 19);
    ctx.font = '11.5px Georgia, serif';
    ctx.fillStyle = active ? '#5a4632' : '#a9c4cc';
    ctx.fillText(G.pressure[i] > 0.55 ? 'wary — it remembers' :
      G.pressure[i] > 0.25 ? 'learning your casts' : 'calm water', x + 9, y + 33);
    if (G.mode === 'idle') clickZones.push({ x, y, w, h, fn: () => setSpot(i) });
  });

  // bait + gear strip
  ctx.fillStyle = 'rgba(9,30,40,0.66)';
  roundRect(14, H - 64, 560, 50, 10); ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Bait: ${BAITS[G.bait].name} x${G.baitStock[G.bait]}`, 28, H - 40);
  ctx.font = '13.5px Georgia, serif';
  ctx.fillStyle = '#cfe4ea';
  ctx.fillText(`Q/E change  ·  ${UPGRADES.map((u) => u.tiers[G.gear[u.id]].name).join('  ·  ')}`, 28, H - 20);

  // charge / tension meter, centre stage
  if (G.mode === 'charging') {
    bar(300, 140, 300, 24, G.charge, G.charge > 0.85 ? '#ffd75e' : '#7fd18a',
      `CAST POWER ${Math.round(G.charge * 100)}%`);
  }
  if (G.mode === 'reeling' && G.hook) {
    const danger = G.tension > 0.85;
    bar(262, 132, 380, 26, G.tension, danger ? '#ff5a46' : G.tension > 0.6 ? '#ffb84e' : '#7fd18a',
      danger ? 'LINE SCREAMING — EASE OFF!' : `TENSION ${Math.round(G.tension * 100)}%`);
    bar(262, 164, 380, 16, 1 - G.reelDist, '#6ab8e8',
      `${G.hook.legend ? G.hook.legend.name : G.hook.species.name} — ${G.hook.size} cm coming in`);
  }

  // message ribbon
  if (G.messageT > 0 || G.mode === 'idle') {
    ctx.fillStyle = 'rgba(9,30,40,0.78)';
    roundRect(120, H - 118, 660, 40, 10); ctx.fill();
    ctx.fillStyle = '#fff6dc';
    ctx.font = '17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.message, 450, H - 92);
  }
  if (G.paused) {
    ctx.fillStyle = 'rgba(6,18,24,0.55)'; ctx.fillRect(0, 0, SCENE_W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Paused — P to resume', SCENE_W / 2, H / 2);
  }
}

// The ledger panel: quests, the day's worth, named legends, stamped log.
function drawLedgerPanel() {
  const x = SCENE_W, w = W - SCENE_W;
  const grad = ctx.createLinearGradient(x, 0, W, 0);
  grad.addColorStop(0, '#e9dcc0'); grad.addColorStop(1, '#dcc9a2');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, w, H);
  ctx.strokeStyle = 'rgba(110,80,44,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 2, 0); ctx.lineTo(x + 2, H); ctx.stroke();
  ctx.strokeStyle = 'rgba(110,80,44,0.18)'; ctx.lineWidth = 1;
  for (let y = 44; y < H; y += 26) {
    ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(W - 14, y); ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4a3520';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('THE LAKE LEDGER', x + 24, 40);
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillStyle = '#7a5c38';
  ctx.fillText('every cast is written down', x + 24, 62);

  let y = 96;
  ctx.fillStyle = '#4a3520';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`Day ${G.day} quests`, x + 24, y); y += 8;
  for (const q of G.quests) {
    y += 24;
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = q.done ? '#4e7d4a' : '#4a3520';
    ctx.fillText(`${q.done ? '✓' : '○'} ${q.text}`, x + 24, y);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.min(questValue(q), q.goal)}/${q.goal} · ${q.reward}c`, W - 24, y);
    ctx.textAlign = 'left';
  }

  y += 34;
  ctx.fillStyle = '#4a3520';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('What today was worth', x + 24, y); y += 6;
  const basketValue = G.basket.reduce((a, f) => a + f.value, 0);
  const rows = [
    ['Landed', `${G.today.catches} fish`],
    ['Released alive', `${G.today.releases}`],
    ['Escaped (named)', `${G.today.escapes}`],
    ['Basket value', `${fmt(basketValue)}c`],
    ['Earned today', `${fmt(G.today.earned)}c`],
    ['Best today', G.today.bestSize ? `${G.today.bestName} ${G.today.bestSize} cm` : '—'],
    ['Coins in purse', `${fmt(G.coins)}c`],
  ];
  ctx.font = '15px Georgia, serif';
  for (const [k, v] of rows) {
    y += 23;
    ctx.fillStyle = '#6a4e2e'; ctx.fillText(k, x + 24, y);
    ctx.fillStyle = '#33240f'; ctx.textAlign = 'right'; ctx.fillText(v, W - 24, y);
    ctx.textAlign = 'left';
  }

  y += 36;
  ctx.fillStyle = '#8a2c22';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`Named legends (${G.legends.length})`, x + 24, y); y += 4;
  ctx.font = '14px Georgia, serif';
  if (!G.legends.length) {
    y += 22; ctx.fillStyle = '#7a5c38';
    ctx.fillText('None yet. Lose one, or free one.', x + 24, y);
  }
  for (const l of G.legends.slice(0, 4)) {
    y += 23;
    const sp = SPECIES.find((s) => s.id === l.speciesId);
    ctx.fillStyle = '#8a2c22';
    ctx.fillText(`★ ${l.name}`, x + 24, y);
    ctx.fillStyle = '#6a4e2e'; ctx.textAlign = 'right';
    ctx.fillText(`${sp.name} ${l.size}cm`, W - 24, y); ctx.textAlign = 'left';
    y += 18;
    ctx.fillStyle = '#7a5c38'; ctx.font = '12.5px Georgia, serif';
    ctx.fillText(`  refuses ${BAITS.find((b) => b.id === l.baitAvoid).name} · ${SPOTS[l.spot].name}`, x + 24, y);
    ctx.font = '14px Georgia, serif';
  }

  y += 34;
  ctx.fillStyle = '#4a3520';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('Stamped entries', x + 24, y);
  ctx.font = '13.5px Georgia, serif';
  for (const entry of G.ledger) {
    y += 21;
    if (y > H - 58) break;
    ctx.fillStyle = entry.kind === 'legend' ? '#8a2c22'
      : entry.kind === 'gold' ? '#8a6414' : '#5a4632';
    wrapText(`D${entry.day} ${entry.text}`, x + 24, y, w - 48, 17, 2);
    if (entry.text.length > 44) y += 17;
  }

  // panel buttons
  const by = H - 48;
  [['B  Shop & sell', () => toggleOverlay('shop')],
   ['L  Species ledger', () => toggleOverlay('ledger')]].forEach(([label, fn], i) => {
    const bx = x + 20 + i * 186;
    ctx.fillStyle = '#4a3520';
    roundRect(bx, by, 176, 36, 9); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + 88, by + 23);
    clickZones.push({ x: bx, y: by, w: 176, h: 36, fn });
  });
  ctx.textAlign = 'left';
}

function wrapText(text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

function drawCaughtCard() {
  const fish = G.caughtCard;
  if (!fish) return;
  ctx.fillStyle = 'rgba(6,18,24,0.45)';
  ctx.fillRect(0, 0, SCENE_W, H);
  const x = 212, y = 168, w = 460, h = 400;
  ctx.fillStyle = '#f4ead2';
  roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = RARITY_COLOR[fish.species.rarity]; ctx.lineWidth = 6;
  roundRect(x + 4, y + 4, w - 8, h - 8, 15); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a5c38';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(fish.legend ? 'A LEGEND, LANDED AT LAST' : 'LANDED', x + w / 2, y + 40);
  drawFishShape(x + w / 2, y + 128, clamp(fish.size * 2.1, 120, 300),
    fish.species, 1, 1, G.time * 4, !!fish.legend);
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 32px Georgia, serif';
  ctx.fillText(fish.legend ? fish.legend.name : fish.species.name, x + w / 2, y + 228);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = RARITY_COLOR[fish.species.rarity] === '#b9c6cc' ? '#6a7a80' : '#8a6414';
  ctx.fillText(`${RARITY[fish.species.rarity]}${fish.legend ? ' · ' + fish.species.name : ''} · ${fish.size} cm · ${fish.kg.toFixed(2)} kg · ${fmt(fish.value)} coins`,
    x + w / 2, y + 258);
  const seen = G.speciesSeen[fish.species.id];
  ctx.fillStyle = '#6a4e2e';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(seen.count === 1 ? 'First of its kind in your ledger!'
    : `Ledger: ${seen.count} caught · best ${seen.best} cm`, x + w / 2, y + 286);
  ctx.fillText('Keep it for the shop, or release it and the lake', x + w / 2, y + 314);
  ctx.fillText('will name it, grow it, and teach it your bait.', x + w / 2, y + 334);
  const bw = 196, bh = 46, byy = y + h - 62;
  ctx.fillStyle = '#4e7d4a';
  roundRect(x + 24, byy, bw, bh, 11); ctx.fill();
  ctx.fillStyle = '#2e6b8c';
  roundRect(x + w - 24 - bw, byy, bw, bh, 11); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(`K  Keep (${fmt(fish.value)}c)`, x + 24 + bw / 2, byy + 30);
  ctx.fillText('R  Release & name it', x + w - 24 - bw / 2, byy + 30);
  clickZones.push({ x: x + 24, y: byy, w: bw, h: bh, fn: keepFish });
  clickZones.push({ x: x + w - 24 - bw, y: byy, w: bw, h: bh, fn: releaseFish });
  ctx.textAlign = 'left';
}

function drawShop() {
  ctx.fillStyle = 'rgba(6,18,24,0.62)';
  ctx.fillRect(0, 0, SCENE_W, H);
  const x = 92, y = 96, w = 700, h = 608;
  ctx.fillStyle = '#f4ead2';
  roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 4;
  roundRect(x + 4, y + 4, w - 8, h - 8, 15); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('The Ledger Shop', x + 34, y + 52);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#6a4e2e';
  const basketValue = G.basket.reduce((a, f) => a + f.value, 0);
  ctx.fillText(`Purse ${fmt(G.coins)}c · basket ${G.basket.length} fish worth ${fmt(basketValue)}c · earned today ${fmt(G.today.earned)}c`,
    x + 34, y + 82);

  // sell row
  ctx.fillStyle = G.basket.length ? '#4e7d4a' : '#9aa48e';
  roundRect(x + 34, y + 100, w - 68, 48, 11); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(G.basket.length
    ? `S  Sell the basket — ${G.basket.length} fish for ${fmt(basketValue)} coins`
    : 'Basket empty — land something first', x + w / 2, y + 131);
  clickZones.push({ x: x + 34, y: y + 100, w: w - 68, h: 48, fn: sellBasket });
  ctx.textAlign = 'left';

  let yy = y + 186;
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Bait (packs of five)', x + 34, yy); yy += 12;
  BAITS.forEach((bait, i) => {
    yy += 34;
    const bx = x + 34 + (i % 2) * 330, byy = yy - 26;
    if (i % 2 === 0 && i > 0) { /* rows advance on even */ }
    ctx.fillStyle = i === G.bait ? 'rgba(255,215,94,0.45)' : 'rgba(255,255,255,0.4)';
    roundRect(bx, byy, 318, 32, 8); ctx.fill();
    ctx.fillStyle = '#33240f';
    ctx.font = '15.5px Georgia, serif';
    const refused = G.legends.filter((l) => l.baitAvoid === bait.id).length;
    ctx.fillText(`${bait.name}  x${G.baitStock[i]}${bait.price ? `  ·  ${bait.price * 5}c` : '  ·  free'}${refused ? `  ·  ${refused} legend refuses` : ''}`,
      bx + 12, byy + 21);
    clickZones.push({ x: bx, y: byy, w: 318, h: 32, fn: () => buyBait(i) });
    if (i % 2 === 1) yy += 6;
    else yy -= 34;
  });
  yy += 58;
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Gear', x + 34, yy); yy += 14;
  for (const track of UPGRADES) {
    yy += 40;
    const tier = G.gear[track.id];
    const cur = track.tiers[tier];
    const next = track.tiers[tier + 1];
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    roundRect(x + 34, yy - 28, w - 68, 38, 8); ctx.fill();
    ctx.fillStyle = '#33240f';
    ctx.font = '16px Georgia, serif';
    ctx.fillText(`${track.name}: ${cur.name}${next ? `   →   ${next.name} · ${next.price}c` : '   (best)'}`,
      x + 48, yy - 3);
    if (next) clickZones.push({ x: x + 34, y: yy - 28, w: w - 68, h: 38, fn: () => buyUpgrade(track.id) });
  }
  ctx.fillStyle = '#7a5c38';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText('B or Esc to close. The clock waits while you haggle.', x + 34, y + h - 26);
}

function drawSpeciesLedger() {
  ctx.fillStyle = 'rgba(6,18,24,0.62)';
  ctx.fillRect(0, 0, SCENE_W, H);
  const x = 62, y = 84, w = 760, h = 632;
  ctx.fillStyle = '#f4ead2';
  roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 4;
  roundRect(x + 4, y + 4, w - 8, h - 8, 15); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText(`Species ledger — ${Object.keys(G.speciesSeen).length} of 24 written in`, x + 32, y + 50);
  SPECIES.forEach((s, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const cx = x + 32 + col * 244, cy = y + 86 + row * 62;
    const seen = G.speciesSeen[s.id];
    ctx.fillStyle = seen ? 'rgba(255,255,255,0.55)' : 'rgba(120,100,70,0.18)';
    roundRect(cx, cy, 232, 54, 9); ctx.fill();
    if (seen) drawFishShape(cx + 44, cy + 27, 64, s, 1, 1, i, false);
    else {
      ctx.fillStyle = '#8a7a5e';
      ctx.font = 'bold 26px Georgia, serif';
      ctx.textAlign = 'center'; ctx.fillText('?', cx + 44, cy + 36); ctx.textAlign = 'left';
    }
    ctx.fillStyle = seen ? '#33240f' : '#8a7a5e';
    ctx.font = 'bold 14.5px Georgia, serif';
    ctx.fillText(seen ? s.name : 'Not yet met', cx + 86, cy + 23);
    ctx.font = '12.5px Georgia, serif';
    ctx.fillStyle = '#6a4e2e';
    ctx.fillText(seen ? `${RARITY[s.rarity]} · x${seen.count} · best ${seen.best}cm`
      : `${RARITY[s.rarity]} · ${s.spots.map((sp) => SPOTS[sp].name.split(' ')[0]).join('/')}`,
      cx + 86, cy + 42);
  });
  ctx.fillStyle = '#7a5c38';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText('L or Esc to close. The First Fish waits in the Cold Eye, at dusk, for a bait it has not learned.',
    x + 32, y + h - 24);
}

function drawDayEnd() {
  const s = G.daySummary;
  if (!s) return;
  ctx.fillStyle = 'rgba(6,14,24,0.72)';
  ctx.fillRect(0, 0, SCENE_W, H);
  const x = 192, y = 130, w = 500, h = 520;
  ctx.fillStyle = '#f4ead2';
  roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 4;
  roundRect(x + 4, y + 4, w - 8, h - 8, 15); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#33240f';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(`Day ${s.day}, closed`, x + w / 2, y + 62);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillStyle = '#7a5c38';
  ctx.fillText('the lake reads the page and turns it', x + w / 2, y + 90);
  const rows = [
    ['Fish landed', s.catches], ['Released alive', s.releases],
    ['Escaped & named', s.escapes], ['Basket sold at dusk', `${fmt(s.sold)}c`],
    ['Earned today', `${fmt(s.earned)}c`],
    ['Best fish', s.bestSize ? `${s.bestName} ${s.bestSize} cm` : '—'],
    ['Species in ledger', `${s.species}/24`],
    ['Legends still out there', s.legends],
    ['Purse', `${fmt(s.coins)}c`],
  ];
  let yy = y + 128;
  ctx.font = '18px Georgia, serif';
  for (const [k, v] of rows) {
    yy += 36;
    ctx.textAlign = 'left'; ctx.fillStyle = '#6a4e2e'; ctx.fillText(k, x + 52, yy);
    ctx.textAlign = 'right'; ctx.fillStyle = '#33240f'; ctx.fillText(String(v), x + w - 52, yy);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#4e7d4a';
  roundRect(x + 90, y + h - 78, w - 180, 52, 12); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText(`Space — begin Day ${s.day + 1}`, x + w / 2, y + h - 44);
  clickZones.push({ x: x + 90, y: y + h - 78, w: w - 180, h: 52, fn: nextDay });
  ctx.textAlign = 'left';
}

function render() {
  clickZones = [];
  drawScene();
  drawHud();
  drawLedgerPanel();
  if (G.mode === 'caught') drawCaughtCard();
  if (G.overlay === 'shop') drawShop();
  if (G.overlay === 'ledger') drawSpeciesLedger();
  if (G.mode === 'dayend') drawDayEnd();
}

// ------------------------------------------------------- screenshot staging
// ?shot=cover|reel|shop|ledger stages states a player reaches by playing,
// prefilled so the frame shows the ledger, the line and the fish at once.
function stageShot(name) {
  G.day = 3; G.clock = 0.72; G.coins = 186;
  G.spot = 3; seedAmbient();
  G.pressure = [0.18, 0.42, 0.3, 0.66, 0.22, 0.08];
  G.castsAt = [6, 14, 9, 21, 4, 1];
  G.bait = 5; G.baitStock = [99, 9, 5, 3, 4, 3, 2, 1];
  G.gear = { rod: 1, line: 1, reel: 1, luck: 0 };
  const basketSpecies = ['perch', 'bream', 'trout', 'carp'];
  G.basket = basketSpecies.map((id) =>
    makeFish(SPECIES.find((s) => s.id === id), { size: 34 }));
  G.today = { catches: 9, releases: 2, escapes: 1, earned: 142, rare: 2,
              big: 1, legendHook: 1, spots: { 1: 1, 2: 1, 3: 1, 4: 1 },
              bestName: 'Old Ledger', bestSize: 96 };
  G.legends = [
    { name: 'Old Ledger', speciesId: 'pike', size: 104, baitAvoid: 'worm', spot: 3, escapes: 2, released: false },
    { name: 'Auntie Deep', speciesId: 'catfish', size: 128, baitAvoid: 'shrimp', spot: 4, escapes: 1, released: true },
    { name: 'Sister Moon', speciesId: 'moonfish', size: 54, baitAvoid: 'lure', spot: 5, escapes: 1, released: false },
  ];
  G.legendSeq = 3;
  ['bleak','perch','roach','bream','tench','trout','pike','carp','catfish','zander','koi','ember','choir','thorn','darter','bell']
    .forEach((id, i) => { G.speciesSeen[id] = { count: 1 + (i % 5), best: 30 + i * 4 }; });
  G.ledger = [
    { day: 3, text: 'Old Ledger remembers the Garden Worm. It will not touch it again.', kind: 'legend' },
    { day: 3, text: 'Landed Reed Pike 88 cm at Sunken Stones.', kind: 'gold' },
    { day: 3, text: 'Quest paid: Land 5 fish today (+25c)', kind: 'gold' },
    { day: 3, text: 'Sold 6 fish for 118 coins.', kind: 'gold' },
    { day: 2, text: 'You freed a Mud Catfish. The lake names it Auntie Deep.', kind: 'legend' },
    { day: 2, text: 'Landed Copper Trout 47 cm at Willow Shade.', kind: 'catch' },
  ];
  G.quests = [
    { ...QUESTS[0], done: true }, { ...QUESTS[6], done: false }, { ...QUESTS[3], done: true },
  ];
  if (name === 'cover' || name === 'reel') {
    const legend = G.legends[0];
    G.hook = makeFish(SPECIES.find((s) => s.id === 'pike'),
      { size: legend.size, legend });
    G.mode = 'reeling';
    G.tension = name === 'cover' ? 0.78 : 0.45;
    G.reelDist = 0.42;
    G.hook.x = 450; G.hook.y = SURFACE + 128; G.hook.dir = -1;
    G.bobber = { x: 450, y: SURFACE + 4, landed: true };
    splash(450, SURFACE, 22);
    say('Old Ledger took the Live Minnow — it never learned this bait!');
    G.messageT = 99;
  } else if (name === 'shop') {
    G.overlay = 'shop';
    say('Sell the basket, restock, upgrade.');
  } else if (name === 'ledger') {
    G.overlay = 'ledger';
  } else if (name === 'caught') {
    G.caughtCard = makeFish(SPECIES.find((s) => s.id === 'koi'), { size: 58 });
    G.mode = 'caught';
    G.speciesSeen.koi = { count: 1, best: 58 };
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else {
  stamp('Day 1. A blank ledger, a calm lake.', 'note');
  say('Hold mouse or Space to charge a cast. Keys 1-6 choose the spot.');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else { G.time += dt; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
