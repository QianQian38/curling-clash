// The rival skip. It plans like a curler, not a dice roll: it names the
// shot it wants (draw, guard, take-out, freeze), generates candidate
// deliveries for that call, simulates each on the real physics, and
// throws the one whose resulting position it likes best. A small,
// skill-scaled execution error keeps it beatable and human.

import { RINK, DIFFICULTIES } from './config.js';
import { simulate, clamp } from './physics.js';
import { evaluate, scorePosition, distanceToButton } from './scoring.js';

/** Choose a delivery for `team`. Returns {aimX, aimY, power, spin, call}. */
export function planShot(stones, team, stonesLeft, rng = Math.random, difficulty = DIFFICULTIES.pro) {
  const foe = team === 'red' ? 'yellow' : 'red';
  const score = scorePosition(stones);
  const foeShot = stones
    .filter((s) => s.team === foe && !s.removed && s.delivered)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  const lastStone = stonesLeft === 1;

  const candidates = [];
  const add = (call, aimX, aimY, power, spin) =>
    candidates.push({ call, aimX, aimY, power, spin });

  // Draws: to the button, behind the tee, and to either side of the house.
  for (const spin of [-0.8, 0.8]) {
    add('Draw to the button', RINK.teeX, RINK.centreY - spin * 34, 322, spin);
    add('Draw behind the tee', RINK.teeX + 34, RINK.centreY - spin * 30, 334, spin);
    add('Corner draw', RINK.teeX - 58, RINK.centreY - spin * 78, 316, spin);
  }
  // Guards: centre guard early, corner guard to protect a counting stone.
  if (!lastStone) {
    for (const spin of [-0.7, 0.7]) {
      add('Centre guard', RINK.teeX - RINK.houseRadius - 120, RINK.centreY - spin * 26, 288, spin);
      add('Corner guard', RINK.teeX - RINK.houseRadius - 84, RINK.centreY - spin * 92, 294, spin);
    }
  }
  // Take-outs and the hit-and-roll on the opponent's shot rock.
  if (foeShot && distanceToButton(foeShot) < RINK.houseRadius + 60) {
    for (const spin of [-0.55, 0.55]) {
      add('Take-out', foeShot.x, foeShot.y - spin * 20, 505, spin);
      add('Hit and roll', foeShot.x, foeShot.y - spin * 30, 452, spin);
      add('Tap back', foeShot.x, foeShot.y - spin * 16, 408, spin);
    }
    // Freeze onto their shot rock when removing it looks hard.
    add('Freeze', foeShot.x - 40, foeShot.y, 316, foeShot.y > RINK.centreY ? -0.8 : 0.8);
  }
  // Peel their centre guard when it shields a counting stone, raise our
  // own guard into the house, and try the double on their two best.
  const foeGuard = stones.filter((s) => s.team === foe && !s.removed && s.delivered
    && s.x > RINK.hogX && s.x < RINK.teeX - RINK.houseRadius
    && Math.abs(s.y - RINK.centreY) < 50)[0];
  if (foeGuard && score.shot === foe) {
    for (const spin of [-0.4, 0.4]) add('Peel the guard', foeGuard.x, foeGuard.y - spin * 14, 520, spin);
  }
  const myGuard = stones.filter((s) => s.team === team && !s.removed && s.delivered
    && s.x > RINK.hogX && s.x < RINK.teeX - RINK.houseRadius)[0];
  if (myGuard && !lastStone) add('Raise the guard', myGuard.x, myGuard.y, 392, myGuard.y > RINK.centreY ? -0.5 : 0.5);
  const foeSecond = stones.filter((s) => s.team === foe && !s.removed && s.delivered)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[1];
  if (foeShot && foeSecond && distanceToButton(foeSecond) < RINK.houseRadius) {
    add('Double take-out!', (foeShot.x + foeSecond.x) / 2, (foeShot.y + foeSecond.y) / 2, 540, 0.3);
    add('Double take-out!', (foeShot.x + foeSecond.x) / 2, (foeShot.y + foeSecond.y) / 2, 540, -0.3);
  }
  // If we already lie shot with a guard up, drawing another in is king.
  if (score.shot === team) {
    add('Draw another in', RINK.teeX - 16, RINK.centreY + 30, 320, -0.8);
    add('Draw another in', RINK.teeX - 16, RINK.centreY - 30, 320, 0.8);
  }

  let best = null;
  for (const c of candidates) {
    // A skip sweeps a draw that is dying short; model that judgement.
    const sweep = c.power < 380
      ? (t, s) => t > 1.1 && Math.hypot(s.vx, s.vy) < 150
      : null;
    const result = simulate(stones, team, c.aimX, c.aimY, c.power, c.spin, sweep);
    const value = evaluate(result, team) + rng() * difficulty.noise; // variety between equals
    if (!best || value > best.value) best = { ...c, value, sweep: !!sweep };
  }

  // Execution error: the rival is good, not perfect. Take-outs wobble more.
  const wobble = difficulty.wobble * (best.power > 430 ? 1.35 : 1);
  best.aimY += (rng() - 0.5) * 2 * wobble;
  best.power *= 1 + (rng() - 0.5) * 2 * difficulty.powerErr;
  best.power = clamp(best.power, 170, 545);
  return best;
}
