// Mouse and keyboard input, translated into game intentions:
// aim point, handle spin (A/D), charge-and-release delivery, and
// hold-to-sweep while a stone is sliding. R restarts, M mutes.

import { STAGE } from './config.js';

export function createInput(canvas) {
  const input = {
    aim: { x: 1036, y: 365 },
    spin: 0.8,
    held: false,          // mouse button or Space currently down
    pressed: false,       // edge trigger, consumed by the game each frame
    released: false,
    restart: false,
    muted: false,
    pause: false,         // P edge trigger
    help: false,          // H edge trigger
    difficulty: null,     // 'club' | 'pro' | 'world' from keys 1/2/3
  };
  const toStage = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / STAGE.width, rect.height / STAGE.height);
    const ox = (rect.width - STAGE.width * scale) / 2;
    const oy = (rect.height - STAGE.height * scale) / 2;
    input.aim.x = (event.clientX - rect.left - ox) / scale;
    input.aim.y = (event.clientY - rect.top - oy) / scale;
  };
  canvas.addEventListener('pointermove', toStage);
  canvas.addEventListener('pointerdown', (e) => {
    toStage(e); input.held = true; input.pressed = true;
  });
  window.addEventListener('pointerup', () => {
    if (input.held) input.released = true;
    input.held = false;
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space') { input.held = true; input.pressed = true; e.preventDefault(); }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.spin = Math.max(-1, input.spin - 0.4);
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.spin = Math.min(1, input.spin + 0.4);
    if (e.code === 'KeyQ') input.spin = -0.8;
    if (e.code === 'KeyE') input.spin = 0.8;
    if (e.code === 'KeyR') input.restart = true;
    if (e.code === 'KeyM') input.muted = !input.muted;
    if (e.code === 'KeyP' || e.code === 'Escape') input.pause = true;
    if (e.code === 'KeyH') input.help = true;
    if (e.code === 'Digit1') input.difficulty = 'club';
    if (e.code === 'Digit2') input.difficulty = 'pro';
    if (e.code === 'Digit3') input.difficulty = 'world';
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { input.held = false; input.released = true; }
  });
  return input;
}
