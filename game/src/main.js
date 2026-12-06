// Harbor Strikers — an original 5-a-side turbo soccer game.
// Three modes: Quick Match (one 2-minute 5v5 game), Tournament Cup (win the
// Quarter-Final, Semi-Final and Final against 3 of 7 rival clubs) and Penalty
// Shootout (best of 5 kicks each, mouse aim, Space to shoot).
// Controls: WASD / arrows move, Shift sprint, Space shoot or tackle, X pass,
// 1/2/3 pick a mode on the menu, P pause, R restart, M menu.
// Everything is drawn on canvas and every sound is synthesised: no assets,
// no network, no libraries.

const W = 1280, H = 720;
const FIELD = { x: 70, y: 92, w: 1140, h: 540 };
const GOAL_W = 150, GOAL_DEPTH = 26;
const MATCH_SECONDS = 120;
const STEP = 1 / 120;

const TEAMS = [
  { name: 'HARBOR CYAN', short: 'YOU', shirt: '#17c3e6', trim: '#ffffff', skin: '#f2c79b' },
  { name: 'CRIMSON WOLVES', short: 'CRI', shirt: '#e63b3b', trim: '#ffd9d9', skin: '#c98d5e' },
  { name: 'ROYAL GOLD', short: 'ROY', shirt: '#f2b01e', trim: '#5b3a00', skin: '#8a5a33' },
  { name: 'FOREST ROVERS', short: 'FOR', shirt: '#2fa84f', trim: '#eaffea', skin: '#f2c79b' },
  { name: 'VIOLET STORM', short: 'VIO', shirt: '#8b5cf6', trim: '#ffffff', skin: '#6e4525' },
  { name: 'ORANGE BLAZE', short: 'ORA', shirt: '#f97316', trim: '#fff3e0', skin: '#c98d5e' },
  { name: 'NAVY SHARKS', short: 'NAV', shirt: '#2456c8', trim: '#cfe1ff', skin: '#f2c79b' },
  { name: 'PINK COMETS', short: 'PIN', shirt: '#ec4899', trim: '#ffffff', skin: '#8a5a33' },
];
// Your club is TEAMS[0]; a cup run meets three of the other seven clubs.
const CUP_ROUNDS = ['QUARTER-FINAL', 'SEMI-FINAL', 'THE FINAL'];

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedBase = Number(params.get('seed') || 7) || 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
const statusEl = document.getElementById('status');
const keys = new Set();
let mouse = { x: W / 2, y: H / 2, down: false };

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  onKey(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * W / r.width;
  mouse.y = (e.clientY - r.top) * H / r.height;
});
canvas.addEventListener('mousedown', () => { mouse.down = true; onTap(); });
canvas.addEventListener('mouseup', () => { mouse.down = false; });

// ---------- tiny synth sound ----------
let audio = null;
function beep(freq, dur, type = 'square', vol = 0.05, slide = 0) {
  if (shotName) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration only */ }
}
const sndKick = () => beep(160, 0.08, 'square', 0.07, -80);
const sndGoal = () => { beep(523, 0.16, 'square', 0.07); setTimeout(() => beep(659, 0.16, 'square', 0.07), 110); setTimeout(() => beep(784, 0.3, 'square', 0.08), 220); };
const sndWhistle = () => beep(2200, 0.22, 'square', 0.04);

// ---------- match state ----------
const HOME = [
  { x: 0.06, y: 0.50, role: 'GK' },
  { x: 0.24, y: 0.28, role: 'DEF' },
  { x: 0.24, y: 0.72, role: 'DEF' },
  { x: 0.42, y: 0.50, role: 'MID' },
  { x: 0.58, y: 0.50, role: 'FWD' },
];
let rng = mulberry(seedBase);
let screen = 'menu'; // menu | match | pens | over
let mode = 'quick'; // quick | cup | pens
let paused = false;
let cupRound = 0;
let cupOpponents = [1, 4, 2];
let oppIdx = 1;
let players = [];
let ball = null;
let score = [0, 0];
let clock = MATCH_SECONDS;
let banner = '';
let bannerT = 0;
let kickoffT = 0;
let lastScorer = -1;
let resultTitle = '';
let resultLine = '';
let crowdSeed = [];

