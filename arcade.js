// Warm-up rounds: a pocket version of every game at the stall.
// Practice bests stay on this phone. They never touch the real scoreboard.

const INK = "#0a0806", CREAM = "#f3d9a0", GOLD = "#f7c84d", TEAL = "#2ab8a8", RED = "#d8392b", ORANGE = "#ee7a24", NAVY = "#141d26";
const W = 360, H = 400;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const bests = {
  key: (id) => `overdrive.best.${id}`,
  get: (id) => { const v = localStorage.getItem(bests.key(id)); return v === null ? null : Number(v); },
  // Returns true when this is a new personal best.
  put(id, v, lower = false) {
    const old = bests.get(id);
    if (old !== null && (lower ? v >= old : v <= old)) return false;
    localStorage.setItem(bests.key(id), v);
    return true;
  }
};

// ---------- Drawing ----------

function ink(g, fill, width = 4) {
  g.lineWidth = width; g.lineJoin = g.lineCap = "round"; g.strokeStyle = INK;
  g.stroke();
  if (fill) { g.fillStyle = fill; g.fill(); }
}
function box(g, x, y, w, h, fill, r = 4, width = 4) { g.beginPath(); g.roundRect(x, y, w, h, r); ink(g, fill, width); }
function disc(g, x, y, r, fill, width = 4) { g.beginPath(); g.arc(x, y, r, 0, 7); ink(g, fill, width); }
function line(g, pts, color, width) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineJoin = g.lineCap = "round"; g.strokeStyle = color; g.lineWidth = width; g.stroke();
}
function label(g, text, x, y, size, color, align = "center") {
  g.font = `800 ${size}px "Barlow Condensed", sans-serif`; g.textAlign = align; g.textBaseline = "middle";
  g.lineWidth = size / 5; g.lineJoin = "round"; g.strokeStyle = INK; g.strokeText(text, x, y);
  g.fillStyle = color; g.fillText(text, x, y);
}
function rays(g, x, y, t, color) {
  g.save(); g.translate(x, y); g.globalAlpha = clamp(1 - t, 0, 1);
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); line(g, [[14 + t * 16, 0], [24 + t * 26, 0]], color, 4); }
  g.restore();
}
function basketball(g, x, y, r) {
  disc(g, x, y, r, ORANGE);
  g.save(); g.beginPath(); g.arc(x, y, r - 1, 0, 7); g.clip();
  line(g, [[x - r, y], [x + r, y]], INK, 2.5); line(g, [[x, y - r], [x, y + r]], INK, 2.5);
  g.lineWidth = 2.5; g.beginPath(); g.arc(x - r * 1.35, y, r, 0, 7); g.stroke(); g.beginPath(); g.arc(x + r * 1.35, y, r, 0, 7); g.stroke();
  g.restore();
}

// ---------- Canvas harness ----------

/* setup(api) returns { start, tick(dt), draw(g), press?(x, y), move?(x, y), lift?(), key?(name) }.
   api.hud(left, right) updates the readouts, api.end(title, text, won) finishes the round. */
function canvasGame(root, { action, intro, unit = "", id }, setup, ctx) {
  root.innerHTML = `
    <div class="play-hud"><span data-l></span><span data-r></span></div>
    <div class="play-stage"><canvas tabindex="0" aria-label="Warm-up game. ${intro}"></canvas>
      <div class="play-over"><strong>Warm-up round</strong><p>${intro}</p><button type="button" class="btn btn-gold">Start</button></div></div>
    ${action ? `<button type="button" class="btn btn-teal play-action" disabled>${action}</button>` : ""}`;
  const q = (s) => root.querySelector(s);
  const canvas = q("canvas"), g = canvas.getContext("2d"), over = q(".play-over"), startBtn = over.querySelector("button"), actBtn = q(".play-action");
  let raf = 0, last = 0, playing = false;
  const hudBest = () => { const b = bests.get(id); return b === null ? "" : `Your best ${b}${unit}`; };
  const api = {
    hud(l, r = hudBest()) { q("[data-l]").textContent = l; q("[data-r]").textContent = r; },
    best: (v, lower) => bests.put(id, v, lower),
    end(title, text, won) {
      if (!playing) return;
      playing = false;
      over.querySelector("strong").textContent = title;
      over.querySelector("p").textContent = text;
      startBtn.textContent = "Play again";
      over.hidden = false;
      if (actBtn) actBtn.disabled = true;
      startBtn.focus({ preventScroll: true });
      if (won) ctx.confetti(canvas, 60);
    }
  };
  const game = setup(api);
  const size = () => {
    const w = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = (w * H / W) * dpr;
  };
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (playing) game.tick(dt);
    const k = canvas.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = NAVY; g.fillRect(0, 0, W, H);
    game.draw(g);
  };
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  startBtn.onclick = () => { over.hidden = true; playing = true; if (actBtn) actBtn.disabled = false; game.start(); (actBtn || canvas).focus({ preventScroll: true }); };
  canvas.onpointerdown = (e) => { if (!playing) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); game.press?.(...at(e)); };
  canvas.onpointermove = (e) => { if (playing) game.move?.(...at(e)); };
  canvas.onpointerup = canvas.onpointercancel = () => { if (playing) game.lift?.(); };
  canvas.onkeydown = (e) => {
    if (!playing) return;
    if (e.key === " " || e.key === "Enter" || e.key.startsWith("Arrow")) { e.preventDefault(); game.key ? game.key(e.key) : game.press?.(W / 2, H / 2); }
  };
  if (actBtn) actBtn.onclick = () => { if (playing) game.press(W / 2, H / 2); };
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  size(); api.hud("Ready?");
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

