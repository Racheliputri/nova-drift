// render.js — everything the player sees: the starfield, the planets, the
// Kestrel, the HUD (credits, fuel, hull, cargo, clock), the captain's log,
// the minimap and the title / pause / end screens. All art is drawn here
// with canvas paths and gradients; the game ships no image files.

import { MISSION, RESOURCES, VIEW_H, VIEW_W, WORLD, resourceByKey } from './config.js';
import { nearestPlanet } from './world.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
const MONO = '"Cascadia Code", "SF Mono", Consolas, monospace';

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(8, 14, 28, ${alpha ?? 0.72})`;
  ctx.strokeStyle = 'rgba(120, 190, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, bg) {
  ctx.fillStyle = bg || 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
}

function text(ctx, str, x, y, size, color, font, align) {
  ctx.font = `${size}px ${font || FONT}`;
  ctx.fillStyle = color || '#e8f2ff';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createCamera() {
  return { x: 0, y: 0 };
}

export function updateCamera(cam, ship) {
  const tx = ship.x - VIEW_W / 2;
  const ty = ship.y - VIEW_H / 2;
  cam.x += (tx - cam.x) * 0.08;
  cam.y += (ty - cam.y) * 0.08;
  cam.x = Math.max(-80, Math.min(WORLD.w - VIEW_W + 80, cam.x));
  cam.y = Math.max(-80, Math.min(WORLD.h - VIEW_H + 80, cam.y));
}

function drawStars(ctx, world, cam, time) {
  for (const n of world.nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, `hsla(${n.hue}, 70%, 45%, 0.16)`);
    g.addColorStop(1, `hsla(${n.hue}, 70%, 45%, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  for (const s of world.stars) {
    const par = 1 - s.layer * 0.22;
    const sx = s.x * par - cam.x * par;
    const sy = s.y * par - cam.y * par;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + s.tw);
    ctx.globalAlpha = tw * (1 - s.layer * 0.25);
    ctx.fillStyle = s.layer === 2 ? '#cfe6ff' : '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlanet(ctx, p, cam, time) {
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  if (sx < -p.radius - 160 || sx > VIEW_W + p.radius + 160 || sy < -p.radius - 160 || sy > VIEW_H + p.radius + 160) return;
  ctx.save();
  ctx.shadowColor = p.color;
  ctx.shadowBlur = 26;
  const g = ctx.createRadialGradient(sx - p.radius * 0.35, sy - p.radius * 0.35, p.radius * 0.1, sx, sy, p.radius);
  g.addColorStop(0, p.accent);
  g.addColorStop(0.45, p.color);
  g.addColorStop(1, '#0a0d18');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (const c of p.craters) {
    const cx = sx + Math.cos(c.a) * c.d * p.radius;
    const cy = sy + Math.sin(c.a) * c.d * p.radius;
    ctx.beginPath();
    ctx.arc(cx, cy, c.r * p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.ellipse(sx - p.radius * 0.3, sy - p.radius * 0.42, p.radius * 0.5, p.radius * 0.22, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (p.ring) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = p.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 1.9, p.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const scanned = p.scanned;
  text(ctx, p.name.toUpperCase(), sx, sy - p.radius - 26, 13, '#ffffff', FONT, 'center');
  text(
    ctx,
    scanned ? `${resourceByKey(p.resource).label} · ${p.remaining} left` : 'Unscanned — press E nearby',
    sx, sy - p.radius - 10, 11, scanned ? p.accent : '#9fb4d8', FONT, 'center',
  );
}

function drawStation(ctx, s, cam, time) {
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.15);
  ctx.strokeStyle = '#8fd0ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * s.radius;
    const py = Math.sin(a) * s.radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#12233d';
  ctx.beginPath();
  ctx.arc(sx, sy, s.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8fd0ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  const blink = Math.sin(time * 4) > 0;
  ctx.fillStyle = blink ? '#ffd94d' : '#ff5a5a';
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, s.name.toUpperCase(), sx, sy - s.radius - 24, 13, '#ffffff', FONT, 'center');
  text(ctx, 'Dock to refuel · sell cargo [G]', sx, sy - s.radius - 8, 11, '#9fb4d8', FONT, 'center');
}

function drawAsteroids(ctx, world, cam) {
  for (const a of world.asteroids) {
    const sx = a.x - cam.x;
    const sy = a.y - cam.y;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.rot);
    ctx.fillStyle = '#6d7686';
    ctx.strokeStyle = '#9aa3b5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < a.points.length; i++) {
      const ang = (i / a.points.length) * Math.PI * 2;
      const r = a.r * a.points[i];
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawFuelCells(ctx, world, cam, time) {
  for (const c of world.fuelCells) {
    if (c.taken) continue;
    const sx = c.x - cam.x;
    const sy = c.y - cam.y + Math.sin(c.bob) * 3;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.shadowColor = '#4dff88';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#2fbf62';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.fillStyle = '#b8ffd2';
    ctx.font = 'bold 11px ' + MONO;
    ctx.textAlign = 'center';
    ctx.fillText('+FUEL', sx, sy - 16);
  }
}

function drawShip(ctx, ship, cam, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  if (ship.damageFlash > 0) {
    ctx.shadowColor = '#ff4040';
    ctx.shadowBlur = 22;
  }
  if (ship.thrusting) {
    const flick = 14 + Math.random() * 10;
    const g = ctx.createLinearGradient(0, 8, 0, 8 + flick + 14);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.5, '#ff9a3d');
    g.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-8 - flick, 0);
    ctx.lineTo(-8, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.rotate(ship.angle);
  const grad = ctx.createLinearGradient(-14, 0, 16, 0);
  grad.addColorStop(0, '#5f7ea6');
  grad.addColorStop(0.5, '#dfe9f5');
  grad.addColorStop(1, '#7fa8d8');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#0b1526';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#18263d';
  ctx.beginPath();
  ctx.arc(5, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (ship.harvest) {
    const p = ship.harvest.progress;
    ctx.fillStyle = 'rgba(8,14,28,0.8)';
    ctx.fillRect(sx - 34, sy - 44, 68, 10);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(sx - 33, sy - 43, 66 * Math.min(1, p), 8);
    text(ctx, 'HARVESTING…', sx, sy - 52, 10, '#ffd94d', MONO, 'center');
  }
}

function drawParticles(ctx, particles, cam) {
  for (const p of particles) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNavLine(ctx, ship, target, cam) {
  if (!target) return;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  const tx = target.x - cam.x;
  const ty = target.y - cam.y;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.7)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.restore();
  const dist = Math.round(Math.hypot(target.x - ship.x, target.y - ship.y));
  const speed = Math.max(1, Math.hypot(ship.vx, ship.vy));
  const eta = Math.round(dist / speed);
  text(ctx, `◈ ${target.name} — ${dist}m — ETA ${eta}s`, (sx + tx) / 2, (sy + ty) / 2 - 14, 12, '#ffd94d', MONO, 'center');
}

function drawHud(ctx, game) {
  const { ship, log, time } = game;
  panel(ctx, 0, 0, VIEW_W, 46, 0.85);
  text(ctx, '◆ NOVA DRIFT', 16, 24, 15, '#ffd94d', FONT);
  text(ctx, `CREDITS ${ship.credits} / ${MISSION.creditsGoal}`, 170, 24, 14, '#ffffff', MONO);
  text(ctx, 'FUEL', 330, 16, 10, '#9fb4d8', MONO);
  bar(ctx, 330, 24, 130, 10, ship.fuel / 100, ship.fuel < 25 ? '#ff5a5a' : '#4dff88');
  text(ctx, 'HULL', 480, 16, 10, '#9fb4d8', MONO);
  bar(ctx, 480, 24, 130, 10, ship.hull / 100, ship.hull < 30 ? '#ff5a5a' : '#7fd4ff');
  const types = ship.foundTypes.size;
  text(ctx, `TYPES ${types}/${MISSION.resourceTypes}`, 640, 24, 13, '#c58cff', MONO);
  text(ctx, `◷ ${fmtTime(time)}`, 800, 24, 14, '#ffffff', MONO);
  text(ctx, `SPEED ${Math.round(Math.hypot(ship.vx, ship.vy))}`, 900, 24, 13, '#9fb4d8', MONO);
  text(ctx, game.muted ? 'SOUND OFF [M]' : 'SOUND ON [M]', 1150, 24, 12, '#9fb4d8', MONO, 'right');

  // Cargo panel, right side.
  panel(ctx, VIEW_W - 250, 58, 234, 30 + RESOURCES.length * 24, 0.72);
  text(ctx, 'CARGO HOLD', VIEW_W - 234, 74, 12, '#ffd94d', MONO);
  RESOURCES.forEach((r, i) => {
    const y = 96 + i * 24;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(VIEW_W - 228, y, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, r.label, VIEW_W - 216, y, 12, '#e8f2ff', FONT);
    text(ctx, String(ship.cargo[r.key] || 0), VIEW_W - 34, y, 12, '#ffffff', MONO, 'right');
  });
  text(ctx, `TOTAL ${Object.values(ship.cargo).reduce((a, b) => a + b, 0)} units`, VIEW_W - 234, 96 + RESOURCES.length * 24, 11, '#9fb4d8', MONO);

  // Captain's log, bottom left.
  const logH = 24 + Math.min(5, log.length) * 18 + 8;
  panel(ctx, 16, VIEW_H - 16 - logH, 470, logH, 0.72);
  text(ctx, "CAPTAIN'S LOG", 30, VIEW_H - logH + 4, 12, '#ffd94d', MONO);
  const shown = log.slice(-5);
  shown.forEach((line, i) => {
    text(ctx, '› ' + line, 30, VIEW_H - logH + 26 + i * 18, 12, '#cfe0f5', MONO);
  });

  // Minimap, bottom right.
  const mw = 200;
  const mh = 140;
  const mx = VIEW_W - mw - 16;
  const my = VIEW_H - mh - 16;
  panel(ctx, mx, my, mw, mh, 0.72);
  text(ctx, 'AURELIA SYSTEM', mx + 10, my + 12, 10, '#9fb4d8', MONO);
  const kx = (mw - 20) / WORLD.w;
  const ky = (mh - 30) / WORLD.h;
  for (const p of game.world.planets) {
    ctx.fillStyle = p.scanned ? p.color : '#5a6b8c';
    ctx.beginPath();
    ctx.arc(mx + 10 + p.x * kx, my + 20 + p.y * ky, p.scanned ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8fd0ff';
  ctx.fillRect(mx + 8 + game.world.station.x * kx, my + 18 + game.world.station.y * ky, 5, 5);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + 10 + ship.x * kx, my + 20 + ship.y * ky, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + 10 + ship.x * kx, my + 20 + ship.y * ky, 7, 0, Math.PI * 2);
  ctx.stroke();

  // Objective line under the top bar.
  const goal = game.objective;
  if (goal) {
    text(ctx, goal, VIEW_W / 2, 62, 13, '#e8f2ff', FONT, 'center');
  }

  // Contextual action prompt: tell the player exactly what to do next,
  // right where they are, instead of making them re-read the title screen.
  const near = nearestPlanet(game.world, ship.x, ship.y, 300);
  const speed = Math.hypot(ship.vx, ship.vy);
  let prompt = '';
  if (near) {
    const p = near.planet;
    if (!p.scanned && near.gap < 260) {
      prompt = `Press E to scan ${p.name}`;
    } else if (p.scanned && p.remaining > 0) {
      if (near.gap < 60) {
        prompt = speed < 70
          ? `Hold F to harvest ${resourceByKey(p.resource).label}`
          : `Slow down to harvest — speed ${Math.round(speed)} (need under 70)`;
      } else if (near.gap < 260) {
        prompt = `Move closer to ${p.name} to harvest ${resourceByKey(p.resource).label}`;
      }
    }
  }
  if (!prompt && ship.fuel < 25 && !ship.docked) {
    prompt = 'LOW FUEL — release thrust to recharge on solar power, or dock at Haven Station';
  }
  if (prompt) {
    text(ctx, prompt, VIEW_W / 2, 130, 13, '#ffd94d', MONO, 'center');
  }

  // Scan flash banner.
  if (ship.scanFlash > 0 && game.lastScan) {
    ctx.globalAlpha = Math.min(1, ship.scanFlash);
    panel(ctx, VIEW_W / 2 - 260, 84, 520, 34, 0.85);
    text(ctx, game.lastScan, VIEW_W / 2, 102, 13, '#a8f0d2', MONO, 'center');
    ctx.globalAlpha = 1;
  }

  // Docked hint.
  if (ship.docked) {
    text(ctx, 'DOCKED AT HAVEN STATION — fuel and hull restoring · press G to sell cargo', VIEW_W / 2, VIEW_H - 190, 13, '#8fd0ff', MONO, 'center');
  }
}

function drawTitle(ctx, game, time) {
  ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'NOVA DRIFT', VIEW_W / 2, 190, 64, '#ffd94d', FONT, 'center');
  text(ctx, 'A SALVAGE RUN IN THE AURELIA SYSTEM', VIEW_W / 2, 238, 18, '#cfe0f5', MONO, 'center');
  text(ctx, 'Pilot the Kestrel. Scan five worlds, harvest what they hold,', VIEW_W / 2, 300, 15, '#e8f2ff', FONT, 'center');
  text(ctx, `and sell it at Haven Station. Earn ${MISSION.creditsGoal} credits — surveys pay bounties.`, VIEW_W / 2, 324, 15, '#e8f2ff', FONT, 'center');
  text(ctx, 'ARROWS / WASD — fly      E — scan      Hold F — harvest      G — sell at station', VIEW_W / 2, 380, 14, '#9fb4d8', MONO, 'center');
  text(ctx, 'CLICK a planet to plot a course      S — brake      P — pause      M — sound', VIEW_W / 2, 404, 14, '#9fb4d8', MONO, 'center');
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, '— PRESS ENTER OR CLICK TO LAUNCH —', VIEW_W / 2, 470, 16, '#ffffff', MONO, 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'Original game · art, sound and names made for this bounty', VIEW_W / 2, 660, 12, '#7d90ad', FONT, 'center');
}

function drawEnd(ctx, game, won) {
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (won) {
    text(ctx, 'MISSION COMPLETE', VIEW_W / 2, 220, 48, '#4dff88', FONT, 'center');
    text(ctx, 'The Kestrel returns to Haven Station heavy with salvage.', VIEW_W / 2, 272, 16, '#e8f2ff', FONT, 'center');
  } else {
    text(ctx, 'SHIP LOST', VIEW_W / 2, 220, 48, '#ff5a5a', FONT, 'center');
    text(ctx, 'The Kestrel broke apart among the rocks of Aurelia.', VIEW_W / 2, 272, 16, '#e8f2ff', FONT, 'center');
  }
  const s = game.stats;
  text(ctx, `Credits earned: ${s.credits}    Time: ${fmtTime(s.time)}    Worlds scanned: ${s.scanned} / 6`, VIEW_W / 2, 330, 15, '#ffffff', MONO, 'center');
  text(ctx, `Resources hauled: ${s.hauled} units across ${s.types} types`, VIEW_W / 2, 358, 15, '#ffffff', MONO, 'center');
  text(ctx, '— PRESS R TO FLY AGAIN —', VIEW_W / 2, 430, 16, '#ffd94d', MONO, 'center');
}

export function render(ctx, game) {
  const { world, ship, cam, time, particles, state } = game;
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStars(ctx, world, cam, time);
  drawNavLine(ctx, ship, game.navTarget, cam);
  for (const p of world.planets) drawPlanet(ctx, p, cam, time);
  drawStation(ctx, world.station, cam, time);
  drawAsteroids(ctx, world, cam);
  drawFuelCells(ctx, world, cam, time);
  drawParticles(ctx, particles, cam);
  drawShip(ctx, ship, cam, time);

  if (state === 'playing' || state === 'paused') drawHud(ctx, game);
  if (state === 'title') drawTitle(ctx, game, time);
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 10, 40, '#ffffff', FONT, 'center');
    text(ctx, 'Press P to resume', VIEW_W / 2, VIEW_H / 2 + 34, 15, '#9fb4d8', MONO, 'center');
  }
  if (state === 'over') drawEnd(ctx, game, false);
  if (state === 'complete') drawEnd(ctx, game, true);
}
