// The Lake That Remembers Your Casts — content tables.
// 24 species, 8 baits, 6 spots, 12 upgrades, 9 day-quests. Every number
// the ledger quotes on screen comes from these tables.
'use strict';

const SPOTS = [
  { id: 'dock',    name: 'Old Dock',      depth: 0.35, hue: '#2e7d8c', note: 'Shallows. The lake is forgiving here.' },
  { id: 'reeds',   name: 'Reed Mouth',    depth: 0.45, hue: '#2f8c6a', note: 'Fry hide in the reeds. So do their hunters.' },
  { id: 'willow',  name: 'Willow Shade',  depth: 0.55, hue: '#356b8c', note: 'Cool water, patient fish.' },
  { id: 'stones',  name: 'Sunken Stones', depth: 0.68, hue: '#3a5f8c', note: 'Old masonry. Older tenants.' },
  { id: 'channel', name: 'Deep Channel',  depth: 0.82, hue: '#274a7d', note: 'The current carries rumours down here.' },
  { id: 'abyss',   name: 'The Cold Eye',  depth: 1.00, hue: '#1d3560', note: 'The lake looks back from the Cold Eye.' },
];

const BAITS = [
  { id: 'crumb',   name: 'Bread Crumb',  price: 0,  pull: 0.7, tags: ['small', 'surface'] },
  { id: 'worm',    name: 'Garden Worm',  price: 2,  pull: 1.0, tags: ['small', 'mid'] },
  { id: 'corn',    name: 'Sweet Corn',   price: 3,  pull: 1.0, tags: ['mid', 'gold'] },
  { id: 'cricket', name: 'Cricket',      price: 4,  pull: 1.1, tags: ['surface', 'fast'] },
  { id: 'shrimp',  name: 'River Shrimp', price: 6,  pull: 1.2, tags: ['mid', 'deep'] },
  { id: 'minnow',  name: 'Live Minnow',  price: 8,  pull: 1.3, tags: ['predator', 'fast'] },
  { id: 'lure',    name: 'Brass Lure',   price: 12, pull: 1.4, tags: ['predator', 'gold'] },
  { id: 'moon',    name: 'Moon Moth',    price: 18, pull: 1.6, tags: ['deep', 'rare', 'night'] },
];