// ---------- The nine games ----------

function hoopBlitz(root, ctx) {
  return canvasGame(root, { id: "basketball", action: "Shoot", intro: "Tap to shoot when the ball lines up with the hoop. You have 20 seconds." }, (api) => {
    let t = 0, left = 20, score = 0, streak = 0, shot = null, pop = null;
    const ballX = () => W / 2 + Math.sin(t * 2.1) * 130;
    const hoopX = () => W / 2 + Math.sin(t * 0.8 + 1) * 70;
    const hud = () => api.hud(`${score} pts, ${Math.ceil(left)}s left`);
    return {
      start() { t = 0; left = 20; score = 0; streak = 0; shot = null; pop = null; hud(); },
      press() { if (!shot) shot = { x: ballX(), p: 0, hit: null }; },
      tick(dt) {
        t += dt; left -= dt;
        if (pop && (pop.t += dt * 1.6) > 1) pop = null;
        if (shot) {
          shot.p += dt * 1.9;
          if (shot.p >= 0.8 && shot.hit === null) {
            shot.hit = Math.abs(shot.x - hoopX()) < 27;
            if (shot.hit) { streak++; const pts = streak >= 3 ? 3 : 2; score += pts; pop = { x: hoopX(), t: 0, s: streak >= 3 ? `On fire! +${pts}` : `+${pts}` }; }
            else { streak = 0; pop = { x: shot.x, t: 0, s: "Miss" }; }
          }
          if (shot.p >= 1.15) shot = null;
        }
        hud();
        if (left <= 0) { const pb = api.best(score); api.end(`${score} points`, pb && score ? "That's your best yet. Now try the real hoop." : "Good warm-up. Ready for the real hoop?", pb && score > 0); }
      },
      draw(g) {
        const hx = hoopX();
        box(g, hx - 62, 34, 124, 74, CREAM, 6); g.lineWidth = 4; g.strokeStyle = RED; g.strokeRect(hx - 24, 62, 48, 32);
        const net = () => { for (let i = 0; i <= 4; i++) { line(g, [[hx - 30 + i * 15, 110], [hx - 18 + i * 9, 154]], CREAM, 2.5); } line(g, [[hx - 26, 126], [hx + 26, 126]], CREAM, 2); line(g, [[hx - 21, 142], [hx + 21, 142]], CREAM, 2); };
        let bx = ballX(), by = 350, r = 25;
        if (shot) {
          const p = Math.min(shot.p, 0.8) / 0.8;
          bx = shot.hit ? shot.x + (hx - shot.x) * clamp((shot.p - 0.7) * 6, 0, 1) : shot.x + (shot.hit === false ? (shot.x < hx ? -1 : 1) * (shot.p - 0.8) * 130 : 0);
          by = shot.p < 0.8 ? 350 - Math.sin(p * Math.PI * 0.62) * 278 : 92 + (shot.p - 0.8) * 260;
          r = 25 - p * 8;
        }
        if (shot?.hit) basketball(g, bx, by, r);
        net();
        line(g, [[hx - 32, 109], [hx + 32, 109]], INK, 11); line(g, [[hx - 32, 109], [hx + 32, 109]], RED, 6);
        if (!shot?.hit) basketball(g, bx, by, r);
        if (!shot) line(g, [[bx, 312], [bx, 296]], GOLD, 4);
        if (pop) label(g, pop.s, clamp(pop.x, 70, W - 70), 190 - pop.t * 30, 30, pop.s === "Miss" ? CREAM : GOLD);
      }
    };
  }, ctx);
}

