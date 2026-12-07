// ship.js — the Kestrel: position, velocity, fuel, hull, cargo and the
// actions the player takes (thrust, scan, harvest, sell). Physics is simple
// Newtonian drift: thrust adds velocity, space barely slows you down.

import { MISSION, SHIP, resourceByKey } from './config.js';

export function createShip(world) {
  return {
    x: world.station.x + 120,
    y: world.station.y + 60,
    vx: 0,
    vy: 0,
    angle: -0.6,
    fuel: SHIP.maxFuel,
    hull: SHIP.maxHull,
    credits: 0,
    cargo: {}, // resource key -> units
    cargoTotal: 0,
    foundTypes: new Set(),
    surveyBonusPaid: false,
    thrusting: false,
    braking: false,
    harvest: null, // { planet, progress }
    scanFlash: 0,
    damageFlash: 0,
    docked: false,
  };
}

export function cargoUnits(ship) {
  return Object.values(ship.cargo).reduce((a, b) => a + b, 0);
}

export function updateShip(ship, input, dt) {
  ship.thrusting = false;
  ship.braking = false;
  if (ship.scanFlash > 0) ship.scanFlash -= dt;
  if (ship.damageFlash > 0) ship.damageFlash -= dt;

  const left = input.down('arrowleft', 'a');
  const right = input.down('arrowright', 'd');
  if (left) ship.angle -= SHIP.turnSpeed * dt;
  if (right) ship.angle += SHIP.turnSpeed * dt;

  const thrust = input.down('arrowup', 'w');
  if (thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    ship.thrusting = true;
  } else {
    // Solar panels recharge whenever the engine is not burning fuel —
    // including while the thrust key is held on an empty tank, so a
    // stranded ship always recovers instead of sitting dead in space.
    ship.fuel = Math.min(SHIP.maxFuel, ship.fuel + SHIP.solarTrickle * dt);
  }

  if (input.down('arrowdown', 's')) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 1) {
      const k = Math.max(0, 1 - (SHIP.brake / sp) * dt);
      ship.vx *= k;
      ship.vy *= k;
      ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
      ship.braking = true;
    }
  }

  // Gentle drag keeps drift readable instead of endless.
  const dragK = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragK;
  ship.vy *= dragK;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return speed;
}

export function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// Scanning reveals a planet's resource, writes it to the log, and pays a
// survey bounty straight away, so the first minute already earns credits.
export function scanPlanet(ship, planet, log) {
  if (!planet || planet.scanned) return false;
  planet.scanned = true;
  const res = resourceByKey(planet.resource);
  ship.credits += MISSION.scanBounty;
  log.push(`Scan: ${planet.name} holds ${res.label} — ${planet.remaining} units in reach. Survey bounty +${MISSION.scanBounty} credits.`);
  ship.scanFlash = 1.2;
  return true;
}

// Harvesting fills the hold while the ship holds still beside a planet.
export function harvestTick(ship, planet, dt, log) {
  if (!planet || planet.remaining <= 0) return 0;
  if (!ship.harvest) ship.harvest = { planet, progress: 0 };
  ship.harvest.progress += dt / MISSION.harvestSeconds;
  if (ship.harvest.progress < 1) return 0;
  const res = resourceByKey(planet.resource);
  const amount = Math.min(
    planet.remaining,
    MISSION.harvestYieldMin + Math.floor(Math.random() * (MISSION.harvestYieldMax - MISSION.harvestYieldMin + 1)),
  );
  planet.remaining -= amount;
  ship.cargo[planet.resource] = (ship.cargo[planet.resource] || 0) + amount;
  ship.cargoTotal += amount;
  ship.foundTypes.add(planet.resource);
  log.push(`Harvested ${amount} ${res.label} from ${planet.name}. Hold: ${cargoUnits(ship)} units.`);
  // Charting every resource type pays a one-off survey bonus.
  if (!ship.surveyBonusPaid && ship.foundTypes.size >= MISSION.resourceTypes) {
    ship.surveyBonusPaid = true;
    ship.credits += MISSION.surveyBonus;
    log.push(`Survey complete — all ${MISSION.resourceTypes} resource types charted. Bonus +${MISSION.surveyBonus} credits.`);
  }
  ship.harvest = null;
  return amount;
}

export function cancelHarvest(ship) {
  ship.harvest = null;
}

// Selling at the station turns cargo into credits.
export function sellCargo(ship, log) {
  const units = cargoUnits(ship);
  if (units === 0) return 0;
  let earned = 0;
  for (const [key, amount] of Object.entries(ship.cargo)) {
    earned += amount * resourceByKey(key).price;
  }
  ship.cargo = {};
  ship.cargoTotal = 0;
  ship.credits += earned;
  log.push(`Sold ${units} units at Haven Station for ${earned} credits. Total: ${ship.credits}.`);
  return earned;
}

export function damageShip(ship, amount) {
  ship.hull = Math.max(0, ship.hull - amount);
  ship.damageFlash = 0.6;
  return ship.hull <= 0;
}
