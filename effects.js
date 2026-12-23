// Snowfall, confetti and small motion helpers. All of it respects reduced motion.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function confetti(el, count = 40) {
  if (calm() || typeof window.confetti !== "function") return;
  const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: innerHeight / 2, height: 0 };
  // A dialog sits in the browser's top layer, so its confetti needs a canvas inside it.
  const dialog = el && el.closest("dialog[open]");
  let canvas = null;
  let fire = window.confetti;
  if (dialog) {
    canvas = Object.assign(document.createElement("canvas"), { className: "confetti-canvas" });
    dialog.append(canvas);
    fire = window.confetti.create(canvas, { resize: true });
  }
  const done = fire({
    particleCount: count, spread: 70, startVelocity: 30, scalar: 0.9,
    origin: { x: (r.left + r.width / 2) / innerWidth, y: (r.top + Math.min(r.height / 2, 120)) / innerHeight },
    colors: ["#f7c84d", "#2ab8a8", "#c9362c", "#e0512d", "#fbf3e0"]
  });
  if (canvas) Promise.resolve(done).then(() => canvas.remove());
}

export function bump(el, from = 0.94) {
  if (!el || calm()) return;
  el.animate([{ transform: `scale(${from})` }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 340, easing: EASE });
}

export function countUp(el, to) {
  const from = Number(el.dataset.n) || 0;
  el.dataset.n = to;
  if (calm() || from === to) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = (now) => {
    if (Number(el.dataset.n) !== to) return;
    const p = Math.min(1, (now - t0) / 700);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// The wooden sign swings when tapped.
export function initPlaque(img) {
  if (!calm()) img.animate([{ opacity: 0, transform: "translateY(-26px) rotate(-5deg) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 620, easing: EASE });
  img.addEventListener("click", () => {
    if (calm()) return;
    img.animate([0, -5, 4, -2.5, 1.2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 900, easing: "ease-in-out" });
    confetti(img, 30);
  });
}

export function initSnow(canvas, toggle) {
  const ctx = canvas.getContext("2d");
  const KEY = "overdrive.snow";
  const saved = localStorage.getItem(KEY);
  let on = saved === null ? !calm() : saved === "true";
  let flakes = [], raf = 0, last = 0, inView = true;
  const resize = () => {
    canvas.width = Math.ceil(canvas.clientWidth / 2);
    canvas.height = Math.ceil(canvas.clientHeight / 2);
    flakes = Array.from({ length: innerWidth < 640 ? 22 : 42 }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: Math.random() * 1.1 + 0.5, vy: Math.random() * 0.5 + 0.25, vx: (Math.random() - 0.5) * 0.25, a: Math.random() * 0.4 + 0.18
    }));
  };
  const draw = (now) => {
    raf = requestAnimationFrame(draw);
    if (now - last < 40 || document.querySelector("dialog[open]")) return;
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += f.vy; f.x += f.vx;
      if (f.y > canvas.height + 4) { f.y = -4; f.x = Math.random() * canvas.width; }
      ctx.fillStyle = `rgba(247,243,232,${f.a})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
    }
  };
  const apply = () => {
    toggle.setAttribute("aria-pressed", on);
    cancelAnimationFrame(raf);
    if (on && inView && !document.hidden) raf = requestAnimationFrame(draw);
    else if (!on) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  resize();
  addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", apply);
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; apply(); }).observe(canvas);
  toggle.addEventListener("click", () => { on = !on; localStorage.setItem(KEY, on); apply(); });
  apply();
}

// Lift sections in as they arrive. Content is visible by default, so nothing depends on this running.
export function initReveal(targets) {
  if (calm() || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.animate([{ opacity: 0.2, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }], { duration: 520, easing: EASE });
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  targets.forEach((t) => { if (t.getBoundingClientRect().top > innerHeight) io.observe(t); });
}