function balloonDarts(root, ctx) {
  return canvasGame(root, { id: "balloon-darts", intro: "Tap balloons to pop them. Gold ones are worth 3. You have 20 seconds." }, (api) => {
    let list = [], pops = [], left = 20, score = 0, next = 0, aim = null;
    const hud = () => api.hud(`${score} pts, ${Math.ceil(left)}s left`);
    const throwAt = (x, y) => {
      const i = list.findLastIndex((b) => Math.hypot(b.x - x, (b.y - y) * 0.85) < b.r + 8);
      if (i < 0) { pops.push({ x, y, t: 0, c: "#6d7a80" }); return; }
      const [b] = list.splice(i, 1);
      score += b.gold ? 3 : 1;
      pops.push({ x: b.x, y: b.y, t: 0, c: b.c, s: b.gold ? "+3" : "+1" });
      hud();
    };
    return {
      start() { list = []; pops = []; left = 20; score = 0; next = 0; aim = null; hud(); },
      press: throwAt,
      key(k) {
        aim ??= [W / 2, H / 2];
        if (k === "ArrowLeft") aim[0] -= 22; else if (k === "ArrowRight") aim[0] += 22; else if (k === "ArrowUp") aim[1] -= 22; else if (k === "ArrowDown") aim[1] += 22; else throwAt(...aim);
        aim = [clamp(aim[0], 0, W), clamp(aim[1], 0, H)];
      },
      tick(dt) {
        left -= dt; next -= dt;
        if (next <= 0) {
          const gold = Math.random() < 0.14;
          list.push({ x: rand(34, W - 34), y: H + 40, r: gold ? 19 : rand(23, 30), v: rand(75, 120) + (20 - left) * 4 + (gold ? 50 : 0), w: rand(0, 6), gold, c: gold ? GOLD : [RED, TEAL, ORANGE][Math.floor(Math.random() * 3)] });
          next = rand(0.28, 0.55);
        }
        for (const b of list) { b.y -= b.v * dt; b.x += Math.sin(b.y / 40 + b.w) * 18 * dt; }
        list = list.filter((b) => b.y > -50);
        pops = pops.filter((p) => (p.t += dt * 2) < 1);
        hud();
        if (left <= 0) { const pb = api.best(score); api.end(`${score} points`, pb && score ? "New personal best. Real darts are harder." : "Nice popping. Real darts are harder.", pb && score > 0); }
      },
      draw(g) {
        for (const b of list) {
          line(g, [[b.x, b.y + b.r * 1.2], [b.x + 4, b.y + b.r * 1.7], [b.x - 3, b.y + b.r * 2.2]], CREAM, 2);
          g.beginPath(); g.moveTo(b.x - 6, b.y + b.r * 1.35); g.lineTo(b.x + 6, b.y + b.r * 1.35); g.lineTo(b.x, b.y + b.r * 1.1); g.closePath(); ink(g, b.c, 3);
          g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * 1.18, 0, 0, 7); ink(g, b.c);
          g.beginPath(); g.ellipse(b.x - b.r * 0.35, b.y - b.r * 0.45, b.r * 0.16, b.r * 0.3, 0.5, 0, 7); g.fillStyle = "rgba(255,245,225,.75)"; g.fill();
        }
        for (const p of pops) { rays(g, p.x, p.y, p.t, p.c); if (p.s) label(g, p.s, p.x, p.y - p.t * 34, 28, CREAM); }
        if (aim) { g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.arc(...aim, 13, 0, 7); g.stroke(); line(g, [[aim[0] - 20, aim[1]], [aim[0] + 20, aim[1]]], GOLD, 2); line(g, [[aim[0], aim[1] - 20], [aim[0], aim[1] + 20]], GOLD, 2); }
      }
    };
  }, ctx);
}

