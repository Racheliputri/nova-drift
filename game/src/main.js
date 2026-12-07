// main.js — Nova Drift's loop and state machine. It wires input, ship,
// world, audio and rendering together, and owns collisions, the mission
// clock, the objective line and the win / lose conditions.

import { MISSION, SHIP, VIEW_H, VIEW_W } from './config.js';
import { hashSeed } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, nearStation, nearestPlanet, updateWorld } from './world.js';
import { cancelHarvest, cargoUnits, createShip, damageShip, harvestTick, scanPlanet, sellCargo, speedOf, updateShip } from './ship.js';
import { createCamera, render, updateCamera } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = hashSeed(params.get('seed') || 'aurelia-1');
const shotName = params.get('shot') || '';

const input = createInput(canvas);
const audio = createAudio();
const world = createWorld(seed);
const ship = createShip(world);
const cam = createCamera();

const game = {
  world,
  ship,
  cam,
  input,
  audio,
  time: 0,
  state: 'title', // title | playing | paused | over | complete
  log: ['Launched from Haven Station. Aurelia system ahead.'],
  particles: [],
  navTarget: null,
  lastScan: '',
  objective: 'Objective: fly to a planet and press E to scan it',
  muted: false,
  stats: null,
  damageCooldown: 0,
  harvestSoundAt: 0,
};

function spawnParticles(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.5,
      max: 1,
      color,
      size: 1.5 + Math.random() * 2.5,
    });
  }
}

function explodeShip() {
  spawnParticles(ship.x, ship.y, 60, '#ffb37a', 160);
  spawnParticles(ship.x, ship.y, 40, '#ff5a5a', 110);
  spawnParticles(ship.x, ship.y, 30, '#ffffff', 70);
}

function updateObjective() {
  if (ship.credits >= MISSION.creditsGoal) return;
  if (ship.foundTypes.size === 0) {
    game.objective = 'Objective: fly to a planet and press E to scan it';
  } else if (cargoUnits(ship) === 0) {
    game.objective = 'Objective: hold F beside a scanned planet to harvest';
  } else if (!ship.docked) {
    game.objective = 'Objective: dock at Haven Station and press G to sell cargo';
  } else {
    game.objective = `Objective: press G to sell — ${MISSION.creditsGoal - ship.credits} credits to go`;
  }
}

function collide(dt) {
  // Planets: slow approach lands, fast approach hurts.
  for (const p of world.planets) {
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = p.radius + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const into = -(ship.vx * nx + ship.vy * ny);
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      if (into > 80) {
        const hurt = Math.round((into - 80) / 12);
        ship.vx = nx * into * 0.4 + ship.vx * 0.3;
        ship.vy = ny * into * 0.4 + ship.vy * 0.3;
        if (game.damageCooldown <= 0) {
          game.damageCooldown = 0.6;
          audio.thud();
          if (damageShip(ship, hurt)) return 'over';
          game.log.push(`Hard landing on ${p.name} — hull down ${hurt}.`);
        }
      } else {
        // Rest on the surface: kill inward motion.
        if (into > 0) {
          ship.vx += nx * into;
          ship.vy += ny * into;
        }
      }
    }
  }

  // Station: slow approach docks, fast approach bounces.
  const st = world.station;
  const sdx = ship.x - st.x;
  const sdy = ship.y - st.y;
  const sd = Math.hypot(sdx, sdy);
  const smin = st.radius + SHIP.radius;
  if (sd < smin && sd > 0.01) {
    const nx = sdx / sd;
    const ny = sdy / sd;
    const into = -(ship.vx * nx + ship.vy * ny);
    ship.x = st.x + nx * smin;
    ship.y = st.y + ny * smin;
    if (into > 60) {
      ship.vx = nx * into * 0.4 + ship.vx * 0.3;
      ship.vy = ny * into * 0.4 + ship.vy * 0.3;
      ship.docked = false;
    } else {
      if (into > 0) {
        ship.vx += nx * into;
        ship.vy += ny * into;
      }
      ship.docked = true;
    }
  } else if (sd > smin + 30) {
    ship.docked = false;
  }

  // Asteroids: always a bad day.
  for (const a of world.asteroids) {
    const dx = ship.x - a.x;
    const dy = ship.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.r + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const speed = speedOf(ship);
      ship.x = a.x + nx * min;
      ship.y = a.y + ny * min;
      const dot = ship.vx * nx + ship.vy * ny;
      ship.vx -= 2 * dot * nx;
      ship.vy -= 2 * dot * ny;
      ship.vx *= 0.6;
      ship.vy *= 0.6;
      if (game.damageCooldown <= 0) {
        game.damageCooldown = 0.7;
        const hurt = Math.round(4 + speed / 30);
        audio.thud();
        spawnParticles(ship.x, ship.y, 14, '#ff9a3d', 90);
        if (damageShip(ship, hurt)) return 'over';
        game.log.push(`Asteroid strike — hull down ${hurt}.`);
      }
    }
  }

  // Fuel cells.
  for (const c of world.fuelCells) {
    if (c.taken) continue;
    if (Math.hypot(ship.x - c.x, ship.y - c.y) < 34) {
      c.taken = true;
      ship.fuel = Math.min(SHIP.maxFuel, ship.fuel + 25);
      audio.pickup();
      spawnParticles(c.x, c.y, 12, '#4dff88', 70);
      game.log.push('Fuel cell collected (+25 fuel).');
    }
  }
  return null;
}

