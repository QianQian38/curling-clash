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

export const DIFFICULTIES = {
  club:  { id:'club',  name:'CLUB',  blurb:'a friendly skip',        wobble:15, powerErr:0.06,  noise:22 },
  pro:   { id:'pro',   name:'PRO',   blurb:'a tour regular',         wobble:8,  powerErr:0.035, noise:7 },
  world: { id:'world', name:'WORLD', blurb:'a world champion skip',  wobble:3.5,powerErr:0.016, noise:2 },
};

// The ice changes between ends, as it does in a real arena: keen ice runs
// long and curls more, heavy ice dies early and holds its line.
export const ICE_REPORTS = [
  { name:'KEEN ICE',     note:'fast ice — stones run long, curl bites late', friction:0.92, curl:1.16 },
  { name:'STANDARD ICE', note:'true championship ice',                        friction:1.0,  curl:1.0 },
  { name:'HEAVY ICE',    note:'slow ice — throw firmer, line holds',          friction:1.09, curl:0.84 },
  { name:'STANDARD ICE', note:'true championship ice',                        friction:1.0,  curl:1.0 },
];

// On-screen handle buttons (touch friendly), drawn by render.js.
export const SPIN_BUTTONS = [
  { id:'in',  x:56,  y:596, w:104, h:30, label:'◀ IN-TURN' },
  { id:'out', x:172, y:596, w:104, h:30, label:'OUT-TURN ▶' },
];

export const DIFFICULTY_CARDS = ['club', 'pro', 'world'].map((id, i) => ({
  id, x: STAGE.width / 2 - 330 + i * 230, y: 448, w: 200, h: 64,
}));

export const COLORS = {
  ice: '#eaf4fb', iceDeep: '#d7e9f5', line: '#7fb2d9', hog: '#d7263d',
  board: '#123a5c', boardEdge: '#0a2740', ink: '#10283f', paper: '#f7fbff',
  ringBlue: '#2f6fb2', ringRed: '#d7263d', granite: '#8d99a6',
};