function makePlayer(team, slot) {
  const home = HOME[slot];
  const fx = team === 0 ? home.x : 1 - home.x;
  return {
    team, slot, role: home.role,
    x: FIELD.x + fx * FIELD.w, y: FIELD.y + home.y * FIELD.h,
    homeX: FIELD.x + fx * FIELD.w, homeY: FIELD.y + home.y * FIELD.h,
    vx: 0, vy: 0, speed: home.role === 'GK' ? 265 : home.role === 'FWD' ? 305 : 285,
    num: slot + 1, stealCd: 0, kickCd: 0,
  };
}
function resetPositions(kickTeam) {
  players = [];
  for (let t = 0; t < 2; t++) for (let s = 0; s < 5; s++) players.push(makePlayer(t, s));
  ball = { x: W / 2, y: FIELD.y + FIELD.h / 2, vx: 0, vy: 0, owner: null, free: true, spin: 0 };
  // The kick-off team's forward starts on the ball.
  const fwd = players.find((p) => p.team === kickTeam && p.role === 'FWD');
  fwd.x = ball.x + (kickTeam === 0 ? -22 : 22); fwd.y = ball.y;
  ball.owner = fwd; ball.free = false;
  kickoffT = 0.9;
}
function startMatch(newMode, keepCup = false) {
  mode = newMode;
  if (newMode === 'cup' && !keepCup) {
    cupRound = 0;
    const pool = [1, 2, 3, 4, 5, 6, 7].sort(() => rng() - 0.5);
    cupOpponents = pool.slice(0, 3);
  }
  oppIdx = newMode === 'cup' ? cupOpponents[cupRound] : 1 + Math.floor(rng() * 7);
  score = [0, 0]; clock = MATCH_SECONDS; banner = ''; paused = false;
  resetPositions(0);
  screen = 'match';
  sndWhistle();
}
function activePlayer() {
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.team !== 0) continue;
    const d = dist(p, ball);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function goalX(team) { return team === 0 ? FIELD.x + FIELD.w : FIELD.x; } // goal `team` attacks
function ownGoalX(team) { return team === 0 ? FIELD.x : FIELD.x + FIELD.w; }

function shoot(p, power = 1) {
  if (!ball.owner || ball.owner !== p || p.kickCd > 0) return;
  const gx = goalX(p.team), gy = FIELD.y + FIELD.h / 2 + (rng() - 0.5) * GOAL_W * 0.7;
  const dx = gx - ball.x, dy = gy - ball.y, d = Math.hypot(dx, dy) || 1;
  const sp = 640 * power + clamp(d, 0, 300) * 0.4;
  ball.vx = dx / d * sp; ball.vy = dy / d * sp;
  ball.owner = null; ball.free = true; ball.spin = 9;
  p.kickCd = 0.5; sndKick();
}
function passBall(p) {
  if (!ball.owner || ball.owner !== p || p.kickCd > 0) return;
  let best = null, bs = -1e9;
  for (const q of players) {
    if (q.team !== p.team || q === p) continue;
    const forward = p.team === 0 ? q.x - p.x : p.x - q.x;
    const s = forward - Math.abs(q.y - p.y) * 0.4 + rng() * 20;
    if (s > bs) { bs = s; best = q; }
  }
  if (!best) return;
  const lead = 0.35;
  const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
  const dx = tx - ball.x, dy = ty - ball.y, d = Math.hypot(dx, dy) || 1;
  const sp = clamp(d * 2.4, 260, 620);
  ball.vx = dx / d * sp; ball.vy = dy / d * sp;
  ball.owner = null; ball.free = true;
  p.kickCd = 0.35; sndKick();
}
function dribbleStep(p, dt) {
  const dir = p.team === 0 ? 1 : -1;
  ball.x = p.x + dir * 17; ball.y = p.y + 4;
  ball.vx = p.vx; ball.vy = p.vy;
}
function movePlayer(p, tx, ty, dt, runSpeed) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const sp = runSpeed || p.speed;
  p.vx = dx / d * sp; p.vy = dy / d * sp;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.x = clamp(p.x, FIELD.x - 14, FIELD.x + FIELD.w + 14);
  p.y = clamp(p.y, FIELD.y - 8, FIELD.y + FIELD.h + 8);
  if (p.role === 'GK') {
    p.x = clamp(p.x, p.team === 0 ? FIELD.x - 10 : FIELD.x + FIELD.w - 34, p.team === 0 ? FIELD.x + 44 : FIELD.x + FIELD.w + 10);
    p.y = clamp(p.y, FIELD.y + FIELD.h / 2 - 105, FIELD.y + FIELD.h / 2 + 105);
  }
}