// rarity: 0 common .. 4 legendary. size in cm, value in coins at 1 kg.
const SPECIES = [
  { id: 'bleak',    name: 'Silver Bleak',    rarity: 0, spots: [0,1],       depth: 0.15, size: [8,16],    value: 3,   fight: 0.15, color: '#cfd8dc', belly: '#f4f7f8', tags: ['small','surface'] },
  { id: 'gudgeon',  name: 'Sand Gudgeon',    rarity: 0, spots: [0,1,2],     depth: 0.45, size: [9,18],    value: 4,   fight: 0.18, color: '#b8a888', belly: '#e8dfc8', tags: ['small','mid'] },
  { id: 'perch',    name: 'Reed Perch',      rarity: 0, spots: [0,1,2],     depth: 0.35, size: [14,30],   value: 7,   fight: 0.35, color: '#7fae5a', belly: '#e9e4b8', tags: ['mid','fast'] },
  { id: 'roach',    name: 'Ember Roach',     rarity: 0, spots: [0,1,2,3],   depth: 0.30, size: [15,32],   value: 7,   fight: 0.30, color: '#9db3b8', belly: '#f2e3d5', tags: ['mid','gold'] },
  { id: 'bream',    name: 'Ledger Bream',    rarity: 1, spots: [1,2,3],     depth: 0.55, size: [25,48],   value: 14,  fight: 0.40, color: '#a8a06a', belly: '#eee6c0', tags: ['mid','gold'] },
  { id: 'tench',    name: 'Velvet Tench',    rarity: 1, spots: [1,2],       depth: 0.60, size: [24,45],   value: 16,  fight: 0.45, color: '#4e7d4a', belly: '#cfe0b0', tags: ['mid','deep'] },
  { id: 'trout',    name: 'Copper Trout',    rarity: 1, spots: [2,3,4],     depth: 0.35, size: [26,52],   value: 20,  fight: 0.65, color: '#b8734a', belly: '#f6e3c8', tags: ['fast','predator'] },
  { id: 'pike',     name: 'Reed Pike',       rarity: 2, spots: [1,2,3],     depth: 0.40, size: [45,95],   value: 34,  fight: 0.85, color: '#5a7d4e', belly: '#e6ecc8', tags: ['predator','fast'] },
  { id: 'carp',     name: 'Mirror Carp',     rarity: 1, spots: [0,2,3],     depth: 0.65, size: [40,80],   value: 26,  fight: 0.70, color: '#c09a4e', belly: '#f4e6bc', tags: ['gold','mid'] },
  { id: 'catfish',  name: 'Mud Catfish',     rarity: 2, spots: [3,4],       depth: 0.85, size: [55,120],  value: 42,  fight: 0.95, color: '#5d5a6e', belly: '#cfc9d8', tags: ['deep','predator'] },
  { id: 'eel',      name: 'Glass Eel',       rarity: 2, spots: [3,4,5],     depth: 0.80, size: [50,105],  value: 38,  fight: 0.75, color: '#8fb8a8', belly: '#e2f2e8', tags: ['deep','rare'] },
  { id: 'zander',   name: 'Dusk Zander',     rarity: 2, spots: [3,4],       depth: 0.60, size: [42,85],   value: 36,  fight: 0.80, color: '#8a9a7a', belly: '#eef0da', tags: ['predator','deep'] },
  { id: 'sturgeon', name: 'Stone Sturgeon',  rarity: 3, spots: [4,5],       depth: 0.92, size: [90,180],  value: 95,  fight: 1.25, color: '#6e7d8a', belly: '#dde4e8', tags: ['deep','rare'] },
  { id: 'koi',      name: 'Lantern Koi',     rarity: 3, spots: [0,2],       depth: 0.30, size: [35,65],   value: 88,  fight: 0.55, color: '#e8843a', belly: '#fff1dc', tags: ['gold','rare'] },
  { id: 'albino',   name: 'Pale Warden',     rarity: 3, spots: [2,4,5],     depth: 0.70, size: [48,90],   value: 92,  fight: 0.90, color: '#eef0f2', belly: '#ffffff', tags: ['rare','deep'] },
  { id: 'moonfish', name: 'Moon Moth Fish',  rarity: 3, spots: [4,5],       depth: 0.50, size: [30,58],   value: 84,  fight: 0.60, color: '#b8c4e8', belly: '#f2f4ff', tags: ['night','rare'] },
  { id: 'ember',    name: 'Emberfin',        rarity: 2, spots: [2,3],       depth: 0.45, size: [28,55],   value: 40,  fight: 0.70, color: '#d85a3a', belly: '#ffd9b0', tags: ['gold','fast'] },
  { id: 'silt',     name: 'Silt King',       rarity: 3, spots: [3,4,5],     depth: 0.95, size: [70,140],  value: 110, fight: 1.15, color: '#7a6a4e', belly: '#e8dcc0', tags: ['deep','predator'] },
  { id: 'choir',    name: 'Choir Fish',      rarity: 2, spots: [1,2,4],     depth: 0.40, size: [20,40],   value: 33,  fight: 0.45, color: '#7ab8c9', belly: '#e4f4f8', tags: ['surface','rare'] },
  { id: 'thorn',    name: 'Thornback',       rarity: 1, spots: [1,3],       depth: 0.55, size: [22,44],   value: 18,  fight: 0.55, color: '#6a8a5a', belly: '#e0eac8', tags: ['mid','predator'] },
  { id: 'darter',   name: 'Quick Darter',    rarity: 0, spots: [0,1],       depth: 0.25, size: [10,20],   value: 5,   fight: 0.28, color: '#5aa8b8', belly: '#e0f2f4', tags: ['small','fast'] },
  { id: 'bell',     name: 'Bell Carp',       rarity: 2, spots: [2,3,4],     depth: 0.65, size: [38,75],   value: 45,  fight: 0.75, color: '#c9a86a', belly: '#f8ecd0', tags: ['gold','deep'] },
  { id: 'widow',    name: 'Widow Pike',      rarity: 3, spots: [3,4,5],     depth: 0.55, size: [70,130],  value: 120, fight: 1.30, color: '#3e4a4e', belly: '#c8d2d4', tags: ['predator','rare'] },
  { id: 'first',    name: 'The First Fish',  rarity: 4, spots: [5],         depth: 0.85, size: [120,210], value: 400, fight: 1.60, color: '#e8c85a', belly: '#fff6d8', tags: ['rare','deep','night'] },
];

