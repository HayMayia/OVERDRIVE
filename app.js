import { initSnow, initPlaque, initReveal, confetti, bump, countUp } from "./effects.js";
import { playGame, hasWarmup } from "./arcade.js";

const CFG = window.OVERDRIVE_CONFIG || {};
const CUR = CFG.currency || "₹";
const SDK = "https://www.gstatic.com/firebasejs/10.14.1/";
const $ = (id) => document.getElementById(id);
const icon = (name) => `<svg class="i" aria-hidden="true"><use href="./assets/icons.svg#${name}"/></svg>`;

const STOCK = { in_stock: "In stock", low_stock: "Almost gone", out_of_stock: "Sold out" };
const MODES = { none: "Just for fun", "high-score": "High score board", winners: "Prize winners list" };
const GAME_ART = {
  foosball: "foosball", "wire-buzz": "wire-buzz", basketball: "hoop-blitz", "cup-tower": "cup-tower", "balloon-darts": "balloon-darts",
  "bottle-knocker": "bottle-knocker", "10-second-stop": "10-second-stop", "spin-the-wheel": "spin-the-wheel", "riddle-jar": "riddle-jar"
};
const SNACK_ART = [[/maggi|noodle/i, "maggi"], [/muffin|lava|cake/i, "muffin"], [/roll|parle/i, "rolls"], [/combo|pass|ticket/i, "combo"]];
const ROWS_SHOWN = 10;

const state = {
  link: "connecting", // connecting | live | off (no config yet) | error
  error: "",
  starter: { games: {}, menu: {} },
  data: { games: {}, menu: {}, scores: {}, winners: {}, announcement: null },
  notes: {},
  user: null, isAdmin: false,
  filter: "all", sort: "highest", showAll: false,
  tray: {}, editing: null,
  seen: null, hiddenAnnouncement: 0,
  alerts: localStorage.getItem("overdrive.alerts") === "true",
  auth: null, db: null, sw: null
};