// ---------- AI + match simulation ----------
function aiStep(p, dt) {
  const has = ball.owner && ball.owner.team === p.team;
  const mine = ball.owner === p;
  if (p.role === 'GK') {
    const ty = clamp(ball.y, FIELD.y + FIELD.h / 2 - 92, FIELD.y + FIELD.h / 2 + 92);
    movePlayer(p, p.homeX, ty, dt, p.speed);
    if (mine) { // keeper hoofs it upfield after a beat
      p.kickCd -= dt;
      if (p.kickCd <= 0.1) { ball.owner = p; shoot(p, 1.15); }
    }
    return;
  }
  if (mine) {
    const gx = goalX(p.team);
    const dGoal = Math.abs(gx - p.x);
    if (dGoal < 215 && Math.abs(p.y - (FIELD.y + FIELD.h / 2)) < 190) { shoot(p, 1); return; }
    movePlayer(p, gx, FIELD.y + FIELD.h / 2 + Math.sin(p.slot * 2.1) * 60, dt, p.speed * 0.98);
    if (rng() < dt * 0.25) passBall(p);
    return;
  }
  if (has) { // support run toward the far post
    movePlayer(p, p.homeX + (p.team === 0 ? 130 : -130), p.homeY, dt, p.speed * 0.8);
    return;
  }
  // Chase with the nearest outfielder; the rest hold a shifted shape.
  let nearest = null, nd = 1e9;
  for (const q of players) if (q.team === p.team && q.role !== 'GK') { const d = dist(q, ball); if (d < nd) { nd = d; nearest = q; } }
  if (p === nearest) movePlayer(p, ball.x, ball.y, dt, p.speed * 1.02);
  else movePlayer(p, p.homeX + (ball.x - W / 2) * 0.18, p.homeY + (ball.y - (FIELD.y + FIELD.h / 2)) * 0.22, dt, p.speed * 0.82);
}
function humanStep(dt) {
  const me = activePlayer();
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 1.3 : 1;
  for (const p of players) {
    if (p.team !== 0) continue;
    if (p === me) {
      if (dx || dy) {
        const d = Math.hypot(dx, dy);
        p.vx = dx / d * p.speed * sprint; p.vy = dy / d * p.speed * sprint;
        p.x = clamp(p.x + p.vx * dt, FIELD.x - 14, FIELD.x + FIELD.w + 14);
        p.y = clamp(p.y + p.vy * dt, FIELD.y - 8, FIELD.y + FIELD.h + 8);
      } else { p.vx *= 0.8; p.vy *= 0.8; }
    } else if (p.role === 'GK') {
      movePlayer(p, p.homeX, clamp(ball.y, FIELD.y + FIELD.h / 2 - 92, FIELD.y + FIELD.h / 2 + 92), dt, p.speed);
      if (ball.owner === p) { p.kickCd -= dt; if (p.kickCd <= 0.1) shoot(p, 1.15); }
    } else if (ball.owner && ball.owner.team === 0 && ball.owner !== p) {
      movePlayer(p, p.homeX + 120, p.homeY, dt, p.speed * 0.8);
    } else {
      movePlayer(p, p.homeX + (ball.x - W / 2) * 0.16, p.homeY + (ball.y - (FIELD.y + FIELD.h / 2)) * 0.2, dt, p.speed * 0.82);
    }
  }
  return me;
}
function physics(dt) {
  for (const p of players) { p.stealCd = Math.max(0, p.stealCd - dt); p.kickCd = Math.max(0, p.kickCd - dt); }
  if (ball.owner) {
    const o = ball.owner;
    dribbleStep(o, dt);
    // Tackles: an opponent stepping in cleanly can win it, on a cooldown.
    for (const p of players) {
      if (p.team === o.team || p.stealCd > 0 || kickoffT > 0) continue;
      if (dist(p, ball) < 21) {
        ball.owner = p; p.stealCd = 0.9; o.stealCd = 0.9; beep(240, 0.05, 'square', 0.04);
        break;
      }
    }
    return;
  }
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  ball.vx *= Math.pow(0.42, dt); ball.vy *= Math.pow(0.42, dt);
  ball.spin *= Math.pow(0.4, dt);
  const midY = FIELD.y + FIELD.h / 2, inMouth = Math.abs(ball.y - midY) < GOAL_W / 2;
  if (ball.x < FIELD.x - GOAL_DEPTH && inMouth) return onGoal(1);
  if (ball.x > FIELD.x + FIELD.w + GOAL_DEPTH && inMouth) return onGoal(0);
  if (ball.x < FIELD.x + 8) { ball.x = FIELD.x + 8; ball.vx = Math.abs(ball.vx) * 0.72; }
  if (ball.x > FIELD.x + FIELD.w - 8) { ball.x = FIELD.x + FIELD.w - 8; ball.vx = -Math.abs(ball.vx) * 0.72; }
  if (ball.y < FIELD.y + 8) { ball.y = FIELD.y + 8; ball.vy = Math.abs(ball.vy) * 0.72; }
  if (ball.y > FIELD.y + FIELD.h - 8) { ball.y = FIELD.y + FIELD.h - 8; ball.vy = -Math.abs(ball.vy) * 0.72; }
  // Pickups: a slow free ball is collected; a fast one is parried by keepers.
  let best = null, bd = 24;
  for (const p of players) { const d = dist(p, ball); if (d < bd) { bd = d; best = p; } }
  if (best) {
    const sp = Math.hypot(ball.vx, ball.vy);
    if (best.role === 'GK' && sp > 330) {
      ball.vx = (best.team === 0 ? 1 : -1) * 300; ball.vy = (rng() - 0.5) * 420; beep(180, 0.07, 'square', 0.06);
    } else if (sp < 380) {
      ball.owner = best; best.stealCd = Math.max(best.stealCd, 0.35);
    }
  }
}
function onGoal(team) {
  score[team]++; lastScorer = team;
  banner = team === 0 ? 'GOAL! HARBOR CYAN SCORE!' : `GOAL — ${TEAMS[oppIdx].name}!`;
  bannerT = 2.4; sndGoal();
  if (clock > 0) resetPositions(1 - team);
}
function endMatch() {
  screen = 'over'; sndWhistle();
  const won = score[0] > score[1], drew = score[0] === score[1];
  if (mode === 'cup') {
    if (won && cupRound >= 2) { resultTitle = 'CUP CHAMPIONS!'; resultLine = `You beat ${TEAMS[oppIdx].name} ${score[0]}–${score[1]} in the final. The Harbor Strikers lift the Turbo Cup!`; }
    else if (won) { resultTitle = `${CUP_ROUNDS[cupRound]} — WON!`; resultLine = `${score[0]}–${score[1]} vs ${TEAMS[oppIdx].name}. Press ENTER for the ${CUP_ROUNDS[cupRound + 1]}.`; }
    else { resultTitle = 'KNOCKED OUT'; resultLine = `${TEAMS[oppIdx].name} win ${score[1]}–${score[0]} in the ${CUP_ROUNDS[cupRound]}. Press ENTER to retry the cup.`; }
  } else {
    resultTitle = won ? 'FULL TIME — YOU WIN!' : drew ? 'FULL TIME — A DRAW' : 'FULL TIME — YOU LOSE';
    resultLine = `Harbor Cyan ${score[0]} – ${score[1]} ${TEAMS[oppIdx].name}. Press ENTER for a rematch, M for the menu.`;
  }
}
function stepMatch(dt) {
  if (paused) return;
  if (kickoffT > 0) { kickoffT -= dt; return; }
  clock -= dt;
  if (clock <= 0) { clock = 0; endMatch(); return; }
  bannerT = Math.max(0, bannerT - dt);
  humanStep(dt);
  for (const p of players) if (p.team === 1) aiStep(p, dt);
  physics(dt);
}