function bottleKnocker(root, ctx) {
  return canvasGame(root, { id: "bottle-knocker", action: "Throw", intro: "Seven bottles, four balls. Tap to throw when your aim is right." }, (api) => {
    let bottles = [], balls = 4, t = 0, ball = null, wait = 0;
    const aimX = () => W / 2 + Math.sin(t * 2) * 150;
    const reset = () => { bottles = [...[0, 1, 2, 3].map((i) => ({ x: 84 + i * 64, y: 212 })), ...[0, 1, 2].map((i) => ({ x: 116 + i * 64, y: 122 }))].map((b) => ({ ...b, down: 0, dir: 1 })); };
    reset();
    const up = () => bottles.filter((b) => !b.down).length;
    const hud = () => api.hud(`${balls} ${balls === 1 ? "ball" : "balls"} left, ${up()} standing`);
    return {
      start() { reset(); balls = 4; t = 0; ball = null; wait = 0; hud(); },
      press() { if (!ball && balls > 0 && !wait) { balls--; ball = { x: aimX(), p: 0 }; hud(); } },
      tick(dt) {
        t += dt;
        for (const b of bottles) if (b.down) b.down += dt;
        if (ball && (ball.p += dt * 2.6) >= 1) {
          for (const b of bottles) if (!b.down && Math.abs(b.x - ball.x) < 33) { b.down = 0.01; b.dir = b.x < ball.x ? -1 : 1; }
          // A top bottle can't stay up with nothing under it.
          for (const b of bottles) if (!b.down && b.y < 200 && bottles.filter((c) => c.y > 200 && !c.down && Math.abs(c.x - b.x) < 40).length < 1) { b.down = 0.01; b.dir = Math.random() < 0.5 ? -1 : 1; }
          ball = null; hud();
          if (!up() || !balls) wait = 0.9;
        }
        if (wait && (wait -= dt) <= 0) {
          wait = 0;
          const n = 7 - up(), pb = api.best(n);
          if (n === 7) api.end("All clear!", `Every bottle down with ${balls} ${balls === 1 ? "ball" : "balls"} to spare.`, true);
          else api.end(`${n} of 7 down`, pb ? "Your best throw so far. Aim between two bottles to take both." : "Aim between two bottles to take both.", false);
        }
      },
      draw(g) {
        box(g, 40, 262, 280, 16, "#6b3d1c", 3); box(g, 60, 278, 14, 46, "#4a2b14", 2); box(g, 286, 278, 14, 46, "#4a2b14", 2);
        for (const b of bottles) {
          if (b.down > 0.9) continue;
          g.save(); g.translate(b.x + b.dir * b.down * 120, b.y + b.down * b.down * 420 + 50); g.rotate(b.dir * b.down * 5); g.translate(0, -50);
          g.beginPath(); g.moveTo(-6, -32); g.lineTo(6, -32); g.lineTo(6, -14); g.quadraticCurveTo(16, -4, 16, 8); g.lineTo(16, 46); g.lineTo(-16, 46); g.lineTo(-16, 8); g.quadraticCurveTo(-16, -4, -6, -14); g.closePath();
          ink(g, b.y < 200 ? "#1d6e62" : "#5e2418", 5); g.strokeStyle = CREAM; g.lineWidth = 2; g.stroke();
          box(g, -15, 14, 30, 18, CREAM, 1, 2); box(g, -7, -38, 14, 8, GOLD, 2, 3);
          g.restore();
        }
        if (ball) disc(g, ball.x, 368 - ball.p * 178, 21 - ball.p * 6, CREAM);
        else if (balls) { const x = aimX(); disc(g, x, 368, 21, CREAM); line(g, [[x, 338], [x, 318]], GOLD, 4); line(g, [[x - 7, 325], [x, 317], [x + 7, 325]], GOLD, 4); }
      }
    };
  }, ctx);
}

