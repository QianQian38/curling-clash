// Rendering: a broadcast-style top-down sheet. Pebbled ice, painted
// house rings, granite stones with team handles, sweeping brooms, a
// curling scoreboard, weight meter and shot-call banner. Everything is
// drawn with canvas paths — no images, nothing fetched.

import { STAGE, RINK, TEAMS, MATCH, COLORS, DIFFICULTIES, DIFFICULTY_CARDS, SPIN_BUTTONS } from './config.js';
import { scorePosition, distanceToButton } from './scoring.js';

// Deterministic ice pebble so the sheet never shimmers between frames.
const pebbles = (() => {
  let seed = 20261230;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: 900 }, () => ({
    x: RINK.left + rand() * (RINK.right - RINK.left),
    y: RINK.top + rand() * (RINK.bottom - RINK.top),
    r: 0.8 + rand() * 1.7, a: 0.05 + rand() * 0.10,
  }));
})();

export function draw(ctx, game) {
  ctx.clearRect(0, 0, STAGE.width, STAGE.height);
  drawArena(ctx);
  drawSheet(ctx);
  if (game.aimPath) drawAim(ctx, game);
  drawTrails(ctx, game);
  for (const stone of game.stones) if (!stone.removed) drawStone(ctx, stone, game);
  if (game.sweeping && game.activeStone) drawSweepers(ctx, game);
  drawParticles(ctx, game);
  drawHud(ctx, game);
  drawHouseInset(ctx, game);
  if (game.banner) drawBanner(ctx, game.banner);
  if (game.phase === 'title') drawTitle(ctx, game);
  if (game.phase === 'matchEnd') drawMatchEnd(ctx, game);
  if (game.paused) drawOverlay(ctx, 'PAUSED', 'Press P to resume · R restarts the match');
  if (game.showHelp) drawHelp(ctx);
}

