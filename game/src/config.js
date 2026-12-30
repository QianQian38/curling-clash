// Championship Ice — shared geometry and tuning constants.
//
// The sheet is drawn horizontally: the hack sits on the left, the house on
// the right. All gameplay distances are in canvas pixels at the logical
// 1280x720 resolution; render.js scales that stage to the window.

export const STAGE = { width: 1280, height: 720 };

export const RINK = {
  left: 54,            // back boards, delivery end
  right: 1226,         // back boards, house end
  top: 118,            // side boards
  bottom: 612,
  hackX: 150,          // where every stone is released from
  hogX: 402,           // hog line the stone must cross to stay in play
  teeX: 1036,          // centre of the house (the tee / button)
  centreY: 365,
  houseRadius: 118,    // outer (12-foot) ring
  stoneRadius: 17,
};

export const TEAMS = {
  red:    { id: 'red',    name: 'YOU',  label: 'Red',    handle: '#d7263d', dark: '#8f1427', light: '#ff6b7a' },
  yellow: { id: 'yellow', name: 'RIVAL', label: 'Yellow', handle: '#f4b400', dark: '#9a6d00', light: '#ffd94d' },
};

export const MATCH = {
  ends: 4,             // four ends, hammer passes to the team that did not score
  stonesPerEnd: 6,     // six stones per team per end keeps an end brisk
};

export const PHYSICS = {
  // Ice friction as a constant deceleration (px/s^2). A draw-weight stone
  // released near 330 px/s travels hack -> house and dies around the tee.
  friction: 62,
  sweptFriction: 46,   // sweeping warms the ice: the stone runs farther ...
  curl: 13,            // ... and curls less; lateral accel at full spin
  sweptCurl: 5,
  restitution: 0.92,   // granite-on-granite is lively but not a billiard ball
  stopSpeed: 4,        // below this a stone is considered at rest
  minPower: 150,       // release speed range mapped from the weight meter
  maxPower: 560,       // take-out weight
};

export const COLORS = {
  ice: '#eaf4fb', iceDeep: '#d7e9f5', line: '#7fb2d9', hog: '#d7263d',
  board: '#123a5c', boardEdge: '#0a2740', ink: '#10283f', paper: '#f7fbff',
  ringBlue: '#2f6fb2', ringRed: '#d7263d', granite: '#8d99a6',
};
