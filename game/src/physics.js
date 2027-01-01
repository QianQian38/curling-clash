// Stone physics: sliding friction, curl from handle rotation, sweeping,
// and equal-mass elastic collisions. Pure functions over plain stone
// objects so the AI planner can clone a position and simulate shots.

import { PHYSICS, RINK } from './config.js';

let nextId = 1;

// Current ice conditions, set by the game at the start of each end.
let ice = { friction: 1, curl: 1 };
export function setIce(report) { ice = { friction: report.friction, curl: report.curl }; }
export const iceNow = () => ice;

/** Create a stone resting in the hack, ready to deliver. */
export function makeStone(team) {
  return {
    id: nextId++, team,
    x: RINK.hackX, y: RINK.centreY, vx: 0, vy: 0,
    spin: 0,            // -1 (counter-clockwise) .. +1 (clockwise handle)
    angle: 0,           // handle orientation, for rendering rotation
    moving: false, delivered: false, removed: false,
    swept: false,       // currently being swept (set by the game each frame)
    trail: [],          // recent positions, for the ice-trail render
  };
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);

/** Release a stone toward an aim point with a chosen weight and handle. */
export function deliver(stone, aimX, aimY, power, spin) {
  const dx = aimX - stone.x, dy = aimY - stone.y;
  const len = Math.hypot(dx, dy) || 1;
  stone.vx = (dx / len) * power;
  stone.vy = (dy / len) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
}

/**
 * Advance every stone by dt seconds. Returns collision events
 * ({a, b, impact}) so the game can play sounds and flash the contact.
 */
export function stepStones(stones, dt) {
  const events = [];
  const live = stones.filter((s) => !s.removed);
  // Sub-step so a fast take-out stone cannot tunnel through a guard.
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const s of live) if (s.moving) integrate(s, h);
    for (let a = 0; a < live.length; a++) {
      for (let b = a + 1; b < live.length; b++) {
        const hit = collide(live[a], live[b]);
        if (hit) events.push(hit);
      }
    }
  }
  for (const s of live) settle(s);
  return events;
}

function integrate(s, dt) {
  const speed = speedOf(s);
  if (speed <= 0) { s.moving = false; return; }
  const ux = s.vx / speed, uy = s.vy / speed;
  // Curl: a rotating stone bends toward its handle side, more as it slows
  // (the classic late break). Sweeping straightens and extends the run.
  const curlAccel = (s.swept ? PHYSICS.sweptCurl : PHYSICS.curl) * ice.curl * s.spin;
  const lateBreak = 0.55 + 0.9 * Math.max(0, 1 - speed / 340);
  s.vx += -uy * curlAccel * lateBreak * dt;
  s.vy += ux * curlAccel * lateBreak * dt;
  // Friction opposes travel; swept ice is slicker.
  const decel = (s.swept ? PHYSICS.sweptFriction : PHYSICS.friction) * ice.friction;
  const next = Math.max(0, speed - decel * dt);
  const scale = speed > 0 ? next / speed : 0;
  s.vx *= scale; s.vy *= scale;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * dt * 1.6;
  if (next <= PHYSICS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; }
}

/** Elastic collision between two equal-mass granite stones. */
function collide(a, b) {
  if (!a.moving && !b.moving) return null;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = RINK.stoneRadius * 2;
  if (dist === 0 || dist >= min) return null;
  const nx = dx / dist, ny = dy / dist;
  // Separate the overlap so stones never interpenetrate on screen.
  const push = (min - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return null;
  const impulse = ((1 + PHYSICS.restitution) / 2) * rel;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = speedOf(a) > PHYSICS.stopSpeed;
  b.moving = speedOf(b) > PHYSICS.stopSpeed;
  // A struck stone picks up a whisper of the striker's rotation.
  b.spin = clamp(b.spin + a.spin * 0.15, -1, 1);
  return { a, b, impact: rel };
}

/** Apply rink rules once stones stop: out of bounds and hog-line removal. */
function settle(s) {
  if (s.moving || !s.delivered) return;
  const r = RINK.stoneRadius;
  const outSide = s.y - r < RINK.top || s.y + r > RINK.bottom;
  const outBack = s.x - r > RINK.right;
  const shortOfHog = s.x + r < RINK.hogX && !s.touched;
  if (outSide || outBack || shortOfHog) s.removed = true;
}

/** Mark stones that were struck, so hog-line removal spares them. */
export function markTouched(events) {
  for (const e of events) { e.a.touched = true; e.b.touched = true; }
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Deep-copy a position for AI simulation. */
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

/**
 * Simulate a candidate delivery on a cloned position and return the
 * resulting stones. Used by the AI and by the aim trajectory preview.
 */
export function simulate(stones, team, aimX, aimY, power, spin, sweepPlan = null) {
  const sim = cloneStones(stones).filter((s) => !s.removed);
  const stone = makeStone(team);
  deliver(stone, aimX, aimY, power, spin);
  sim.push(stone);
  let t = 0;
  while (sim.some((s) => s.moving) && t < 14) {
    stone.swept = sweepPlan ? sweepPlan(t, stone) : false;
    const events = stepStones(sim, 1 / 60);
    markTouched(events);
    t += 1 / 60;
  }
  return sim;
}

/** Sampled path of a delivery, for the dotted aim preview. */
export function previewPath(stones, team, aimX, aimY, power, spin) {
  const sim = cloneStones(stones).filter((s) => !s.removed);
  const stone = makeStone(team);
  deliver(stone, aimX, aimY, power, spin);
  sim.push(stone);
  const points = [{ x: stone.x, y: stone.y }];
  let t = 0;
  while (stone.moving && t < 14) {
    const events = stepStones(sim, 1 / 30);
    markTouched(events);
    points.push({ x: stone.x, y: stone.y });
    t += 1 / 30;
    if (events.length) break; // preview stops at first contact: honest aim
  }
  return points;
}
