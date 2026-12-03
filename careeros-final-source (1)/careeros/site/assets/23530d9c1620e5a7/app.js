// CareerOS — application shell and views.
import * as K from "./kernel.js";
import { ROLES, SKILLS, TAGS, CIRCLES, ZONES, TYPES, OPPORTUNITIES, AGENT_PROMPTS, PROGRESS_QUESTIONS } from "./data.js";
import { gradeEvidence } from "./rubric.js";
import { STATE_KEY, loadState, saveState, decodeShareToken } from "./state.js";
import { reducedMotion, captureFocus, restoreFocus, setOverlay, trapFocus } from "./ui.js";
import { requestRemoteReply } from "./agent-request.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY = STATE_KEY;
const remoteAgentEnabled = document.querySelector('meta[name="careeros-remote-agent"]')?.content === "enabled";

/* ---------------- state ---------------- */

function seed() {
  const s = K.emptyState();
  s.student = { name: "Ananya Reddy", branch: "B.Tech CSE", year: 3, college: "ACE Engineering College", city: "Hyderabad" };
  s.goal = "data_analyst";
  s.ikigai = { love: ["l_patterns", "l_explain"], good: ["g_math", "g_comm"], needs: ["n_access", "n_smallbiz"], paid: ["p_analytics"] };
  s.notes = {
    love: ["I keep opening spreadsheets to find patterns in college attendance data", "Explaining a chart to a friend until it finally clicks for them"],
    good: ["Math and logic were never the problem — probability is my strongest paper"],
    needs: ["Students in my college have nobody to tell them what to actually learn"],
    paid: ["Data and analytics roles are the ones I keep applying to"]
  };
  s.claims = { sql: 3, python: 2, statistics: 1, dataviz: 2, excel: 2, storytelling: 1 };
  const d = n => new Date(Date.now() - n * 86400000).toISOString();
  s.ledger = [
    { id: "e1", title: "Kirana sales dashboard", type: "project", url: "https://github.com/ananya/kirana-dashboard", skills: ["dataviz", "excel"], score: 78, at: d(22), verdict: "Solid", rubric: [["Problem clarity", 82], ["Technical depth", 74], ["Evidence quality", 76], ["Communication", 80]] },
    { id: "e2", title: "Attendance data cleanup scripts", type: "project", url: "https://github.com/ananya/attendance-scripts", skills: ["python"], score: 66, at: d(14), verdict: "Acceptable", rubric: [["Problem clarity", 70], ["Technical depth", 64], ["Evidence quality", 62], ["Communication", 68]] },
    { id: "e3", title: "SQL 50-query challenge", type: "quiz", url: "https://leetcode.com/ananya", skills: ["sql"], score: 58, at: d(6), verdict: "Weak", rubric: [["Problem clarity", 60], ["Technical depth", 55], ["Evidence quality", 58], ["Communication", 59]] }
  ];
  s.seen = { onboarded: false, published: true, discoverStep: "map", focus: "love" };
  return s;
}

function load() {
  try { return loadState(localStorage, seed()); } catch { return seed(); }
}
let S = load();
let sharedMode = false;
function save() {
  try {
    if (!saveState(localStorage, S)) toast("This browser could not save your update. Keep this tab open; storage may be full or disabled.", 4500);
  } catch { toast("Browser storage is unavailable; changes remain in this tab only.", 4500); }
}

/* ---------------- first run: registration, then the black ikigai ---------------- */

function shell(on) {
  const app = $("#app"), boot = $("#boot");
  if (app) app.hidden = !on;
  if (boot) boot.hidden = on;
  document.body.classList.toggle("booting", !on);
}

/* ---------------- splash: name + shloka, 5 seconds ---------------- */

let splashShowing = false;
let splashTimer = null;

function endSplash() {
  clearTimeout(splashTimer);
  splashShowing = false;
  render(false);
}

/** ?reset=1 wipes this browser's saved profile and starts at the splash. */
function maybeReset() {
  let wants = false;
  try { wants = new URLSearchParams(location.search).get("reset") === "1"; } catch {}
  if (!wants) return false;
  try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch {}
  try { history.replaceState(null, "", location.pathname + location.hash); } catch {}
  return true;
}

function renderSplash() {
  shell(false);
  splashShowing = true;
  const boot = $("#boot");
  boot.className = "boot splash";
  boot.innerHTML = `<div class="splash-wrap">
    <div class="splash-inner">
      <p class="splash-kicker">An operating system for the years after the degree</p>
      <h1 class="splash-brand">Career<span>OS</span></h1>
      <div class="splash-sloka">
        <p class="sloka-dev" lang="sa">कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।<br>मा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि॥</p>
        <p class="sloka-tr">karmaṇy-evādhikāras te mā phaleṣu kadācana<br>mā karma-phala-hetur bhūr mā te saṅgo 'stvakarmaṇi</p>
        <p class="sloka-en">You have a right to your actions alone — never to their fruits. Let not the result be your motive, and let not your attachment be to inaction.</p>
        <p class="sloka-src">Bhagavad Gītā · 2.47</p>
      </div>
    </div>
    <button class="splash-skip" data-act="skip-splash" type="button">Skip intro</button>
    <div class="splash-bar"><i></i></div>
  </div>`;
  $("#boot [data-act='skip-splash']").onclick = endSplash;
  splashTimer = setTimeout(endSplash, 2600);
}

function beginKernel(d) {
  const st = K.emptyState();
  st.student = { name: d.name, branch: d.branch, year: d.year, college: d.college, city: d.city };
  st.goal = "";
  st.notes = { love: [], good: [], needs: [], paid: [] };
  st.ikigai = { love: [], good: [], needs: [], paid: [] };
  st.seen = { onboarded: true, intro: true, discoverStep: "map", focus: "love", published: false };
  S = st;
  save();
  render(false);
}

function enterApp() {
  S.seen.intro = false;
  if (!S.seen.discoverStep) S.seen.discoverStep = "map";
  save();
  if (location.hash !== "#/discover") location.hash = "#/discover";
  render();
}

function renderEnroll() {
  shell(false);
  const boot = $("#boot");
  boot.className = "boot";
  boot.innerHTML = `<div class="enr-wrap">
    <header class="enr-top"><span class="mono">CareerOS / registration</span><span class="mono dim">career OS v1.0 · local · no account</span></header>
    <div class="enr-body">
      <div class="enr-left">
        <p class="card-kicker">Admission 00 · any stream</p>
        <h2 class="enr-h">You are not<br>behind.<br><em>You are unread.</em></h2>
        <p class="enr-lede">Engineering, commerce, arts, science, law, design, health — every field. This asks five facts, then four questions, then computes your gaps from evidence instead of adjectives.</p>
        <ol class="enr-steps">
          <li><span>01</span>Register. Five fields. No password, no email.</li>
          <li><span>02</span>Read the ikigai. Four circles, one honest verdict.</li>
          <li><span>03</span>Choose a path. Twenty-four careers, ranked from your answers.</li>
          <li><span>04</span>Work the roadmap. Only evidence moves the score.</li>
        </ol>
      </div>
      <form class="enr-form" id="enrollForm" autocomplete="off" novalidate>
        <div class="field"><label for="eName">01 · Your name</label><input class="input" id="eName" name="name" maxlength="40" placeholder="What should CareerOS call you?" required /></div>
        <div class="grid g2">
          <div class="field"><label for="eBranch">02 · Degree / stream</label><input class="input" id="eBranch" maxlength="40" placeholder="B.Tech CSE, B.Com, BA English…" /></div>
          <div class="field"><label for="eYear">03 · Year</label><select class="input" id="eYear">${[1, 2, 3, 4, 5].map(y => `<option value="${y}"${y === 2 ? " selected" : ""}>Year ${y}</option>`).join("")}<option value="6">Graduated</option></select></div>
        </div>
        <div class="field"><label for="eCollege">04 · College / university</label><input class="input" id="eCollege" maxlength="60" placeholder="Your college, or the one you graduated from" /></div>
        <div class="field"><label for="eCity">05 · City</label><input class="input" id="eCity" maxlength="40" placeholder="Where you are based" /></div>
        <div class="enr-actions">
          <button class="btn primary lg" type="submit">Create my CareerOS<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>
          <button class="btn ghost" type="button" id="demoBtn">Or open the demo student</button>
        </div>
        <p class="tiny dim">Your direction is chosen next, from your four circles — not from a dropdown. Stored in this browser only.</p>
      </form>
    </div>
  </div>`;

  $("#demoBtn").onclick = () => {
    S = seed();
    S.seen.onboarded = true;
    S.seen.intro = true;
    save();
    render();
  };
  $("#enrollForm").onsubmit = e => {
    e.preventDefault();
    const name = (($("#eName").value || "").trim()).slice(0, 40);
    if (name.length < 2) { toast("Your name is the first field CareerOS actually needs."); $("#eName").focus(); return; }
    beginKernel({
      name,
      branch: (($("#eBranch").value || "").trim()).slice(0, 40),
      year: Number($("#eYear").value) || 2,
      college: (($("#eCollege").value || "").trim()).slice(0, 60),
      city: (($("#eCity").value || "").trim()).slice(0, 40)
    });
  };
  setTimeout(() => { const n = $("#eName"); if (n) n.focus(); }, 60);
}

function introSvg() {
  const c = { love: [380, 262], good: [250, 400], needs: [510, 400], paid: [380, 538] };
  const labels = [
    { k: "love", x: 380, y: 108, anchor: "middle" },
    { k: "good", x: 120, y: 404, anchor: "middle" },
    { k: "needs", x: 640, y: 404, anchor: "middle" },
    { k: "paid", x: 380, y: 720, anchor: "middle" }
  ];
  return `<svg class="imap" viewBox="0 0 760 792" role="img" aria-label="The four ikigai circles">
    ${["love", "good", "needs", "paid"].map((k, i) => `<circle class="imap-c" cx="${c[k][0]}" cy="${c[k][1]}" r="200" fill="${CIRCLES[k].color}" fill-opacity=".05" stroke="${CIRCLES[k].color}" stroke-width="1.2" style="animation-delay:${(i * 0.16).toFixed(2)}s"/>`).join("")}
    ${labels.map(l => `<text class="imap-label" x="${l.x}" y="${l.y}" text-anchor="${l.anchor}" fill="${CIRCLES[l.k].color}" letter-spacing=".24em">${CIRCLES[l.k].label}</text>`).join("")}
    <circle cx="380" cy="400" r="56" fill="#000" stroke="rgba(244,244,239,.3)"/>
    <text x="380" y="396" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" letter-spacing=".28em" fill="#8b8b81">IKIGAI</text>
    <text x="380" y="414" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8" letter-spacing=".16em" fill="#4f4f48">FOUR INPUTS</text>
  </svg>`;
}

function renderIntro() {
  shell(false);
  const boot = $("#boot");
  boot.className = "boot";
  const first = (S.student.name || "there").split(" ")[0];
  boot.innerHTML = `<div class="intro-wrap">
    <div class="intro-main">
      <div class="intro-copy">
        <p class="card-kicker">${esc(first)} · before any roadmap</p>
        <h2>Four circles.<br><em>One honest read.</em></h2>
        <p>Every career decision is an intersection of four things: what you love, what you are good at, what the world needs, and what someone will pay for. Most people answer one and guess the rest.</p>
        <button class="btn primary lg" data-act="enter-app">Enter CareerOS<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>
      </div>
      <div class="intro-map">${introSvg()}</div>
    </div>
  </div>`;
  $("#boot [data-act='enter-app']").onclick = enterApp;
}

/* ---------------- ui utils ---------------- */

