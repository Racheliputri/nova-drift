// world.js — builds the Aurelia system from a seed: planets, the station,
// the asteroid belt, fuel cells and the starfield. It also owns scanning and
// harvesting, the two ways the player learns what a place holds.

import { ASTEROID_COUNT, FUEL_CELL_COUNT, PLANETS, STATION, WORLD } from './config.js';
import { mulberry32, range } from './random.js';

export function createWorld(seed) {
  const rng = mulberry32(seed);

  const planets = PLANETS.map((p) => ({
    ...p,
    scanned: false,
    remaining: 24 + Math.floor(rng() * 16),
    craters: Array.from({ length: 9 }, () => ({
      a: rng() * Math.PI * 2,
      d: rng() * 0.62,
      r: 0.05 + rng() * 0.09,
    })),
  }));

  const station = { ...STATION };

  // A broad belt of drifting rock between the inner and outer planets, plus
  // a few strays near the lanes, so every route has something to dodge.
  // Nothing spawns on top of the station or a planet's harvest approach:
  // hits should come from flying careless, never from a rock parked where
  // the player has to sit still.
  const asteroids = [];
  const keepOut = (x, y) => {
    if (Math.hypot(x - STATION.x, y - STATION.y) < 420) return true;
    for (const p of PLANETS) {
      if (Math.hypot(x - p.x, y - p.y) < p.radius + 130) return true;
    }
    return false;
  };
  for (let i = 0; i < ASTEROID_COUNT; i++) {
    const belt = i < ASTEROID_COUNT * 0.7;
    let x, y;
    for (let tries = 0; tries < 12; tries++) {
      const a = rng() * Math.PI * 2;
      const r = belt ? range(rng, 1250, 1750) : range(rng, 300, 2300);
      x = WORLD.w / 2 + Math.cos(a) * r * 1.25;
      y = WORLD.h / 2 + Math.sin(a) * r;
      x = Math.max(80, Math.min(WORLD.w - 80, x));
      y = Math.max(80, Math.min(WORLD.h - 80, y));
      if (!keepOut(x, y)) break;
    }
    asteroids.push({
      x,
      y,
      r: range(rng, 10, 26),
      vx: range(rng, -9, 9),
      vy: range(rng, -9, 9),
      rot: rng() * Math.PI * 2,
      vr: range(rng, -0.4, 0.4),
      points: Array.from({ length: 8 }, () => 0.72 + rng() * 0.45),
    });
  }

  const fuelCells = [];
  for (let i = 0; i < FUEL_CELL_COUNT; i++) {
    fuelCells.push({
      x: range(rng, 200, WORLD.w - 200),
      y: range(rng, 200, WORLD.h - 200),
      taken: false,
      bob: rng() * Math.PI * 2,
    });
  }

  // Three parallax star layers, fixed to the world so the sky never repeats.
  const stars = [];
  const counts = [150, 100, 60];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < counts[layer]; i++) {
      stars.push({
        x: rng() * WORLD.w,
        y: rng() * WORLD.h,
        layer,
        r: 0.6 + rng() * (1.6 - layer * 0.4),
        tw: rng() * Math.PI * 2,
      });
    }
  }

  const nebulae = Array.from({ length: 7 }, () => ({
    x: rng() * WORLD.w,
    y: rng() * WORLD.h,
    r: range(rng, 260, 520),
    hue: [265, 200, 330, 20, 160][Math.floor(rng() * 5)],
  }));

  return { seed, planets, station, asteroids, fuelCells, stars, nebulae };
}

export function nearestPlanet(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.planets) {
    const d = Math.hypot(p.x - x, p.y - y) - p.radius;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best ? { planet: best, gap: bestD } : null;
}

export function nearStation(world, x, y) {
  return Math.hypot(world.station.x - x, world.station.y - y) - world.station.radius;
}

export function updateWorld(world, dt) {
  for (const a of world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.vr * dt;
    if (a.x < 40) a.x = WORLD.w - 40;
    if (a.x > WORLD.w - 40) a.x = 40;
    if (a.y < 40) a.y = WORLD.h - 40;
    if (a.y > WORLD.h - 40) a.y = 40;
  }
  for (const c of world.fuelCells) c.bob += dt * 2;
}