// ---------- penalty shootout ----------
let pens = null;
function startPens() {
  mode = 'pens'; screen = 'pens'; paused = false;
  oppIdx = 1 + Math.floor(rng() * 7);
  pens = { round: 1, kicks: [0, 0], taken: [0, 0], turn: 0, phase: 'aim', t: 0, ballX: 0, ballY: 0, dive: 0, msg: 'Your kick — aim with the mouse, SPACE or click to shoot!' };
}
function penShoot() {
  if (!pens || pens.phase !== 'aim') return;
  const targetY = pens.turn === 0 ? mouse.y : FIELD.y + FIELD.h / 2 + (rng() - 0.5) * 210;
  const targetX = pens.turn === 0 ? clamp(mouse.x, FIELD.x + FIELD.w - 30, FIELD.x + FIELD.w + 10) : FIELD.x - 10;
  pens.dive = (rng() - 0.5) * 190;
  const keeperY = FIELD.y + FIELD.h / 2 + pens.dive;
  const saved = Math.abs(targetY - keeperY) < 52 || targetY < FIELD.y + FIELD.h / 2 - GOAL_W / 2 || targetY > FIELD.y + FIELD.h / 2 + GOAL_W / 2;
  pens.ballX = targetX; pens.ballY = clamp(targetY, FIELD.y + 30, FIELD.y + FIELD.h - 30);
  pens.phase = 'fly'; pens.t = 0; pens.saved = saved;
  sndKick();
}
function stepPens(dt) {
  if (!pens) return;
  if (pens.phase === 'cpuwait') {
    pens.t -= dt;
    if (pens.t <= 0) penShoot();
    return;
  }
  if (pens.phase !== 'fly') return;
  pens.t += dt;
  if (pens.t < 0.45) return;
  const team = pens.turn;
  pens.taken[team]++;
  if (!pens.saved) { pens.kicks[team]++; sndGoal(); }
  pens.msg = pens.saved
    ? (team === 0 ? 'SAVED! The keeper read it.' : 'SAVED! Your keeper guessed right!')
    : (team === 0 ? 'GOAL! Buried it!' : 'Goal for them. Ouch.');
  if (pens.taken[0] >= 5 && pens.taken[1] >= 5) {
    screen = 'over';
    const won = pens.kicks[0] > pens.kicks[1], drew = pens.kicks[0] === pens.kicks[1];
    resultTitle = won ? 'SHOOTOUT WON!' : drew ? 'SHOOTOUT TIED' : 'SHOOTOUT LOST';
    resultLine = `Penalties: Harbor Cyan ${pens.kicks[0]} – ${pens.kicks[1]} ${TEAMS[oppIdx].name}. Press ENTER to play again, M for the menu.`;
    sndWhistle();
    return;
  }
  pens.turn = 1 - pens.turn;
  pens.phase = pens.turn === 1 ? 'cpuwait' : 'aim';
  pens.t = 0.9;
  if (pens.turn === 0) pens.round++;
  if (pens.phase === 'aim') pens.msg = `Your kick ${pens.round} of 5 — aim with the mouse, SPACE or click!`;
  else pens.msg = `${TEAMS[oppIdx].short} step up… watch the run-up!`;
}

