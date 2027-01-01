// Curling Clash — Championship Ice. Match flow and turn state machine.
//
// Four ends, six stones per team per end, hammer to the team that did
// not score. You throw red; the rival skip (ai.js) throws yellow and
// calls its shots out loud. Delivery is charge-and-release weight with
// a chosen handle; while your stone slides you may hold to sweep it
// farther and straighter. Closest stone to the button scores the end.

import { STAGE, RINK, TEAMS, MATCH, PHYSICS, DIFFICULTIES, ICE_REPORTS, SPIN_BUTTONS, DIFFICULTY_CARDS } from './config.js';
import { makeStone, deliver, stepStones, markTouched, previewPath, speedOf, clamp, setIce } from './physics.js';
import { scorePosition, distanceToButton, inHouse } from './scoring.js';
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
  difficulty: DIFFICULTIES.pro, ice: ICE_REPORTS[1], extraEnd: false,
  paused: false, showHelp: false, particles: [], flashes: [],
  stats: null, coach: '', predicted: '', foeBefore: 0,
};

function freshStats() {
  return { shots: 0, inHouse: 0, counting: 0, takeouts: 0, sweeps: 0, bestDraw: null };
}

function resetMatch() {
  game.end = 1; game.totals = { red: 0, yellow: 0 };
  game.endScores = []; game.hammer = 'yellow';
  game.extraEnd = false; game.stats = freshStats(); game.paused = false;
  startEnd();
}

function startEnd() {
  game.stones = [];
  game.stonesLeft = { red: MATCH.stonesPerEnd, yellow: MATCH.stonesPerEnd };
  // The team without hammer throws first; hammer throws last.
  game.turn = game.hammer === 'red' ? 'yellow' : 'red';
  game.ice = ICE_REPORTS[(game.end - 1) % ICE_REPORTS.length];
  setIce(game.ice);
  game.banner = {
    title: game.extraEnd ? 'EXTRA END' : `END ${game.end}`,
    sub: `${TEAMS[game.hammer].name} has hammer · ${game.ice.name} — ${game.ice.note}`,
    ttl: 2.6,
  };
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
    const last = game.stonesLeft.red === 1;
    game.message = last
      ? 'Your last stone — make it count'
      : `End ${game.end} · your stone — aim, set handle, hold to charge`;
    game.coach = coachTip();
  } else {
    game.phase = 'aiThink';
    game.timer = 0.9;
    game.message = 'Rival skip is reading the ice…';
  }
}

const other = (team) => (team === 'red' ? 'yellow' : 'red');

// A skip's whisper for newer curlers: one contextual hint per stone.
function coachTip() {
  const score = scorePosition(game.stones);
  const thrown = MATCH.stonesPerEnd - game.stonesLeft.red;
  if (game.end === 1 && thrown === 0) return 'Coach: draw weight stops near the button — try the DRAW mark.';
  if (score.shot === 'yellow') return 'Coach: they lie shot. A take-out, tap or freeze answers it.';
  if (score.shot === 'red' && thrown < 3) return 'Coach: you lie shot — a centre guard protects it.';
  if (score.shot === 'red') return 'Coach: you lie shot. Draw another in behind your guard.';
  if (game.ice.friction < 1) return 'Coach: keen ice runs long — ease off the weight.';
  if (game.ice.friction > 1) return 'Coach: heavy ice dies early — throw firmer and sweep.';
  return 'Coach: the dotted line is the true curl. Sweep to hold the line.';
}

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
  if (scorer === 'red') { sound.score(); sound.cheer(Math.max(score.red, score.yellow) >= 3); }
  else if (scorer === 'yellow') sound.concede();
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
  if (game.end >= MATCH.ends && game.totals.red === game.totals.yellow && !game.extraEnd) {
    // Tied after four: curling plays an extra end, hammer to the blanked team.
    game.extraEnd = true;
    game.banner = { title: 'TIED — EXTRA END', sub: 'One more end decides the match', ttl: 3.0 };
    game.phase = 'endBreak'; game.timer = 3.0;
  } else if (game.end >= MATCH.ends && (game.totals.red !== game.totals.yellow || game.extraEnd)) {
    game.phase = 'matchEnd';
    if (game.totals.red > game.totals.yellow) sound.cheer(true);
  } else {
    game.phase = 'endBreak';
    game.timer = 3.0;
  }
}

function announce(text) { statusEl.textContent = text; }