function foosball(root, ctx) {
  return canvasGame(root, { id: "foosball", action: "Kick", intro: "Five kicks. Tap when the keeper leaves a gap." }, (api) => {
    let n = 0, goals = 0, t = 0, ball = null, msg = null;
    const keeper = () => W / 2 + Math.sin(t * (2 + n * 0.35)) * 78;
    const aim = () => W / 2 + Math.sin(t * 1.35 + 2) * 88;
    const hud = () => api.hud(`Kick ${Math.min(5, n + 1)} of 5, ${goals} in`);
    const man = (g, x, y, c) => { box(g, x - 13, y - 4, 26, 34, c, 5); disc(g, x, y - 14, 10, CREAM); box(g, x - 11, y + 28, 22, 12, INK, 3); };
    return {
      start() { n = 0; goals = 0; t = 0; ball = null; msg = null; hud(); },
      press() { if (!ball && !msg) ball = { x: aim(), p: 0 }; },
      tick(dt) {
        t += dt;
        if (ball && (ball.p += dt * 2.3) >= 1) {
          const saved = Math.abs(ball.x - keeper()) < 27;
          if (!saved) goals++;
          msg = { s: saved ? "Saved!" : "Goal!", t: 0, x: ball.x, saved };
          ball = null; n++; hud();
        }
        if (msg && (msg.t += dt * 1.4) >= 1) {
          msg = null;
          if (n >= 5) { const pb = api.best(goals); api.end(`${goals} of 5 in`, goals >= 4 ? "Someone find you an opponent." : "Grab a friend and settle it on the table.", goals >= 4 || (pb && goals > 2)); }
        }
      },
      draw(g) {
        box(g, 14, 40, W - 28, H - 56, "#17705f", 12, 6); g.strokeStyle = "rgba(243,217,160,.55)"; g.lineWidth = 3;
        g.beginPath(); g.arc(W / 2, 236, 46, 0, 7); g.stroke(); line(g, [[18, 236], [W - 18, 236]], "rgba(243,217,160,.55)", 3);
        box(g, 72, 20, W - 144, 44, INK, 5); for (let i = 0; i < 12; i++) line(g, [[80 + i * 18, 22], [80 + i * 18, 60]], "rgba(243,217,160,.35)", 1.5);
        line(g, [[0, 104], [W, 104]], INK, 10); line(g, [[0, 104], [W, 104]], "#cfd6da", 5);
        if (ball) disc(g, ball.x, 330 - ball.p * 250, 11, CREAM);
        man(g, keeper(), 104, RED);
        line(g, [[0, 358], [W, 358]], INK, 10); line(g, [[0, 358], [W, 358]], "#cfd6da", 5);
        const a = ball ? ball.x : aim();
        if (!ball && !msg) { disc(g, a, 328, 11, CREAM); line(g, [[a, 306], [a, 284]], GOLD, 4); line(g, [[a - 7, 291], [a, 283], [a + 7, 291]], GOLD, 4); }
        man(g, a, 358, GOLD);
        if (msg) { if (!msg.saved) disc(g, msg.x, 46, 10, CREAM); label(g, msg.s, W / 2, 200, 48 + (1 - msg.t) * 10, msg.saved ? CREAM : GOLD); }
      }
    };
  }, ctx);
}

function cupTower(root, ctx) {
  return canvasGame(root, { id: "cup-tower", action: "Drop", unit: " cups", intro: "Drop each cup onto the one below. Miss the middle and the tower tips." }, (api) => {
    const CH = 34;
    let stack = [], t = 0, drop = null, fall = null, cam = 0;
    const top = () => stack[stack.length - 1];
    const x = () => W / 2 + Math.sin(t * (1.5 + stack.length * 0.09)) * 130;
    const hud = () => api.hud(`${stack.length - 1} stacked`);
    const cup = (g, cx, cy, i) => {
      g.beginPath(); g.moveTo(cx - 18, cy); g.lineTo(cx + 18, cy); g.lineTo(cx + 26, cy + 44); g.lineTo(cx - 26, cy + 44); g.closePath(); ink(g, [RED, ORANGE, TEAL][i % 3]);
      box(g, cx - 29, cy + 40, 58, 8, CREAM, 3, 3); line(g, [[cx - 12, cy + 10], [cx - 15, cy + 32]], "rgba(255,245,225,.55)", 3);
    };
    stack = [{ x: W / 2 }];
    return {
      start() { stack = [{ x: W / 2 }]; t = 0; drop = null; fall = null; cam = 0; hud(); },
      press() { if (!drop && !fall) drop = { x: x(), y: 40 }; },
      tick(dt) {
        t += dt;
        cam += (Math.max(0, stack.length - 5) * CH - cam) * Math.min(1, dt * 7);
        if (drop) {
          drop.y += dt * 640;
          const rest = 330 - stack.length * CH + cam;
          if (drop.y >= rest) {
            const off = drop.x - top().x;
            if (Math.abs(off) < 21) { stack.push({ x: drop.x, hit: Math.abs(off) < 5 ? 1 : 0 }); hud(); } else fall = { x: drop.x, y: rest, d: Math.sign(off), t: 0 };
            drop = null;
          }
        }
        for (const c of stack) if (c.hit) c.hit = Math.max(0, c.hit - dt * 1.6);
        if (fall && (fall.t += dt) > 0.8) {
          const n = stack.length - 1, pb = api.best(n);
          fall = null;
          api.end(`${n} ${n === 1 ? "cup" : "cups"} high`, pb && n ? "Your tallest tower yet." : "Steady hands. Go again?", pb && n > 2);
        }
      },
      draw(g) {
        box(g, -10, 378 + cam, W + 20, 60, "#6b3d1c", 0);
        stack.forEach((c, i) => { cup(g, c.x, 330 - i * CH + cam, i); if (c.hit) label(g, "Perfect", c.x, 316 - i * CH + cam - (1 - c.hit) * 20, 24, GOLD); });
        if (fall) { g.save(); g.translate(fall.x + fall.d * fall.t * 90, fall.y + fall.t * fall.t * 560); g.rotate(fall.d * fall.t * 4); cup(g, 0, 0, stack.length); g.restore(); }
        else if (drop) cup(g, drop.x, drop.y, stack.length); else cup(g, x(), 24, stack.length);
      }
    };
  }, ctx);
}

