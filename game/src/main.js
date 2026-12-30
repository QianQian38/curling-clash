// Curling Clash — Championship Ice. Match flow and turn state machine.
//
// Four ends, six stones per team per end, hammer to the team that did
// not score. You throw red; the rival skip (ai.js) throws yellow and
// calls its shots out loud. Delivery is charge-and-release weight with
// a chosen handle; while your stone slides you may hold to sweep it
// farther and straighter. Closest stone to the button scores the end.

import { STAGE, RINK, TEAMS, MATCH, PHYSICS } from './config.js';
import { makeStone, deliver, stepStones, markTouched, previewPath, speedOf, clamp } from './physics.js';
import { scorePosition } from './scoring.js';
import { planShot } from './ai.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const params = new URLSearchParams(location.search);

const game = {
  phase: 'title',        // title | aim | charging | sliding | aiThink | endBreak | matchEnd
  time: 0, stones: [], activeStone: null,
  turn: 'red', hammer: 'yellow', end: 1,
  stonesLeft: { red: MATCH.stonesPerEnd, yellow: MATCH.stonesPerEnd },
  endScores: [], totals: { red: 0, yellow: 0 },
  aim: input.aim, aimPath: null, spin: input.spin,
  powerFrac: 0.42, chargeDir: 1, sweeping: false,
  counting: [], message: '', banner: null, timer: 0, aiPlan: null,
  lastCall: '',
};

function resetMatch() {
  game.end = 1; game.totals = { red: 0, yellow: 0 };
  game.endScores = []; game.hammer = 'yellow';
  startEnd();
}

function startEnd() {
  game.stones = [];
  game.stonesLeft = { red: MATCH.stonesPerEnd, yellow: MATCH.stonesPerEnd };
  // The team without hammer throws first; hammer throws last.
  game.turn = game.hammer === 'red' ? 'yellow' : 'red';
  game.banner = { title: `END ${game.end}`, sub: `${TEAMS[game.hammer].name} has hammer (last stone)`, ttl: 2.2 };
  nextTurn();
}

function nextTurn() {
  refreshCounting();
  const left = game.stonesLeft.red + game.stonesLeft.yellow;
  if (left === 0) return finishEnd();
  if (game.stonesLeft[game.turn] === 0) game.turn = other(game.turn);
  const stone = makeStone(game.turn);
  game.stones.push(stone);
  game.activeStone = stone;
  game.sweeping = false;
  if (game.turn === 'red') {
    game.phase = 'aim';
    game.powerFrac = 0.42;
    game.message = `End ${game.end} · your stone — aim, set handle, hold to charge`;
  } else {
    game.phase = 'aiThink';
    game.timer = 0.9;
    game.message = 'Rival skip is reading the ice…';
  }
}

const other = (team) => (team === 'red' ? 'yellow' : 'red');

function refreshCounting() {
  game.counting = scorePosition(game.stones).counting;
}

function finishEnd() {
  const score = scorePosition(game.stones);
  game.endScores[game.end - 1] = { red: score.red, yellow: score.yellow };
  game.totals.red += score.red;
  game.totals.yellow += score.yellow;
  const scorer = score.red > 0 ? 'red' : score.yellow > 0 ? 'yellow' : null;
  if (scorer) game.hammer = other(scorer); // hammer passes to the blanked team
  if (scorer === 'red') sound.score(); else if (scorer === 'yellow') sound.concede();
  const headline = scorer
    ? `${TEAMS[scorer].name} scores ${Math.max(score.red, score.yellow)}`
    : 'Blank end — no score';
  game.banner = {
    title: headline,
    sub: `After end ${game.end}:  YOU ${game.totals.red} — ${game.totals.yellow} RIVAL`,
    ttl: 3.0,
  };
  game.message = headline;
  announce(headline);
  if (game.end >= MATCH.ends) {
    game.phase = 'matchEnd';
  } else {
    game.phase = 'endBreak';
    game.timer = 3.0;
  }
}

function announce(text) { statusEl.textContent = text; }

