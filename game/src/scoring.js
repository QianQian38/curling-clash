// End scoring, exactly as curling counts it: only the team owning the
// stone closest to the button scores, one point per stone inside the
// house that lies closer than the opponent's best stone.

import { RINK } from './config.js';

export const distanceToButton = (s) =>
  Math.hypot(s.x - RINK.teeX, s.y - RINK.centreY);

export const inHouse = (s) =>
  !s.removed && distanceToButton(s) <= RINK.houseRadius + RINK.stoneRadius;

/**
 * Score a finished (or in-progress) position.
 * Returns { red, yellow, counting: [stoneIds], shot: teamId|null } where
 * `shot` is the team currently lying shot rock.
 */
export function scorePosition(stones) {
  const inPlay = stones.filter((s) => !s.removed && s.delivered);
  const ranked = [...inPlay].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const result = { red: 0, yellow: 0, counting: [], shot: null };
  if (!ranked.length || !inHouse(ranked[0])) return result;
  const winner = ranked[0].team;
  result.shot = winner;
  for (const stone of ranked) {
    if (stone.team !== winner || !inHouse(stone)) break;
    result[winner] += 1;
    result.counting.push(stone.id);
  }
  return result;
}

/**
 * Positional value of a board for `team`, used by the AI planner.
 * Counting stones dominate; guards in front of the house and stones
 * biting the button add the strategic texture a skip would weigh.
 */
export function evaluate(stones, team) {
  const foe = team === 'red' ? 'yellow' : 'red';
  const score = scorePosition(stones);
  let value = (score[team] - score[foe]) * 100;
  for (const s of stones) {
    if (s.removed || !s.delivered) continue;
    const d = distanceToButton(s);
    const mine = s.team === team;
    if (inHouse(s)) value += (mine ? 1 : -1) * Math.max(0, 26 - d / 6);
    // A centre guard (between hog line and house, near the centre line)
    // protects whatever lies behind it: worth real points to a skip.
    const isGuard = s.x > RINK.hogX && s.x < RINK.teeX - RINK.houseRadius
      && Math.abs(s.y - RINK.centreY) < 46;
    if (isGuard) value += mine ? 14 : -14;
    // A corner guard shields a side draw: worth less than centre, still real.
    const isCorner = s.x > RINK.hogX && s.x < RINK.teeX - RINK.houseRadius + 30
      && Math.abs(s.y - RINK.centreY) >= 46 && Math.abs(s.y - RINK.centreY) < 120;
    if (isCorner) value += mine ? 7 : -7;
    // Buried behind a friendly guard, a counting stone is nearly safe.
    if (inHouse(s)) {
      const shielded = stones.some((g) => g !== s && !g.removed && g.delivered
        && g.team === s.team && g.x < s.x - 40 && Math.abs(g.y - s.y) < 34);
      if (shielded) value += mine ? 9 : -9;
    }
    // Stones parked behind the tee are safe from take-outs.
    if (inHouse(s) && s.x > RINK.teeX) value += mine ? 5 : -5;
  }
  return value;
}