// ---------- Helpers ----------

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (n) => `<span class="cur-sign">${esc(CUR)}</span>${Number(n) || 0}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const uid = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
const show = (el, on) => { el.hidden = !on; };

function when(ts) {
  const d = new Date(Number(ts));
  if (!ts || Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
}

function localInput(ts = Date.now()) {
  const d = new Date(ts);
  return new Date(ts - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Update only what changed, and keep keyboard focus on the same control.
const painted = new WeakMap();
function paint(el, html) {
  if (painted.get(el) === html) return;
  const active = document.activeElement;
  const inside = el.contains(active);
  if (inside && active.matches("input, select") && el.classList.contains("admin-list")) return;
  const key = inside ? active.dataset.k : null;
  el.innerHTML = html;
  painted.set(el, html);
  if (key) el.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

// ---------- Data views ----------

const isLive = () => state.link === "live";
const byOrder = (obj) => Object.entries(obj || {}).map(([id, v]) => ({ ...v, id })).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(a.name).localeCompare(b.name));
const isEmptyDb = () => isLive() && !Object.keys(state.data.games).length && !Object.keys(state.data.menu).length;
// Until the live database answers, visitors still see the full game list and menu.
const useStarter = () => !isLive() || isEmptyDb();
const allGames = () => byOrder(useStarter() ? state.starter.games : state.data.games);
const games = (mode) => allGames().filter((g) => g.active !== false && (!mode || g.mode === mode));
const menu = () => byOrder(useStarter() ? state.starter.menu : state.data.menu);
const game = (id) => allGames().find((g) => g.id === id);
const nameOf = (row) => (row.isAnonymous || !row.player ? "Anonymous" : row.player);

function scores() {
  const ok = new Set(games("high-score").map((g) => g.id));
  return Object.entries(state.data.scores).map(([id, s]) => ({ ...s, id, score: Number(s.score) || 0, timestamp: Number(s.timestamp) || 0 })).filter((s) => ok.has(s.game));
}
function winners(gameId) {
  return Object.entries(state.data.winners).map(([id, w]) => ({ ...w, id })).filter((w) => w.game === gameId).sort((a, b) => b.scoredAt - a.scoredAt);
}
const ranked = (rows) => rows.sort((a, b) => b.score - a.score || a.timestamp - b.timestamp);
const best = (gameId) => ranked(scores().filter((s) => s.game === gameId))[0];

function gameArt(g) {
  return GAME_ART[g.id]
    ? `<img src="./assets/game-${GAME_ART[g.id]}.webp" alt="" class="badge" width="480" height="720">`
    : `<span class="badge badge-plain" aria-hidden="true"><span>${esc(g.name)}</span></span>`;
}

// ---------- Public board ----------

function renderHeader() {
  const label = { connecting: "Connecting", live: "Live", off: "Live soon", error: "Offline" }[state.link];
  $("sync").className = `sync is-${state.link}`;
  $("sync-text").textContent = label;

  const top = best("basketball");
  countUp($("hero-score"), top ? top.score : 0);
  $("hero-holder").textContent = top ? nameOf(top) : "Up for grabs";
  $("stat-games").textContent = games().length;
  $("stat-snacks").textContent = menu().length;

  const items = [...games().map((g) => g.name), ...menu().map((m) => m.name)].map((n) => `<span>${esc(n)}</span><i>★</i>`).join("");
  paint($("marquee"), `<div>${items}</div><div>${items}</div>`);

  const a = state.data.announcement;
  const showIt = Boolean(a && a.message && a.timestamp !== state.hiddenAnnouncement);
  if (showIt) $("announcement-text").textContent = a.message;
  show($("announcement-banner"), showIt);
}

function renderDay() {
  const [y, m, d] = String(CFG.eventDay || "2026-12-25").split("-").map(Number);
  const now = new Date();
  const days = Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  const [big, small] = days > 1 ? [`${days} days`, "To go"] : days === 1 ? ["Tomorrow", "Dec 25"] : days === 0 ? ["Today", "We're open"] : ["Dec 25", "Carnival"];
  $("stat-day").textContent = big;
  $("stat-day-label").textContent = small;
}

function renderGames() {
  paint($("game-grid"), games().map((g) => `
    <button type="button" class="game-card" data-open-game="${esc(g.id)}" data-k="g-${esc(g.id)}">
      ${gameArt(g)}
      <span class="game-card-text">
        <span class="game-name">${esc(g.name)}</span>
        <span class="game-tag">${esc(g.tagline)}</span>
      </span>
      ${g.price != null ? `<span class="price-box">${money(g.price)}</span>` : `<span class="play-chip">${icon("play")}<span>${hasWarmup(g.id) ? "Warm up" : "Details"}</span></span>`}
    </button>`).join(""));
}

function renderSnacks() {
  const live = isLive() && !isEmptyDb();
  const items = menu();
  paint($("snack-grid"), items.map((s) => {
    const status = STOCK[s.status] ? s.status : "in_stock";
    const out = live && status === "out_of_stock";
    const art = SNACK_ART.find(([re]) => re.test(s.name));
    const qty = state.tray[s.id] || 0;
    const id = esc(s.id);
    return `
    <article class="snack${out ? " is-out" : ""}">
      <div class="snack-art">${art ? `<img src="./assets/snack-${art[1]}.webp" alt="" width="560" height="560" loading="lazy">` : icon("utensils")}
        ${out ? `<span class="stamp">Sold out</span>` : ""}</div>
      <div class="snack-body">
        <h3>${esc(s.name)}</h3>
        <p>${esc(s.description)}</p>
        ${live && !out ? `<span class="stock stock-${status}">${STOCK[status]}</span>` : ""}
        <div class="snack-foot">
          <span class="snack-price">${money(s.price)}</span>
          ${out ? "" : qty
            ? `<span class="stepper"><button type="button" data-tray="${id}" data-step="-1" data-k="t-${id}-less" aria-label="One less ${esc(s.name)}">${icon("minus")}</button><b>${qty}</b><button type="button" data-tray="${id}" data-step="1" data-k="t-${id}" aria-label="One more ${esc(s.name)}">${icon("plus")}</button></span>`
            : `<button type="button" class="btn btn-gold btn-sm" data-tray="${id}" data-step="1" data-k="t-${id}" aria-label="Add ${esc(s.name)} to tray">${icon("plus")}Add</button>`}
        </div>
      </div>
    </article>`;
  }).join("") || `<p class="empty">The snack menu is being chalked up. Check back in a moment.</p>`);

  const picked = items.filter((s) => state.tray[s.id] && !(live && s.status === "out_of_stock"));
  const count = picked.reduce((n, s) => n + state.tray[s.id], 0);
  const total = picked.reduce((n, s) => n + state.tray[s.id] * Number(s.price), 0);
  show($("tray"), count > 0);
  paint($("tray"), `
    <div><strong>${plural(count, "snack")}, ${money(total)}</strong>
    <span>${picked.map((s) => `${state.tray[s.id]} × ${esc(s.name)}`).join(", ")}</span>
    <span class="tray-note">Show this at the counter to order.</span></div>
    <button type="button" class="btn btn-surface btn-sm" data-clear-tray>Clear</button>`);
}

function boardNotice(what) {
  return { connecting: `Getting the live ${what}…`, off: `Live ${what} aren't switched on yet. Check back soon.`, error: `We can't reach the live ${what} right now. Check your connection and reload the page.` }[state.link];
}

function renderScores() {
  const list = games("high-score");
  if (state.filter !== "all" && !list.some((g) => g.id === state.filter)) state.filter = "all";

  paint($("record-plates"), list.map((g) => {
    const top = best(g.id);
    return `<button type="button" class="plate" data-filter="${esc(g.id)}" data-k="p-${esc(g.id)}" aria-pressed="${state.filter === g.id}">
      ${gameArt(g)}
      <span class="plate-name">${esc(g.name)}</span>
      <strong>${top ? top.score : "0"}</strong>
      <span class="plate-holder">${top ? esc(nameOf(top)) : "Up for grabs"}</span>
    </button>`;
  }).join(""));

  let rows = scores().filter((s) => state.filter === "all" || s.game === state.filter);
  const sorted = state.sort === "highest";
  rows = sorted ? ranked(rows) : rows.sort((a, b) => b.timestamp - a.timestamp);
  $("board-title").textContent = state.filter === "all" ? "All high scores" : `${game(state.filter).name} scores`;

  // Points from different games don't compare, so the podium only appears for one game at a time.
  const podium = sorted && state.filter !== "all" && rows.length >= 3;
  show($("podium"), podium);
  paint($("podium"), podium ? [1, 0, 2].map((i) => `
    <div class="podium-col p${i + 1}">${i === 0 ? icon("crown") : ""}<b>${esc(nameOf(rows[i]))}</b>
    <div class="podium-block"><strong>${rows[i].score}</strong><span>${["1st", "2nd", "3rd"][i]}</span></div></div>`).join("") : "");

  const shown = state.showAll ? rows : rows.slice(0, ROWS_SHOWN);
  paint($("score-body"), shown.map((r, i) => `
    <tr><td><span class="rank${sorted && i < 3 ? ` r${i + 1}` : ""}">${i + 1}</span></td>
    <td class="who">${esc(nameOf(r))}<small>${esc(when(r.timestamp))}</small></td>
    <td>${esc(game(r.game).name)}</td><td class="num"><strong>${r.score}</strong></td></tr>`).join(""));
  show($("score-table"), rows.length > 0);
  show($("score-empty"), !rows.length);
  $("score-empty").textContent = boardNotice("scores") || "No scores yet. Step up and set the first one.";
  show($("show-all"), rows.length > shown.length);
}

function renderWinners() {
  paint($("winner-boards"), games("winners").map((g) => {
    const rows = winners(g.id);
    return `<article class="winner-board">
      <header>${gameArt(g)}<div><h3>${esc(g.name)}</h3><p>${rows.length ? plural(rows.length, "winner") : "No winners yet"}</p></div></header>
      ${rows.length ? `<ol>${rows.slice(0, 20).map((w) => `<li><div><b>${esc(nameOf(w))}</b><span>${plural(Number(w.tries) || 1, "try", "tries")}, ${esc(when(w.scoredAt))}</span></div><span class="reward">${esc(w.reward)}</span></li>`).join("")}</ol>`
        : `<p class="empty">${esc(boardNotice("winners") || "Be the first name on this list.")}</p>`}
    </article>`;
  }).join(""));
}

// ---------- Game sheet ----------

let stopGame = null;
function openGame(id) {
  const g = game(id);
  if (!g) return;
  stopGame?.();
  const dlg = $("game-dialog");
  dlg.dataset.game = id;
  $("game-art").innerHTML = gameArt(g);
  $("game-title").textContent = g.name;
  $("game-how").textContent = g.how || g.tagline || "";
  renderGameFacts();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  stopGame = playGame(id, $("game-play"), {
    confetti,
    games: games().filter((x) => x.id !== "spin-the-wheel"),
    openGame
  });
}

function renderGameFacts() {
  const g = game($("game-dialog").dataset.game);
  if (!g) return;
  const facts = [];
  if (g.price != null) facts.push(["Per play", money(g.price)]);
  if (g.mode === "high-score") {
    const top = best(g.id);
    facts.push(["Score to beat", top ? `${top.score} by ${esc(nameOf(top))}` : "None yet"]);
  } else if (g.mode === "winners") {
    facts.push(["Winners so far", winners(g.id).length]);
  } else facts.push(["Scores", "None kept, just bragging rights"]);
  paint($("game-facts"), facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(""));
}

// ---------- Alerts ----------

function toast(title, text = "", tone = "gold") {
  const t = document.createElement("div");
  t.className = `toast toast-${tone}`;
  t.innerHTML = `<strong>${esc(title)}</strong>${text ? `<span>${esc(text)}</span>` : ""}`;
  // An open dialog covers the page, so toasts move inside it.
  const host = document.querySelector("dialog[open]") || document.body;
  const box = $("toasts");
  if (box.parentElement !== host) host.append(box);
  box.append(t);
  setTimeout(() => t.remove(), 4600);
}

async function notify(title, body, tone, tag) {
  toast(title, body, tone);
  if (!state.alerts || !("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body, tag, icon: "./assets/icon-192.png", badge: "./assets/icon-192.png", data: { url: "./" } };
  try { state.sw ? await state.sw.showNotification(title, opts) : new Notification(title, opts); } catch { /* the toast already showed */ }
}

function renderAlertsButton() {
  const granted = "Notification" in window && Notification.permission === "granted";
  $("alerts-label").textContent = state.alerts ? (granted ? "Alerts on" : "In-page alerts on") : "Live alerts";
}

async function toggleAlerts() {
  if (state.alerts) {
    state.alerts = false;
    toast("Alerts off", "You won't get pings from the stall.");
  } else {
    let granted = false;
    if ("Notification" in window && Notification.permission !== "denied") {
      try { granted = (await Notification.requestPermission()) === "granted"; } catch { /* unsupported */ }
    }
    state.alerts = true;
    toast("Alerts on", granted ? "We'll ping you about new records and sold-out snacks while this page is open." : "You'll see new records and sold-out snacks here while this page is open.", "teal");
  }
  localStorage.setItem("overdrive.alerts", state.alerts);
  renderAlertsButton();
}

function spotChanges() {
  const now = {
    best: Object.fromEntries(games("high-score").map((g) => [g.id, best(g.id)])),
    stock: Object.fromEntries(Object.entries(state.data.menu).map(([id, m]) => [id, m.status])),
    said: Number(state.data.announcement?.timestamp) || 0
  };
  const old = state.seen;
  state.seen = now;
  if (!old) return;
  for (const [id, status] of Object.entries(now.stock)) {
    if (status === "out_of_stock" && old.stock[id] && old.stock[id] !== status) notify(`${state.data.menu[id].name} is sold out`, "", "crimson", `stock-${id}`);
  }
  for (const [id, top] of Object.entries(now.best)) {
    if (!top || top.score <= (old.best[id]?.score ?? 0)) continue;
    const text = `${game(id).name}: ${top.score} by ${nameOf(top)}`;
    $("record-banner-text").textContent = text;
    show($("record-banner"), true);
    notify("New high score!", text, "gold", `record-${id}`);
    confetti(document.querySelector(`[data-filter="${CSS.escape(id)}"]`), 60);
    if (id === "basketball") bump($("hero-record"));
  }
  if (now.said > old.said) notify("From the stall", state.data.announcement.message, "crimson", "announcement");
}

// ---------- Stall admin ----------

const del = (kind, id) => `<button type="button" class="btn btn-crimson btn-sm" data-act="delete" data-kind="${kind}" data-id="${esc(id)}">Delete</button>`;

function renderAdmin() {
  const dash = state.isAdmin;
  const configured = Boolean(state.auth);
  show($("admin-setup"), !configured);
  show($("login-form"), configured && !state.user);
  show($("admin-pending"), configured && state.user && !dash);
  show($("admin-dash"), configured && dash);
  show($("google-btn"), CFG.googleSignIn === true);
  $("admin-status").textContent = !configured ? "Not connected yet" : state.user ? `Signed in as ${state.user.email}` : "Sign in to run the stall.";
  if (!configured) {
    paint($("admin-setup"), state.error
      ? `<p><strong>Firebase isn't responding.</strong></p><p>${esc(state.error)}</p>`
      : `<p><strong>Connect Firebase to go live.</strong></p><p>Paste your Firebase web app values into <code>config.js</code>. <a href="https://github.com/HayMayia/OVERDRIVE/blob/arena/0ad875b1-overdrive/SETUP.md">SETUP.md</a> walks through every click.</p>`);
  }
  if (state.user) $("admin-uid").textContent = state.user.uid;
  if (!dash) return;

  show($("starter"), isEmptyDb());

  paint($("admin-menu"), byOrder(state.data.menu).map((m) => `
    <div class="admin-row"><div><b>${esc(m.name)}</b><small>${esc(m.description)}</small></div>
      <div class="row">
        <div class="seg seg-stock" role="group" aria-label="Stock for ${esc(m.name)}">${Object.entries(STOCK).map(([k, v]) => `<button type="button" class="s-${k}" data-act="stock" data-id="${esc(m.id)}" data-v="${k}" data-k="s-${esc(m.id)}-${k}" aria-pressed="${m.status === k}">${v}</button>`).join("")}</div>
        <form class="price-edit" data-price="menu/${esc(m.id)}"><span>${esc(CUR)}</span><input name="price" type="number" min="0" max="10000" step="1" required value="${esc(m.price)}" aria-label="Price for ${esc(m.name)}"><button class="btn btn-gold btn-sm">Save</button></form>
        ${del("menu", m.id)}
      </div></div>`).join(""));

  paint($("admin-games"), byOrder(state.data.games).map((g) => `
    <div class="admin-row${g.active === false ? " is-hidden" : ""}"><div><b>${esc(g.name)}</b><small>${g.active === false ? "Hidden from visitors" : esc(g.tagline)}</small></div>
      <div class="row">
        <select data-mode="${esc(g.id)}" aria-label="How ${esc(g.name)} is tracked">${Object.entries(MODES).map(([k, v]) => `<option value="${k}"${g.mode === k ? " selected" : ""}>${v}</option>`).join("")}</select>
        <form class="price-edit" data-price="games/${esc(g.id)}"><span>${esc(CUR)}</span><input name="price" type="number" min="0" max="10000" step="1" value="${esc(g.price ?? "")}" placeholder="None" aria-label="Price per play for ${esc(g.name)}"><button class="btn btn-gold btn-sm">Save</button></form>
        <button type="button" class="btn btn-surface btn-sm" data-act="toggle" data-id="${esc(g.id)}">${g.active === false ? "Show" : "Hide"}</button>
        ${del("games", g.id)}
      </div></div>`).join(""));

  const tracked = byOrder(state.data.games).filter((g) => g.mode !== "none");
  const sel = $("result-game");
  const keep = sel.value;
  paint(sel, tracked.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join(""));
  if (tracked.some((g) => g.id === keep)) sel.value = keep;
  syncResultForm();

  const note = (id) => (state.notes[id] ? `<small>Note: ${esc(state.notes[id])}</small>` : "");
  const rows = [
    ...Object.entries(state.data.scores).map(([id, s]) => ({ id, kind: "scores", at: s.timestamp, title: `${esc(nameOf(s))}: ${Number(s.score) || 0}`, sub: `${esc(state.data.games[s.game]?.name || s.game)}, ${when(s.timestamp)}` })),
    ...Object.entries(state.data.winners).map(([id, w]) => ({ id, kind: "winners", at: w.timestamp, title: `${esc(nameOf(w))}: ${esc(w.reward)}`, sub: `${esc(state.data.games[w.game]?.name || w.game)}, ${plural(Number(w.tries) || 1, "try", "tries")}, ${when(w.scoredAt)}` }))
  ].sort((a, b) => b.at - a.at);
  paint($("admin-results"), rows.slice(0, 100).map((r) => `
    <div class="admin-row"><div><b>${r.title}</b><small>${r.sub}</small>${note(r.id)}</div>
    <div class="row"><button type="button" class="btn btn-surface btn-sm" data-act="edit" data-kind="${r.kind}" data-id="${esc(r.id)}">Edit</button>${del(r.kind, r.id)}</div></div>`).join("") || `<p class="empty">Results you add show up here.</p>`);
}