function wireBuzz(root, ctx) {
  const wire = [];
  for (let i = 0; i <= 240; i++) {
    const p = i / 240;
    wire.push([34 + p * 292, 205 + Math.sin(p * Math.PI * 4.2) * 72 * Math.sin(p * Math.PI) ** 0.6 + Math.sin(p * 21) * 14]);
  }
  return canvasGame(root, { id: "wire-buzz", unit: "s", intro: "Drag the handle and guide the ring to the far post. Touch the wire and it buzzes." }, (api) => {
    const R = 21;
    let ring = [...wire[0]], grab = null, prog = 0, time = 0, buzz = 0, buzzes = 0;
    const reset = () => { ring = [...wire[0]]; prog = 0; grab = null; };
    const go = (x, y) => {
      ring = [clamp(x, 10, W - 10), clamp(y, 30, H - 60)];
      let near = Infinity, at = prog;
      for (let i = Math.max(0, prog - 16); i <= Math.min(240, prog + 16); i++) { const d = Math.hypot(wire[i][0] - ring[0], wire[i][1] - ring[1]); if (d < near) { near = d; at = i; } }
      prog = at;
      if (near > R - 5) { buzz = 0.5; buzzes++; if (navigator.vibrate) navigator.vibrate(120); reset(); }
      else if (prog >= 236) {
        const s = Number(time.toFixed(1)), pb = api.best(s, true);
        api.end(`${s} seconds`, buzzes ? `You made it, with ${buzzes} ${buzzes === 1 ? "buzz" : "buzzes"} on the way.` : pb ? "Clean run and a new best. Steady hands." : "Clean run. Steady hands.", true);
      }
    };
    return {
      start() { reset(); time = 0; buzz = 0; buzzes = 0; api.hud("0.0s"); },
      // The ring sits above your finger so you can see it.
      press(x, y) { if (Math.hypot(x - ring[0], y - ring[1] - 34) < 62) grab = [ring[0] - x, ring[1] - y]; },
      move(x, y) { if (grab) go(x + grab[0], y + grab[1]); },
      lift() { grab = null; },
      key(k) { const s = 5; if (k.startsWith("Arrow")) go(ring[0] + (k === "ArrowRight" ? s : k === "ArrowLeft" ? -s : 0), ring[1] + (k === "ArrowDown" ? s : k === "ArrowUp" ? -s : 0)); },
      tick(dt) { time += dt; buzz = Math.max(0, buzz - dt); api.hud(`${time.toFixed(1)}s, ${buzzes} ${buzzes === 1 ? "buzz" : "buzzes"}`); },
      draw(g) {
        if (buzz) { g.fillStyle = `rgba(216,57,43,${buzz})`; g.fillRect(0, 0, W, H); }
        box(g, 14, 344, W - 28, 18, "#6b3d1c", 4);
        for (const e of [wire[0], wire[240]]) { line(g, [[e[0], e[1]], [e[0], 344]], INK, 13); line(g, [[e[0], e[1]], [e[0], 344]], "#8a5a30", 7); }
        line(g, wire, INK, 11); line(g, wire, CREAM, 5);
        disc(g, wire[240][0], wire[240][1], 8, TEAL);
        const [x, y] = ring;
        line(g, [[x, y + R + 4], [x, y + R + 52]], INK, 16); line(g, [[x, y + R + 6], [x, y + R + 50]], RED, 9);
        g.beginPath(); g.arc(x, y, R, 0, 7); g.lineWidth = 11; g.strokeStyle = INK; g.stroke(); g.lineWidth = 6; g.strokeStyle = GOLD; g.stroke();
        if (buzz) label(g, "Bzzzt!", W / 2, 90, 54, CREAM);
      }
    };
  }, ctx);
}