function update(dt) {
  if (game.state !== 'playing') return;
  game.time += dt;
  if (game.damageCooldown > 0) game.damageCooldown -= dt;

  const speed = updateShip(ship, input, dt);
  updateWorld(world, dt);

  // Docked: fuel and hull come back, slowly.
  if (ship.docked) {
    ship.fuel = Math.min(SHIP.maxFuel, ship.fuel + 22 * dt);
    ship.hull = Math.min(SHIP.maxHull, ship.hull + 6 * dt);
  }

  // Thrust exhaust.
  if (ship.thrusting) {
    const bx = ship.x - Math.cos(ship.angle) * 14;
    const by = ship.y - Math.sin(ship.angle) * 14;
    spawnParticles(bx, by, 2, '#ff9a3d', 40);
  }

  const near = nearestPlanet(world, ship.x, ship.y, 300);
  const nearP = near ? near.planet : null;
  const nearGap = near ? near.gap : Infinity;
  const stationGap = nearStation(world, ship.x, ship.y);

  // Scan.
  if (input.consume('e') && nearP && nearGap < 260) {
    if (scanPlanet(ship, nearP, game.log)) {
      audio.scan();
      game.lastScan = game.log[game.log.length - 1];
      spawnParticles(nearP.x, nearP.y, 18, '#a8f0d2', 60);
    }
  }

  // Harvest: hold F, close and slow beside a scanned planet.
  const wantHarvest = input.down('f') && nearP && nearGap < 60 && speed < 70;
  if (wantHarvest) {
    const got = harvestTick(ship, nearP, dt, game.log);
    if (got > 0) {
      audio.harvest();
      spawnParticles(ship.x, ship.y, 10, '#ffd94d', 60);
    }
  } else {
    cancelHarvest(ship);
  }

  // Sell at the station.
  if (input.consume('g') && ship.docked) {
    if (sellCargo(ship, game.log) > 0) {
      audio.sell();
      spawnParticles(ship.x, ship.y, 16, '#ffd94d', 80);
    }
  }

  // Mouse: click a planet or the station to plot a course.
  const click = input.takeClick();
  if (click) {
    audio.unlock();
    let best = null;
    let bestD = 60;
    for (const p of world.planets) {
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      const d = Math.hypot(click.x - sx, click.y - sy);
      if (d < p.radius + 20 && d < bestD + p.radius) { best = p; bestD = d; }
    }
    const ssx = world.station.x - cam.x;
    const ssy = world.station.y - cam.y;
    if (Math.hypot(click.x - ssx, click.y - ssy) < world.station.radius + 24) best = world.station;
    if (best) game.navTarget = best;
  }

  const result = collide(dt);
  if (result === 'over') {
    game.state = 'over';
    game.stats = {
      credits: ship.credits,
      time: game.time,
      scanned: world.planets.filter((p) => p.scanned).length,
      hauled: ship.cargoTotal,
      types: ship.foundTypes.size,
    };
    explodeShip();
    audio.gameOver();
    return;
  }

  if (ship.credits >= MISSION.creditsGoal) {
    game.state = 'complete';
    game.stats = {
      credits: ship.credits,
      time: game.time,
      scanned: world.planets.filter((p) => p.scanned).length,
      hauled: ship.cargoTotal,
      types: ship.foundTypes.size,
    };
    audio.complete();
    return;
  }

  updateObjective();
  updateCamera(cam, ship);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;

  if (game.state === 'title') {
    if (input.consume('enter') || input.takeClick()) {
      audio.unlock();
      game.state = 'playing';
    }
  } else if (game.state === 'playing') {
    if (input.consume('p')) {
      game.state = 'paused';
    } else {
      update(dt);
    }
  } else if (game.state === 'paused') {
    if (input.consume('p')) game.state = 'playing';
  } else if (game.state === 'over' || game.state === 'complete') {
    if (input.consume('r')) location.reload();
  }

  if (input.consume('m')) {
    game.muted = audio.toggleMute();
  }
  input.endFrame();

  // Particles always drift, even on the title screen.
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  render(ctx, game);
}

// Screenshot presets start the game mid-flight instead of at the title.
if (shotName && applyShot(game, shotName)) {
  if (game.state !== 'complete') game.state = 'playing';
}

// Debug handle for automated play-tests (harmless in normal play).
window.__nova = game;

requestAnimationFrame(frame);