function syncResultForm() {
  const f = $("result-form");
  const g = state.data.games[$("result-game").value];
  const mode = g?.mode;
  f.querySelectorAll("[data-for]").forEach((el) => {
    const on = el.dataset.for === mode;
    show(el, on);
    el.querySelector("input").disabled = !on;
    el.querySelector("input").required = on;
  });
  $("result-game").disabled = Boolean(state.editing);
  $("result-title").textContent = state.editing ? "Edit result" : mode === "winners" ? "Add a prize winner" : "Add a high score";
  $("result-save").disabled = !g;
  show($("result-cancel"), Boolean(state.editing));
  show($("note-field"), f.anon.checked);
  if (!f.scoredAt.value) f.scoredAt.value = localInput();
}

function resetResultForm() {
  const f = $("result-form");
  const keep = $("result-game").value;
  f.reset();
  state.editing = null;
  if (keep) $("result-game").value = keep;
  f.scoredAt.value = localInput();
  show($("result-error"), false);
  syncResultForm();
}

function editResult(kind, id) {
  const r = state.data[kind][id];
  if (!r) return;
  const f = $("result-form");
  f.reset();
  state.editing = { kind, id };
  $("result-game").value = r.game;
  f.anon.checked = Boolean(r.isAnonymous);
  f.player.value = r.isAnonymous ? "" : r.player;
  f.note.value = state.notes[id] || "";
  if (kind === "scores") f.score.value = r.score;
  else { f.tries.value = r.tries; f.scoredAt.value = localInput(Number(r.scoredAt)); f.reward.value = r.reward; }
  syncResultForm();
  f.scrollIntoView({ block: "nearest" });
}