function tenSecondStop(root, ctx) {
  const ID = "10-second-stop";
  root.innerHTML = `
    <div class="play-hud"><span data-l>Stop it on 10.00</span><span data-r></span></div>
    <div class="play-stage clock-stage"><div class="clock"><i></i><output>00.00</output></div><p aria-live="polite">Start the clock, then stop it as close to ten as you can.</p></div>
    <button type="button" class="btn btn-gold play-action">Start the clock</button>`;
  const q = (s) => root.querySelector(s);
  const out = q("output"), hand = q("i"), msg = q("p"), btn = q("button");
  let t0 = 0, raf = 0;
  const showBest = () => { const b = bests.get(ID); q("[data-r]").textContent = b === null ? "" : `Closest ${b.toFixed(2)}s off`; };
  const paint = (s) => { out.textContent = s.toFixed(2).padStart(5, "0"); hand.style.transform = `rotate(${s * 36}deg)`; };
  const tick = () => {
    const s = (performance.now() - t0) / 1000;
    paint(s);
    if (s > 15) { stop(s); return; }
    raf = requestAnimationFrame(tick);
  };
  function stop(s) {
    cancelAnimationFrame(raf);
    t0 = 0;
    s = Math.round(s * 100) / 100;
    paint(s);
    const off = Number(Math.abs(s - 10).toFixed(2)), pb = bests.put(ID, off, true);
    msg.textContent = off === 0 ? "10.00 on the dot! Go and claim a real one." : off <= 0.1 ? `So close. ${off.toFixed(2)} seconds ${s < 10 ? "early" : "late"}.` : `${off.toFixed(2)} seconds ${s < 10 ? "early" : "late"}. Go again?`;
    if (off <= 0.05 || (pb && off < 0.3)) ctx.confetti(out, 60);
    showBest();
    btn.textContent = "Start again";
  }
  // Pointerdown, not click: waiting for the finger to lift would cost you hundredths.
  const press = () => {
    if (t0) { stop((performance.now() - t0) / 1000); return; }
    t0 = performance.now();
    btn.textContent = "Stop!";
    msg.textContent = "Wait for it…";
    tick();
  };
  btn.onpointerdown = (e) => { if (e.button === 0) press(); };
  btn.onclick = (e) => { if (e.detail === 0) press(); };
  showBest();
  return () => cancelAnimationFrame(raf);
}