function throwStone(aimX, aimY, power, spin, call) {
  game.foeBefore = game.stones.filter((s) => s.team === other(game.turn) && !s.removed && s.delivered).length;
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
  sound.setMuted(input.muted);
  if (input.help) { game.showHelp = !game.showHelp; input.help = false; }
  if (input.pause && game.phase !== 'title') { game.paused = !game.paused; input.pause = false; }
  if (game.paused || game.showHelp) {
    input.pressed = false; input.released = false; input.restart = false;
    return;
  }
  game.time += dt;
  game.particles = game.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; }
  game.flashes = game.flashes.filter((f) => (f.life -= dt) > 0);
  if (game.banner) {
    game.banner.ttl -= dt;
    if (game.banner.ttl <= 0) game.banner = null;
  }
  game.spin = input.spin;
  game.aim = input.aim;

  switch (game.phase) {
    case 'title': {
      if (input.difficulty) { game.difficulty = DIFFICULTIES[input.difficulty]; input.difficulty = null; }
      if (input.pressed) {
        // Clicking a difficulty card picks it; clicking elsewhere plays.
        const card = difficultyAt(input.aim.x, input.aim.y);
        if (card) game.difficulty = DIFFICULTIES[card];
        else { sound.unlock(); resetMatch(); }
      }
      break;
    }
    case 'aim':
      game.aimPath = previewPath(
        game.stones.filter((s) => s !== game.activeStone),
        'red', input.aim.x, input.aim.y, power(), input.spin);
      game.predicted = predictedCall(game.aimPath);
      if (input.pressed) {
        const btn = SPIN_BUTTONS.find((b) =>
          input.aim.x >= b.x && input.aim.x <= b.x + b.w && input.aim.y >= b.y && input.aim.y <= b.y + b.h);
        if (btn) input.spin = btn.id === 'in' ? -0.8 : 0.8; // touch handle buttons
        else { sound.unlock(); game.phase = 'charging'; game.chargeDir = 1; }
      }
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
          'yellow', game.stonesLeft.yellow, Math.random, game.difficulty);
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
      for (const e of events) {
        sound.collide(e.impact);
        const mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2;
        game.flashes.push({ x: mx, y: my, life: 0.35, impact: e.impact });
        spray(mx, my, Math.min(18, 4 + e.impact / 18));
      }
      if (game.sweeping) spray(stone.x + 20, stone.y, 2);
      for (const s of game.stones) {
        if (s.moving) { s.trail.push({ x: s.x, y: s.y }); if (s.trail.length > 26) s.trail.shift(); }
        else if (s.trail.length) s.trail.shift();
      }
      sound.rumble(Math.max(0, ...game.stones.map(speedOf)));
      refreshCounting();
      if (!game.stones.some((s) => s.moving)) {
        sound.rumble(0);
        game.sweeping = false;
        recordShot();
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

function spray(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
    game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.35 + Math.random() * 0.4, r: 1 + Math.random() * 2.2 });
  }
  if (game.particles.length > 420) game.particles.splice(0, game.particles.length - 420);
}

// Grade the player's settled stone for the match-end report card.
function recordShot() {
  if (game.turn !== 'red' || !game.stats) return;
  const s = game.activeStone, st = game.stats;
  st.shots += 1;
  if (game.sweeping) st.sweeps += 1;
  const foeNow = game.stones.filter((x) => x.team === 'yellow' && !x.removed && x.delivered).length;
  st.takeouts += Math.max(0, game.foeBefore - foeNow);
  if (!s.removed && inHouse(s)) {
    st.inHouse += 1;
    const d = distanceToButton(s);
    if (st.bestDraw === null || d < st.bestDraw) st.bestDraw = Math.round(d);
    if (d < 26) { sound.button(); game.banner = { title: 'ON THE BUTTON!', sub: 'That is championship weight', ttl: 1.6 }; }
  }
  if (scorePosition(game.stones).counting.includes(s.id)) st.counting += 1;
}

function predictedCall(path) {
  const end = path?.[path.length - 1];
  if (!end) return '';
  const d = Math.hypot(end.x - RINK.teeX, end.y - RINK.centreY);
  if (end.x < RINK.hogX) return 'short of the hog line!';
  if (d < 30) return 'predicted: on the button';
  if (d <= RINK.houseRadius) return 'predicted: in the house';
  if (end.x < RINK.teeX - RINK.houseRadius) return 'predicted: guard';
  return 'predicted: through the house';
}

function difficultyAt(x, y) {
  const c = DIFFICULTY_CARDS.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  return c?.id ?? null;
}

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
  game.stats = { shots: 14, inHouse: 9, counting: 6, takeouts: 3, sweeps: 8, bestDraw: 18 };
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
    game.coach = 'Coach: they lie shot — curl around the guard, sweep to hold.';
    game.predicted = predictedCall(game.aimPath);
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
    game.coach = 'Coach: peel weight removes their shot rock — mind the roll.';
    game.predicted = predictedCall(game.aimPath);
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