const ref = (path) => state.db.ref(path);
async function save(work, ok) {
  try {
    await work();
    if (ok) toast(ok, "", "teal");
    return true;
  } catch (err) {
    const denied = /permission/i.test(`${err?.code} ${err?.message}`);
    toast("That didn't save", denied ? "Firebase refused the change. Publish the latest database.rules.json and check this account is under admins." : err?.message || "Check your connection and try again.", "crimson");
    return false;
  }
}

function bindAdmin() {
  // Eight quick taps on the header logo opens the panel. So does #admin.
  let taps = 0, timer = 0;
  $("brand").addEventListener("click", (e) => {
    e.preventDefault();
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 3500);
    bump($("brand"));
    if (++taps >= 8) { taps = 0; openAdmin(); } else scrollTo({ top: 0, behavior: "smooth" });
  });
  addEventListener("hashchange", () => { if (location.hash === "#admin") openAdmin(); });
  $("admin-dialog").addEventListener("close", () => { if (location.hash === "#admin") history.replaceState(null, "", location.pathname + location.search); });

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    show($("login-error"), false);
    try {
      await state.auth.signInWithEmailAndPassword($("login-email").value.trim(), $("login-password").value);
      $("login-password").value = "";
    } catch (err) { loginError(err); }
  });
  $("google-btn").addEventListener("click", async () => {
    show($("login-error"), false);
    try { await state.auth.signInWithPopup(new window.firebase.auth.GoogleAuthProvider()); } catch (err) { loginError(err); }
  });
  $("copy-uid").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(state.user.uid); toast("ID copied", "Paste it under admins in Firebase.", "teal"); }
    catch { getSelection().selectAllChildren($("admin-uid")); toast("Press copy on your keyboard", "The ID is selected."); }
  });

  const dlg = $("admin-dialog");
  dlg.addEventListener("click", (e) => {
    if (e.target.closest("[data-signout]")) state.auth.signOut();
    const tab = e.target.closest("[data-tab]");
    if (tab) {
      dlg.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b === tab));
      dlg.querySelectorAll("[data-panel]").forEach((p) => show(p, p.dataset.panel === tab.dataset.tab));
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const { act, id, kind, v } = b.dataset;
    if (act === "stock") save(() => ref(`menu/${id}/status`).set(v), `Marked ${STOCK[v].toLowerCase()}`);
    if (act === "toggle") save(() => ref(`games/${id}/active`).set(state.data.games[id].active === false));
    if (act === "edit") editResult(kind, id);
    if (act === "delete") {
      if (!b.dataset.sure) {
        b.dataset.sure = "1";
        b.textContent = "Tap again";
        setTimeout(() => { delete b.dataset.sure; b.textContent = "Delete"; }, 3000);
        return;
      }
      if (state.editing?.id === id) resetResultForm();
      save(async () => {
        await ref(`${kind}/${id}`).remove();
        if (kind === "scores" || kind === "winners") await ref(`adminNotes/${id}`).remove();
      }, "Deleted");
    }
  });
  dlg.addEventListener("change", (e) => {
    const mode = e.target.closest("[data-mode]");
    if (mode) { mode.blur(); save(() => ref(`games/${mode.dataset.mode}/mode`).set(mode.value), "Tracking updated"); }
  });
  dlg.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-price]");
    if (!f) return;
    e.preventDefault();
    const raw = f.price.value.trim();
    document.activeElement?.blur();
    save(() => ref(`${f.dataset.price}/price`).set(raw === "" ? null : Number(raw)), raw === "" ? "Price removed" : "Price saved");
  });

  $("starter-btn").addEventListener("click", () => save(() => Promise.all([ref("games").set(state.starter.games), ref("menu").set(state.starter.menu)]), "Games and menu loaded"));

  $("add-snack").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.name.value.trim();
    const id = freeId("menu", name, "snack");
    if (name && await save(() => ref(`menu/${id}`).set({ name, price: Number(f.price.value), description: f.description.value.trim(), status: "in_stock", order: nextOrder("menu") }), `${name} is on the menu`)) f.reset();
  });
  $("add-game").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.elements.name.value.trim();
    const id = freeId("games", name, "game");
    if (name && await save(() => ref(`games/${id}`).set({ name, source: "manual", mode: f.mode.value, tagline: f.tagline.value.trim(), active: true, order: nextOrder("games") }), `${name} is on the board`)) f.reset();
  });
  $("announce-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = e.target.message.value.trim();
    if (message && await save(() => ref("announcement").set({ message, timestamp: Date.now() }))) e.target.reset();
  });
  $("announce-clear").addEventListener("click", () => save(() => ref("announcement").remove(), "Banner cleared"));

  const form = $("result-form");
  $("result-game").addEventListener("change", syncResultForm);
  form.anon.addEventListener("change", syncResultForm);
  $("result-cancel").addEventListener("click", resetResultForm);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const gameId = $("result-game").value;
    const kind = state.data.games[gameId]?.mode === "winners" ? "winners" : "scores";
    const id = state.editing?.id || uid(kind[0]);
    const old = state.editing ? state.data[kind][id] : null;
    const typed = form.player.value.trim();
    const anon = form.anon.checked || !typed;
    const entry = { game: gameId, player: anon ? "Anonymous" : typed, isAnonymous: anon, timestamp: Number(old?.timestamp) || Date.now() };
    if (kind === "winners") {
      const at = new Date(form.scoredAt.value).getTime();
      const reward = form.reward.value.trim();
      const problem = !reward ? "Enter the reward they won." : !(at > 0) ? "Enter when they won." : "";
      $("result-error").textContent = problem;
      show($("result-error"), Boolean(problem));
      if (problem) return;
      Object.assign(entry, { tries: Number(form.tries.value), scoredAt: at, reward });
    } else Object.assign(entry, { score: Number(form.score.value), source: old?.source || "admin" });
    const note = anon ? form.note.value.trim() || (form.anon.checked ? typed : "") : "";
    if (await save(async () => { await ref(`${kind}/${id}`).set(entry); await ref(`adminNotes/${id}`).set(note || null); }, old ? "Result updated" : "Result added")) resetResultForm();
  });
}

