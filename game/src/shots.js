// shots.js — canned game states for the screenshots, reached with
// ?shot=<name>. Each one uses the same world and the same code paths as
// normal play; it only starts the ship somewhere interesting, with a hold
// and a log that show the game at its most complete.

import { resourceByKey } from './config.js';

function setLog(game, lines) {
  game.log.length = 0;
  for (const line of lines) game.log.push(line);
}

function placeShip(game, x, y, angle) {
  game.ship.x = x;
  game.ship.y = y;
  game.ship.vx = 0;
  game.ship.vy = 0;
  game.ship.angle = angle;
  game.cam.x = x - 640;
  game.cam.y = y - 360;
}

const PRESETS = {
  // Cover: the Kestrel beside Ember, scan results up, cargo half full.
  cover(game) {
    const ember = game.world.planets[0];
    ember.scanned = true;
    game.ship.cargo = { titanium: 12, ice: 6, helium: 4 };
    game.ship.foundTypes = new Set(['titanium', 'ice', 'helium']);
    game.ship.credits = 64;
    game.ship.fuel = 71;
    game.ship.hull = 92;
    game.time = 318;
    game.lastScan = 'Scan: Ember holds Titanium — 31 units in reach. Survey bounty +6 credits.';
    game.ship.scanFlash = 999;
    game.navTarget = ember;
    setLog(game, [
      'Launched from Haven Station. Aurelia system ahead.',
      'Scan: Ember holds Titanium — 31 units in reach. Survey bounty +6 credits.',
      'Harvested 12 Titanium from Ember. Hold: 12 units.',
      'Scan: Verdant holds Water Ice — 28 units in reach.',
    ]);
    placeShip(game, ember.x + ember.radius + 150, ember.y - 120, Math.PI * 0.78);
    game.ship.vx = -18;
    game.ship.vy = 12;
  },

  // Mid-flight through the asteroid belt, fuel cell in sight.
  belt(game) {
    const gilded = game.world.planets[2];
    game.ship.cargo = { titanium: 8 };
    game.ship.foundTypes = new Set(['titanium']);
    game.ship.credits = 24;
    game.ship.fuel = 58;
    game.ship.hull = 82;
    game.time = 512;
    game.navTarget = gilded;
    setLog(game, [
      'Sold 8 units at Haven Station for 24 credits. Total: 24.',
      'Asteroid belt ahead — flying careful, hull at 82%.',
      'Fuel cell sighted. Rerouting to collect.',
    ]);
    placeShip(game, 2600, 400, 0.5);
    game.ship.vx = 90;
    game.ship.vy = 30;
    game.ship.thrusting = true;
    // Park one fuel cell in view so the "sighted" log line is visible.
    const cell = game.world.fuelCells[0];
    cell.x = 2600 + 300;
    cell.y = 400 - 90;
    cell.taken = false;
  },

  // Docked at Haven Station with a full hold, ready to sell.
  station(game) {
    const s = game.world.station;
    game.ship.cargo = { titanium: 18, ice: 12, helium: 8, xeno: 6, plasma: 5 };
    game.ship.foundTypes = new Set(['titanium', 'ice', 'helium', 'xeno', 'plasma']);
    game.ship.credits = 132;
    game.ship.fuel = 96;
    game.ship.hull = 100;
    game.time = 640;
    game.ship.docked = true;
    setLog(game, [
      'Harvested 6 Xenocrystal from Frost. Hold: 43 units.',
      'Harvested 5 Plasma Coil from Hollow. Hold: 49 units.',
      'Docked at Haven Station. Cargo ready to sell.',
      'All five resource types found. One more sale to go.',
    ]);
    placeShip(game, s.x + s.radius + 60, s.y + 40, -2.4);
  },

  // The mission complete screen with its final tally.
  complete(game) {
    const s = game.world.station;
    game.ship.cargo = {};
    game.ship.foundTypes = new Set(['titanium', 'ice', 'helium', 'xeno', 'plasma']);
    game.ship.credits = 214;
    game.ship.fuel = 88;
    game.ship.hull = 96;
    game.time = 742;
    game.stats = { credits: 214, time: 742, scanned: 6, hauled: 61, types: 5 };
    for (const p of game.world.planets) p.scanned = true;
    setLog(game, [
      'Sold 49 units at Haven Station for 164 credits. Total: 214.',
      'Mission goal reached. The Kestrel comes home.',
    ]);
    placeShip(game, s.x + 200, s.y - 100, -2.6);
    game.state = 'complete';
  },
};

export function applyShot(game, name) {
  const preset = PRESETS[name];
  if (!preset) return false;
  preset(game);
  return true;
}

export function shotNames() {
  return Object.keys(PRESETS);
}

// Keep the import used: the presets name resources through it in logs.
export function resourceLabel(key) {
  return resourceByKey(key).label;
}