function drawArena(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  g.addColorStop(0, '#0d2c47'); g.addColorStop(1, '#071a2c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  // Crowd glow strips above and below the sheet.
  for (const y of [26, STAGE.height - 34]) {
    const glow = ctx.createLinearGradient(0, y, STAGE.width, y);
    glow.addColorStop(0, 'rgba(90,160,220,0)');
    glow.addColorStop(0.5, 'rgba(120,190,240,0.35)');
    glow.addColorStop(1, 'rgba(90,160,220,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, y, STAGE.width, 8);
  }
}

function drawSheet(ctx) {
  const { left, right, top, bottom, centreY, teeX } = RINK;
  // Boards and ice.
  roundRect(ctx, left - 16, top - 16, right - left + 32, bottom - top + 32, 22);
  ctx.fillStyle = COLORS.board; ctx.fill();
  ctx.strokeStyle = COLORS.boardEdge; ctx.lineWidth = 3; ctx.stroke();
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#f2f9fd'); ice.addColorStop(0.55, COLORS.ice); ice.addColorStop(1, COLORS.iceDeep);
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.fillStyle = ice; ctx.fill();
  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 14); ctx.clip();
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(120,170,210,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Centre line and the lines a curler reads: hog, tee, back.
  line(ctx, left, centreY, right, centreY, 'rgba(90,140,190,0.55)', 2);
  line(ctx, RINK.hogX, top, RINK.hogX, bottom, COLORS.hog, 7);
  line(ctx, teeX, top, teeX, bottom, 'rgba(90,140,190,0.8)', 3);
  line(ctx, teeX + RINK.houseRadius + 26, top, teeX + RINK.houseRadius + 26, bottom, 'rgba(90,140,190,0.8)', 3);
  line(ctx, RINK.hackX, centreY - 52, RINK.hackX, centreY + 52, 'rgba(90,140,190,0.8)', 3);
  drawHouse(ctx);
  // Hacks: the footholds at the delivery end.
  for (const dy of [-26, 26]) {
    roundRect(ctx, RINK.hackX - 34, centreY + dy - 7, 30, 14, 5);
    ctx.fillStyle = '#33506e'; ctx.fill();
  }
  ctx.restore();
  label(ctx, 'HOG LINE', RINK.hogX + 8, top + 22, '#8a5a68', 12, 'left', true);
  label(ctx, 'HOUSE', teeX, top + 22, '#5b84a8', 12, 'center', true);
}

function drawHouse(ctx) {
  const { teeX, centreY, houseRadius } = RINK;
  const rings = [
    [houseRadius, COLORS.ringBlue], [houseRadius * 0.66, '#ffffff'],
    [houseRadius * 0.38, COLORS.ringRed], [houseRadius * 0.14, '#ffffff'],
  ];
  for (const [r, color] of rings) {
    ctx.beginPath(); ctx.arc(teeX, centreY, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(70,110,150,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(teeX, centreY, 4, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.ink; ctx.fill();
}

function drawStone(ctx, stone, game) {
  const team = TEAMS[stone.team];
  const r = RINK.stoneRadius;
  const counting = game.counting?.includes(stone.id);
  // Shadow, granite body with a running band, then the coloured handle.
  ctx.beginPath(); ctx.ellipse(stone.x + 3, stone.y + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,60,90,0.28)'; ctx.fill();
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r);
  body.addColorStop(0, '#c3ced8'); body.addColorStop(0.7, COLORS.granite); body.addColorStop(1, '#5f6d7a');
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = '#46545f'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240,246,250,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Handle: a bar across the top, rotated by the stone's spin angle.
  ctx.save();
  ctx.translate(stone.x, stone.y); ctx.rotate(stone.angle);
  roundRect(ctx, -r * 0.62, -4.5, r * 1.24, 9, 4.5);
  ctx.fillStyle = team.handle; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = team.light; ctx.fill(); ctx.stroke();
  ctx.restore();
  if (counting) {
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,190,40,0.95)'; ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawAim(ctx, game) {
  const pts = game.aimPath;
  ctx.save();
  ctx.strokeStyle = 'rgba(215,38,61,0.85)'; ctx.lineWidth = 3;
  ctx.setLineDash([2, 11]); ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke(); ctx.setLineDash([]);
  const end = pts[pts.length - 1];
  if (end) {
    ctx.beginPath(); ctx.arc(end.x, end.y, RINK.stoneRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(215,38,61,0.9)'; ctx.lineWidth = 2.4; ctx.stroke();
    // Broom target where the skip holds the brush.
    drawBroom(ctx, game.aim.x, game.aim.y, -0.5);
    if (game.predicted) {
      ctx.font = '700 14px system-ui, sans-serif';
      const w = ctx.measureText(game.predicted).width + 18;
      roundRect(ctx, end.x - w / 2, end.y - 52, w, 24, 12);
      ctx.fillStyle = 'rgba(7,26,44,0.88)'; ctx.fill();
      label(ctx, game.predicted, end.x, end.y - 36, '#ffe08a', 14, 'center', true);
    }
  }
  ctx.restore();
}

function drawBroom(ctx, x, y, tilt) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -46); ctx.stroke();
  roundRect(ctx, -17, -4, 34, 10, 4);
  ctx.fillStyle = '#e8b13c'; ctx.fill();
  ctx.strokeStyle = '#9a6d00'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

function drawSweepers(ctx, game) {
  const s = game.activeStone;
  const t = game.time * 16;
  for (const side of [-1, 1]) {
    const x = s.x + 34, y = s.y + side * 30;
    // Sweeper silhouette: body, head, and a broom scrubbing the ice.
    ctx.beginPath(); ctx.ellipse(x + 16, y + side * 4, 13, 17, side * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#1d4e79' : '#7a1f2b'; ctx.fill();
    ctx.beginPath(); ctx.arc(x + 22, y - side * 12, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f0c8a0'; ctx.fill();
    const scrub = Math.sin(t + (side < 0 ? 0 : Math.PI)) * 12;
    drawBroom(ctx, x - 6 + scrub, y - side * 6, side * 0.9);
  }
  label(ctx, 'SWEEP!', s.x + 40, s.y - 58, '#d7263d', 21, 'center', true);
}

function drawTrails(ctx, game) {
  for (const s of game.stones) {
    if (!s.trail?.length) continue;
    ctx.save();
    s.trail.forEach((p, i) => {
      ctx.globalAlpha = (i / s.trail.length) * 0.30;
      ctx.beginPath(); ctx.arc(p.x, p.y, RINK.stoneRadius * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = TEAMS[s.team].handle; ctx.fill();
    });
    ctx.restore();
  }
}

function drawParticles(ctx, game) {
  ctx.save();
  for (const p of game.particles ?? []) {
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  for (const f of game.flashes ?? []) {
    const r = 12 + (0.35 - f.life) * 130;
    ctx.globalAlpha = Math.max(0, f.life * 2.2);
    ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
}

// Broadcast picture-in-picture: the house magnified, so buried stones and
// shot rock are readable even on a small screen.
function drawHouseInset(ctx, game) {
  if (game.phase === 'title') return;
  const cx = 1128, cy = 654, R = 46, scale = R / (RINK.houseRadius + 34);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7,26,44,0.88)'; ctx.fill();
  ctx.strokeStyle = '#f4b400'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = COLORS.ice; ctx.fillRect(cx - R - 6, cy - R - 6, (R + 6) * 2, (R + 6) * 2);
  for (const [r, color] of [[RINK.houseRadius, COLORS.ringBlue], [RINK.houseRadius * 0.66, '#fff'],
      [RINK.houseRadius * 0.38, COLORS.ringRed], [RINK.houseRadius * 0.14, '#fff']]) {
    ctx.beginPath(); ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }
  for (const s of game.stones) {
    if (s.removed || !s.delivered) continue;
    const x = cx + (s.x - RINK.teeX) * scale, y = cy + (s.y - RINK.centreY) * scale;
    if (Math.hypot(x - cx, y - cy) > R + 4) continue;
    ctx.beginPath(); ctx.arc(x, y, Math.max(3.4, RINK.stoneRadius * scale), 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[s.team].handle; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
  label(ctx, 'HOUSE CAM', cx, cy - R - 16, '#ffe08a', 11, 'center', true);
}

function drawOverlay(ctx, title, sub) {
  ctx.fillStyle = 'rgba(5,18,32,0.66)'; ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  label(ctx, title, STAGE.width / 2, 330, '#ffffff', 56, 'center', true);
  label(ctx, sub, STAGE.width / 2, 378, '#cfe6f7', 20, 'center');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5,18,32,0.82)'; ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  label(ctx, 'HOW TO PLAY', STAGE.width / 2, 150, '#ffffff', 44, 'center', true);
  const lines = [
    'Mouse / touch — aim. The dotted line previews the true curl.',
    'A / D or the IN-TURN / OUT-TURN buttons — set the handle spin.',
    'Hold Space or press — charge the weight meter. Release to deliver.',
    'Hold while sliding — SWEEP: the stone runs farther and straighter.',
    'Guard, draw, tap, freeze, peel and take-out are all real shots here.',
    'Closest stone to the button scores; hammer passes to the team blanked.',
    'Ice changes each end (keen / standard / heavy). Tied? Extra end.',
    'P pause · H help · M mute · R restart · 1/2/3 difficulty on title.',
  ];
  lines.forEach((t, i) => label(ctx, t, STAGE.width / 2, 216 + i * 40, '#eaf4fb', 21, 'center'));
  label(ctx, 'Press H to close', STAGE.width / 2, 590, '#ffe08a', 20, 'center', true);
}

function drawHud(ctx, game) {
  // Title bar.
  label(ctx, 'CURLING CLASH', 56, 52, '#ffffff', 30, 'left', true);
  label(ctx, `Championship Ice · You (red) vs Rival (yellow) · ${game.difficulty?.name ?? 'PRO'} · ${game.ice?.name ?? ''}`, 58, 78, '#a9cbe6', 15, 'left');
  drawScoreboard(ctx, game);
  drawStonesLeft(ctx, game);
  drawControls(ctx, game);
  if (game.phase === 'aim' || game.phase === 'charging') drawWeightMeter(ctx, game);
  if (game.message) label(ctx, game.message, 56, 100, '#ffe08a', 17, 'left', true);
  if ((game.phase === 'aim' || game.phase === 'charging')) {
    if (game.coach) {
      roundRect(ctx, 336, 584, 500, 27, 13);
      ctx.fillStyle = 'rgba(7,26,44,0.88)'; ctx.fill();
      label(ctx, game.coach, 586, 602, '#bfe3ff', 13.5, 'center');
    }
    for (const b of SPIN_BUTTONS) {
      const active = (b.id === 'in' && game.spin < -0.15) || (b.id === 'out' && game.spin > 0.15);
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fillStyle = active ? '#d7263d' : 'rgba(7,26,44,0.82)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
      label(ctx, b.label, b.x + b.w / 2, b.y + 20, '#ffffff', 13, 'center', true);
    }
  }
}

function drawScoreboard(ctx, game) {
  const x = 700, y = 18, w = 524, rowH = 27;
  roundRect(ctx, x, y, w, rowH * 3 + 8, 10);
  ctx.fillStyle = 'rgba(247,251,255,0.96)'; ctx.fill();
  ctx.strokeStyle = '#9fc2de'; ctx.lineWidth = 1.6; ctx.stroke();
  const colW = 52, firstCol = x + 168;
  label(ctx, 'END', x + 14, y + 22, COLORS.ink, 14, 'left', true);
  for (let e = 1; e <= MATCH.ends; e++) {
    label(ctx, String(e), firstCol + (e - 1) * colW, y + 22,
      e === game.end ? COLORS.hog : COLORS.ink, 15, 'center', true);
  }
  label(ctx, 'TOTAL', firstCol + MATCH.ends * colW + 16, y + 22, COLORS.ink, 14, 'center', true);
  ['red', 'yellow'].forEach((id, row) => {
    const ry = y + 34 + row * rowH;
    ctx.beginPath(); ctx.arc(x + 22, ry + 8, 9, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[id].handle; ctx.fill();
    label(ctx, TEAMS[id].name + (game.hammer === id ? ' · hammer' : ''), x + 38, ry + 14, COLORS.ink, 15, 'left', true);
    for (let e = 1; e <= MATCH.ends; e++) {
      const v = game.endScores[e - 1]?.[id];
      label(ctx, v == null ? '·' : String(v), firstCol + (e - 1) * colW, ry + 14, COLORS.ink, 16, 'center');
    }
    label(ctx, String(game.totals[id]), firstCol + MATCH.ends * colW + 16, ry + 14, COLORS.ink, 19, 'center', true);
  });
}

function drawStonesLeft(ctx, game) {
  for (const [id, y] of [['red', 636], ['yellow', 668]]) {
    label(ctx, TEAMS[id].name, 56, y + 5, '#d9ecfa', 14, 'left', true);
    for (let i = 0; i < MATCH.stonesPerEnd; i++) {
      const x = 138 + i * 34;
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2);
      const left = i < game.stonesLeft[id];
      ctx.fillStyle = left ? TEAMS[id].handle : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
      if (left) {
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#eef4f8'; ctx.fill();
      }
    }
  }
  const shot = scorePosition(game.stones).shot;
  const text = shot ? `${TEAMS[shot].name} lying shot` : 'House is open';
  label(ctx, text, 56, 702, '#ffe08a', 15, 'left', true);
}

function drawControls(ctx, game) {
  const lines = game.phase === 'sliding'
    ? ['HOLD to SWEEP — farther','and straighter']
    : ['Mouse aim · A/D handle spin','HOLD to charge · release to deliver'];
  lines.forEach((text, i) =>
    label(ctx, text, 1052, 640 + i * 24, '#cfe6f7', 14, 'right'));
}

function drawWeightMeter(ctx, game) {
  // Horizontal weight bar along the bottom boards, clear of the hack.
  const x = 446, y = 648, w = 300, h = 20;
  roundRect(ctx, x - 86, y - 30, w + 104, 72, 12);
  ctx.fillStyle = 'rgba(7,26,44,0.82)'; ctx.fill();
  label(ctx, 'WEIGHT', x - 74, y + 15, '#ffffff', 14, 'left', true);
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#3fa7d6'); grad.addColorStop(0.62, '#f4b400'); grad.addColorStop(1, '#d7263d');
  roundRect(ctx, x, y, w * game.powerFrac, h, 8);
  ctx.fillStyle = grad; ctx.fill();
  for (const [name, f] of [['GUARD', 0.34], ['DRAW', 0.42], ['TAP', 0.63], ['TAKE-OUT', 0.87]]) {
    const mx = x + w * f;
    line(ctx, mx, y - 5, mx, y + h + 5, 'rgba(255,255,255,0.8)', 2);
    label(ctx, name, mx, y - (name === 'DRAW' ? 22 : 10), '#eaf4fb', 11, 'center', true);
  }
  const spinText = game.spin < -0.15 ? 'in-turn' : game.spin > 0.15 ? 'out-turn' : 'no handle';
  label(ctx, spinText, x + w / 2, y + h + 20, '#ffe08a', 13, 'center', true);
}

function drawBanner(ctx, banner) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, banner.ttl);
  roundRect(ctx, STAGE.width / 2 - 300, 250, 600, 92, 16);
  ctx.fillStyle = 'rgba(7,26,44,0.88)'; ctx.fill();
  ctx.strokeStyle = '#f4b400'; ctx.lineWidth = 2.4; ctx.stroke();
  label(ctx, banner.title, STAGE.width / 2, 292, '#ffffff', 34, 'center', true);
  if (banner.sub) label(ctx, banner.sub, STAGE.width / 2, 322, '#cfe6f7', 17, 'center');
  ctx.restore();
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(5,18,32,0.55)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  label(ctx, 'CURLING CLASH', STAGE.width / 2, 238, '#ffffff', 76, 'center', true);
  label(ctx, 'Championship Ice', STAGE.width / 2, 284, '#ffe08a', 30, 'center', true);
  const lines = [
    'Four ends · six stones each · hammer to the team that did not score',
    'Mouse aim — A/D sets the handle — hold to charge weight, release to deliver',
    'Then hold to SWEEP: carry the stone farther and hold its line',
    'Draws, guards, freezes, peels and take-outs win ends. Ice changes every end.',
  ];
  lines.forEach((text, i) => label(ctx, text, STAGE.width / 2, 320 + i * 28, '#eaf4fb', 19, 'center'));
  label(ctx, 'CHOOSE YOUR RIVAL  (keys 1 · 2 · 3)', STAGE.width / 2, 436, '#ffe08a', 16, 'center', true);
  for (const card of DIFFICULTY_CARDS) {
    const d = DIFFICULTIES[card.id];
    const active = game.difficulty?.id === card.id;
    roundRect(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fillStyle = active ? '#d7263d' : 'rgba(247,251,255,0.14)'; ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = active ? 3 : 1.5; ctx.stroke();
    label(ctx, d.name, card.x + card.w / 2, card.y + 28, '#ffffff', 22, 'center', true);
    label(ctx, d.blurb, card.x + card.w / 2, card.y + 50, '#eaf4fb', 14, 'center');
  }
  const pulse = 0.75 + Math.sin(game.time * 4) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  label(ctx, 'CLICK OR PRESS SPACE TO PLAY', STAGE.width / 2, 566, '#ffffff', 24, 'center', true);
  ctx.restore();
  label(ctx, 'H — how to play', STAGE.width / 2, 600, '#a9cbe6', 15, 'center');
}

function drawMatchEnd(ctx, game) {
  ctx.fillStyle = 'rgba(5,18,32,0.62)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  const { red, yellow } = game.totals;
  const title = red === yellow ? 'A TIED MATCH' : red > yellow ? 'YOU WIN THE MATCH!' : 'RIVAL TAKES IT';
  label(ctx, title, STAGE.width / 2, 272, '#ffffff', 58, 'center', true);
  label(ctx, `Final score  ${red} — ${yellow}   ·   ${game.difficulty?.name ?? ''} rival`, STAGE.width / 2, 330, '#ffe08a', 30, 'center', true);
  const st = game.stats;
  if (st && st.shots) {
    const pct = Math.round((st.inHouse / st.shots) * 100);
    const grade = red > yellow && pct >= 55 ? 'S' : pct >= 50 ? 'A' : pct >= 38 ? 'B' : pct >= 25 ? 'C' : 'D';
    roundRect(ctx, STAGE.width / 2 - 300, 356, 600, 118, 14);
    ctx.fillStyle = 'rgba(247,251,255,0.96)'; ctx.fill();
    label(ctx, `YOUR REPORT CARD   grade ${grade}`, STAGE.width / 2, 388, COLORS.ink, 19, 'center', true);
    label(ctx, `stones in house ${st.inHouse}/${st.shots} (${pct}%) · counting ${st.counting} · take-outs ${st.takeouts}`,
      STAGE.width / 2, 420, COLORS.ink, 17, 'center');
    label(ctx, `best draw ${st.bestDraw === null ? '—' : st.bestDraw + ' px from button'} · sweeps called ${st.sweeps}`,
      STAGE.width / 2, 448, COLORS.ink, 17, 'center');
  }
  label(ctx, 'Press R or click to play another match', STAGE.width / 2, 516, '#eaf4fb', 20, 'center');
}

// ---- small drawing helpers -------------------------------------------------

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function label(ctx, text, x, y, color, size, align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

export { distanceToButton };