const nextOrder = (path) => Math.max(0, ...Object.values(state.data[path]).map((x) => Number(x.order) || 0)) + 1;
const freeId = (path, name, prefix) => { const s = slug(name); return s && !state.data[path][s] ? s : uid(prefix); };

function openAdmin() {
  $("game-dialog").close();
  if (!$("admin-dialog").open) $("admin-dialog").showModal();
  renderAdmin();
}

function loginError(err) {
  $("login-error").textContent = {
    "auth/invalid-credential": "That email and password don't match. Try again.",
    "auth/wrong-password": "That email and password don't match. Try again.",
    "auth/user-not-found": "That email and password don't match. Try again.",
    "auth/invalid-email": "That doesn't look like an email address.",
    "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/popup-closed-by-user": "The Google window closed before you finished.",
    "auth/operation-not-allowed": "This sign-in method is off. Turn it on in Firebase, under Authentication > Sign-in method.",
    "auth/unauthorized-domain": `Add ${location.hostname} in Firebase, under Authentication > Settings > Authorized domains.`
  }[err?.code] || err?.message || "Sign-in failed. Try again.";
  show($("login-error"), true);
}

// ---------- Firebase ----------

const isSet = (v) => Boolean(v) && !String(v).includes("YOUR_");
const loadScript = (src) => new Promise((ok, fail) => {
  const s = Object.assign(document.createElement("script"), { src, onload: ok, onerror: () => fail(new Error("Could not load Firebase. Check your internet connection.")) });
  document.head.append(s);
});