function spinTheWheel(root, ctx) {
  const list = ctx.games, n = list.length, seg = 360 / n;
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(150 + r * Math.cos(a)).toFixed(2)} ${(150 + r * Math.sin(a)).toFixed(2)}`; };
  const colors = [RED, TEAL, ORANGE, CREAM];
  const slices = list.map((g, i) => {
    const c = i === n - 1 && n % 4 === 1 ? TEAL : colors[i % 4], mid = i * seg + seg / 2;
    const name = g.name.length > 15 ? `${g.name.slice(0, 14)}…` : g.name;
    return `<path d="M150 150 L${pt(i * seg, 132)} A132 132 0 0 1 ${pt((i + 1) * seg, 132)}Z" fill="${c}"/><text transform="rotate(${mid - 90} 150 150)" x="272" y="150" fill="${c === RED ? "#fbf3e0" : INK}">${name.replace(/[&<>]/g, "")}</text>`;
  }).join("");
  const bulbs = Array.from({ length: 20 }, (_, i) => { const [x, y] = pt(i * 18, 141).split(" "); return `<circle cx="${x}" cy="${y}" r="4"/>`; }).join("");
  root.innerHTML = `
    <div class="play-hud"><span data-l>Can't decide? Let it choose.</span><span></span></div>
    <div class="play-stage wheel-stage">
      <svg class="wheel" viewBox="0 0 300 300" role="img" aria-label="Prize wheel with every game on it">
        <circle cx="150" cy="150" r="147" fill="${INK}"/><circle cx="150" cy="150" r="143" fill="#a62a20"/>
        <g class="wheel-turn">${slices}</g><g class="bulbs">${bulbs}</g>
        <circle cx="150" cy="150" r="17" fill="${GOLD}" stroke="${INK}" stroke-width="5"/>
        <path d="M150 34 136 4h28Z" fill="${GOLD}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      </svg>
      <p aria-live="polite">Spin it to pick your next game.</p>
    </div>
    <div class="row play-buttons"><button type="button" class="btn btn-gold" data-spin>Spin</button><button type="button" class="btn btn-teal" data-go hidden></button></div>`;
  const q = (s) => root.querySelector(s);
  const turn = q(".wheel-turn"), svg = q("svg"), msg = q("p"), spin = q("[data-spin]"), go = q("[data-go]");
  let angle = 0, anim = null, dead = false;
  const doSpin = async () => {
    if (anim || !n) return;
    const i = Math.floor(Math.random() * n);
    const target = 360 - (i * seg + seg / 2) + rand(-seg * 0.36, seg * 0.36);
    const from = angle;
    angle = from - (from % 360) + 360 * 6 + target;
    go.hidden = true; spin.disabled = true; msg.textContent = "Round and round…";
    svg.classList.add("spinning");
    const quick = matchMedia("(prefers-reduced-motion: reduce)").matches;
    anim = turn.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${angle}deg)` }], { duration: quick ? 1 : 4600, easing: "cubic-bezier(.12,.75,.12,1)", fill: "forwards" });
    try { await anim.finished; } catch { return; }
    if (dead) return;
    anim = null;
    svg.classList.remove("spinning");
    spin.disabled = false; spin.textContent = "Spin again";
    msg.textContent = `Next up: ${list[i].name}!`;
    go.textContent = `Try ${list[i].name}`; go.hidden = false;
    go.onclick = () => ctx.openGame(list[i].id);
    ctx.confetti(svg, 50);
  };
  spin.onclick = doSpin; svg.onclick = doSpin;
  return () => { dead = true; anim?.cancel(); };
}

const RIDDLES = [
  ["The more you take, the more you leave behind. What am I?", ["footsteps", "footstep", "steps"]],
  ["I have hands but I can't clap. What am I?", ["clock", "watch"]],
  ["What gets wetter the more it dries?", ["towel"]],
  ["I'm tall when I'm young and short when I'm old. What am I?", ["candle"]],
  ["What has a neck but no head?", ["bottle"]],
  ["What can you catch but never throw?", ["cold"]],
  ["What has keys but can't open a single lock?", ["piano", "keyboard"]],
  ["What goes up but never comes down?", ["age"]],
  ["I'm full of holes but I still hold water. What am I?", ["sponge"]],
  ["What can travel all around the world while staying in one corner?", ["stamp"]],
  ["What has to be broken before you can use it?", ["egg"]],
  ["What belongs to you, but other people use it more than you do?", ["name"]]
];

function riddleJar(root, ctx) {
  let bag = [], current = null, solved = 0;
  root.innerHTML = `
    <div class="play-hud"><span data-l>Warm-up riddles</span><span data-r></span></div>
    <div class="play-stage riddle-stage">
      <div class="note"><p class="note-text">The jar is full of notes. Pull one out.</p></div>
      <form hidden><label class="sr-only" for="riddle-guess">Your answer</label><input id="riddle-guess" autocomplete="off" placeholder="Your answer"><button class="btn btn-gold btn-sm">Check</button></form>
      <p class="riddle-msg" aria-live="polite"></p>
    </div>
    <div class="row play-buttons"><button type="button" class="btn btn-gold" data-pull>Pull a riddle</button><button type="button" class="btn btn-surface" data-tell hidden>Show the answer</button></div>`;
  const q = (s) => root.querySelector(s);
  const note = q(".note"), form = q("form"), msg = q(".riddle-msg"), pull = q("[data-pull]"), tell = q("[data-tell]"), input = q("input");
  const done = () => { form.hidden = true; tell.hidden = true; pull.hidden = false; pull.textContent = "Pull another"; pull.focus({ preventScroll: true }); };
  pull.onclick = () => {
    if (!bag.length) bag = [...RIDDLES].sort(() => Math.random() - 0.5);
    current = bag.pop();
    q(".note-text").textContent = current[0];
    msg.textContent = ""; input.value = "";
    form.hidden = false; tell.hidden = false; pull.hidden = true;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) note.animate([{ transform: "translateY(90px) rotate(9deg) scale(.35)", opacity: 0 }, { transform: "translateY(-8px) rotate(-3deg) scale(1.03)", opacity: 1 }, { transform: "rotate(-1.2deg)" }], { duration: 520, easing: "ease-out" });
    input.focus({ preventScroll: true });
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const words = input.value.toLowerCase().replace(/[^a-z ]/g, "").split(/\s+/).filter(Boolean);
    if (!words.length) return;
    if (words.some((w) => current[1].includes(w) || current[1].includes(w.replace(/s$/, "")))) {
      solved++;
      q("[data-r]").textContent = `${solved} solved`;
      msg.textContent = `Cracked it! The answer is "${current[1][0]}".`;
      ctx.confetti(note, 50);
      done();
    } else {
      msg.textContent = "Not that one. Have another go.";
      input.select();
    }
  };
  tell.onclick = () => { msg.textContent = `The answer is "${current[1][0]}".`; done(); };
  return () => {};
}

const GAMES = {
  foosball, "wire-buzz": wireBuzz, basketball: hoopBlitz, "cup-tower": cupTower, "balloon-darts": balloonDarts,
  "bottle-knocker": bottleKnocker, "10-second-stop": tenSecondStop, "spin-the-wheel": spinTheWheel, "riddle-jar": riddleJar
};
export const hasWarmup = (id) => Object.hasOwn(GAMES, id);
export function playGame(id, root, ctx) {
  root.replaceChildren();
  root.hidden = !hasWarmup(id);
  return hasWarmup(id) ? GAMES[id](root, ctx) : null;
}