const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const RARITY_COLOR = ['#b9c6cc', '#8fd18a', '#6ab8e8', '#c99ae8', '#ffd75e'];

// Shop: 4 tracks x 3 tiers. Effects are read by the reel and bite logic.
const UPGRADES = [
  { id: 'rod',  name: 'Rod',  tiers: [
    { name: 'Bamboo Rod', price: 0,   power: 1.0 },
    { name: 'Willow Rod', price: 60,  power: 1.25 },
    { name: 'Carbon Ledger Rod', price: 160, power: 1.55 } ] },
  { id: 'line', name: 'Line', tiers: [
    { name: 'Twine Line', price: 0,   strength: 1.0 },
    { name: 'Braided Line', price: 55, strength: 1.35 },
    { name: 'Cold-Eye Line', price: 150, strength: 1.8 } ] },
  { id: 'reel', name: 'Reel', tiers: [
    { name: 'Wooden Reel', price: 0,   speed: 1.0 },
    { name: 'Brass Reel', price: 70,  speed: 1.3 },
    { name: 'Clockwork Reel', price: 180, speed: 1.65 } ] },
  { id: 'luck', name: 'Charm', tiers: [
    { name: 'No Charm', price: 0,    luck: 0 },
    { name: 'Reed Charm', price: 80, luck: 0.5 },
    { name: 'Moon Charm', price: 220, luck: 1.1 } ] },
];

const QUESTS = [
  { id: 'q1', text: 'Land 5 fish today',        goal: 5,   reward: 25,  measure: 'catches' },
  { id: 'q2', text: 'Catch a Rare or better',   goal: 1,   reward: 40,  measure: 'rare' },
  { id: 'q3', text: 'Release 3 fish alive',     goal: 3,   reward: 35,  measure: 'releases' },
  { id: 'q4', text: 'Earn 120 coins in a day',  goal: 120, reward: 50,  measure: 'earned' },
  { id: 'q5', text: 'Fish 4 different spots',   goal: 4,   reward: 45,  measure: 'spots' },
  { id: 'q6', text: 'Land a fish over 60 cm',   goal: 1,   reward: 55,  measure: 'big' },
  { id: 'q7', text: 'Hook a named legend',      goal: 1,   reward: 90,  measure: 'legendHook' },
  { id: 'q8', text: 'Catch 12 fish in a day',   goal: 12,  reward: 80,  measure: 'catches' },
  { id: 'q9', text: 'Sell 300 coins of fish',   goal: 300, reward: 120, measure: 'earned' },
];

// Names the lake gives fish that escape or are released. A named fish
// remembers the bait that hooked it and will not touch that bait again.
const LEGEND_NAMES = ['Old Ledger', 'Auntie Deep', 'The Auditor', 'Widow Bell',
  'Captain Silt', 'Grandmother Reed', 'The Taxman', 'Sister Moon',
  'Old Ink', 'The Bailiff', 'Mother Channel', 'Uncle Cold'];