async function connect() {
  const fb = CFG.firebase || {};
  if (!isSet(fb.apiKey)) { state.link = "off"; renderAll(); return; }
  if (!isSet(fb.databaseURL)) {
    fail("databaseURL is missing from config.js. Copy it from the top of the Realtime Database page in Firebase.");
    return;
  }
  try {
    if (!window.firebase) {
      await loadScript(`${SDK}firebase-app-compat.js`);
      await Promise.all([loadScript(`${SDK}firebase-auth-compat.js`), loadScript(`${SDK}firebase-database-compat.js`)]);
    }
    window.firebase.initializeApp(fb);
    state.db = window.firebase.database();
    state.auth = window.firebase.auth();
  } catch (err) { fail(err.message); return; }

  const waiting = new Set(Object.keys(state.data));
  for (const key of Object.keys(state.data)) {
    ref(key).on("value", (snap) => {
      state.data[key] = snap.val() || (key === "announcement" ? null : {});
      waiting.delete(key);
      if (waiting.size) return;
      state.link = "live";
      state.error = "";
      spotChanges();
      renderAll();
    }, (err) => fail(`${err.message}. Publish database.rules.json in Firebase, then reload.`));
  }

  let offAdmin = () => {};
  state.auth.onAuthStateChanged((user) => {
    offAdmin();
    Object.assign(state, { user, isAdmin: false, notes: {} });
    renderAdmin();
    if (!user) return;
    const seat = ref(`admins/${user.uid}`);
    const notes = ref("adminNotes");
    const onSeat = seat.on("value", (snap) => {
      state.isAdmin = snap.val() === true;
      notes.off();
      if (state.isAdmin) notes.on("value", (n) => { state.notes = n.val() || {}; renderAdmin(); }, () => {});
      renderAdmin();
    }, () => { state.isAdmin = false; renderAdmin(); });
    offAdmin = () => { seat.off("value", onSeat); notes.off(); };
  });
  renderAdmin();

  // Weak signal at the stall is likely, so say so instead of looking frozen.
  setTimeout(() => { if (state.link === "connecting") { state.link = "error"; state.error = "The database didn't answer. Check databaseURL in config.js."; renderAll(); } }, 12000);
}