function toast(text, ms = 2600) {
  const wrap = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg><span></span>`;
  // Callers pass plain strings: building this with innerHTML was an injection sink.
  el.lastChild.textContent = text;
  el.setAttribute("role", "status");
  wrap.appendChild(el);
  setTimeout(() => { el.style.transition = "opacity .3s,transform .3s"; el.style.opacity = "0"; el.style.transform = "translateY(6px)"; setTimeout(() => el.remove(), 320); }, ms);
}

function animateNum(el, to, dur = 700) {
  if (!el) return;
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  if (from === to || reducedMotion(window)) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = t => {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function ring(pct) {
  const r = 46, c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return `<div class="ring-wrap">
    <svg width="118" height="118" viewBox="0 0 118 118">
      <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2ba98c"/><stop offset="55%" stop-color="#5ee7c4"/><stop offset="100%" stop-color="#e9c46a"/>
      </linearGradient></defs>
      <circle class="ring-bg" cx="59" cy="59" r="${r}"/>
      <circle class="ring-fg" cx="59" cy="59" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${off.toFixed(1)}"/>
    </svg>
    <div class="ring-center"><b data-count="${pct}">0</b><span>readiness</span></div>
  </div>`;
}

function mountRing() {
  requestAnimationFrame(() => {
    const fg = $(".ring-fg"), num = $(".ring-center b");
    if (fg) fg.style.strokeDashoffset = fg.dataset.off;
    if (num) animateNum(num, Number(num.dataset.count));
  });
}

function levelDots(skill, max = 3) {
  const claimed = S.claims[skill] || 0, ver = K.verifiedLevel(S, skill);
  return `<div class="levels" title="claimed ${claimed}, verified ${ver}">${Array.from({ length: max }, (_, i) => {
    const n = i + 1;
    if (n <= ver) return `<i class="on"></i>`;
    if (n <= claimed) return `<i class="claim"></i>`;
    return `<i></i>`;
  }).join("")}</div>`;
}

function topbar() {
  const r = K.readiness(S);
  $("#readyNum").textContent = r.score;
  const pill = $("#readyPill");
  pill.style.borderColor = r.score >= 70 ? "rgba(94,231,196,.4)" : r.score >= 40 ? "rgba(240,180,94,.35)" : "rgba(240,112,95,.35)";
  $("#agentHint").textContent = r.gaps.length ? `Next: ${r.gaps[0].name}` : "You're ready to apply";
  const sbRole = $("#sbRole"), sbScore = $("#sbScore"), sbEvidence = $("#sbEvidence"), sbGaps = $("#sbGaps");
  if (sbRole) sbRole.textContent = S.goal ? ROLES[S.goal].name : "no path";
  if (sbScore) sbScore.textContent = r.score + "%";
  if (sbEvidence) sbEvidence.textContent = String(S.ledger.length);
  if (sbGaps) sbGaps.textContent = String(r.gaps.length);
  const st = S.student;
  const yearLabel = st.year === 6 ? "GRADUATED" : `YEAR ${st.year}`;
  $("#studentChip").innerHTML = `<span class="avatar">${esc((st.name || "YO").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase())}</span>
    <span><b>${esc(st.name || "Set your profile")}</b><i>${esc(st.branch || "stream not set")} · ${yearLabel} · ${esc(S.goal ? ROLES[S.goal].name : "NO PATH")}</i></span>`;
}

/* ---------------- ikigai ---------------- */

const IK = { r: 200, c: { love: [380, 262], good: [250, 400], needs: [510, 400], paid: [380, 538] } };

const NOTE_HINT = {
  love: "What do you do when nobody is making you?",
  good: "What comes easily to you that others find hard?",
  needs: "What problem makes you restless?",
  paid: "What would someone actually pay you for?"
};

function ikigaiSvg(rep) {
  const reps = rep || K.ikigaiReport(S);
  const focus = S.seen.focus || "love";
  const circ = k => {
    const [cx, cy] = IK.c[k], col = CIRCLES[k].color, c = reps.circles[k];
    const filled = c.entries.length > 0 || c.tags.length > 0;
    const isFocus = focus === k;
    return `<circle class="hit${isFocus ? " act" : ""}" data-act="focus-circle" data-circle="${k}" cx="${cx}" cy="${cy}" r="${IK.r}" fill="${col}" fill-opacity="${filled ? 0.18 : 0.09}" stroke="${col}" stroke-opacity="${isFocus ? 0.95 : filled ? 0.68 : 0.3}" stroke-width="${isFocus ? 2.2 : 1.2}" style="mix-blend-mode:screen"/>`;
  };
  const labels = [
    { k: "love", x: 380, y: 116, anchor: "middle" },
    { k: "good", x: 132, y: 400, anchor: "middle" },
    { k: "needs", x: 628, y: 400, anchor: "middle" },
    { k: "paid", x: 380, y: 704, anchor: "middle" }
  ];
  const inters = [
    { label: "PASSION", x: 292, y: 322 }, { label: "MISSION", x: 468, y: 322 },
    { label: "PROFESSION", x: 288, y: 478 }, { label: "VOCATION", x: 472, y: 478 }
  ];
  const r = K.readiness(S);
  return `<svg id="ikigai" class="ikigai-svg" viewBox="0 0 760 792" role="img" aria-label="Ikigai map: love, skill, need and market">
    <defs><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter></defs>
    <circle cx="380" cy="400" r="250" fill="rgba(94,231,196,.05)" filter="url(#soft)"/>
    ${reps.order.map(circ).join("")}
    ${labels.map(l => {
      const c = reps.circles[l.k];
      return `<text x="${l.x}" y="${l.y}" text-anchor="${l.anchor}" font-family="Inter,Segoe UI,sans-serif" font-size="14.5" font-weight="600" fill="${CIRCLES[l.k].color}" fill-opacity=".95" letter-spacing=".05em">${CIRCLES[l.k].label.toUpperCase()}</text>
      <text x="${l.x}" y="${l.y + 16}" text-anchor="${l.anchor}" font-family="ui-monospace,monospace" font-size="9" fill="#8b94a1" fill-opacity=".85" letter-spacing=".1em">${c.entries.length} ${c.entries.length === 1 ? "NOTE" : "NOTES"} · ${c.tags.length} ${c.tags.length === 1 ? "SIGNAL" : "SIGNALS"}</text>`;
    }).join("")}
    ${inters.map(i => `<text x="${i.x}" y="${i.y}" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="8.5" fill="#c9d1db" fill-opacity=".62" letter-spacing=".2em">${i.label}</text>`).join("")}
    <circle cx="380" cy="400" r="66" fill="#0a0d11" fill-opacity=".94" stroke="rgba(94,231,196,.45)"/>
    <text x="380" y="392" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="11" letter-spacing=".26em" fill="#8b94a1">IKIGAI</text>
    <text x="380" y="420" text-anchor="middle" font-family="ui-monospace,monospace" font-size="22" font-weight="600" fill="#5ee7c4">${r.score}%</text>
    <text x="380" y="438" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="8" letter-spacing=".16em" fill="#5b6573">READINESS</text>
  </svg>`;
}

/* ---------------- views ---------------- */

const VIEWS = {
  discover: { eyebrow: "Module 01 · Discover", title: "Ikigai, with evidence", render: viewDiscover },
  command: { eyebrow: "Module 02 · Command center", title: "Command center", render: viewCommand },
  roadmap: { eyebrow: "Module 03 · Roadmap", title: "The next 8 weeks", render: viewRoadmap },
  verify: { eyebrow: "Module 04 · Learn & verify", title: "Learn, prove, update", render: viewVerify },
  showcase: { eyebrow: "Module 05 · Showcase", title: "A portfolio that can be checked", render: viewShowcase },
  opportunities: { eyebrow: "Module 06 · Opportunities", title: "What you actually qualify for", render: viewOpportunities },
  identity: { eyebrow: "Module 07 · Professional identity", title: "Only what you can defend", render: viewIdentity },
  jobs: { eyebrow: "Module 08 · Internships & jobs", title: "Readiness per role", render: viewJobs }
};

/* ---- 01 discover ---- */

const STEPS = [
  { id: "map", n: "01", label: "Answer" },
  { id: "read", n: "02", label: "Read" },
  { id: "choose", n: "03", label: "Options" },
  { id: "register", n: "04", label: "Plan" }
];

function stepRail(active) {
  const idx = STEPS.findIndex(s => s.id === active);
  return `<div class="steps" role="group" aria-label="Discover steps">${STEPS.map((s, i) => `<button class="step${s.id === active ? " on" : ""}${i < idx ? " done" : ""}" data-act="step" data-step="${s.id}" aria-current="${s.id === active ? "step" : "false"}"><span class="step-n">${i < idx ? "✓" : s.n}</span>${s.label}</button>`).join("")}</div>`;
}

function viewDiscover() {
  const rep = K.ikigaiReport(S);
  const step = S.seen.discoverStep || "map";
  return `<div class="stack">
    ${stepRail(step)}
    ${step === "map" ? mapStep(rep) : step === "read" ? readStep(rep) : step === "choose" ? chooseStep(rep) : registerStep(rep)}
  </div>`;
}

function mapStep(rep) {
  const focus = S.seen.focus || "love";
  const c = rep.circles[focus];
  const pool = TAGS.filter(t => t.circle === focus && !c.tags.includes(t.id));
  return `<div class="ikigai-stage">
    <div class="ikigai-svg-wrap">${ikigaiSvg(rep)}<p class="svg-hint">Click a circle, then answer it in your own words.</p></div>
    <div class="ikigai-side">
      <div class="seg">${rep.order.map(k => `<button class="${focus === k ? "on" : ""}" data-focus="${k}">${CIRCLES[k].short}</button>`).join("")}</div>
      <div class="circle-pick">
        <div class="circle-pick-head">
          <div class="circle-name"><span class="swatch" style="background:${CIRCLES[focus].color}"></span>${esc(CIRCLES[focus].label)}</div>
          <span class="clarity ${c.state}">${c.clarity}% clear</span>
        </div>
        <form class="note-form" id="noteForm" data-circle="${focus}" autocomplete="off">
          <input class="input" id="noteInput" name="note" maxlength="140" placeholder="${esc(NOTE_HINT[focus])}" aria-label="${esc(CIRCLES[focus].label)}" />
          <button class="btn primary sm" type="submit">Add</button>
        </form>
        <div class="note-list">${c.entries.length ? c.entries.map((t, i) => `<div class="note-item"><svg class="ic" aria-hidden="true" style="width:12px;height:12px"><use href="#i-check"/></svg><span>${esc(t)}</span><button class="note-x" data-act="del-note" data-circle="${focus}" data-i="${i}" aria-label="Remove this answer"><svg class="ic" aria-hidden="true" style="width:11px;height:11px"><use href="#i-close"/></svg></button></div>`).join("") : `<p class="empty-note">Nothing yet. One honest sentence beats a perfect answer.</p>`}</div>
        ${c.tags.length ? `<div class="chips">${c.tags.slice(0, 8).map(id => `<span class="tag ok">${esc((TAGS.find(t => t.id === id) || {}).label || id)}</span>`).join("")}</div>` : ""}
      </div>
      ${pool.length ? `<div class="quick"><p class="card-kicker" style="margin-bottom:7px">Or tap a quick pick</p><div class="chips">${pool.slice(0, 6).map(t => `<button class="chip" data-act="tag" data-tag="${t.id}">${esc(t.label)}</button>`).join("")}</div></div>` : ""}
      <div class="progress-row">${rep.order.map(k => {
        const x = rep.circles[k];
        return `<div class="pr"><span><i class="swatch" style="background:${x.color};display:inline-block;margin-right:6px"></i>${esc(x.short)}</span><span class="meter" style="height:3px"><i style="width:${x.clarity}%"></i></span><b style="color:${x.state === "clear" ? "var(--accent)" : x.state === "forming" ? "var(--warn)" : "var(--bad)"}">${x.clarity}</b></div>`;
      }).join("")}</div>
      <button class="btn primary" data-act="step" data-step="read" style="margin-top:auto">Read all four together<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>
    </div>
  </div>`;
}

function circleLine(c) {
  const labels = c.tags.map(id => (TAGS.find(t => t.id === id) || {}).label).filter(Boolean);
  return `<div class="v-line">
    <div class="v-top"><span class="swatch" style="background:${c.color}"></span><b>${esc(c.short)}</b><span class="clarity ${c.state}" style="margin-left:auto">${c.clarity}%</span></div>
    <p>${esc(c.diagnosis)}</p>
    ${labels.length ? `<div class="chips" style="margin-top:6px">${labels.slice(0, 4).map(l => `<span class="tag">${esc(l)}</span>`).join("")}</div>` : ""}
    ${c.entries.length ? `<div class="v-quote">“${esc(c.entries[c.entries.length - 1])}”</div>` : ""}
  </div>`;
}

function readStep(rep) {
  const clear = rep.order.filter(k => rep.circles[k].state === "clear");
  const unsure = rep.order.filter(k => rep.circles[k].state !== "clear").sort((a, b) => rep.circles[a].clarity - rep.circles[b].clarity);
  const zones = Object.entries(ZONES).map(([, z]) => {
    const [a, b] = z.pair;
    const on = rep.circles[a].clarity >= 40 && rep.circles[b].clarity >= 40;
    return `<div class="zone"><div><b>${esc(z.label)}</b><span>${CIRCLES[a].short} + ${CIRCLES[b].short}</span></div><span class="tag ${on ? "ok" : ""} mono">${on ? "in play" : "blocked"}</span><p>${esc(z.note)}</p></div>`;
  }).join("");
  const roles = K.pathOptions(S).slice(0, 3);
  const totalNotes = rep.order.reduce((a, k) => a + rep.circles[k].entries.length, 0);
  const totalTags = rep.order.reduce((a, k) => a + rep.circles[k].tags.length, 0);
  return `<div class="verdict-head ${rep.verdict.tone}">
    <div><p class="card-kicker">Cumulative read · ${totalNotes} answers · ${totalTags} signals</p><h2>${esc(rep.verdict.label)}</h2><p>${esc(rep.verdict.note)}</p></div>
    <div class="verdict-score"><b>${rep.clarity}%</b><span>weakest circle</span></div>
  </div>
  <div class="verdict-grid">
    <div class="v-card ok"><p class="card-kicker">Where you are clear</p>${clear.map(k => circleLine(rep.circles[k])).join("") || `<p class="empty-note">Nothing is clear yet. That is a real answer — start with whichever circle feels easiest, not most impressive.</p>`}</div>
    <div class="v-card warn"><p class="card-kicker">Where you are confused</p>${unsure.map(k => circleLine(rep.circles[k])).join("") || `<p class="empty-note">No weak circle. All four answers agree — now test them against something real.</p>`}</div>
  </div>
  <div class="grid g2">
    <div class="card"><p class="card-kicker">The four dead-zones, checked</p><div style="margin-top:8px">${zones}</div></div>
    <div class="card">
      <p class="card-kicker">Direction implied by all four</p>
      <div style="margin-top:10px">${roles.map(r => `<div class="role-bar"><span>${esc(r.name)}</span><span class="meter" style="height:4px"><i style="width:${r.fit}%"></i></span><b>${r.fit}%</b></div>`).join("")}</div>
      <p class="tiny dim" style="margin-top:8px">Fit is computed from the signals above, weighted per role. A starting point, not a verdict.</p>
      <div class="register-foot"><button class="btn primary" data-act="step" data-step="choose">Show me the options<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button><button class="btn" data-act="step" data-step="map">Add more answers</button></div>
    </div>
  </div>`;
}

function optCard(o, i) {
  const chosen = S.path && S.path.roleId === o.id;
  return `<div class="opt${chosen ? " on" : ""}">
    <div class="opt-top"><div><div class="opt-name">${esc(o.name)}</div><p>${esc(o.blurb)}</p></div><div class="opt-fit"><b>${o.fit}%</b><span>fit</span></div></div>
    <div class="opt-why">${esc(o.why)}</div>
    <div class="opt-meta"><span>${esc(o.demand)} demand</span><span>${esc(o.pay)}</span><span>${o.gaps} skills to prove</span></div>
    <div class="opt-first"><span class="card-kicker">First move</span><p>${esc(o.firstStep)}</p></div>
    <button class="btn ${i === 0 ? "primary" : ""} sm" style="margin-top:auto" data-act="register-path" data-role="${o.id}">${chosen ? "Continue registration" : "Register this path"}<svg class="ic" aria-hidden="true" style="width:13px;height:13px"><use href="#i-arrow"/></svg></button>
  </div>`;
}

function chooseStep(rep) {
  const all = K.pathOptions(S);
  const opts = all.slice(0, 8);
  return `<div class="card">
    <div class="card-head"><div><p class="card-kicker">Options from your four circles</p><div class="card-title" style="margin-top:4px">Pick one path to register properly</div></div><span class="tag mono">${all.length} careers ranked</span></div>
    ${!rep.ready ? `<div class="banner warn" style="margin-top:10px"><svg class="ic" aria-hidden="true" style="color:var(--warn)"><use href="#i-alert"/></svg><div class="grow"><b>Some circles are still thin</b><p>Registering now builds a plan on a guess. You can continue — the plan will say what it does not know.</p></div></div>` : ""}
    <div class="grid g2" style="margin-top:12px">${opts.map((o, i) => optCard(o, i)).join("")}</div>
    <div class="register-foot"><button class="btn" data-act="step" data-step="read">Back to the read</button><span class="tiny dim">Your top ${opts.length} of ${all.length} paths. Fit comes from your answers, not from a quiz.</span></div>
  </div>`;
}

function qRow(q, i, ans) {
  const cur = ans[q.id];
  return `<div class="qrow">
    <div class="q-head"><span class="q-n mono">${String(i + 1).padStart(2, "0")}</span><div><b>${esc(q.q)}</b><p>${esc(q.hint)}</p></div></div>
    <div class="q-opts">${q.options.map((o, j) => `<button class="q-opt${cur === j ? " on" : ""}" data-act="answer" data-q="${q.id}" data-i="${j}">${esc(o)}</button>`).join("")}</div>
  </div>`;
}

function planCard(p) {
  return `<div class="plan">
    <div class="plan-head">
      <div><p class="card-kicker">Registered plan · ${esc(p.roleName)}</p><h2>${esc(p.stageLabel)} → ${esc(p.phase)}</h2><p>${esc(p.expectation)}</p></div>
      <div class="plan-stats"><div><b>${p.weeks}</b><span>weeks</span></div><div><b>${p.hours}</b><span>h / week</span></div><div><b>${p.gaps}</b><span>open gaps</span></div></div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="v-card ok"><p class="card-kicker">First three moves</p>
        ${p.firstThree.map((a, i) => `<div class="plan-step"><span class="mono">0${i + 1}</span><div><b>${esc(a.title)}</b><p>${esc(a.detail)}</p></div></div>`).join("")}
      </div>
      <div class="v-card warn"><p class="card-kicker">Your blocker, answered</p>
        <div class="plan-step"><span class="mono">!</span><div><b>${esc(p.blocker.title)}</b><p>${esc(p.blocker.detail)}</p></div></div>
        <div class="divider" style="margin:10px 0"></div>
        <p class="tiny dim">${esc(p.truth)}</p>
      </div>
    </div>
    <div class="register-foot"><button class="btn primary" data-act="apply-plan">Set as my goal and open the roadmap<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button><button class="btn" data-act="reset-plan">Start over</button></div>
  </div>`;
}

function registerStep() {
  const path = S.path;
  if (!path || !path.roleId) {
    return `<div class="gate"><div class="gate-ico"><svg class="ic" aria-hidden="true"><use href="#i-compass"/></svg></div><b>No path registered yet</b><p>Choose one of the options first — then the five progress questions get asked against that field.</p><button class="btn primary" data-act="step" data-step="choose" style="margin-top:10px">See the options</button></div>`;
  }
  const role = ROLES[path.roleId];
  const ans = path.answers || {};
  const answered = PROGRESS_QUESTIONS.filter(q => ans[q.id] !== undefined).length;
  return `<div class="card">
    <div class="card-head"><div><p class="card-kicker">Registered path · ${esc(role.name)}</p><div class="card-title" style="margin-top:4px">Five questions about where you actually are</div></div><button class="btn sm" data-act="step" data-step="choose">Change path</button></div>
    <p class="small muted" style="margin-top:8px">${answered} of ${PROGRESS_QUESTIONS.length} answered. These decide what the plan cuts — not what it promises.</p>
    <div class="qlist">${PROGRESS_QUESTIONS.map((q, i) => qRow(q, i, ans)).join("")}</div>
    <div class="register-foot"><button class="btn primary" data-act="build-plan">Build my plan<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-spark"/></svg></button><span class="tiny dim">Read from your ledger and your answers. Nothing is invented.</span></div>
  </div>
  ${path.plan ? planCard(path.plan) : ""}`;
}

function mountDiscover() {
  $$("#view [data-act='step']").forEach(b => b.onclick = () => {
    const next = b.dataset.step;
    if (next === "register" && (!S.path || !S.path.roleId)) S.seen.discoverStep = "choose";
    else S.seen.discoverStep = next;
    save(); render(false);
  });
  $$("#view [data-focus]").forEach(b => b.onclick = () => { S.seen.focus = b.dataset.focus; S.seen.focusInput = true; save(); render(false); });
  $$("#view [data-act='focus-circle']").forEach(c => c.onclick = () => { S.seen.focus = c.dataset.circle; S.seen.focusInput = true; save(); render(false); });
  $$("#view [data-act='tag']").forEach(b => b.onclick = () => {
    const t = TAGS.find(x => x.id === b.dataset.tag);
    if (!t) return;
    const arr = S.ikigai[t.circle];
    const i = arr.indexOf(t.id);
    if (i >= 0) arr.splice(i, 1); else arr.push(t.id);
    S.seen.focus = t.circle;
    save(); render(false);
  });
  const form = $("#noteForm");
  if (form) {
    form.onsubmit = e => {
      e.preventDefault();
      const circle = form.dataset.circle;
      const input = $("#noteInput");
      const text = (input.value || "").trim().replace(/\s+/g, " ");
      if (text.length < 3) { toast("A few more words, please — two words is not a signal."); input.focus(); return; }
      if (!S.notes[circle]) S.notes[circle] = [];
      if (S.notes[circle].length >= 6) { toast("Six answers is plenty for one circle. Read them back instead."); return; }
      S.notes[circle].push(text.slice(0, 140));
      S.seen.focusInput = true;
      save(); render(false, true);
      const c = K.ikigaiReport(S).circles[circle];
      toast(`${CIRCLES[circle].short} updated · ${c.clarity}% clear`);
    };
  }
  if (S.seen.focusInput) { const i = $("#noteInput"); if (i) i.focus(); S.seen.focusInput = false; }
  $$("#view [data-act='del-note']").forEach(b => b.onclick = () => {
    (S.notes[b.dataset.circle] || []).splice(Number(b.dataset.i), 1);
    save(); render(false, true);
  });
  $$("#view [data-act='register-path']").forEach(b => b.onclick = () => {
    const roleId = b.dataset.role;
    S.path = { roleId, answers: (S.path && S.path.roleId === roleId && S.path.answers) || {}, plan: null };
    S.seen.discoverStep = "register";
    save(); render();
  });
  $$("#view [data-act='answer']").forEach(b => b.onclick = () => {
    if (!S.path) return;
    S.path.answers = S.path.answers || {};
    S.path.answers[b.dataset.q] = Number(b.dataset.i);
    S.path.plan = null;
    save(); render(false, true);
  });
  const build = $("#view [data-act='build-plan']");
  if (build) build.onclick = () => {
    if (!S.path) return;
    S.path.plan = K.progressPlan(S);
    save(); render(false, true);
    toast(`Plan built · ${S.path.plan.weeks} weeks at ${S.path.plan.hours}h/week`, 3600);
  };
  const apply = $("#view [data-act='apply-plan']");
  if (apply) apply.onclick = () => {
    S.goal = S.path.roleId; save();
    toast(`Goal set: ${ROLES[S.goal].name} — roadmap rewritten`);
    location.hash = "#/roadmap";
  };
  const reset = $("#view [data-act='reset-plan']");
  if (reset) reset.onclick = () => { S.path = null; S.seen.discoverStep = "choose"; save(); render(false); };
}

/* ---- 02 command ---- */
function viewCommand() {
  const r = K.readiness(S);
  const role = ROLES[r.roleId];
  const first = (S.student.name || "there").split(" ")[0];
  const diag = K.ikigaiDiagnosis(S);
  const ledger = [...S.ledger].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 3);
  const opps = OPPORTUNITIES.map(o => K.matchOpportunity(S, o)).filter(o => o.status === "eligible" || o.status === "close").slice(0, 2);
  const claimsOpen = r.gaps.filter(g => g.claimed && g.verified === 0).length;
  return `<div class="stack">
    <div class="hero">
      <div class="hero-main">
        <p class="card-kicker">${esc(diag.label)} · ${esc(role.name)}</p>
        <h2>${esc(first)}, you are <em>${r.score}%</em> ready${claimsOpen ? ` — and ${claimsOpen} of your claims cannot be proven` : S.ledger.length ? " — keep the proof current" : " — and nothing is on file yet"}.</h2>
        <p class="lede">${esc(role.blurb)} CareerOS reads ${S.ledger.length} evidence ${S.ledger.length === 1 ? "item" : "items"}, ${r.totalSkills} role skills and your four circles. Scores are explainable estimates, not hiring guarantees.</p>
        <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
          <button class="btn primary" data-act="go" data-go="verify">Close the top gap<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>
          <button class="btn" data-act="agent" data-q="Why is my readiness ${r.score}%?">Ask why<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-spark"/></svg></button>
        </div>
      </div>
      <div class="hero-side">
        <div style="display:flex;gap:16px;align-items:center">
          ${ring(r.score)}
          <div style="display:flex;flex-direction:column;gap:11px;flex:1">
            ${Object.entries({ "Skill": r.parts.skill, "Evidence": r.parts.evidence, "Identity": r.parts.identity, "Momentum": r.parts.momentum }).map(([k, v]) => `<div class="metric"><div class="metric-top"><span>${k}</span><b>${v}</b></div><div class="meter" style="height:3px"><i style="width:${v}%"></i></div></div>`).join("")}
          </div>
        </div>
        <div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">
          <div><div class="stat"><b>${r.verifiedSkills}/${r.totalSkills}</b><span>skills proven</span></div></div>
          <div><div class="stat"><b>${S.ledger.length}</b><span>evidence items</span></div></div>
          <div><div class="stat"><b>${opps.length ? opps.length : 0}</b><span>sample matches</span></div></div>
        </div>
      </div>
    </div>

    <div class="split">
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Gap analysis</p><div class="card-title" style="margin-top:4px">What still stands between you and a ${esc(role.name)} offer</div></div><span class="tag mono">${r.gaps.length} open</span></div>
        ${r.gaps.slice(0, 5).map(g => `<div class="gap-row">
          <span class="gap-dot ${g.verified === 0 ? "" : g.deficit > 8 ? "mid" : "low"}"></span>
          <div><div class="gap-name">${esc(g.name)} <span class="tiny dim">· weight ${g.weight}</span></div><div class="gap-why">${esc(g.reason)}</div></div>
          ${levelDots(g.skill)}
        </div>`).join("") || `<p class="empty-note">Every role skill is proven. Time to apply.</p>`}
        <div class="banner" style="margin-top:14px"><svg class="ic" aria-hidden="true" style="color:var(--warn)"><use href="#i-alert"/></svg><div class="grow"><b>Verified beats claimed</b><p>Amber bars are claims with no evidence behind them. Recruiters check.</p></div></div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head"><div><p class="card-kicker">Next best action</p><div class="card-title" style="margin-top:4px">Computed, not suggested</div></div></div>
          <div class="stack" style="gap:8px">
            ${r.next.slice(0, 3).map(a => `<button class="action" data-act="go" data-go="${a.to}">
              <div><b>${esc(a.title)}</b><span>${esc(a.detail)}</span></div>
              <div style="text-align:right"><div class="impact">${a.impact ? "+" + a.impact + "%" : a.eta}</div><div class="tiny dim">${a.impact ? a.eta : "start"}</div></div>
            </button>`).join("")}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><p class="card-kicker">Agent brief</p><div class="card-title" style="margin-top:4px">This week</div></div><span class="tag ok mono">local</span></div>
          <p class="small muted" id="brief">${esc(localBrief(r))}</p>
          <button class="btn ghost sm" style="margin-top:8px;padding-left:0" data-act="agent" data-q="What should I do this week?">Open full brief<svg class="ic" aria-hidden="true" style="width:13px;height:13px"><use href="#i-arrow"/></svg></button>
        </div>
      </div>
    </div>

    <div class="grid g3">
      <div class="card">
        <div class="card-head"><div class="card-kicker">Evidence ledger</div><button class="btn ghost sm" data-act="go" data-go="verify">Add</button></div>
        ${ledger.map(e => ledgerRow(e)).join("") || `<p class="empty-note">No evidence yet. A score with no proof is a wish.</p>`}
      </div>
      <div class="card">
        <div class="card-head"><div class="card-kicker">Career state</div></div>
        <div class="stack" style="gap:11px">
          ${[["Goal", S.goal ? ROLES[S.goal].name : "unset"], ["Ikigai", K.ikigaiDiagnosis(S).label], ["Evidence quality", r.parts.evidence + "%"], ["Claims withheld", String(Object.keys(S.claims).filter(k => (S.claims[k] || 0) > K.verifiedLevel(S, k)).length)]].map(([k, v]) => `<div style="display:flex;justify-content:space-between;font-size:12px"><span class="muted">${k}</span><span class="mono" style="font-size:11px">${esc(v)}</span></div>`).join("")}
        </div>
        <div class="divider"></div>
        <p class="tiny dim">Readiness = 55% verified skill + 20% evidence coverage + 15% identity + 10% momentum.</p>
      </div>
      <div class="card">
        <div class="card-head"><div class="card-kicker">Sample matches</div><button class="btn ghost sm" data-act="go" data-go="opportunities">All</button></div>
        ${opps.map(o => `<div style="padding:8px 0;border-bottom:1px dashed rgba(255,255,255,.06)">
          <div style="display:flex;justify-content:space-between;gap:8px"><span style="font-size:12px">${esc(o.title)}</span><span class="mono tiny ok">${o.match}%</span></div>
          <div class="tiny dim">${esc(o.org)} · sample deadline ${esc(o.deadline)}</div>
        </div>`).join("") || `<p class="empty-note">Nothing matched yet.</p>`}
        <p class="tiny dim" style="margin-top:10px">Static sample records. Check official dates and eligibility before applying.</p>
      </div>
    </div>
  </div>`;
}

function ledgerRow(e) {
  const pass = (e.score || 0) >= 60;
  return `<div class="ledger-item">
    <div class="ledger-ico ${pass ? "pass" : "fail"}"><svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-${pass ? "check" : "bolt"}"/></svg></div>
    <div><div class="ledger-title">${esc(e.title)}</div><div class="ledger-meta"><span class="tag mono">${esc((TYPES[e.type] || TYPES.project).label)}</span><span>${esc((e.skills || []).map(s => SKILLS[s] ? SKILLS[s].name : s).join(" · "))}</span><span>${K.fmtDate(e.at)}</span></div></div>
    <span class="score-badge" style="color:${pass ? "var(--accent)" : "var(--bad)"}">${e.score}</span>
  </div>`;
}

function mountCommand() {
  mountRing();
  // No hidden network call on render. The local brief is already in the HTML.
}

function localBrief(r) {
  const g = r.gaps[0];
  if (!g) return "Every role skill is proven. This week: apply to three matched roles and prepare two project walkthroughs.";
  return `Your top weighted proof gap this week is ${g.name}. ${g.reason}. Start with ${SKILLS[g.skill].res}, then submit one inspectable artefact. Any readiness change depends on its rubric result and your claim level; it is not a promised point gain.`;
}

/* ---- 03 roadmap ---- */
function viewRoadmap() {
  const phases = K.roadmap(S);
  const r = K.readiness(S);
  const totalH = phases.flatMap(p => p.tasks).reduce((a, t) => a + (SKILLS[t.skill]?.hrs || 0), 0);
  return `<div class="split">
    <div class="card">
      <div class="card-head"><div><p class="card-kicker">Generated from ${r.gaps.length} gaps</p><div class="card-title" style="margin-top:4px">8 weeks to verifiable readiness</div></div><span class="tag ok mono">re-plans on new evidence</span></div>
      ${phases.map((p, i) => `<div class="phase ${i > 0 ? "pending" : ""}">
        <div class="phase-rail"><span class="phase-node"></span><span class="phase-line"></span><span class="phase-weeks">${p.weeks.replace("Weeks ", "W").replace("–", "–")}</span></div>
        <div class="phase-body">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline"><h3>${esc(p.title)}</h3><span class="mono tiny dim">${p.progress}%</span></div>
          <p class="phase-intent">${esc(p.intent)}</p>
          <div class="meter" style="margin-top:10px;height:3px"><i style="width:${p.progress}%"></i></div>
          ${p.tasks.map(t => `<div class="task ${t.done ? "done" : ""}">
            <span class="tick"><svg class="ic" aria-hidden="true" style="width:9px;height:9px;stroke-width:3"><use href="#i-check"/></svg></span>
            <span><span class="tname">${esc(t.name)}</span><span class="treason">${esc(t.reason)}</span></span>
          </div>`).join("")}
        </div>
      </div>`).join("")}
    </div>
    <div class="stack">
      <div class="card">
        <p class="card-kicker">Load estimate</p>
        <div style="display:flex;align-items:baseline;gap:6px;margin-top:8px"><span class="num-xl">${totalH}</span><span class="small muted">hours</span></div>
        <p class="tiny dim" style="margin-top:4px">${Math.round(totalH / 8)}h per week for 8 weeks. Under 10h/week is sustainable alongside classes.</p>
        <div class="divider"></div>
        <div class="stack" style="gap:9px">
          ${[["Cheapest wins first", "Gaps are ordered by weight ÷ effort, so early weeks move the score most."], ["One artefact, many skills", "Phase 2 closes 3 gaps with a single project — that is deliberate."], ["Re-plan trigger", "Every verified item reorders this roadmap automatically."]].map(([a, b]) => `<div><div style="font-size:12px;font-weight:550">${a}</div><div class="tiny dim">${b}</div></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <p class="card-kicker">Do not do this</p>
        <div class="stack" style="gap:8px;margin-top:8px">
          ${["Six certificates, zero projects", "Tutorials you cannot explain in an interview", "Claims your GitHub contradicts"].map(t => `<div style="display:flex;gap:8px;font-size:11.5px;color:var(--muted)"><svg class="ic" aria-hidden="true" style="width:13px;height:13px;color:var(--bad);flex:none;margin-top:2px"><use href="#i-close"/></svg><span>${t}</span></div>`).join("")}
        </div>
      </div>
      <button class="btn primary" data-act="go" data-go="verify">Start week 1<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>
    </div>
  </div>`;
}

/* ---- 04 verify ---- */
function viewVerify() {
  const r = K.readiness(S);
  const role = ROLES[r.roleId];
  const last = S.ledger[S.ledger.length - 1];
  const nextGap = r.gaps[0];
  return `<div class="split">
    <div class="stack">
      ${nextGap ? `<div class="card"><div class="card-head"><div><p class="card-kicker">Next learning step</p><div class="card-title" style="margin-top:4px">${esc(nextGap.name)}</div></div><span class="tag warn">CURRENT GAP</span></div><p class="small muted">Start with <b>${esc(SKILLS[nextGap.skill].res)}</b> (~${SKILLS[nextGap.skill].hrs} practice hours). <b>Practice task:</b> use ${esc(SKILLS[nextGap.skill].name)} to solve one small real or mock problem; make one inspectable output and add 2–3 lines on the question, your method and result. Submit it below and select this skill. Learning activity alone does not verify a skill.</p><button class="btn sm" style="margin-top:10px" data-act="go" data-go="roadmap">See this gap in the roadmap</button></div>` : `<div class="card"><p class="card-kicker">Next learning step</p><p class="small muted" style="margin-top:8px">No open skill gaps remain for this target at the current evidence threshold. Strengthen an artefact or choose another direction in Discover.</p></div>`}
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Claim matrix</p><div class="card-title" style="margin-top:4px">Declare a level, then earn it</div></div><span class="tag mono">${r.verifiedSkills}/${r.totalSkills} proven</span></div>
        ${Object.entries(role.skills).map(([id, w]) => {
          const claimed = S.claims[id] || 0, ver = K.verifiedLevel(S, id);
          return `<div class="claim-row">
            <div><div class="claim-name">${esc(SKILLS[id].name)} <span class="ver">${ver ? `verified ${ver}` : claimed ? "unproven" : "—"}</span></div>
            <div class="tiny dim" style="margin-top:2px">${esc(SKILLS[id].res)}</div></div>
            <div class="dots">${[1, 2, 3].map(n => `<button data-act="claim" data-skill="${id}" data-level="${n}" class="${n <= claimed ? "on" : ""}" title="claim level ${n}" aria-label="${SKILLS[id].name} level ${n}" aria-pressed="${n <= claimed}"></button>`).join("")}</div>
          </div>`;
        }).join("")}
      </div>
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Submit evidence</p><div class="card-title" style="margin-top:4px">One link is worth more than three claims</div></div></div>
        <form id="evForm" class="verify-form">
          <div class="field wide"><label for="evTitle">What did you build or complete?</label><input class="input" id="evTitle" name="title" maxlength="120" required placeholder="e.g. Kirana sales dashboard with Plotly" /></div>
          <div class="field"><label for="evType">Type</label><select class="input" id="evType" name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select></div>
          <div class="field"><label for="evUrl">Public link</label><input class="input" id="evUrl" name="url" type="url" maxlength="300" placeholder="https://github.com/…" /></div>
          <div class="field wide" role="group" aria-labelledby="evSkillsLabel"><label id="evSkillsLabel">Skills used</label><div class="chips" id="evSkills">${Object.entries(role.skills).map(([id]) => `<button type="button" class="chip" data-skill="${id}" aria-pressed="false">${esc(SKILLS[id].name)}</button>`).join("")}</div></div>
          <div class="field wide"><label for="evDesc">What is inside it? (the rubric grades this honestly)</label><textarea class="input" id="evDesc" name="desc" maxlength="2000" rows="3" placeholder="What question it answers, what you did yourself, what the output proves."></textarea></div>
          <div class="wide" style="display:flex;gap:8px;align-items:center">
            <button class="btn primary" type="submit">Grade against the rubric<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-spark"/></svg></button>
            <span class="tiny dim">Below 60 can only be saved as flagged; it does not improve readiness.</span>
          </div>
        </form>
        <div id="gradeOut" role="status" aria-live="polite"></div>
      </div>
    </div>
    <div class="stack">
      <div class="card">
        <div class="card-head"><div class="card-kicker">Ledger</div><span class="tag mono">${S.ledger.length} items</span></div>
        ${[...S.ledger].reverse().map(e => ledgerRow(e)).join("") || `<p class="empty-note">Empty. Start with the top gap.</p>`}
      </div>
      ${last ? `<div class="card"><p class="card-kicker">Last rubric</p><div class="grading" style="margin-top:10px">${(last.rubric || []).map(([k, v]) => `<div class="rubric"><span>${esc(k)}</span><div class="meter" style="height:3px"><i style="width:${v}%"></i></div><b>${v}</b></div>`).join("")}</div><p class="tiny dim" style="margin-top:10px">Deterministic: the same submission always scores the same. No model decides your score.</p></div>` : ""}
    </div>
  </div>`;
}

function mountVerify() {
  $$("#view [data-act='claim']").forEach(b => b.onclick = () => {
    const { skill, level } = b.dataset;
    const cur = S.claims[skill] || 0;
    S.claims[skill] = Number(level) === cur ? Math.max(0, cur - 1) : Number(level);
    save(); render(false);
  });
  const picked = new Set($$("#evSkills .chip.on").map(c => c.dataset.skill));
  $$("#evSkills .chip").forEach(c => c.onclick = () => {
    const id = c.dataset.skill;
    if (picked.has(id)) { picked.delete(id); c.classList.remove("on"); } else { picked.add(id); c.classList.add("on"); }
    c.setAttribute("aria-pressed", String(picked.has(id)));
  });

  const form = $("#evForm");
  if (!form) return;
  form.onsubmit = async ev => {
    ev.preventDefault();
    const fd = new FormData(form);
    const payload = {
      title: (fd.get("title") || "").trim(), type: fd.get("type"), url: (fd.get("url") || "").trim(),
      desc: (fd.get("desc") || "").trim(), skills: [...picked], role: S.goal
    };
    if (!payload.title) return;
    if (!payload.skills.length) { toast("Pick at least one skill — a project with no skill is a hobby."); return; }
    const before = K.readiness(S).score;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true; btn.textContent = "Grading against rubric…";
    const result = gradeEvidence(payload);
    btn.disabled = false; btn.innerHTML = 'Grade against the rubric<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-spark"/></svg>';
    $("#gradeOut").innerHTML = `<div class="card" style="margin-top:14px;border-color:${result.score >= 60 ? "rgba(94,231,196,.3)" : "rgba(240,112,95,.3)"}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
        <div><p class="card-kicker">Rubric result</p><div class="card-title" style="margin-top:4px">${esc(result.verdict)}</div></div>
        <div style="text-align:right"><span class="num-xl" style="font-size:30px;color:${result.score >= 60 ? "var(--accent)" : "var(--bad)"}">${result.score}</span><div class="tiny dim">/ 100</div></div>
      </div>
      ${rubricBlock(result)}

      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn primary" data-act="commit">${result.score >= 60 ? "Commit to ledger" : "Add anyway (flagged)"}</button>
        <button class="btn" data-act="discard">Discard</button>
      </div>
    </div>`;
    const commit = $("#gradeOut [data-act='commit']");
    commit.focus({ preventScroll: true });
    commit.onclick = () => {
      const delta = { before };
      S.ledger.push({ id: K.uid(), title: payload.title, type: payload.type, url: payload.url, skills: payload.skills, score: result.score, rubric: result.rubric.map(x => [x.label, x.score]), verdict: result.verdict, at: new Date().toISOString() });
      save();
      const after = K.readiness(S).score;
      render();
      const d = after - delta.before;
      toast(`${result.score >= 60 ? "Evidence rubric-scored" : "Evidence flagged — not proof"} · readiness ${delta.before}% → ${after}%${d !== 0 ? ` (${d > 0 ? "+" : ""}${d})` : ""}`, 3600);
    };
    $("#gradeOut [data-act='discard']").onclick = () => { $("#gradeOut").innerHTML = ""; };
  };
}

/* ---- rubric display ---- */

function rubricBlock(result) {
  return `<div class="grading" style="margin-top:12px">${result.rubric.map(x => `<div class="rubric-row">
      <div class="rubric"><span>${esc(x.label)}</span><div class="meter" style="height:3px"><i style="width:${x.score}%"></i></div><b>${x.score}</b></div>
      <p class="rubric-why">${esc(x.why || "")}</p>
    </div>`).join("")}</div>
    <p class="small muted" style="margin-top:12px">${esc(result.feedback)}</p>
    <div class="rubric-fixes">
      <p class="card-kicker">What would raise this score</p>
      ${(result.fixes || []).map(f => `<div class="fix"><span class="mono">+${f.gain}</span><div><b>${esc(f.label)}</b><p>${esc(f.fix)}</p></div></div>`).join("") || `<p class="small muted" style="margin-top:8px">Nothing obvious left to fix. This is a strong submission.</p>`}
    </div>`;
}

/* ---- portable public link: the evidence travels inside the URL ---- */

function sharePayload() {
  const r = K.readiness(S);
  const items = S.ledger.filter(e => (e.score || 0) >= 60 && e.type !== "quiz");
  return {
    v: 1,
    n: S.student.name || "Candidate",
    b: S.student.branch || "",
    y: S.student.year || 0,
    c: S.student.college || "",
    ct: S.student.city || "",
    r: ROLES[r.roleId].name,
    s: r.score,
    p: r.parts,
    vs: r.verifiedSkills,
    ts: r.totalSkills,
    sk: Object.keys(ROLES[r.roleId].skills)
      .filter(id => K.verifiedLevel(S, id) > 0)
      .map(id => [SKILLS[id].name, K.verifiedLevel(S, id)]),
    it: items.slice(0, 4).map(e => ({
      t: e.title,
      s: e.score,
      u: e.url || "",
      k: (e.skills || []).map(s => (SKILLS[s] ? SKILLS[s].name : s)).slice(0, 4)
    })),
    d: new Date().toISOString().slice(0, 10)
  };
}

function b64urlEncode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function shareToken() {
  return b64urlEncode(JSON.stringify(sharePayload()));
}

function shareUrl() {
  const base = location.href.split("#")[0].split("?")[0];
  return base + "?share=" + shareToken();
}

function shortShare() {
  const token = shareToken();
  const kb = (token.length / 1024).toFixed(1);
  return `${location.host || "local"}/?share=${token.slice(0, 12)}… · ${kb} KB · self-contained`;
}

function readShareState() {
  let token = "";
  try { token = new URLSearchParams(location.search).get("share") || ""; } catch { return null; }
  if (!token) return null;
  return decodeShareToken(token);
}

function renderShared(d) {
  sharedMode = true;
  shell(false);
  const boot = $("#boot");
  boot.className = "boot share-boot";
  const home = `<a class="btn primary" href="${esc(location.pathname)}" style="display:inline-flex;align-items:center;gap:7px">Open CareerOS<svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-arrow"/></svg></a>`;
  if (d.broken) {
    boot.innerHTML = `<div class="share"><main class="share-main"><div class="share-empty"><p>This link is not readable — it was probably cut in half when it was shared.</p><p style="margin-top:14px">${home}</p></div></main></div>`;
    return;
  }
  const initials = String(d.n || "You").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const parts = d.p || {};
  const yearLabel = d.y === 6 ? "Graduated" : d.y ? "Year " + d.y : "";
  const skills = Array.isArray(d.sk) ? d.sk : [];
  const items = Array.isArray(d.it) ? d.it : [];
  const meta = [d.r, d.b, yearLabel, d.c, d.ct].filter(Boolean).map(x => esc(x)).join(" · ");
  boot.innerHTML = `<div class="share">
    <header class="share-top">
      <span class="brand-static"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="brand-text"><strong>CareerOS</strong><em>public evidence page</em></span></span>
      <span class="tag mono">read-only · no account</span>
    </header>
    <main class="share-main">
      <section class="share-hero">
        <div class="share-id">
          <div class="pf-avatar">${esc(initials)}</div>
          <div>
            <p class="eyebrow">Candidate evidence snapshot${d.d ? " · " + esc(d.d) : ""}</p>
            <h1>${esc(d.n || "Candidate")}</h1>
            <p class="share-role">${meta || "Profile incomplete"}</p>
            <p class="tiny dim" style="margin-top:10px;max-width:54ch">Self-authored, rubric-scored snapshot — not a third-party certificate. The app does not inspect linked work or authenticate the candidate; check the sources independently.</p>
          </div>
        </div>
        <div class="share-score">
          <b>${Number(d.s) || 0}</b>
          <span>% ready · ${Number(d.vs) || 0}/${Number(d.ts) || 0} skills proven</span>
          <div class="share-parts">
            ${[["Skill", parts.skill], ["Evidence", parts.evidence], ["Identity", parts.identity], ["Momentum", parts.momentum]].map(([k, v]) => `<div><div class="metric-top"><span>${k}</span><b>${Number(v) || 0}</b></div><div class="meter" style="height:2px"><i style="width:${Number(v) || 0}%"></i></div></div>`).join("")}
          </div>
        </div>
      </section>
      <section>
        <div class="share-sec-head"><h2>Evidence-supported skills</h2><span class="mono tiny dim">a claimed level is capped by proof</span></div>
        <div class="chips">${skills.length ? skills.map(([name, lvl]) => `<span class="tag ok">${esc(name)} · L${Number(lvl) || 1}</span>`).join("") : `<span class="tag">Nothing verified yet</span>`}</div>
      </section>
      <section>
        <div class="share-sec-head"><h2>Selected work</h2><span class="mono tiny dim">${items.length} project${items.length === 1 ? "" : "s"} · scored, not described</span></div>
        ${items.length ? `<div class="share-projects">${items.map(it => `<article class="share-proj">
          <div class="sp-meta"><span>scored ${Number(it.s) || 0}/100</span></div>
          <h3>${esc(it.t || "Untitled")}</h3>
          <div class="chips">${(it.k || []).map(k => `<span class="tag mono">${esc(k)}</span>`).join("")}</div>
          ${it.u && /^https?:\/\//.test(it.u) ? `<a href="${esc(it.u)}" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true" style="width:11px;height:11px"><use href="#i-link"/></svg>${esc(String(it.u).replace(/^https?:\/\//, "").slice(0, 46))}</a>` : `<span class="tiny dim">No public link on this item</span>`}
        </article>`).join("")}</div>` : `<div class="share-empty">No verified work is public yet. An empty page is the honest result.</div>`}
      </section>
      <footer class="share-foot">
        <p>Readiness is recomputed from the ledger: 55% verified skill, 20% evidence coverage, 15% identity, 10% momentum. The rubric is deterministic — the same submission always scores the same.<br><span style="color:var(--dim)">This page is a self-contained snapshot generated by the app from the candidate's ledger. It is not a third-party attestation.</span></p>
        ${home}
      </footer>
    </main>
  </div>`;
}

/* ---- 05 showcase ---- */
function viewShowcase() {
  const r = K.readiness(S);
  const items = S.ledger.filter(e => e.score >= 60 && e.type !== "quiz");
  return `<div class="split">
    <div class="stack">
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Public portfolio</p><div class="card-title" style="margin-top:4px">${S.seen.published ? "Shareable rubric-scored snapshot" : "Draft — not marked shareable"}</div></div>
          <div style="display:flex;gap:6px"><button class="btn sm" data-act="open-share">Preview</button><button class="btn sm" data-act="copy">Copy link</button><button class="btn sm ${S.seen.published ? "" : "primary"}" data-act="publish">${S.seen.published ? "Unpublish" : "Publish"}</button></div></div>
        <p class="small muted">Every block below is generated from an evidence item that scored 60+. No self-written skill bars, no “passionate about technology”.</p>
        <div class="grid g2" style="margin-top:14px">
          ${[["No invented claims", "If it is not in the ledger, it does not render. A recruiter can click through to the source."], ["Readiness instead of adjectives", `Your page states ${r.score}% readiness for ${esc(ROLES[r.roleId].name)} and lists exactly what is missing.`], ["One portable link", "The URL carries profile and evidence details. Anyone with it can read them; existing links cannot be revoked. Share deliberately."]].map(([a, b]) => `<div style="border:1px solid var(--line);border-radius:11px;padding:11px;background:rgba(255,255,255,.016)"><div style="font-size:12px;font-weight:600">${a}</div><div class="tiny dim" style="margin-top:3px">${b}</div></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div class="card-kicker">Projects on the page</div><span class="tag mono">${items.length}</span></div>
        ${items.map(e => `<div class="ledger-item"><div class="ledger-ico pass"><svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-layers"/></svg></div>
          <div><div class="ledger-title">${esc(e.title)}</div><div class="ledger-meta">${(e.skills || []).map(s => `<span class="tag">${esc(SKILLS[s] ? SKILLS[s].name : s)}</span>`).join("")}</div></div>
          <span class="score-badge" style="color:var(--accent)">${e.score}</span></div>`).join("") || `<p class="empty-note">Nothing verified yet — the public page would be empty, which is the honest result.</p>`}
      </div>
    </div>
    <div class="portfolio">
      <div class="pf-cover"></div>
      <div class="pf-body">
        <div class="pf-avatar">${esc((S.student.name || "YO").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase())}</div>
        <div class="pf-name">${esc(S.student.name || "Your name")}</div>
        <div class="pf-role">${esc(ROLES[r.roleId].name)} · ${esc(S.student.branch)} ${S.student.year} · ${esc(S.student.college)}</div>
        <div class="pf-url" title="${esc(shareUrl())}"><svg class="ic" aria-hidden="true" style="width:11px;height:11px"><use href="#i-link"/></svg>${esc(shortShare())}</div>
        <div class="pf-stats">
          <div><b>${r.score}%</b><span>ready</span></div>
          <div><b>${items.length}</b><span>projects</span></div>
          <div><b>${r.verifiedSkills}</b><span>skills proven</span></div>
        </div>
        <p class="card-kicker" style="margin-top:14px">Verified skills</p>
        <div class="chips" style="margin-top:6px">${Object.keys(ROLES[r.roleId].skills).filter(s => K.verifiedLevel(S, s) > 0).map(s => `<span class="tag ok">${esc(SKILLS[s].name)}</span>`).join("") || `<span class="tiny dim">none yet</span>`}</div>
        <p class="card-kicker" style="margin-top:14px">Selected work</p>
        ${items.slice(0, 3).map(e => `<div class="pf-proj"><b>${esc(e.title)}</b><p>${esc((e.skills || []).map(s => SKILLS[s]?.name).filter(Boolean).join(" · "))} · scored ${e.score}</p></div>`).join("") || `<p class="tiny dim" style="margin-top:6px">No verified work yet.</p>`}
        <div class="banner" style="margin-top:14px;padding:9px 11px"><svg class="ic" aria-hidden="true" style="width:14px;height:14px"><use href="#i-check"/></svg><div><b style="font-size:11px">Career direction: ${esc(ROLES[r.roleId].name)}</b><p style="font-size:10px">${esc(S.student.city)} · self-authored profile</p></div></div>
      </div>
    </div>
  </div>`;
}

function mountShowcase() {
  const pub = $("#view [data-act='publish']");
  if (pub) pub.onclick = () => { S.seen.published = !S.seen.published; save(); render(false); toast(S.seen.published ? "Snapshot marked shareable — copied links cannot be revoked" : "Marked private in this browser — existing snapshot links still work"); };
  const op = $("#view [data-act='open-share']");
  if (op) op.onclick = () => window.open(shareUrl(), "_blank", "noopener");
  const cp = $("#view [data-act='copy']");
  if (cp) cp.onclick = async () => {
    try { await navigator.clipboard.writeText(shareUrl()); toast("Portable link copied — it opens the same page anywhere"); }
    catch { toast("Copy blocked by the browser — the link is shown above"); }
  };
}

/* ---- 06 opportunities ---- */
function viewOpportunities() {
  const filter = S.seen.oppFilter || "all";
  const matched = OPPORTUNITIES.map(o => K.matchOpportunity(S, o));
  const target = K.readiness(S);
  const targetGap = target.gaps[0];
  const list = matched.filter(o => filter === "all" || o.type.toLowerCase() === filter);
  const counts = { eligible: 0, close: 0, "not-yet": 0, year: 0 };
  matched.forEach(o => counts[o.status]++);
  return `<div class="stack">
    <div class="grid g4">
      ${[["CareerOS threshold met", counts.eligible, "var(--accent)"], ["Partial proof", counts.close, "var(--warn)"], ["More evidence needed", counts["not-yet"], "var(--muted)"], ["Outside sample year range", counts.year, "var(--dim)"]].map(([l, v, c]) => `<div class="card"><div class="card-kicker">${l}</div><div class="num-xl" style="margin-top:8px;color:${c};font-size:30px">${v}</div></div>`).join("")}
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${[["all", "Everything"], ["hackathon", "Hackathons"], ["internship", "Internships"], ["competition", "Competitions"], ["certification", "Certifications"], ["program", "Programs"]].map(([k, l]) => `<button class="chip ${filter === k ? "on" : ""}" data-act="filter" data-f="${k}">${l}</button>`).join("")}
    </div>
    <div class="grid g3">
      ${list.map(o => `<div class="opp">
        <div class="opp-top"><div><h4>${esc(o.title)}</h4><div class="org">${esc(o.org)}</div></div>
          <div class="match"><span class="match-track"><i style="width:${Math.min(100, o.match)}%"></i></span>${Math.min(100, o.match)}%</div></div>
        <div class="meta"><span>${esc(o.type)}</span><span>·</span><span>${esc(o.mode)}</span><span>·</span><span>${esc(o.reward)}</span></div>
        <div class="chips">${o.skills.map(s => `<span class="tag ${o.met.includes(s) ? "ok" : ""}">${esc(SKILLS[s] ? SKILLS[s].name : s)}</span>`).join("")}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:8px;border-top:1px dashed rgba(255,255,255,.06)">
          <span class="tag mono ${o.status === "eligible" ? "ok" : o.status === "close" ? "warn" : o.status === "year" ? "bad" : ""}">${o.status === "eligible" ? "CareerOS threshold met" : o.status === "close" ? "partial proof" : o.status === "year" ? "outside sample year range" : "more proof needed"}</span>
          <span class="tiny dim">sample deadline · ${esc(o.deadline || "not supplied")}</span>
        </div>
        <div class="tiny dim" style="margin-top:5px">Sample record · official source URL not attached</div>
      </div>`).join("")}
    </div>
    <div class="banner warn" style="align-items:flex-start"><svg class="ic" aria-hidden="true" style="color:var(--warn)"><use href="#i-alert"/></svg><div class="grow"><b>Static sample opportunities — verify current details</b><p>Your target is ${esc(target.roleName)}${targetGap ? `; its largest current proof gap is ${esc(targetGap.name)}` : " with no open skill gap at this evidence threshold"}. Use the skill chips to spot overlap. The match percentage compares your skill levels with each sample's listed skills, not fit to your target role; the status also applies the sample year range and is not an organizer decision. A level-2 verified skill counts fully, while a level-1 or self-claimed skill counts at 40%. “CareerOS threshold met” requires your year to fall within the sample range and at least 66% of listed skills to be verified at level 2. This page uses ${OPPORTUNITIES.length} static seed records with no official source URLs attached; dates, rewards and year ranges are sample fields, not confirmed live details. Verify the official organizer listing before applying.</p></div></div>
  </div>`;
}

function mountOpportunities() {
  $$("#view [data-act='filter']").forEach(b => b.onclick = () => { S.seen.oppFilter = b.dataset.f; save(); render(false); });
}

/* ---- 07 identity ---- */
function viewIdentity() {
  const m = K.resumeModel(S);
  const withheld = Object.entries(S.claims).filter(([k, v]) => v > K.verifiedLevel(S, k));
  const projects = m.verified.filter(e => e.type !== "quiz").slice(0, 3);
  const certs = m.verified.filter(e => e.type !== "project");
  return `<div class="split">
    <div class="stack">
      <div class="banner ${withheld.length ? "warn" : ""}">
        <svg class="ic" aria-hidden="true" style="color:${withheld.length ? "var(--warn)" : "var(--accent)"}"><use href="#i-${withheld.length ? "alert" : "check"}"/></svg>
        <div class="grow"><b>${withheld.length} claim${withheld.length === 1 ? "" : "s"} withheld from your resume</b><p>${withheld.length ? `${withheld.map(([k]) => SKILLS[k].name).join(", ")} — claimed but unproven. Add evidence or lower the claim.` : "Everything printed on the resume is backed by an evidence item."}</p></div>
      </div>
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Generated resume</p><div class="card-title" style="margin-top:4px">Bullet points written from evidence, not ambition</div></div>
          <div style="display:flex;gap:6px"><button class="btn sm" data-act="print"><svg class="ic" aria-hidden="true" style="width:13px;height:13px"><use href="#i-print"/></svg>PDF</button><button class="btn sm" data-act="copyres">Copy text</button></div></div>
        <div class="resume" id="resumePaper">
          <h2>${esc(S.student.name || "Your name")}</h2>
          <div class="r-sub">${esc(S.student.branch)}${S.student.branch ? " · " : ""}${S.student.year === 6 ? "Graduated" : "Year " + S.student.year}${S.student.college ? " · " + esc(S.student.college) : ""}${S.student.city ? " · " + esc(S.student.city) : ""}</div>
          <div class="r-sec">Target</div>
          <div class="r-item"><b>${esc(m.role.name)} internship</b><p>${esc(m.role.blurb)} Readiness ${m.score}% — gaps listed privately, not on the page.</p></div>
          <div class="r-sec">Verified skills</div>
          <div class="r-skills">${m.skills.map(s => `<span>${esc(s.name)} <span class="verified-mark">L${s.level}</span></span>`).join("") || "<span>None yet</span>"}</div>
          <div class="r-sec">Projects</div>
          ${projects.map(e => `<div class="r-item"><b>${esc(e.title)}</b> <span class="verified-mark">RUBRIC ${e.score}/100</span>
            <p>${esc((e.skills || []).map(s => SKILLS[s]?.name).filter(Boolean).join(" · "))}</p>
            <ul><li>${esc(bulletFor(e))}</li></ul></div>`).join("") || `<div class="r-item"><p>No verified projects yet.</p></div>`}
          <div class="r-sec">Certifications &amp; assessments</div>
          ${certs.map(e => `<div class="r-item"><b>${esc(e.title)}</b> <span class="verified-mark">${e.score}/100</span></div>`).join("") || `<div class="r-item"><p>None verified.</p></div>`}
        </div>
      </div>
    </div>
    <div class="stack">
      <div class="card">
        <p class="card-kicker">Resume integrity</p>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:8px"><span class="num-xl" style="font-size:32px">${m.verified.length}</span><span class="small muted">verified lines</span></div>
        <div class="divider"></div>
        <div class="stack" style="gap:9px">
          ${[["Every bullet traces to the ledger", "Review source links in the Showcase snapshot where provided. A rubric score does not authenticate linked work."], ["Claims are capped by proof", "A level 3 claim with level 1 evidence prints as level 1."], ["Gaps stay private", "Missing skills shape your plan, they do not appear as weaknesses."]].map(([a, b]) => `<div><div style="font-size:12px;font-weight:550">${a}</div><div class="tiny dim">${b}</div></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <p class="card-kicker">Withheld</p>
        ${withheld.map(([k, v]) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px dashed rgba(255,255,255,.06);font-size:12px"><span>${esc(SKILLS[k].name)}</span><span class="tag warn mono">L${v} claimed</span></div>`).join("") || `<p class="small muted" style="margin-top:8px">Nothing withheld. That is rare and worth saying out loud.</p>`}
        <button class="btn sm" style="margin-top:12px" data-act="go" data-go="verify">Add evidence</button>
      </div>
    </div>
  </div>`;
}

function bulletFor(e) {
  const sk = (e.skills || []).map(s => SKILLS[s]?.name).filter(Boolean);
  return `Built ${e.title.toLowerCase()} using ${sk.join(", ")}; reviewed at ${e.score}/100 against a technical rubric.`;
}

function mountIdentity() {
  const p = $("#view [data-act='print']"); if (p) p.onclick = () => window.print();
  const c = $("#view [data-act='copyres']");
  if (c) c.onclick = async () => {
    const txt = $("#resumePaper").innerText;
    try { await navigator.clipboard.writeText(txt); toast("Resume text copied"); } catch { toast("Copy blocked by the browser"); }
  };
}

/* ---- 08 jobs ---- */
function viewJobs() {
  const rows = Object.entries(ROLES).map(([id, role]) => {
    const r = K.readiness({ ...S, goal: id }, { light: true });
    return { id, role, score: r.score, gaps: r.gaps.slice(0, 2) };
  }).sort((a, b) => b.score - a.score);
  const openings = OPPORTUNITIES.filter(o => o.type === "Internship").map(o => K.matchOpportunity(S, o)).sort((a, b) => b.match - a.match);
  const target = K.readiness(S);
  const nextGap = target.gaps[0];
  const fitNote = `<div class="banner warn" style="align-items:flex-start"><svg class="ic" aria-hidden="true" style="color:var(--warn)"><use href="#i-alert"/></svg><div class="grow"><b>CareerOS estimates, not hiring decisions</b><p>Role scores compare this evidence ledger with each role profile. Internship dates and employer hiring counts below are snapshots, not confirmed current openings or employer criteria. Verify listings, deadlines and eligibility with official sources. ${nextGap ? `Next proof step for ${esc(target.roleName)}: ${esc(nextGap.name)} — ${esc(SKILLS[nextGap.skill].res)}.` : `No open skill gap remains for ${esc(target.roleName)} at this evidence threshold; confirm actual role requirements with the employer.`}</p></div>${nextGap ? `<button class="btn sm" data-act="go" data-go="verify">Build next proof</button>` : ""}</div>`;
  return `<div class="split">
    <div class="stack">
      ${fitNote}
      <div class="card">
                  <div class="card-head"><div><p class="card-kicker">Cross-role readout</p><div class="card-title" style="margin-top:4px">Same evidence, ${Object.keys(ROLES).length} readiness estimates</div></div></div>
        ${rows.map(r => `<div style="padding:11px 0;border-bottom:1px dashed rgba(255,255,255,.06)">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px">
            <div style="display:flex;align-items:center;gap:8px"><span style="font-size:12.5px;font-weight:${r.id === S.goal ? 600 : 500}">${esc(r.role.name)}</span>${r.id === S.goal ? `<span class="tag ok mono" style="font-size:8.5px">goal</span>` : ""}</div>
            <span class="mono" style="font-size:12px;color:${r.score >= 70 ? "var(--accent)" : r.score >= 40 ? "var(--warn)" : "var(--dim)"}">${r.score}%</span>
          </div>
          <div class="meter" style="height:3px;margin-top:7px"><i style="width:${r.score}%"></i></div>
          <div class="tiny dim" style="margin-top:5px">Missing: ${r.gaps.map(g => g.name).join(", ") || "nothing"}</div>
        </div>`).join("")}
        <p class="tiny dim" style="margin-top:12px">Switch goal on the Discover page and every module recomputes from the same evidence.</p>
      </div>
    </div>
    <div class="stack">
      <div class="card">
        <div class="card-head"><div><p class="card-kicker">Matched sample internships</p><div class="card-title" style="margin-top:4px">Ranked by proof, not by wish</div></div></div>
        ${openings.slice(0, 6).map(o => `<div style="padding:9px 0;border-bottom:1px dashed rgba(255,255,255,.06)">
          <div style="display:flex;justify-content:space-between;gap:8px"><span style="font-size:12px">${esc(o.title)}</span><span class="mono tiny" style="color:${o.status === "eligible" ? "var(--accent)" : "var(--warn)"}">${Math.min(100, o.match)}%</span></div>
          <div class="tiny dim">${esc(o.org)} · ${esc(o.reward)} · ${esc(o.mode)} · sample deadline ${esc(o.deadline || "not supplied")}</div>
          <div class="tiny dim">CareerOS status: ${o.status === "eligible" ? "year and skill threshold met" : o.status === "close" ? "partial proof; verification still needed" : o.status === "year" ? "outside sample year range" : "more proof needed"} · sample, not live-verified</div>
          <div class="chips" style="margin-top:5px">${o.missing.slice(0, 3).map(s => `<span class="tag" style="font-size:9.5px">${esc(SKILLS[s].name)}</span>`).join("")}</div>
        </div>`).join("")}
        <button class="btn sm" style="margin-top:12px" data-act="go" data-go="opportunities">All opportunities</button>
      </div>
      ${hyderabadCard()}
    </div>
  </div>`;
}

/* ---- Hyderabad employer directory (source: hyderabadstartupsmap.lol) ---- */

function hyderabadCard() {
  const board = K.employerBoard(S);
  const hiring = board.filter(e => (e.openings || 0) > 0).length;
  return `<div class="card">
    <div class="card-head"><div><p class="card-kicker">Hyderabad employer map</p><div class="card-title" style="margin-top:4px">Ranked by what you can prove</div></div><span class="tag mono">${board.length} firms</span></div>
    <p class="small muted">${hiring ? `${hiring} of these were advertising openings when the map was read.` : ""} Each row is scored against the four heaviest skills its teams hire for — not by keyword.</p>
    <div class="hyb-list">${board.slice(0, 8).map(e => `<div class="hyb">
      <div class="hyb-top"><b>${esc(e.name)}</b><span class="mono tiny" style="color:${e.fit.match >= 60 ? "var(--accent)" : e.fit.match >= 30 ? "var(--warn)" : "var(--dim)"}">${e.fit.match}%</span></div>
      <div class="tiny dim">${esc(e.sector)} · ${esc(e.fit.roleName)}${e.openings ? ` · ${e.openings} openings` : ""}</div>
      <div class="tiny dim" style="margin-top:3px">${e.fit.missing.length ? `Missing: ${esc(e.fit.missing.map(s => SKILLS[s] ? SKILLS[s].name : s).join(", "))}` : "Nothing missing — this is an application, not a study plan."}</div>
      ${e.domain ? `<a class="hyb-link" href="https://${esc(e.domain)}" target="_blank" rel="noopener">${esc(e.domain)}<svg class="ic" aria-hidden="true" style="width:10px;height:10px"><use href="#i-link"/></svg></a>` : ""}
    </div>`).join("")}</div>
    <p class="tiny dim" style="margin-top:10px">Directory from <a href="${esc(K.HYDERABAD_SOURCE.url)}" target="_blank" rel="noopener">hyderabadstartupsmap.lol</a> — company names and hiring counts are theirs. The fit score is computed here from your verified evidence.</p>
  </div>`;
}

/* ---------------- agent ---------------- */

function agentNextSteps() {
  const phases = K.roadmap(S);
  const phase = phases.find(item => item.tasks.some(task => !task.done));
  const task = phase?.tasks.find(item => !item.done);
  const rank = { eligible: 0, close: 1, "not-yet": 2, year: 3 };
  const sampleInternship = OPPORTUNITIES.filter(item => item.type === "Internship")
    .map(item => K.matchOpportunity(S, item))
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || b.match - a.match)[0];
  return {
    nextRoadmapTask: task ? { phase: phase.weeks, title: task.name, skill: task.skill, resource: SKILLS[task.skill]?.res || "" } : null,
    sampleInternship: sampleInternship ? { title: sampleInternship.title, org: sampleInternship.org, match: Math.min(100, sampleInternship.match), status: sampleInternship.status, deadline: sampleInternship.deadline } : null
  };
}

function ctx() {
  const r = K.readiness(S);
  return {
    name: S.student.name, goal: ROLES[r.roleId].name, score: r.score, parts: r.parts,
    gaps: r.gaps.slice(0, 4).map(g => ({ skill: g.name, claimed: g.claimed, verified: g.verified, reason: g.reason })),
    verifiedSkills: r.verifiedSkills, totalSkills: r.totalSkills, evidence: S.ledger.length,
    ikigai: K.ikigaiDiagnosis(S).label,
    ...agentNextSteps()
  };
}

function localReply(q) {
  const r = K.readiness(S);
  const g = r.gaps[0];
  const ql = q.toLowerCase();
  const nextSteps = agentNextSteps();
  if (/why|score|ready|readiness/.test(ql)) {
    return `You are at ${r.score}%. The breakdown: skills ${r.parts.skill}%, evidence ${r.parts.evidence}%, identity ${r.parts.identity}%, momentum ${r.parts.momentum}%.\n\nThe bottleneck is ${g ? g.name : "nothing"} — ${g ? g.reason.toLowerCase() : ""}. Skills carry 55% of the score, so an unproven skill costs you twice: once in the skill term, once in evidence coverage.`;
  }
  if (/week|plan|next|do/.test(ql)) {
    const task = nextSteps.nextRoadmapTask;
    return `${task ? `Roadmap ${task.phase}: ${task.title}.` : g ? `This week: ${g.name}.` : "This week: apply."}\n\n1. ${task?.resource || (g ? SKILLS[g.skill].res : "Shortlist three roles")}\n2. Ship one artefact and submit the link for verification\n3. Update the claim matrix honestly — drop anything you cannot defend\n\nThe roadmap reorders itself the moment a new item is verified.`;
  }
  if (/intern|job|apply|select/.test(ql)) {
    const task = nextSteps.nextRoadmapTask;
    const lead = nextSteps.sampleInternship;
    return `Recruiters do not read claims, they click links. Right now ${r.verifiedSkills} of ${r.totalSkills} role skills are backed by evidence.\n\nNext roadmap step: ${task ? `${task.title} — ${task.resource}` : "build one inspectable artefact for your largest gap"}. ${lead ? `One sample internship to verify: ${lead.title} at ${lead.org}, ${lead.match}% CareerOS skill match, sample deadline ${lead.deadline}. This is not a confirmed vacancy; check the official listing and its eligibility rules.` : "Confirm current listings and eligibility directly with employers."}`;
  }
  if (/portfolio|recruiter|review/.test(ql)) {
    const items = S.ledger.filter(e => e.score >= 60).length;
    return `As a recruiter I see ${items} rubric-scored evidence item${items === 1 ? "" : "s"} and a ${r.score}% readiness claim I can audit.\n\nWhat is missing: a one-line problem statement per project, and a result with a number in it. "Built a dashboard" is a task. "Cut a shop's stock-out checks from 2 hours to 10 minutes" is evidence.`;
  }
  return `Here is your career readout: ${r.score}% ready for ${ROLES[r.roleId].name}, ${r.verifiedSkills}/${r.totalSkills} skills proven.\n\nBiggest lever: ${g ? `${g.name} (${g.reason.toLowerCase()})` : "apply to the matched roles"}. Ask me "what should I do this week" for the concrete plan.`;
}

const agent = { open: false, msgs: [], busy: false, returnFocus: null };

function agentAdd(role, text) {
  const body = $("#agentBody");
  const el = document.createElement("div");
  el.className = "msg " + role;
  el.textContent = text;
  body.appendChild(el);
  body.scrollTop = body.scrollHeight;
  return el;
}

async function agentAsk(q) {
  q = String(q).trim().slice(0, 500);
  if (!q || agent.busy) return;
  agent.busy = true;
  const send = $("#agentForm button");
  send.disabled = true;
  $("#agentBody").setAttribute("aria-busy", "true");
  agentAdd("me", q);
  try {
    const remote = await requestRemoteReply(q, ctx(), { enabled: remoteAgentEnabled, consent: $("#agentConsent").checked });
    agentAdd("bot", (remote || localReply(q)) + (remote ? "\n\nSource: remote AI prose; scores remain local." : "\n\nSource: local deterministic career kernel."));
  } finally {
    agent.busy = false;
    send.disabled = false;
    $("#agentBody").setAttribute("aria-busy", "false");
  }
}

function closeAgent() {
  if (!agent.open) return;
  const d = $("#agentDrawer");
  setOverlay(d, false, [$("#app"), $("#boot"), $(".skip")]);
  $("#agentLaunch").setAttribute("aria-expanded", "false");
  agent.open = false;
  const target = agent.returnFocus?.isConnected ? agent.returnFocus : $("#agentLaunch");
  target?.focus({ preventScroll: true });
}

function openAgent(q, opener = document.activeElement) {
  const d = $("#agentDrawer");
  if (!agent.open) agent.returnFocus = opener;
  setOverlay(d, true, [$("#app"), $("#boot"), $(".skip")]);
  d.setAttribute("aria-label", "Career agent");
  $("#agentLaunch").setAttribute("aria-expanded", "true");
  $("#agentContext").textContent = remoteAgentEnabled ? "local by default · remote optional" : "local deterministic mode";
  $("#agentConsentWrap").hidden = !remoteAgentEnabled;
  agent.open = true;
  if (!agent.msgs.length) {
    agent.msgs.push(1);
    const r = K.readiness(S);
    agentAdd("bot", `I read your profile, not a prompt template. ${r.score}% ready for ${ROLES[r.roleId].name}; strongest gap: ${r.gaps[0] ? r.gaps[0].name : "none"}.\n\nLocal guidance connects your roadmap, evidence, identity and sample opportunities. Pick a prompt or ask a career question.`);
    $("#agentChips").innerHTML = AGENT_PROMPTS.map(p => `<button class="chip" data-q="${esc(p.replace("{score}", r.score))}">${esc(p.replace("{score}", r.score))}</button>`).join("");
    $$("#agentChips .chip").forEach(b => b.onclick = () => agentAsk(b.dataset.q));
  }
  if (q) setTimeout(() => agentAsk(q), 180);
  $("#agentInput").focus();
}

/* ---------------- router ---------------- */

function currentView() {
  const h = (location.hash || "#/command").replace("#/", "");
  return VIEWS[h] ? h : "command";
}

function noPathBanner() {
  return `<div class="banner warn" style="margin-bottom:14px"><svg class="ic" aria-hidden="true" style="color:var(--warn)"><use href="#i-alert"/></svg><div class="grow"><b>No path registered yet</b><p>This readout is a sample using ${esc(ROLES.data_analyst.name)}. Answer the four circles and pick a path in Discover to compute your own.</p></div><button class="btn sm" data-act="go" data-go="discover">Open Discover</button></div>`;
}

function render(animate = true, keepScroll = false) {
  if (splashShowing || sharedMode) return;
  if (!S.seen.onboarded) return renderEnroll();
  if (S.seen.intro) return renderIntro();
  shell(true);
  const id = currentView();
  const v = VIEWS[id];
  const view = $("#view");
  const sameView = view.dataset.view === id;
  const focus = sameView ? captureFocus(view) : null;
  // Claim changes should not erase an evidence form being drafted.
  const draft = sameView && !animate && id === "verify" ? ["evTitle", "evType", "evUrl", "evDesc"].map(key => [key, $("#" + key)?.value]) : [];
  const pickedSkills = sameView && !animate && id === "verify" ? $$("#evSkills .chip.on").map(c => c.dataset.skill) : [];
  $("#viewEyebrow").textContent = v.eyebrow;
  $("#viewTitle").textContent = v.title;
  $$("#nav a").forEach(a => {
    a.classList.toggle("on", a.dataset.view === id);
    if (a.dataset.view === id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  view.innerHTML = (id !== "discover" && !S.goal ? noPathBanner() : "") + v.render();
  view.dataset.view = id;
  for (const [key, value] of draft) if ($("#" + key) && value !== undefined) $("#" + key).value = value;
  $$("#evSkills .chip").forEach(c => {
    const selected = pickedSkills.includes(c.dataset.skill);
    c.classList.toggle("on", selected); c.setAttribute("aria-pressed", String(selected));
  });
  if (animate) { view.style.animation = "none"; void view.offsetWidth; view.style.animation = ""; }
  topbar();
  ({ discover: mountDiscover, command: mountCommand, showcase: mountShowcase, opportunities: mountOpportunities, identity: mountIdentity, verify: mountVerify }[id] || (() => {}))();
  restoreFocus(view, focus);
  if (!keepScroll) window.scrollTo({ top: 0, behavior: animate && !reducedMotion(window) ? "smooth" : "auto" });
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  if (act === "go") { location.hash = "#/" + t.dataset.go; }
  if (act === "agent") { openAgent(t.dataset.q || "", t); }
});

$("#agentLaunch").onclick = e => openAgent("", e.currentTarget);
$("#agentClose").onclick = closeAgent;
$("#agentForm").onsubmit = e => { e.preventDefault(); const i = $("#agentInput"); agentAsk(i.value); i.value = ""; };
$("#agentInput").addEventListener("keydown", e => { if (e.key === "Escape") $("#agentClose").click(); });
$("#studentChip").onclick = () => openProfile();
document.addEventListener("keydown", e => {
  const layer = $("#modal").classList.contains("open") ? $("#modal") : agent.open ? $("#agentDrawer") : null;
  if (trapFocus(e, layer)) return;
  if (e.key === "Escape") {
    if ($("#modal").classList.contains("open")) { closeModal(); return; }
    if (agent.open) closeAgent(); return;
  }
  if (layer || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
  if (sharedMode || !S.seen.onboarded || S.seen.intro) return;
  const order = ["discover", "command", "roadmap", "verify", "showcase", "opportunities", "identity", "jobs"];
  const n = Number(e.key);
  if (n >= 1 && n <= 8) { e.preventDefault(); location.hash = "#/" + order[n - 1]; }
});

function openProfile() {
  if (agent.open) closeAgent();
  const m = $("#modalBody");
  m.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-start"><div><p class="card-kicker">Career profile</p><h3 style="margin-top:5px;font-size:16px">The two inputs everything derives from</h3></div><button class="icon-btn" id="mClose" type="button" aria-label="Close career profile"><svg class="ic" aria-hidden="true"><use href="#i-close"/></svg></button></div>
    <div class="stack" style="margin-top:16px">
      <div class="field"><label for="mName">Name</label><input class="input" id="mName" maxlength="40" value="${esc(S.student.name)}" /></div>
      <div class="grid g2" style="gap:10px">
        <div class="field"><label for="mBranch">Degree / stream</label><input class="input" id="mBranch" maxlength="40" value="${esc(S.student.branch)}" /></div>
        <div class="field"><label for="mYear">Year</label><select class="input" id="mYear">${[1, 2, 3, 4, 5].map(y => `<option value="${y}" ${S.student.year === y ? "selected" : ""}>Year ${y}</option>`).join("")}<option value="6" ${S.student.year === 6 ? "selected" : ""}>Graduated</option></select></div>
      </div>
      <div class="field"><label for="mGoal">Goal</label><select class="input" id="mGoal">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${S.goal === k ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button class="btn primary" id="mSave">Save</button><button class="btn" id="mReset">Reset to demo</button><button class="btn" id="mFresh">Start over</button></div>
      <p class="tiny dim">Stored locally on this device only. No account, no upload.</p>
    </div>`;
  const modal = $("#modal");
  setOverlay(modal, true, [$("#app"), $("#boot"), $(".skip"), $("#agentDrawer")]);
  modal.setAttribute("aria-label", "Career profile");
  $("#mClose").onclick = closeModal;
  setTimeout(() => { const n = $("#mName"); if (n) n.focus(); }, 30);
  $("#mSave").onclick = () => {
    S.student.name = $("#mName").value.trim().slice(0, 40); S.student.branch = $("#mBranch").value.trim().slice(0, 40);
    S.student.year = Number($("#mYear").value); S.goal = $("#mGoal").value;
    save(); closeModal(); render(false); toast("Profile updated — all modules recomputed");
  };
  $("#mReset").onclick = () => { S = seed(); S.seen.onboarded = true; save(); closeModal(); render(false); toast("Demo student restored"); };
  $("#mFresh").onclick = () => {
    try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch {}
    location.href = location.pathname + "?reset=1";
  };
}
function closeModal() {
  const m = $("#modal");
  setOverlay(m, false, [$("#app"), $("#boot"), $(".skip")]);
  $("#agentDrawer").inert = true;
  const chip = $("#studentChip");
  if (chip) chip.focus();
}
$("#modal").onclick = e => { if (e.target.id === "modal") closeModal(); };

addEventListener("hashchange", () => {
  render();
  const v = $("#view");
  if (v && !sharedMode) v.focus({ preventScroll: true });
});

function boot() {
  if (maybeReset()) S = load();
  // The shloka plays on every full page load, then registration (or the app
  // if this browser already has a profile).
  const shared = readShareState();
  if (shared) return renderShared(shared);
  renderSplash();
}
boot();