function throwStone(aimX, aimY, power, spin, call) {
  deliver(game.activeStone, aimX, aimY, power, spin);
  game.stonesLeft[game.turn] -= 1;
  game.phase = 'sliding';
  game.aimPath = null;
  game.lastCall = call || '';
  game.message = call ? `${TEAMS[game.turn].name}: ${call}` : '';
  sound.release();
}

// ---- per-frame update -------------------------------------------------------

let sweepSoundAt = 0;

function update(dt) {
  game.time += dt;
  if (game.banner) {
    game.banner.ttl -= dt;
    if (game.banner.ttl <= 0) game.banner = null;
  }
  game.spin = input.spin;
  game.aim = input.aim;

  switch (game.phase) {
    case 'title':
      if (input.pressed) { sound.unlock(); resetMatch(); }
      break;
    case 'aim':
      game.aimPath = previewPath(
        game.stones.filter((s) => s !== game.activeStone),
        'red', input.aim.x, input.aim.y, power(), input.spin);
      if (input.pressed) { sound.unlock(); game.phase = 'charging'; game.chargeDir = 1; }
      break;
    case 'charging': {
      // Weight meter sweeps up and down; release locks the weight in.
      game.powerFrac += game.chargeDir * dt * 0.85;
      if (game.powerFrac > 1) { game.powerFrac = 1; game.chargeDir = -1; }
      if (game.powerFrac < 0.05) { game.powerFrac = 0.05; game.chargeDir = 1; }
      game.aimPath = previewPath(
        game.stones.filter((s) => s !== game.activeStone),
        'red', input.aim.x, input.aim.y, power(), input.spin);
      if (input.released) {
        throwStone(input.aim.x, input.aim.y, power(), input.spin, weightCall(game.powerFrac));
      }
      break;
    }
    case 'aiThink':
      game.timer -= dt;
      if (game.timer <= 0) {
        const plan = planShot(
          game.stones.filter((s) => s !== game.activeStone),
          'yellow', game.stonesLeft.yellow);
        game.aiPlan = plan;
        throwStone(plan.aimX, plan.aimY, plan.power, plan.spin, plan.call);
      }
      break;
    case 'sliding': {
      const stone = game.activeStone;
      // You sweep your own stone; the rival sweeps its draws that die short.
      const playerSweep = game.turn === 'red' && input.held;
      const aiSweep = game.turn === 'yellow' && game.aiPlan?.sweep
        && speedOf(stone) < 150 && stone.x > RINK.hogX;
      game.sweeping = (playerSweep || aiSweep) && stone.moving;
      stone.swept = game.sweeping;
      if (game.sweeping && game.time > sweepSoundAt) {
        sound.sweepTick(); sweepSoundAt = game.time + 0.16;
      }
      const events = stepStones(game.stones, dt);
      markTouched(events);
      for (const e of events) sound.collide(e.impact);
      sound.rumble(Math.max(0, ...game.stones.map(speedOf)));
      refreshCounting();
      if (!game.stones.some((s) => s.moving)) {
        sound.rumble(0);
        game.sweeping = false;
        game.turn = other(game.turn);
        nextTurn();
      }
      break;
    }
    case 'endBreak':
      game.timer -= dt;
      if (game.timer <= 0) { game.end += 1; startEnd(); }
      break;
    case 'matchEnd':
      if (input.restart || input.pressed) resetMatch();
      break;
  }
  if (input.restart && game.phase !== 'title') resetMatch();
  input.pressed = false;
  input.released = false;
  input.restart = false;
}

const power = () =>
  PHYSICS.minPower + game.powerFrac * (PHYSICS.maxPower - PHYSICS.minPower);

function weightCall(frac) {
  if (frac < 0.38) return 'Guard weight';
  if (frac < 0.52) return 'Draw weight';
  if (frac < 0.78) return 'Tap weight';
  return 'Take-out weight!';
}