function fail(message) {
  state.link = "error";
  state.error = message;
  console.error(`OVERDRIVE: ${message}`);
  renderAll();
}

// ---------- Boot ----------

function renderAll() {
  renderHeader();
  renderGames();
  renderSnacks();
  renderScores();
  renderWinners();
  if ($("game-dialog").open) renderGameFacts();
  renderAdmin();
}

function isBackdrop(e) {
  if (!e.target.matches("dialog")) return false;
  const r = e.target.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

function bindPublic() {
  document.addEventListener("click", (e) => {
    const t = e.target;
    const open = t.closest("[data-open-game]");
    if (open) openGame(open.dataset.openGame);
    if (t.closest("[data-close-dialog]") || isBackdrop(e)) t.closest("dialog").close();
    const step = t.closest("[data-tray]");
    if (step) {
      const id = step.dataset.tray;
      state.tray[id] = Math.min(20, Math.max(0, (state.tray[id] || 0) + Number(step.dataset.step)));
      renderSnacks();
    }
    if (t.closest("[data-clear-tray]")) { state.tray = {}; renderSnacks(); }
    const f = t.closest("[data-filter]");
    if (f) {
      state.filter = state.filter === f.dataset.filter ? "all" : f.dataset.filter;
      state.showAll = false;
      renderScores();
    }
    const s = t.closest("[data-sort]");
    if (s) {
      state.sort = s.dataset.sort;
      document.querySelectorAll("[data-sort]").forEach((b) => b.setAttribute("aria-pressed", b === s));
      renderScores();
    }
    const close = t.closest("[data-close]");
    if (close) {
      show($(close.dataset.close), false);
      if (close.dataset.close === "announcement-banner") state.hiddenAnnouncement = state.data.announcement?.timestamp;
    }
  });
  $("show-all").addEventListener("click", () => { state.showAll = true; renderScores(); });
  $("hero-record").addEventListener("click", () => openGame("basketball"));
  $("alerts-btn").addEventListener("click", toggleAlerts);
  $("game-dialog").addEventListener("close", () => { stopGame?.(); stopGame = null; });
  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("close", () => { if (d.contains($("toasts"))) document.body.append($("toasts")); }));
  addEventListener("scroll", () => $("site-header").classList.toggle("scrolled", scrollY > 18), { passive: true });

  const links = [...document.querySelectorAll(".tabbar a, .header-nav a")];
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => (a.hash === `#${e.target.id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  }), { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll("main .section, .hero").forEach((s) => io.observe(s));
}

async function boot() {
  document.querySelectorAll(".cur").forEach((el) => { el.textContent = CUR; });
  initSnow($("snow-canvas"), $("snow-toggle"));
  initPlaque($("plaque"));
  bindPublic();
  bindAdmin();
  renderAlertsButton();
  renderDay();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").then((r) => { state.sw = r; }).catch(() => {});
  try { state.starter = await (await fetch("./database.seed.json")).json(); } catch { /* the live database fills the board instead */ }
  renderAll();
  initReveal(document.querySelectorAll("main .section"));
  if (location.hash === "#admin") openAdmin();
  else if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  connect();
}
boot();
