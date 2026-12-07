// config.js — every tunable number and name of Nova Drift lives here, so a
// balance change is one edit in one place and no other file has to move.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD = { w: 5200, h: 3800 };

// Ship flight model.
export const SHIP = {
  radius: 14,
  turnSpeed: 3.4, // radians per second
  thrust: 170, // pixels per second squared
  brake: 120,
  drag: 0.25, // velocity lost per second while coasting
  maxSpeed: 300,
  maxFuel: 100,
  fuelBurn: 7, // per second of thrust
  brakeBurn: 2,
  solarTrickle: 2.2, // fuel regained per second while not burning fuel
  maxHull: 100,
};

// Mission targets.
export const MISSION = {
  creditsGoal: 200,
  resourceTypes: 5,
  harvestSeconds: 2.0,
  harvestYieldMin: 4,
  harvestYieldMax: 8,
  scanBounty: 6, // credits paid for the first scan of each planet
  surveyBonus: 20, // credits paid once all five resource types are found
};

// Resources: key, label, colour, price per unit in credits.
export const RESOURCES = [
  { key: 'titanium', label: 'Titanium', color: '#c98a4b', price: 3 },
  { key: 'ice', label: 'Water Ice', color: '#7fd4ff', price: 2 },
  { key: 'helium', label: 'Helium-3', color: '#ffd94d', price: 5 },
  { key: 'xeno', label: 'Xenocrystal', color: '#c58cff', price: 6 },
  { key: 'plasma', label: 'Plasma Coil', color: '#ff7a9e', price: 4 },
];

export function resourceByKey(key) {
  return RESOURCES.find((r) => r.key === key);
}

// Planets of the Aurelia system. Each yields one resource and has its own
// look: base colour, accent, ring or no ring, and a short survey blurb.
export const PLANETS = [
  {
    name: 'Ember', resource: 'titanium', color: '#e2603a', accent: '#ffb37a',
    radius: 92, x: 900, y: 800, ring: false,
    blurb: 'A scorched forge-world. Titanium veins glow in its canyons.',
  },
  {
    name: 'Verdant', resource: 'ice', color: '#2fae8f', accent: '#a8f0d2',
    radius: 78, x: 2350, y: 620, ring: false,
    blurb: 'Ocean world under a thin sky. Frozen water ridges everywhere.',
  },
  {
    name: 'Gilded', resource: 'helium', color: '#d9a441', accent: '#ffe9a8',
    radius: 84, x: 4300, y: 900, ring: true,
    blurb: 'Golden dunes hide Helium-3 pockets in the sand.',
  },
  {
    name: 'Frost', resource: 'xeno', color: '#8fb8e8', accent: '#eaf6ff',
    radius: 70, x: 1150, y: 2900, ring: false,
    blurb: 'A crystal moon. Xenocrystals sing when the wind moves.',
  },
  {
    name: 'Hollow', resource: 'plasma', color: '#9a5fd0', accent: '#e3b3ff',
    radius: 120, x: 3900, y: 2900, ring: true,
    blurb: 'A banded gas giant. Plasma coils ride its storm bands.',
  },
  {
    name: 'Cinder', resource: 'titanium', color: '#8a8f98', accent: '#d7dbe2',
    radius: 58, x: 2900, y: 2000, ring: false,
    blurb: 'A grey asteroid-moon, pitted and patient. Titanium seams.',
  },
];

export const STATION = {
  name: 'Haven Station', x: 2600, y: 1850, radius: 46,
};

export const ASTEROID_COUNT = 56;
export const FUEL_CELL_COUNT = 10;
export const STAR_LAYERS = [90, 60, 36];