// ---------- input ----------
function onKey(code) {
  if (screen === 'menu') {
    if (code === 'Digit1') startMatch('quick');
    if (code === 'Digit2') startMatch('cup');
    if (code === 'Digit3') startPens();
    return;
  }
  if (code === 'KeyM') { screen = 'menu'; return; }
  if (screen === 'over') {
    if (code === 'Enter') {
      if (mode === 'pens') startPens();
      else if (mode === 'cup' && score[0] > score[1] && cupRound < 2) { cupRound++; startMatch('cup', true); }
      else startMatch(mode);
    }
    return;
  }
  if (code === 'KeyP') paused = !paused;
  if (code === 'KeyR') { if (screen === 'pens') startPens(); else startMatch(mode, mode === 'cup'); }
  if (screen === 'pens' && code === 'Space') penShoot();
  if (screen === 'match' && !paused) {
    const me = activePlayer();
    if (!me) return;
    if (code === 'Space') {
      if (ball.owner === me) shoot(me, 1);
      else if (ball.owner && ball.owner.team === 0) passBall(ball.owner);
    }
    if (code === 'KeyX' && ball.owner && ball.owner.team === 0) passBall(ball.owner);
  }
}
function onTap() {
  if (screen === 'menu') {
    if (mouse.y > 400 && mouse.y < 452) startMatch('quick');
    else if (mouse.y >= 462 && mouse.y < 514) startMatch('cup');
    else if (mouse.y >= 524 && mouse.y < 576) startPens();
    return;
  }
  if (screen === 'pens') penShoot();
}