// ---- deterministic screenshot scenes (?shot=aim|sweep|house|score) --------
// Real game positions, staged so each screenshot shows a different truth
// of the game: aiming a draw, sweeping, a crowded house, the scoreboard.

function stageShot(name) {
  resetMatch();
  game.banner = null;
  const place = (team, x, y, angle = 0.4) => {
    const s = makeStone(team);
    s.x = x; s.y = y; s.delivered = true; s.angle = angle;
    game.stones.push(s);
    game.stonesLeft[team] -= 1;
    return s;
  };
  // A believable mid-end position: guards up, stones biting the house.
  place('yellow', RINK.teeX - 196, RINK.centreY - 8, 0.7);       // centre guard
  place('red', RINK.teeX - 24, RINK.centreY + 26, -0.5);          // red in the house
  place('yellow', RINK.teeX + 14, RINK.centreY - 30, 1.1);        // yellow shot rock
  place('red', RINK.teeX - 150, RINK.centreY + 96, 0.2);          // corner guard
  place('yellow', RINK.teeX + 62, RINK.centreY + 44, -0.9);
  game.endScores = [{ red: 2, yellow: 0 }, { red: 0, yellow: 1 }];
  game.totals = { red: 2, yellow: 1 };
  game.end = 3;
  refreshCounting();

  if (name === 'aim') {
    game.turn = 'red';
    game.activeStone = makeStone('red');
    game.stones.push(game.activeStone);
    game.phase = 'aim';
    input.aim = { x: RINK.teeX, y: RINK.centreY + 70 };
    input.spin = -0.8; game.spin = -0.8; game.powerFrac = 0.42;
    game.aim = input.aim;
    game.aimPath = previewPath(
      game.stones.filter((s) => s !== game.activeStone),
      'red', input.aim.x, input.aim.y, power(), -0.8);
    game.message = 'End 3 · draw around the guard to the button';
  } else if (name === 'sweep') {
    game.stones = game.stones.filter((s) => s.delivered);
    const stone = place('red', RINK.teeX - 330, RINK.centreY + 42, 0.9);
    stone.moving = true; stone.vx = 168; stone.vy = -14; stone.spin = 0.8;
    game.activeStone = stone; game.turn = 'red'; game.phase = 'sliding';
    game.sweeping = true; stone.swept = true;
    game.message = 'Sweep! Carry it past the guard, hold the line';
  } else if (name === 'house') {
    place('red', RINK.teeX - 6, RINK.centreY - 8, 0.3);
    place('yellow', RINK.teeX - 44, RINK.centreY + 52, 1.4);
    place('red', RINK.teeX + 48, RINK.centreY - 58, -0.2);
    game.phase = 'aim'; game.turn = 'red';
    game.activeStone = makeStone('red');
    game.stones.push(game.activeStone);
    input.aim = { x: RINK.teeX + 14, y: RINK.centreY - 66 };
    input.spin = -0.8; game.spin = -0.8; game.powerFrac = 0.88;
    game.aim = input.aim;
    game.aimPath = previewPath(
      game.stones.filter((s) => s !== game.activeStone),
      'red', input.aim.x, input.aim.y, power(), -0.8);
    game.message = 'Take-out weight — remove their shot rock';
  } else { // score
    game.stones = game.stones.filter((s) => s.delivered);
    game.endScores[2] = { red: 2, yellow: 0 }; game.totals = { red: 4, yellow: 1 };
    game.phase = 'endBreak'; game.timer = 99;
    game.banner = { title: 'YOU score 2', sub: 'After end 3:  YOU 4 — 1 RIVAL', ttl: 99 };
    game.message = '';
  }
}

// ---- boot and render loop ---------------------------------------------------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

if (params.has('shot')) stageShot(params.get('shot'));

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 20);
  last = now;
  if (!params.has('shot')) update(dt);
  else game.time += dt; // staged scenes still breathe (banner, sweepers)
  const scale = Math.min(canvas.width / STAGE.width, canvas.height / STAGE.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - STAGE.width * scale) / 2,
    (canvas.height - STAGE.height * scale) / 2);
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