// ---------- drawing ----------
function text(str, x, y, size, color, align = 'center', bold = true) {
  ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function drawPitch() {
  ctx.fillStyle = '#123d21'; ctx.fillRect(0, 0, W, H);
  // crowd: two banks of coloured dots above and below the pitch
  for (let i = 0; i < crowdSeed.length; i++) {
    const c = crowdSeed[i];
    ctx.fillStyle = c.col;
    ctx.fillRect(c.x, c.y, 5, 5);
  }
  // striped grass
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#2e9e4f' : '#35b259';
    ctx.fillRect(FIELD.x + i * FIELD.w / 10, FIELD.y, FIELD.w / 10, FIELD.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.beginPath(); ctx.moveTo(W / 2, FIELD.y); ctx.lineTo(W / 2, FIELD.y + FIELD.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, FIELD.y + FIELD.h / 2, 74, 0, Math.PI * 2); ctx.stroke();
  for (const side of [0, 1]) {
    const gx = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), FIELD.y + FIELD.h / 2 - 130, 150, 260);
    ctx.strokeRect(Math.min(gx, gx + dir * 58), FIELD.y + FIELD.h / 2 - 62, 58, 124);
    // the goal itself: white frame + net
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(side === 0 ? gx - GOAL_DEPTH : gx, FIELD.y + FIELD.h / 2 - GOAL_W / 2, GOAL_DEPTH, 5);
    ctx.fillRect(side === 0 ? gx - GOAL_DEPTH : gx, FIELD.y + FIELD.h / 2 + GOAL_W / 2 - 5, GOAL_DEPTH, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(side === 0 ? gx - GOAL_DEPTH : gx, FIELD.y + FIELD.h / 2 - GOAL_W / 2, GOAL_DEPTH, GOAL_W);
  }
}
function drawPlayer(p) {
  const t = TEAMS[p.team === 0 ? 0 : oppIdx];
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 15, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (screen === 'match' && p.team === 0 && p === activePlayer()) {
    ctx.strokeStyle = '#ffe74c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe74c';
    ctx.beginPath(); ctx.moveTo(p.x - 7, p.y - 32); ctx.lineTo(p.x + 7, p.y - 32); ctx.lineTo(p.x, p.y - 23); ctx.fill();
  }
  ctx.fillStyle = t.shirt;
  ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = t.trim; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = t.skin;
  ctx.beginPath(); ctx.arc(p.x, p.y - 4, 6.5, 0, Math.PI * 2); ctx.fill();
  text(String(p.num), p.x, p.y + 7, 11, '#ffffff');
  if (p.role === 'GK') text('GK', p.x, p.y - 24, 10, '#ffe74c');
}
function drawBall() {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 8, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(ball.x, ball.y, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 6, ball.y - 4, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 6, ball.y + 4, 2, 0, Math.PI * 2); ctx.fill();
}
function drawHUD() {
  ctx.fillStyle = 'rgba(6,30,14,0.88)'; ctx.fillRect(0, 0, W, 64);
  const opp = TEAMS[oppIdx];
  const label = mode === 'cup' ? `TURBO CUP · ${CUP_ROUNDS[cupRound]}` : mode === 'pens' ? 'PENALTY SHOOTOUT' : 'QUICK MATCH';
  text(label, 18, 20, 17, '#ffe74c', 'left');
  text(`${TEAMS[0].name}  ${score[0]}  –  ${score[1]}  ${opp.name}`, W / 2, 24, 25, '#ffffff');
  const m = Math.floor(clock / 60), s = Math.floor(clock % 60);
  text(`${m}:${String(s).padStart(2, '0')}`, W - 20, 24, 27, clock < 15 ? '#ff6b6b' : '#ffffff', 'right');
  text('WASD/arrows move · SHIFT sprint · SPACE shoot/tackle · X pass · P pause · R restart · M menu', W / 2, 50, 14, '#b7f0c5');
  if (bannerT > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(W / 2 - 330, 120, 660, 62);
    text(banner, W / 2, 152, 32, '#ffe74c');
  }
  if (kickoffT > 0) text('KICK OFF!', W / 2, 152, 30, '#ffffff');
  if (paused) text('PAUSED — press P to play', W / 2, H / 2, 36, '#ffe74c');
}
function drawMenu() {
  drawPitch();
  resetMenuScene();
  for (const p of players) drawPlayer(p);
  drawBall();
  ctx.fillStyle = 'rgba(4,24,10,0.78)'; ctx.fillRect(240, 96, 800, 528);
  ctx.strokeStyle = '#ffe74c'; ctx.lineWidth = 3; ctx.strokeRect(240, 96, 800, 528);
  text('HARBOR STRIKERS', W / 2, 148, 52, '#17c3e6');
  text('5v5 TURBO SOCCER', W / 2, 192, 26, '#ffffff');
  text('8 clubs · 3 modes · 5 players a side · a 2-minute clock, first to bragging rights', W / 2, 232, 17, '#b7f0c5');
  text('You are HARBOR CYAN (yellow ring). Dribble, pass, tackle and shoot past 7 rival clubs.', W / 2, 262, 16, '#e8f5e9');
  const btn = (y, title, sub, key) => {
    ctx.fillStyle = '#14532d'; ctx.fillRect(340, y, 600, 52);
    ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.strokeRect(340, y, 600, 52);
    text(title, W / 2, y + 19, 21, '#ffffff');
    text(sub, W / 2, y + 40, 13, '#b7f0c5');
    text(key, 366, y + 26, 20, '#ffe74c', 'left');
  };
  btn(400 - 0, '1 · QUICK MATCH', 'One 2-minute 5v5 match vs a random rival club', '1');
  btn(462, '2 · TOURNAMENT CUP', 'Win the Quarter-Final, Semi-Final and Final to lift the cup', '2');
  btn(524, '3 · PENALTY SHOOTOUT', 'Best of 5 kicks each — aim with the mouse, SPACE to shoot', '3');
  text('WASD/arrows move · SHIFT sprint · SPACE shoot · X pass', W / 2, 600, 15, '#e8f5e9');
}
let menuSceneDone = false;
function resetMenuScene() {
  if (menuSceneDone) return;
  menuSceneDone = true;
  resetPositions(0);
  ball.x = W / 2 - 60; ball.y = FIELD.y + FIELD.h / 2 + 30; ball.owner = null; ball.free = true;
}

function drawPens() {
  drawPitch();
  const opp = TEAMS[oppIdx];
  ctx.fillStyle = 'rgba(6,30,14,0.88)'; ctx.fillRect(0, 0, W, 64);
  text('PENALTY SHOOTOUT · BEST OF 5', 18, 20, 17, '#ffe74c', 'left');
  text(`HARBOR CYAN  ${pens.kicks[0]}  –  ${pens.kicks[1]}  ${opp.name}`, W / 2, 24, 25, '#ffffff');
  text(`KICKS TAKEN  ${pens.taken[0]} – ${pens.taken[1]}`, W - 20, 24, 16, '#ffffff', 'right');
  text(pens.msg, W / 2, 50, 15, '#b7f0c5');
  // A big close-up goal on the right, spot on the left-centre.
  const gx = FIELD.x + FIELD.w, midY = FIELD.y + FIELD.h / 2;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
  ctx.strokeRect(gx - 8, midY - GOAL_W / 2 - 34, 16, GOAL_W + 68);
  const shootingLeft = pens.turn === 1 && pens.phase !== 'aim';
  const spotX = shootingLeft ? FIELD.x + 150 : gx - 190;
  const spotGoalX = shootingLeft ? FIELD.x : gx;
  const keeperTeam = pens.turn === 0 ? 1 : 0;
  const kCol = TEAMS[keeperTeam === 0 ? 0 : oppIdx];
  // keeper
  const ky = pens.phase === 'fly' ? midY + pens.dive : midY + Math.sin(performance.now() / 300) * 8;
  ctx.fillStyle = kCol.shirt;
  ctx.beginPath(); ctx.arc(spotGoalX + (shootingLeft ? 18 : -18), ky, 22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kCol.trim; ctx.lineWidth = 3; ctx.stroke();
  text('GK', spotGoalX + (shootingLeft ? 18 : -18), ky + 1, 13, '#fff');
  // taker
  const tCol = TEAMS[pens.turn === 0 ? 0 : oppIdx];
  ctx.fillStyle = tCol.shirt;
  ctx.beginPath(); ctx.arc(spotX + (shootingLeft ? -34 : 34), midY + 46, 17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = tCol.trim; ctx.stroke();
  // ball: on the spot while aiming, at its target while flying
  const bx = pens.phase === 'fly' ? pens.ballX : spotX;
  const by = pens.phase === 'fly' ? pens.ballY : midY + 46;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#111'; ctx.stroke();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
  if (pens.phase === 'aim' && pens.turn === 0) {
    ctx.strokeStyle = '#ffe74c'; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(spotX, midY + 46); ctx.lineTo(clamp(mouse.x, gx - 40, gx + 6), mouse.y); ctx.stroke();
    ctx.setLineDash([]);
    text('AIM', clamp(mouse.x, gx - 40, gx + 6), mouse.y - 18, 14, '#ffe74c');
  }
  if (pens.phase === 'fly') text(pens.saved ? 'SAVED!' : 'GOAL!', W / 2, 140, 40, pens.saved ? '#ff6b6b' : '#ffe74c');
}
function drawOver() {
  if (mode === 'pens') { drawPitch(); }
  else { drawPitch(); for (const p of players) drawPlayer(p); drawBall(); }
  ctx.fillStyle = 'rgba(4,24,10,0.82)'; ctx.fillRect(240, 190, 800, 330);
  ctx.strokeStyle = '#ffe74c'; ctx.lineWidth = 3; ctx.strokeRect(240, 190, 800, 330);
  text(resultTitle, W / 2, 268, 44, '#ffe74c');
  if (mode === 'pens') text(`Penalties  ${pens ? pens.kicks[0] : 0} – ${pens ? pens.kicks[1] : 0}`, W / 2, 330, 30, '#ffffff');
  else text(`${TEAMS[0].name}  ${score[0]} – ${score[1]}  ${TEAMS[oppIdx].name}`, W / 2, 330, 30, '#ffffff');
  // wrap the result line crudely at 52 chars
  const words = resultLine.split(' '); const lines = [''];
  for (const w of words) { if ((lines[lines.length - 1] + ' ' + w).length > 52) lines.push(w); else lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + w; }
  lines.forEach((ln, i) => text(ln, W / 2, 382 + i * 26, 17, '#e8f5e9'));
  text('ENTER play again · M menu', W / 2, 478, 18, '#b7f0c5');
}
function draw() {
  if (screen === 'menu') drawMenu();
  else if (screen === 'pens') drawPens();
  else if (screen === 'over') { drawOver(); if (mode !== 'pens') drawHUD(); }
  else { drawPitch(); for (const p of players) drawPlayer(p); drawBall(); drawHUD(); }
  const label = screen === 'match' ? `Harbor Strikers match, ${score[0]} to ${score[1]}, ${Math.ceil(clock)} seconds left` : `Harbor Strikers, ${screen} screen`;
  if (statusEl.textContent !== label) statusEl.textContent = label;
}

// ---------- screenshot scenes (?shot=...) ----------
// Every scene is the real game staged deterministically: same seed, same frame.
function stageShot(name) {
  rng = mulberry(seedBase);
  crowdSeed = makeCrowd();
  if (name === 'pens') {
    startPens();
    pens.phase = 'fly'; pens.t = 0.2; pens.saved = false; pens.ballX = FIELD.x + FIELD.w - 4; pens.ballY = FIELD.y + FIELD.h / 2 - 52; pens.dive = 66;
    pens.kicks = [2, 1]; pens.taken = [3, 2]; pens.turn = 0;
    pens.msg = 'Kick 4 of 5 — Harbor Cyan lead the shootout 2–1!';
    return;
  }
  if (name === 'over') {
    startMatch('cup');
    kickoffT = 0;
    cupRound = 2; score = [3, 2]; clock = 0;
    for (let i = 0; i < 900; i++) { humanStep(STEP); for (const p of players) if (p.team === 1) aiStep(p, STEP); physics(STEP); }
    endMatch();
    resultTitle = 'CUP CHAMPIONS!';
    resultLine = 'You beat ROYAL GOLD 3–2 in the final. The Harbor Strikers lift the Turbo Cup!';
    score = [3, 2]; oppIdx = 2;
    return;
  }
  // 'action' (cover) and 'match': a live attack, staged then simulated briefly.
  startMatch(name === 'cup' ? 'cup' : 'quick');
  if (name === 'cup') { cupRound = 1; oppIdx = cupOpponents[1]; score = [1, 1]; clock = 47; }
  else { score = [1, 0]; clock = 73; }
  // Put your forward through on goal with the ball, chasers behind him.
  const fwd = players.find((p) => p.team === 0 && p.role === 'FWD');
  fwd.x = FIELD.x + FIELD.w - 235; fwd.y = FIELD.y + FIELD.h / 2 - 36;
  ball.owner = fwd; ball.free = false;
  const chaser = players.find((p) => p.team === 1 && p.role === 'DEF');
  chaser.x = fwd.x - 88; chaser.y = fwd.y + 42;
  const mid = players.find((p) => p.team === 0 && p.role === 'MID');
  mid.x = fwd.x - 170; mid.y = fwd.y - 70;
  kickoffT = 0;
  if (name === 'cup') {
    // Semi-final scene, staged frozen: the forward dribbles at the box with the
    // ball at his feet, a defender closing in behind him, support arriving.
    ball.x = fwd.x + 17; ball.y = fwd.y + 4;
  } else {
    // Cover scene: the shot is struck at the last moment, so the ball is caught
    // mid-flight between the forward's boot and the goal, the keeper diving.
    ball.x = fwd.x + 17; ball.y = fwd.y + 4;
    shoot(fwd, 1.1);
    for (let i = 0; i < 17; i++) {
      for (const p of players) if (p.team === 1) aiStep(p, STEP);
      physics(STEP);
    }
  }
  score = name === 'cup' ? [1, 1] : [1, 0];
  clock = name === 'cup' ? 47 : 73;
  banner = name === 'cup' ? '' : 'SHOT ON GOAL!';
  bannerT = name === 'cup' ? 0 : 2;
}
function makeCrowd() {
  const r = mulberry(99); const out = []; const cols = ['#f87171', '#fbbf24', '#60a5fa', '#f9fafb', '#34d399', '#f472b6'];
  for (let i = 0; i < 620; i++) {
    const top = r() < 0.5;
    out.push({ x: 12 + r() * (W - 24), y: top ? 66 + r() * 18 : FIELD.y + FIELD.h + 8 + r() * 18, col: cols[Math.floor(r() * cols.length)] });
  }
  return out;
}

// ---------- main loop ----------
crowdSeed = makeCrowd();
if (shotName) {
  stageShot(shotName);
  draw();
} else {
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) {
      if (screen === 'match') stepMatch(STEP);
      else if (screen === 'pens') stepPens(STEP);
      acc -= STEP;
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
