/* ขวัญแผ่นดิน — UI: map, panels, modals, game loop */
"use strict";

const $ = (s, root = document) => root.querySelector(s);
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = typeof T === "function" ? T(v) : v;
    else if ((k === "title" || k === "placeholder" || k === "aria-label") && typeof T === "function") e.setAttribute(k, T(String(v)));
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, v);
  }
  kids.flat(3).forEach((c) => { if (c === null || c === undefined || c === false) return; e.append(c.nodeType ? c : typeof T === "function" ? T(String(c)) : String(c)); });
  return e;
}
const bar = (v, cls = "") => el("div", { class: "bar " + cls }, el("span", { style: `width:${clamp(v, 0, 100)}%` }));
const tag = (t, cls = "") => el("span", { class: "tag " + cls, text: t });
const signed = (v, d = 0) => (v > 0 ? "+" : "") + (d ? v.toFixed(d) : Math.round(v));
/* v1.26: picker chips: radio / checkbox cards with an icon, used instead of dropdowns.
 * o = { items: [{ v, icon, t, sub, dis, title }], value (single) | [values] (multi), multi, all, onChange(v), label, cls } */
/* v1.30: every option can carry a few stats; the best and worst value of each stat across the options is coloured
   stats: [{ t: "label", v: number, s: "shown text", hi: true (higher is better) | false (lower is better) | undefined (no compare) }] */
function pkStat(t, v, s, hi) { return { t, v, s: s === undefined ? String(v) : s, hi }; }
function pkRank(items) {
  const rank = {}, by = {};
  items.forEach((i) => (i.stats || []).forEach((x) => { if (x && typeof x.v === "number" && Number.isFinite(x.v) && x.hi !== undefined && !i.dis) (by[x.t] = by[x.t] || []).push(x.v); }));
  // colour only what stands out: a best or worst shared by more than half the options is left plain
  for (const t in by) {
    const vs = by[t], mx = Math.max(...vs), mn = Math.min(...vs), half = Math.max(1, vs.length / 2), cnt = (x) => vs.filter((v) => Math.abs(v - x) < 1e-9).length;
    if (mx - mn > 1e-9 && vs.length > 1) rank[t] = { mx: cnt(mx) <= half ? mx : NaN, mn: cnt(mn) <= half ? mn : NaN };
  }
  return rank;
}
function pkStats(i, rank) {
  const st = (i.stats || []).filter(Boolean); if (!st.length) return null;
  return el("span", { class: "pst" }, st.map((x) => {
    const r = rank[x.t]; let c = "";
    if (r && !i.dis && typeof x.v === "number") { const good = x.hi ? r.mx : r.mn, bad = x.hi ? r.mn : r.mx; c = Math.abs(x.v - good) < 1e-9 ? " best" : Math.abs(x.v - bad) < 1e-9 ? " worst" : ""; }
    return el("span", { class: "sv" + c }, x.t ? el("i", { text: x.t }) : null, el("span", { text: x.s }));
  }));
}
function diffStats(k) {
  const D = DIFFICULTY[k], th = typeof THR_DIFF !== "undefined" ? THR_DIFF[k] : null;
  return [pkStat("ป้องกันเมือง", D.def, `×${D.def}`, true), pkStat("อิทธิพลฟื้น", D.regen, `×${D.regen}`, true), pkStat("ภัยร้าย", D.bad, `×${D.bad}`, false), th ? pkStat("ศัตรูบุก", th, `×${th}`, false) : null];
}
function pickChips(o) {
  const multi = !!o.multi, cur = multi ? (o.value || []) : o.value, name = "pk" + (++pickChips.n);
  const kids = [], rank = pkRank(o.items), hasSt = o.items.some((i) => i.stats && i.stats.length);
  if (multi && o.all) {
    const en = o.items.filter((i) => !i.dis), nOn = en.filter((i) => cur.includes(i.v)).length, full = nOn > 0 && nOn === en.length;
    const box = el("input", { type: "checkbox", checked: full || null, onchange: (e) => o.onChange(e.target.checked ? en.map((i) => i.v) : []) });
    box.indeterminate = nOn > 0 && !full;
    kids.push(el("label", { class: "pick all" + (full ? " on" : "") }, box, el("span", { class: "ic", "aria-hidden": "true" }, full ? "☑️" : "⬜"), el("span", { class: "tx" }, el("b", { text: "ทั้งหมด" }), el("small", { text: `เลือก ${nOn}/${en.length}` }))));
  }
  o.items.forEach((i) => {
    const on = multi ? cur.includes(i.v) : cur === i.v;
    const inp = el("input", { type: multi ? "checkbox" : "radio", name, value: String(i.v), checked: on || null, disabled: i.dis || null,
      onchange: (e) => {
        const box = e.target.closest(".picks"); // keep the look right even where the caller does not redraw (modals, chart)
        if (box && !multi) box.querySelectorAll(".pick").forEach((l) => { const x = l.querySelector("input"); l.classList.toggle("on", !!(x && x.checked)); });
        if (multi) o.onChange(e.target.checked ? [...cur, i.v] : cur.filter((x) => x !== i.v)); else o.onChange(i.v); } });
    kids.push(el("label", { class: "pick" + (on ? " on" : "") + (i.dis ? " dis" : ""), title: i.title || null }, inp,
      i.icon ? el("span", { class: "ic", "aria-hidden": "true" }, i.icon) : null,
      el("span", { class: "tx" }, el("b", { text: i.t }), i.sub ? el("small", { text: i.sub }) : null, pkStats(i, rank)),
      i.rec ? el("span", { class: "prec", title: i.rec === true ? "แนะนำ" : i.rec }, "⭐") : null));
  });
  return el("div", { class: "picks " + (o.cls || "") + (hasSt ? " hasst" : ""), role: multi ? "group" : "radiogroup", "aria-label": o.label || null }, kids);
}
pickChips.n = 0;

const UI = {
  tab: "overview", mapMode: "political", speed: 0, lastSpeed: 1, selected: null, hover: null,
  modal: null, acc: 0, last: 0, lastPane: 0, showThai: true, logFilter: "all", chartMetric: "pop",
  relSync: true, relDraft: { doctrines: [], name: "", creed: "", summary: "", hint: "" },
  decree: { text: "", result: null, busy: false, stream: "" }, chat: [], chatBusy: false, chatStream: "",
  chronicle: "", chronBusy: false, forecast: "", foreBusy: false, fateBusy: false, aiErr: "",
  geom: { cs: 10, ox: 0, oy: 0, r0: 0, c0: 0, rows: 0, cols: 0 }, ticksSinceSave: 0, dl: null, view: "sea",
};
const SPEED_MS = [0, 1500, 650, 220]; // v1.28: slower; ▶ is now about 1.5 s per turn
/* v1.14: modern years are packed with events, so each one takes longer in real time.
 * v1.28: early turns cover 3–5 years each, so they take longer too (a year should not fly by) */
function eraSlow(y) { const step = typeof yearsPerTick === "function" && S ? yearsPerTick() : 1; return (y < 1800 ? 1 : y < 1945 ? 1.4 : y < 2000 ? 1.9 : 2.6) * (1 + (step - 1) * 0.15); }
/* v1.14: interface size (the map canvas itself is never scaled, so clicks stay exact) */
const UI_SCALES = [[1, "ปกติ"], [1.15, "ใหญ่"], [1.3, "ใหญ่มาก"], [1.5, "ใหญ่ที่สุด"]];
function uiScale() { try { const v = parseFloat(localStorage.getItem("khwan_uiscale")); if (v > 0.8 && v < 2) return v; } catch (e) { /* ignore */ } return window.innerWidth <= 760 || window.innerHeight <= 520 ? 1 : 1.15; } // phones start at normal size
function applyUiScale(v) {
  try { localStorage.setItem("khwan_uiscale", String(v)); } catch (e) { /* ignore */ }
  document.documentElement.style.setProperty("--ui-scale", String(v));
  if (typeof drawMap === "function" && typeof S !== "undefined" && S) { drawMap(); }
}
/* Everything that belongs to one game. Bumping UI.gen makes late Claude replies for the previous game drop themselves. */
function resetGameUI() {
  UI.gen = (UI.gen || 0) + 1;
  UI.decree = { text: "", result: null, busy: false, stream: "" }; UI.chat = []; UI.chatBusy = false; UI.chatStream = "";
  UI.chronicle = ""; UI.chronBusy = false; UI.forecast = ""; UI.foreBusy = false; UI.fateBusy = false; UI.askText = ""; UI.dream = false;
  if (typeof UIDEV !== "undefined") { UIDEV.build = { rid: null, text: "", result: null, busy: false, stream: "" }; UIDEV.canalTo = {}; UIDEV.provSel = {}; UIDEV.provDraft = { regs: [], type: "changwat", name: "" }; UIDEV.capPick = null; }
}
const SAVE_KEY = "khwan_save_v1";
const GAME_VERSION = "1.30";

/* ---------- Boot ---------- */
function boot(hotData) {
  document.documentElement.style.setProperty("--ui-scale", String(uiScale()));
  if (typeof LAYERS !== "undefined") UI.showThai = LAYERS.thai.on; // mapnav.js loads before UI exists
  { const tb = $("#toasts"), mw = $("#map") && $("#map").parentElement; if (tb && mw) { if (getComputedStyle(mw).position === "static") mw.style.position = "relative"; mw.append(tb); tb.classList.add("inmap"); } } // toasts live in the map corner, never over the side panel
  buildTabs(); buildMapModes(); bindTop();
  if (typeof i18nStatic === "function" && I18N.lang === "en") i18nStatic();
  window.addEventListener("resize", () => drawMap());
  const cv = $("#map");
  cv.addEventListener("mousemove", onMapMove);
  cv.addEventListener("mouseleave", () => { UI.hover = null; $("#tip").hidden = true; drawMap(); });
  cv.addEventListener("click", onMapClick);
  if (typeof bindMapNav === "function") { bindMapNav(cv); navButtons(); }
  document.addEventListener("keydown", onKey);
  $("#pane").addEventListener("pointerdown", () => { UI.pointerDown = true; });
  document.addEventListener("pointerup", () => { UI.pointerDown = false; });
  document.addEventListener("pointercancel", () => { UI.pointerDown = false; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) autosave(); });
  window.addEventListener("pagehide", () => autosave()); // closing the tab or leaving the page keeps the latest state
  UI_HOOKS.openReport = () => { sfx("gong"); openReport(); };
  UI_HOOKS.snapshotReport = (ch) => { try { const R = reportData(); (S.reports || (S.reports = [])).push({ ch, title: (DATA.CHAPTERS[ch] || {}).title || "", rows: R.rows, label: R.label, year: R.year, nation: R.nation }); } catch (e) { console.error(e); } };
  if (window.claude && window.claude.use) window.claude.use("downloads").then((d) => { UI.dl = d; }).catch(() => {});
  let restored = false;
  if (hotData && hotData.save) { try { deserialize(hotData.save); restored = true; Object.assign(UI, hotData.ui || {}); } catch (e) { restored = false; } }
  if (restored) { UI.speed = 0; renderAll(); }
  else showStart();
  requestAnimationFrame(loop);
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
    try { window.claude.hot.snapshot(() => ({ save: S ? serialize() : null, ui: { tab: UI.tab, mapMode: UI.mapMode, view: UI.view } })); } catch (e) { /* optional */ }
  }
}
function onAIReady() { if (S && UI.tab === "council") renderPane(); }

/* ---------- Loop ---------- */
function loop(t) {
  const dt = Math.min(250, t - (UI.last || t)); UI.last = t;
  if (S && !UI.modal && UI.speed > 0 && !S.ended || (S && S.sandbox && !UI.modal && UI.speed > 0)) {
    UI.acc += dt;
    const ms = SPEED_MS[UI.speed] * eraSlow(S.year);
    let ticked = false;
    try {
      while (UI.acc >= ms) {
        UI.acc -= ms; tick(); ticked = true; UI.ticksSinceSave++;
        if (processQueue()) { UI.acc = 0; break; }
        if (S.ended && !S.sandbox) break;
      }
      if (ticked) {
        flushToasts(); renderTop(); drawMap();
        if (t - UI.lastPane > 280) { UI.lastPane = t; renderPane(true); }
        if (UI.ticksSinceSave >= 25) autosave();
      }
    } catch (err) {
      console.error(err); setSpeed(0); UI.acc = 0;
      queueToast("เกิดข้อผิดพลาดในเกม หยุดเวลาไว้ก่อน (บันทึกล่าสุดยังอยู่)"); flushToasts();
    }
  }
  requestAnimationFrame(loop);
}
function setSpeed(n) {
  if (n > 0) UI.lastSpeed = n;
  UI.speed = n; UI.acc = 0;
  for (let i = 0; i < 4; i++) $("#sp" + i).setAttribute("aria-pressed", String(i === n));
}
function bindTop() {
  for (let i = 0; i < 4; i++) $("#sp" + i).addEventListener("click", () => setSpeed(i));
}
function onKey(e) {
  if (!S || UI.modal) return;
  const tg = e.target.tagName;
  if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === "Space" && (tg === "BUTTON" || tg === "SUMMARY" || tg === "A")) return;
  if (e.code === "Space") { e.preventDefault(); setSpeed(UI.speed ? 0 : UI.lastSpeed); }
  if (["Digit1", "Digit2", "Digit3"].includes(e.code)) setSpeed(+e.code.slice(-1));
}

/* ---------- Event queue → modals ---------- */
const EYEBROW = { cw_declared: "ศึก · สงคราม", cw_sue: "ศึก · เจรจา", cw_demand: "ศึก · เจรจา", debt_default: "การคลัง", dip_offer: "การทูต", ally_call: "การทูต · พันธมิตร", farmers_arrive: "ประวัติศาสตร์", bronze_news: "ประวัติศาสตร์", iron_news: "ประวัติศาสตร์", drum_trade: "ประวัติศาสตร์", india_beads: "ประวัติศาสตร์", ashoka_mission: "ประวัติศาสตร์", kaundinya: "ประวัติศาสตร์", funan_rise: "ประวัติศาสตร์", wu_envoys: "ประวัติศาสตร์", pallava_script: "ประวัติศาสตร์", dust_veil: "ประวัติศาสตร์", yue_refugees: "ประวัติศาสตร์", empire_demand: "ศึก", invasion: "ศึก", rebellion: "บ้านเมือง", coup: "ราชสำนัก", succession_crisis: "ราชสำนัก", new_ruler: "ราชสำนัก", claude: "ชะตาลิขิต · Claude",
  gw_ww1: "มหาอำนาจ", gw_ww2: "มหาอำนาจ", gw_end: "มหาอำนาจ",
  asian_crisis: "เศรษฐกิจ", uhc2002: "สาธารณสุข", tsunami: "ภัยพิบัติ", flood2011: "ภัยพิบัติ", aec: "การทูต", covid: "โรคระบาด", ai_boom: "เทคโนโลยี", ww3_start: "ฉากสมมติ", ageing: "ผู้คน", malacca: "ฉากสมมติ", cyberwar: "ฉากสมมติ", nuclear_brink: "ฉากสมมติ", ww3_end: "ฉากสมมติ", agi: "ฉากสมมติ", sea_rise: "ฉากสมมติ",
  ww1_join: "สงครามโลก", flu1918: "โรคระบาด", versailles: "การทูต", depression: "เศรษฐกิจ", revolution1932: "การปกครอง", franco_thai: "สงครามโลก", japan1941: "สงครามโลก", free_thai: "สงครามโลก", ww2_end: "สงครามโลก", cold_war_bloc: "สงครามเย็น", communist_insurgency: "สงครามเย็น", us_bases: "สงครามเย็น", asean: "การทูต", oil_shock: "เศรษฐกิจ", student_uprising: "การปกครอง", refugees: "ผู้คน", amnesty: "สงครามเย็น", fdi_boom: "เศรษฐกิจ",
  colonial_ultimatum: "ภัยอาณานิคม", burney: "ชาติตะวันตก", bowring: "ชาติตะวันตก", missionary_doctor: "ชาติตะวันตก", chinese_labor: "ผู้คน", meiji: "การปกครอง", japan_wins: "ข่าวโลก", treaty1909: "ภัยอาณานิคม",
  ming_envoy: "การทูต", zhenghe: "ประวัติศาสตร์", sakdina: "การปกครอง", portuguese_arrive: "ชาติตะวันตก", naresuan: "ศึก", samurai: "ประวัติศาสตร์", voc_blockade: "ชาติตะวันตก", narai_france: "ชาติตะวันตก",
  tai_wave: "ประวัติศาสตร์", tai_lords: "บ้านเมือง", chamadevi: "ประวัติศาสตร์", angkor_envoy: "การทูต", chola_raid: "ประวัติศาสตร์", lankawong: "ศาสนา", mongol_envoy: "การทูต", thai_script: "ประวัติศาสตร์", islam_traders: "ศาสนา", ending: "จบบท", final_end: "จบเกม" };
function processQueue() {
  if (UI.modal) return true; // never replace a modal the player is looking at
  while (S.queue.length) {
    const e = S.queue[0];
    const def = EV[e.def];
    if (!def) { S.queue.shift(); continue; }
    // a raid we are all but certain to beat is fought without stopping the game (v1.7: these came every year)
    if (e.def === "invasion" && S.regions[e.params.region] && S.regions[e.params.region].owner === "P" && S.polities[e.params.polity] && S.polities[e.params.polity].alive
      && battleOdds(regionDefense(e.params.region) * defendBonus(e.params.polity), polityPower(e.params.polity) * 0.8) >= 0.95) {
      S.queue.shift(); queueToast(fightInvader(e.params.polity, e.params.region)); flushToasts(); continue;
    }
    if (e.minor && !S.settings.pauseMinor) {
      S.queue.shift();
      const ch = def.choices(e.params).find((c) => !c.disabled);
      let msg = ""; if (ch) { try { msg = ch.act(e.params); } catch (err) { console.error(e.def, err); } if (e.def === "new_ruler") queueToast(`${rulerName(S.player.ruler)} ขึ้นเป็นผู้นำ`); else if (msg) queueToast(`${def.title(e.params)}: ${msg}`); }
      continue;
    }
    if (autoEvMode() === 2 && !NO_AUTO_EV.includes(e.def)) { // v1.25: the Khwan decides without stopping the game
      S.queue.shift(); autoEvDecide(e, def); continue;
    }
    openEvent(e); return true;
  }
  return false;
}
/* v1.25: let the game answer events by itself. 0 = ask the player, 1 = count down then choose, 2 = choose at once */
const NO_AUTO_EV = ["gameover", "final_end", "ending", "claude"];
const AUTO_EV_SEC = 10;
const AUTO_EV_MODES = [[0, "ถามฉันทุกครั้ง"], [1, `รอ ${AUTO_EV_SEC} วินาทีแล้วเลือกให้`], [2, "เลือกให้ทันที ไม่หยุดเกม"]];
function autoEvMode() { return (S && S.settings && S.settings.autoEv) || 0; }
function setAutoEv(v) { S.settings.autoEv = +v || 0; log(`ตั้งการตัดสินใจเหตุการณ์: ${AUTO_EV_MODES[S.settings.autoEv][1]}`, "info"); }
/* pick the sensible answer: a fight with good odds, else the first safe option (the order the game lists as default) */
function evAutoPick(choices) {
  const ok = choices.filter((c) => !c.disabled); if (!ok.length) return null;
  const list = ok.filter((c) => !/ดูรายงาน|ดูสรุป/.test(c.label)); const L = list.length ? list : ok;
  const odds = (c) => { const m = /โอกาส[^\d%]{0,14}(\d+)%/.exec(c.hint || ""); return m ? +m[1] : null; };
  let best = null, bo = -1;
  for (const c of L) { const o = odds(c); if (o !== null && o >= 55 && o > bo) { best = c; bo = o; } }
  if (best) return best;
  return L.find((c) => odds(c) === null) || L[0];
}
function autoEvDecide(e, def) {
  const title = def.title(e.params), ch = evAutoPick(def.choices(e.params)); if (!ch) return;
  let msg = ""; try { msg = ch.act(e.params) || ""; } catch (err) { console.error(e.def, err); }
  log(`ขวัญเลือกเอง · ${title}: ${ch.label}${msg ? ` (${msg})` : ""}`, "info");
  queueToast(`${title}: ${ch.label}`);
}
function autoEvSelect(onChange) {
  return pickChips({ label: "การตัดสินใจเหตุการณ์", cls: "wide", value: autoEvMode(), onChange: (v) => { setAutoEv(v); if (onChange) onChange(+v); },
    items: AUTO_EV_MODES.map(([v, n]) => ({ v, icon: ["✋", "⏱️", "⚡"][v] || "✋", t: n })) });
}
function autoEvCard() {
  return el("div", { class: "card", style: autoEvMode() ? "border-color:var(--jade)" : "" },
    el("b", { text: "ตัดสินใจเหตุการณ์" }), autoEvSelect(() => renderPane()),
    el("div", { class: "small muted", text: "เปิดไว้ถ้าอยากปล่อยเกมเดินเอง: ขวัญจะเลือกศึกที่โอกาสชนะ 55% ขึ้นไป ไม่อย่างนั้นเลือกทางที่ปลอดภัยกว่า ทุกการเลือกบันทึกในพงศาวดาร เหตุการณ์จบเกมจะยังถามเสมอ" }));
}
function openEvent(e) {
  const def = EV[e.def];
  const choices = def.choices(e.params);
  const box = el("div", { class: "modal", role: "dialog", "aria-modal": "true" },
    el("div", { class: "eyebrow", text: `${EYEBROW[e.def] || "เหตุการณ์"} · ${fmtYear(S.year)}` }),
    el("h2", { text: def.title(e.params) }),
    el("div", { class: "body", text: def.body(e.params) }),
    el("div", { class: "choices" }, choices.map((c) => { const b = el("button", { class: "choice", disabled: !!c.disabled, onclick: () => choose(c) }, el("span", { text: c.label }), c.hint ? el("span", { class: "h", text: c.hint }) : null); c._btn = b; return b; })),
  );
  let done = false, timer = null;
  function choose(c, auto) {
    if (done) return; done = true; if (timer) clearInterval(timer);
    S.queue.shift(); closeModal();
    let msg = ""; try { msg = c.act(e.params) || ""; } catch (err) { console.error(err); }
    if (auto) log(`ขวัญเลือกเอง · ${def.title(e.params)}: ${c.label}${msg ? ` (${msg})` : ""}`, "info");
    if (msg) queueToast(msg);
    flushToasts(); renderAll();
    if (processQueue()) return;
  }
  const canAuto = !NO_AUTO_EV.includes(e.def);
  const autoLine = el("div", { class: "autoev small" });
  function countdown() {
    if (timer) clearInterval(timer); timer = null;
    const pickC = evAutoPick(choices);
    box.querySelectorAll(".choice.suggest").forEach((x) => x.classList.remove("suggest"));
    if (!canAuto || !pickC || !autoEvMode()) {
      autoLine.replaceChildren(
        pickC ? el("button", { class: "btn ghost sm", title: `ขวัญจะเลือก "${pickC.label}"`, onclick: () => choose(pickC, true) }, "🎲 ให้ขวัญเลือกครั้งนี้") : null,
        el("span", { class: "muted", text: "หรือให้ขวัญเลือกทุกครั้ง:" }), autoEvSelect((v) => { if (v) countdown(); }));
      return;
    }
    pickC._btn.classList.add("suggest");
    let left = AUTO_EV_SEC;
    const txt = el("span", {});
    const draw = () => { txt.textContent = `ขวัญจะเลือก "${pickC.label}" ใน ${left} วินาที`; };
    draw();
    autoLine.replaceChildren(txt, el("button", { class: "btn ghost sm", onclick: () => { clearInterval(timer); timer = null; pickC._btn.classList.remove("suggest"); autoLine.replaceChildren(el("span", { class: "muted", text: "หยุดนับแล้ว เลือกเองได้เลย" })); } }, "รอก่อน"));
    timer = setInterval(() => { if (!document.body.contains(box)) { clearInterval(timer); return; } left--; if (left <= 0) choose(pickC, true); else draw(); }, 1000);
  }
  if (canAuto) { box.append(autoLine); countdown(); }
  openModal(box, "event");
  sfx(e.def === "gameover" ? "bad" : "event");
  // a double click or held Enter must not pick an option of an event the player has not read yet
  const live = [...box.querySelectorAll(".choice:not([disabled])")];
  live.forEach((b) => { b.disabled = true; });
  setTimeout(() => { live.forEach((b) => { b.disabled = false; }); if (live[0] && document.body.contains(live[0])) live[0].focus(); }, 350);
}
function openModal(node, kind) {
  const ov = $("#overlay"); ov.replaceChildren(node); ov.hidden = false; UI.modal = kind;
}
function closeModal() {
  const ov = $("#overlay"); ov.hidden = true; ov.replaceChildren(); UI.modal = null;
  setTimeout(() => { if (S && !UI.modal && S.queue && S.queue.length && UI.modal !== "start") processQueue(); }, 0); // show what queued up behind
}

/* small one-line toasts at the bottom edge; repeats merge into a counter, at most 2 at a time */
function flushToasts() {
  const box = $("#toasts");
  while (toastSink.length) {
    const text = String(toastSink.shift() || ""); if (!text) continue;
    const same = [...box.children].find((x) => x.dataset.t === text);
    if (same) { same.dataset.n = String((+same.dataset.n || 1) + 1); same.replaceChildren(document.createTextNode(T(text)), el("span", { class: "n", text: `×${same.dataset.n}` })); clearTimeout(same._tm); same._tm = setTimeout(() => same.remove(), 3000); continue; }
    const t = el("div", { class: "toast", title: T(text), text: T(text) }); t.dataset.t = text;
    box.append(t);
    t._tm = setTimeout(() => t.remove(), 3000);
    while (box.children.length > 2) box.firstChild.remove();
  }
}

/* ---------- Roll modal (dice of fate) ---------- */
function rollModal({ eyebrow, title, body, p, parts, costLine, extra, onRoll, rollBtn = "ทอยชะตา", fixedRoll }) {
  const num = el("div", { class: "rollnum num", text: `${pct(p)}%` });
  const mark = el("div", { class: "mark", style: "left:0%", hidden: true });
  const rb = el("div", { class: "rollbar" }, el("div", { class: "ok", style: `width:${pct(p)}%` }), el("div", { class: "part", style: `left:${pct(p)}%;width:${Math.min(15, 100 - pct(p))}%` }), mark);
  const out = el("div", { class: "outcome" });
  const go = el("button", { class: "btn", text: rollBtn });
  const cancel = el("button", { class: "btn ghost", text: "ยกเลิก", onclick: closeModal });
  const partsBox = parts && parts.length ? el("div", { class: "parts" }, parts.map(([k, v]) => el("div", { class: "row" }, el("span", { text: k }), el("span", { class: "num " + (v >= 0 ? "" : "muted"), text: `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%` })))) : null;
  const box = el("div", { class: "modal", role: "dialog", "aria-modal": "true" },
    el("div", { class: "eyebrow", text: eyebrow || "ทอยชะตา" }),
    el("h2", { text: title }),
    body ? el("div", { class: "body", text: body }) : null,
    el("div", { class: "roll" }, el("div", { class: "small muted", text: "เขียว = สำเร็จ · ทอง = สำเร็จบางส่วน · แดง = ล้มเหลว" }), num, rb),
    partsBox, costLine ? el("p", { class: "small muted", text: costLine }) : null, extra || null, out,
    el("div", { class: "row", style: "justify-content:flex-end;margin-top:12px;gap:8px" }, cancel, go),
  );
  go.addEventListener("click", () => {
    go.disabled = true; cancel.disabled = true;
    const roll = fixedRoll !== undefined ? fixedRoll : rng();
    const res = onRoll(roll);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    mark.hidden = false;
    const finish = () => {
      num.textContent = `${Math.round(roll * 100)}`; mark.style.left = `${roll * 100}%`;
      out.className = "outcome " + (res.outcome === "success" ? "good" : res.outcome === "partial" ? "mid" : "bad");
      out.textContent = T((res.outcome === "success" ? "สำเร็จ" : res.outcome === "partial" ? "สำเร็จบางส่วน" : "ล้มเหลว")) + (res.text ? ` · ${T(res.text)}` : "");
      cancel.disabled = false; cancel.textContent = T("ปิด"); go.remove();
      sfx(res.outcome === "success" ? "good" : res.outcome === "partial" ? "mid" : "bad");
      renderAll(); flushToasts();
    };
    if (reduce) return finish();
    sfx("dice");
    const t0 = performance.now();
    const spin = (t) => { const k = (t - t0) / 1100; if (k >= 1) return finish(); const v = Math.random(); num.textContent = `${Math.round(v * 100)}`; mark.style.left = `${v * 100}%`; requestAnimationFrame(spin); };
    requestAnimationFrame(spin);
  });
  openModal(box, "roll");
}
function resultModal(title, p, ok, text) {
  const roll = ok ? Math.random() * p : p + Math.random() * (1 - p);
  rollModal({ eyebrow: "ผลการกระทำ", title, p, onRoll: () => ({ outcome: ok ? "success" : "fail", text }), rollBtn: "ดูผล", fixedRoll: roll });
  // auto-run the reveal
  const btn = $("#overlay .btn:not(.ghost)"); if (btn) btn.click();
}

/* ---------- Top bar ---------- */
function renderTop() {
  if (!S) return;
  const nn = $("#nationName"); nn.textContent = T(S.nation); nn.title = "แตะเพื่อเปลี่ยนชื่อบ้านเมือง"; nn.onclick = () => { if (!UI.modal) openRename(); };
  const yb = $("#yearBox");
  yb.replaceChildren(T(fmtYear(S.year)), el("small", { text: `${fmtBE(S.year)} · ${eraOf(S.year).name}` }));
  const P = S.player, d = derived();
  const res = P.research && DATA.TECHS[P.research] ? `${DATA.TECHS[P.research].name} ${Math.min(99, Math.floor(((P.progress[P.research] || 0) / techCost(P.research)) * 100))}%${(P.rqueue || []).length ? ` · คิว ${P.rqueue.length}` : ""}` : "ยังไม่ได้เลือก";
  const net = P.eco && P.eco.last ? P.eco.last.net : null;
  const pctR = P.research && DATA.TECHS[P.research] ? Math.min(99, Math.floor(((P.progress[P.research] || 0) / techCost(P.research)) * 100)) : null;
  const chip = (icon, k, v, o) => el(o && o.go ? "button" : "span", { class: "chip" + (o && o.cls ? " " + o.cls : ""), title: o && o.title, type: o && o.go ? "button" : null, onclick: o && o.go ? () => goTab(o.go) : null },
    el("span", { class: "ic", "aria-hidden": "true" }, icon), el("span", { class: "k", text: k }), el("b", { class: "num", text: v }), o && o.sub ? o.sub : null);
  $("#chips").replaceChildren(
    chip("✨", "อิทธิพล", Math.floor(P.influence), { cls: "gold", title: "อิทธิพลขวัญ: ใช้เข้าฝันผู้ปกครอง สยบรัฐประหาร และปฏิรูป" }),
    chip("⏳", "แต้มเวลา", P.tp, { cls: "gold", title: "แต้มกาลเวลา: ได้จากเควสและเป้าหมาย ใช้แลกของจากอนาคต", go: "future" }),
    chip("💰", "ทรัพย์", Math.floor(P.treasury), { go: "eco", title: "ดูเศรษฐกิจ", sub: net !== null ? el("small", { class: net >= 0 ? "up" : "down", text: `${net >= 0 ? "+" : ""}${Math.round(net)}/ปี` }) : null }),
    chip("👥", "คน", fmtPop(d.pop), { title: "ประชากร" }),
    chip("🔬", "วิจัย", pctR !== null ? `${pctR}%` : "–", { cls: pctR === null ? "warn" : "", go: "tech", title: res,
      sub: el("small", { class: "res", text: pctR !== null ? DATA.TECHS[P.research].name : "ยังไม่ได้เลือก" }) }),
  );
}

/* ---------- Tabs & panes ---------- */
const TABS = [["overview", "ภาพรวม"], ["path", "เป้าหมาย"], ["quests", "เควส"], ["region", "พื้นที่"], ["prov", "หัวเมือง"], ["auto", "อัตโนมัติ"],
  ["gov", "การปกครอง"], ["religion", "ศาสนา"], ["eco", "เศรษฐกิจ"], ["dip", "การทูต"], ["world", "โพ้นทะเล"], ["tech", "วิทยาการ"], ["future", "ร้านอนาคต"],
  ["chronicle", "พงศาวดาร"], ["research", "สถิติและตั้งค่า"], ["guide", "คู่มือ"]];
/* v1.27: two-level menu: six groups with an icon, then the pages of the chosen group */
const TAB_GROUPS = [
  { id: "home", icon: "🏠", name: "บ้านเรา", tabs: ["overview", "path", "quests"] },
  { id: "land", icon: "🗺️", name: "แผ่นดิน", tabs: ["region", "prov", "auto"] },
  { id: "rule", icon: "🏛️", name: "ปกครอง", tabs: ["gov", "religion", "eco"] },
  { id: "abroad", icon: "🤝", name: "ต่างแดน", tabs: ["dip", "world"] },
  { id: "know", icon: "📚", name: "ความรู้", tabs: ["tech", "future"] },
  { id: "more", icon: "📜", name: "บันทึก", tabs: ["chronicle", "research", "guide"] },
];
function tabName(id) { const t = TABS.find((x) => x[0] === id); return t ? t[1] : id; }
function groupOf(tab) { return TAB_GROUPS.find((g) => g.tabs.includes(tab)) || TAB_GROUPS[0]; }
function goTab(id) { UI.tab = id; renderTabs(); renderPane(); const p = $("#pane"); if (p) p.scrollTop = 0; }
function buildTabs() {
  $("#tabs").classList.add("tabs2");
  $("#tabs").replaceChildren(el("div", { class: "tgroups", role: "tablist", "aria-label": "หมวดเมนู" }, TAB_GROUPS.map((g) => el("button", { role: "tab", id: "tg-" + g.id, onclick: () => {
    if (!UI.lastTab) UI.lastTab = {};
    const cur = groupOf(UI.tab); if (cur.id === g.id) return;
    goTab(UI.lastTab[g.id] && g.tabs.includes(UI.lastTab[g.id]) ? UI.lastTab[g.id] : g.tabs[0]);
  } }, el("span", { class: "ic", "aria-hidden": "true" }, g.icon), el("span", { class: "nm", text: g.name })))),
  el("div", { class: "tsub", id: "tsub", role: "tablist", "aria-label": "หน้าในหมวด" }));
  renderTabs();
}
function renderTabs() {
  const g = groupOf(UI.tab); if (!UI.lastTab) UI.lastTab = {}; UI.lastTab[g.id] = UI.tab;
  const need = S && !S.player.research && !(S.player.rqueue || []).length && Object.keys(DATA.TECHS).some(canResearch);
  TAB_GROUPS.forEach((x) => { const b = $("#tg-" + x.id); if (!b) return; b.setAttribute("aria-selected", String(x.id === g.id)); const dot = b.querySelector(".dot"); const want = need && x.id === "know";
    if (want && !dot) b.append(el("span", { class: "dot", title: "ยังไม่ได้เลือกวิจัย" })); if (!want && dot) dot.remove(); });
  const sub = $("#tsub"); if (!sub) return;
  if (sub.dataset.g !== g.id) { sub.dataset.g = g.id; sub.replaceChildren(...g.tabs.map((id) => el("button", { role: "tab", id: "tab-" + id, onclick: () => goTab(id) }, tabName(id)))); }
  g.tabs.forEach((id) => { const b = $("#tab-" + id); b.setAttribute("aria-selected", String(UI.tab === id)); const dot = b.querySelector(".dot");
    if (id === "tech" && need && !dot) b.append(el("span", { class: "dot" })); if (id === "tech" && !need && dot) dot.remove(); });
}
/* v1.27: long explanations fold behind "ℹ️ อ่านคำอธิบาย" so the pane shows choices and numbers first */
function helpOpen() { try { return localStorage.getItem("khwan_help") === "1"; } catch (e) { return false; } }
function foldHelp(root) {
  if (helpOpen()) return;
  if (!UI.helpSeen) UI.helpSeen = new Set();
  root.querySelectorAll("p.small.muted, div.small.muted").forEach((n) => {
    if (n.children.length || n.closest("details, .pick, .pnode, .pathc, .stile, .tags, button, label")) return;
    const t = n.textContent; if (t.length < 90) return;
    const key = t.slice(0, 40);
    const d = el("details", { class: "hint", open: UI.helpSeen.has(key) || null, ontoggle: (e) => { if (e.target.open) UI.helpSeen.add(key); else UI.helpSeen.delete(key); } },
      el("summary", {}, "ℹ️ อ่านคำอธิบาย"));
    n.replaceWith(d); d.append(n);
  });
}
function renderPane(live) {
  if (!S) return;
  const pane = $("#pane");
  if (live) {
    const a = document.activeElement;
    if (a && pane.contains(a) && (["TEXTAREA", "SELECT"].includes(a.tagName) || (a.tagName === "INPUT" && !["checkbox", "radio"].includes(a.type)))) return;
    if (["council", "chronicle"].includes(UI.tab) && (UI.decree.busy || UI.chatBusy || UI.chronBusy)) return;
    if (UI.tab === "region" && UIDEV.build.busy) return;
    if (UI.pointerDown) return;
    if (UI.modal) return;
  }
  const scroll = pane.scrollTop;
  const fn = { overview: paneOverview, region: paneRegion, prov: paneProv, gov: paneGov, religion: paneReligion, tech: paneTech, quests: paneQuests, future: paneFuture, council: paneCouncil, chronicle: paneChronicle, research: paneResearch, guide: paneGuide, eco: paneEco, dip: paneDip, auto: paneAuto, world: () => [el("h2", { text: "ดินแดนโพ้นทะเลและทวีปอื่น" })], path: () => [] }[UI.tab];
  pane.replaceChildren(...[].concat(fn(), typeof modList === "function" ? modList("pane", UI.tab) : []));
  foldHelp(pane);
  pane.scrollTop = scroll;
  renderTabs();
  if (UI.tab === "research") drawChart();
}
function renderAll() { renderTop(); renderPane(); drawMap(); }

const STAT_LABELS = [["legit", "ชอบธรรม"], ["stab", "เสถียรภาพ"], ["central", "รวมศูนย์"], ["wisdom", "ปัญญาผู้คน"], ["cohesion", "กลมเกลียว"], ["trade", "การค้า"], ["shock", "ตกใจล้ำยุค", "red"], ["weariness", "เหนื่อยล้าศึก", "red"]];
/* v1.27: stats as tiles: icon, big number, colour by level, 25-year trend, a few plain words */
const STAT_INFO = {
  legit: { icon: "👑", hint: "คนยอมรับผู้นำ" }, stab: { icon: "🕊️", hint: "บ้านเมืองสงบ ไม่วุ่นวาย" }, central: { icon: "🏯", hint: "เมืองหลวงสั่งหัวเมืองได้" },
  wisdom: { icon: "📖", hint: "คนรู้หนังสือ คิดเป็น" }, cohesion: { icon: "🤝", hint: "คนไม่แตกแยกกัน" }, trade: { icon: "⚖️", hint: "ค้าขายคล่อง เงินหมุน" },
  shock: { icon: "😵", hint: "ของใหม่มาเร็วเกิน คนรับไม่ทัน", bad: true }, weariness: { icon: "😩", hint: "รบนานจนคนเบื่อสงคราม", bad: true },
};
function statTrend(k) {
  const H = S.history || []; let past = null;
  for (let i = H.length - 1; i >= 0; i--) if (H[i].y <= S.year - 20 && H[i][k] !== undefined) { past = H[i][k]; break; }
  return past === null ? 0 : Math.round(S.player[k] - past);
}
function statTiles(P) {
  return el("div", { class: "stiles" }, STAT_LABELS.map(([k, n]) => {
    const I = STAT_INFO[k] || { icon: "•", hint: "" }, v = Math.round(P[k] || 0);
    if (I.bad && v < 1) return null;
    const lv = I.bad ? (v >= 50 ? "low" : v >= 20 ? "mid" : "high") : v < 30 ? "low" : v < 60 ? "mid" : "high";
    const tr = statTrend(k), good = I.bad ? tr < 0 : tr > 0;
    return el("div", { class: `stile ${lv}`, title: `${n}: ${I.hint}` },
      el("div", { class: "sh" }, el("span", { class: "ic", "aria-hidden": "true" }, I.icon), el("span", { class: "nm", text: n }),
        Math.abs(tr) >= 2 ? el("span", { class: "tr " + (good ? "up" : "down"), title: "เทียบกับ 20 ปีก่อน" }, `${tr > 0 ? "▲" : "▼"}${Math.abs(tr)}`) : null),
      el("div", { class: "sv num", text: v }),
      el("div", { class: "sbar" }, el("span", { style: `width:${clamp(v, 0, 100)}%` })),
      el("div", { class: "sm", text: I.hint }));
  }));
}
function fact(icon, k, v, cls, title) {
  return el("div", { class: "fact" + (cls ? " " + cls : ""), title: title || null }, el("span", { class: "ic", "aria-hidden": "true" }, icon), el("span", { class: "k", text: k }), el("b", { text: String(v) }));
}
function paneOverview() {
  const P = S.player, d = derived(), r = P.ruler;
  const out = [];
  out.push(el("div", { class: "row between", style: "gap:8px" }, el("h2", { text: S.nation }), el("button", { class: "btn ghost sm", title: "เปลี่ยนชื่อบ้านเมืองได้ทุกเมื่อ", onclick: openRename }, "✎ เปลี่ยนชื่อ")));
  if (typeof thrPane === "function") out.push(...thrPane("top"));
  if ((P.cwars || []).length) out.push(el("button", { class: "card", style: "display:block;width:100%;text-align:left;border-color:var(--vermilion);cursor:pointer;color:inherit", onclick: () => { UI.tab = "dip"; renderTabs(); renderPane(); } },
    el("b", { text: `อยู่ในสงคราม ${P.cwars.length} ศึก` }), el("div", { class: "small muted", text: P.cwars.map((w) => `${polName(w.enemy)} · คะแนน ${warScore(w) > 0 ? "+" : ""}${warScore(w)}`).join(" · ") + " — แตะเพื่อดูแนวรบ" })));
    out.push(statTiles(P));
  const cap = d.capacity, over = d.overext > 0;
  out.push(el("div", { class: "facts" },
    fact("🗺️", "พื้นที่", `${d.nReg}/${cap.toFixed(0)}`, over ? "bad" : "", "พื้นที่ที่ครอง / ปกครองไหว"),
    fact("🏳️", "เมืองบริวาร", d.nV), fact("⚔️", "กำลังรบ", armyPower(d).toFixed(1)),
    fact("🙏", "ศาสนา", P.religion.name), fact("👻", "เข้ากับวัฒนธรรมผี", signed(d.phiFit), d.phiFit < -10 ? "bad" : "", "ระบอบและศาสนาเข้ากับความเชื่อเดิมของคนแค่ไหน"),
    fact("🎎", "หลากหลาย", `${pct(d.div)}%`)));
  if (d.overext > 0) out.push(el("p", { class: "small", style: "color:var(--vermilion);margin-top:8px", text: `ปกครองเกินกำลัง ${d.overext.toFixed(1)} พื้นที่: ความภักดีและเสถียรภาพลดลง เพิ่มการรวมศูนย์หรือปล่อยบางเมืองเป็นบริวาร` }));
  out.push(el("h3", { text: "ผู้ปกครอง" }));
  out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("div", {}, el("div", { class: "small muted", text: "ผู้ปกครอง" }), el("div", { style: "font-family:var(--f-head);font-size:17px;font-weight:600", text: rulerName(r) })),
      el("button", { class: "btn sm", disabled: P.influence < 10, title: "เชื่อฟัง +25 นาน 20 ปี", onclick: () => { dreamRuler(); renderAll(); } }, "เข้าฝัน · อิทธิพล 10")),
    el("div", { class: "tags", style: "margin:6px 0" }, tag(`อายุ ${Math.round(r.age)}`), tag(`ความสามารถ ${r.ability}/10`), r.traits.map((t) => tag(DATA.TRAITS[t].name, "gold")), r.dream > 0 ? tag(`อยู่ในฝัน ${Math.round(r.dream)} ปี`, "good") : null),
    el("div", { class: "stat" }, el("span", { text: "เชื่อฟังขวัญ" }), bar(d.obedience, "jade"), el("span", { class: "num", text: Math.round(d.obedience) })),
  ));
  if (typeof dynCard === "function") out.push(dynCard());
  if (P.tributeTo && S.polities[P.tributeTo]) {
    out.push(el("div", { class: "card", style: "margin-top:8px;border-color:rgba(207,82,54,.5)" },
      el("div", { text: `เป็นเมืองขึ้นของ${S.polities[P.tributeTo].name} ต้องส่งบรรณาการ 20% ของรายได้` }),
      el("button", { class: "btn danger sm", style: "margin-top:8px", onclick: () => { const n = declareIndependence(); queueToast(`ประกาศอิสรภาพจาก${n}`); flushToasts(); if (processQueue()) return; renderAll(); } }, "ประกาศอิสรภาพ (อาจถูกตี)")));
  }
  const colCard = colonialCard(); if (colCard) out.push(colCard);
  out.push(el("h3", { text: "จัดสรรผลผลิต" }));
  const AL = [["food", "🌾 อาหาร", "คนเพิ่ม"], ["army", "⚔️ ทหาร", "ทัพแข็ง นักรบพอใจ"], ["learn", "📖 เรียนรู้", "ความรู้ คนฉลาดขึ้น"], ["ritual", "🪔 พิธีกรรม", "ผู้นำชอบธรรม ได้อิทธิพล"], ["build", "🔨 สร้าง", "ทรัพย์ รวมศูนย์"]];
  out.push(el("div", { class: "card" }, AL.map(([k, n, hint]) => el("div", { class: "alloc", title: hint },
    el("label", { for: "al-" + k }, n, el("small", { class: "muted", text: hint })),
    el("input", { type: "range", id: "al-" + k, min: 0, max: 80, value: P.alloc[k], oninput: (e) => { setAlloc(k, +e.target.value); AL.forEach(([kk]) => { if (kk !== k) { $("#al-" + kk).value = P.alloc[kk]; } $("#alv-" + kk).textContent = P.alloc[kk] + "%"; }); }, onchange: () => renderPane() }),
    el("span", { class: "num", id: "alv-" + k, text: P.alloc[k] + "%" }))),
    el("p", { class: "small muted", style: "margin-top:6px", text: "เพิ่ม 'เรียนรู้' เพื่อให้ผู้คนมีปัญญา ซึ่งลดโอกาสเกิดภัย รัฐประหาร และการแย่งอำนาจ" })));
  out.push(el("h3", { text: "กลุ่มอำนาจ" }));
  out.push(el("div", { class: "card" }, el("div", { class: "fac small muted" }, el("span", {}), el("span", { text: "อำนาจ" }), el("span", { text: "ความพอใจ" })),
    Object.entries(P.factions).filter(([, f]) => f.p >= 1).map(([k, f]) => el("div", { class: "fac" }, el("span", { text: DATA.FACTIONS[k].short }), bar(f.p), el("div", { class: "row" }, bar(f.s, f.s < 35 ? "red" : "jade"), f.s < 35 && f.p > 12 ? tag("เสี่ยง", "warn") : null)))));
  out.push(el("h3", { text: "ชนเผ่าในแผ่นดินไทย" }));
  out.push(el("div", { class: "list" }, DATA.THAI_LAND.map((id) => {
    const r = S.regions[id], pol = S.polities[r.owner];
    const mine = r.owner === "P";
    return el("button", { class: "li", style: "background:none;border-left:0;border-right:0;border-top:0;text-align:left;width:100%", onclick: () => selectRegion(id) },
      el("span", { class: "y", text: REG[id].name }),
      el("span", { class: "t", style: "flex:1", text: mine ? S.nation : pol.name }),
      mine ? tag("ของเรา", "gold") : pol.tributeTo === "P" ? tag("บริวาร", "good") : tag(`ไมตรี ${Math.round(pol.rel)}`, pol.rel < 0 ? "warn" : ""));
  })));
  return out;
}

function selectRegion(id) {
  const V = MAP_VIEWS.sea, g = REG[id];
  if (UI.view === "sea" && !(typeof NAV !== "undefined" && NAV.locked) && (Math.floor(g.lat) > V.lat0 || Math.floor(g.lon) > V.lon1)) { UI.view = "asia"; if (typeof navReset === "function") { navReset(); navButtons(); } buildMapModes(); }
  if (typeof navFocus === "function") navFocus(id);
  UI.selected = id; UI.tab = "region"; renderTabs(); renderPane(); drawMap();
}

function paneRegion() {
  const id = UI.selected;
  if (!id) return [el("h2", { text: "พื้นที่" }), el("p", { class: "muted", text: "แตะพื้นที่บนแผนที่เพื่อดูผู้คน ทรัพยากร และสิ่งที่ทำได้" })];
  const r = S.regions[id], st = REG[id], pol = S.polities[r.owner], P = S.player;
  const out = [el("h2", { text: st.name })];
  const pvH = r.owner === "P" && typeof provOf === "function" ? provOf(id) : null;
  if (pvH && pvH.regs.length > 1) { out.push(el("div", { class: "small", style: "color:var(--gold);margin:-4px 0 6px", text: `ส่วนหนึ่งของ${provTitle(pvH)} (${pvH.regs.length} พื้นที่)` })); out.push(townSwitch(pvH)); }
  if (pvH && typeof autoStatusLine === "function" && (pvH.auto || pvH.autoCanal || pvH.autoWorks)) {
    const jobs = projs(r);
    out.push(el("div", { class: "row", style: "gap:6px;margin:-2px 0 6px;flex-wrap:wrap" }, tag(jobs.length ? `⚙ ข้าหลวงกำลังสร้าง ${jobs.length} งานที่นี่` : "⚙ ข้าหลวงดูแลเขตนี้อยู่", jobs.length ? "good" : "gold"),
      el("button", { class: "btn ghost sm", style: "padding:2px 8px", onclick: () => { UI.tab = "auto"; renderTabs(); renderPane(); } }, "ดูระบบอัตโนมัติ")));
  }
  out.push(el("div", { class: "tags" }, tag(DATA.TERRAIN[st.terrain].name), MAP.coastal[id] ? tag("ติดทะเล") : null, st.res.map((x) => tag(DATA.RES[x], "gold")), DATA.THAI_LAND.includes(id) ? tag("ในแผ่นดินไทยปัจจุบัน") : null));
  out.push(el("div", { class: "card", style: "margin-top:10px" },
    el("div", { class: "grid2" },
      el("div", {}, el("div", { class: "small muted", text: "ผู้ครอง" }), el("b", { text: r.owner === "P" ? S.nation : pol.name })),
      el("div", {}, el("div", { class: "small muted", text: "ประชากร" }), el("b", { class: "num", text: fmtPop(r.pop) })),
      r.owner === "P" ? el("div", {}, el("div", { class: "small muted", text: "ความภักดี" }), el("b", { class: "num", text: Math.round(r.loyalty) })) : el("div", {}, el("div", { class: "small muted", text: "ไมตรีต่อเรา" }), el("b", { class: "num", text: Math.round(pol.rel) })),
      r.owner !== "P" ? el("div", {}, el("div", { class: "small muted", text: "ประเภท" }), el("b", { text: { tribe: "ชนเผ่า", chiefdom: "หัวหน้าเผ่าใหญ่", kingdom: "อาณาจักร", empire: "จักรวรรดิ" }[pol.type] + (pol.tributeTo ? ` (ขึ้นกับ${pol.tributeTo === "P" ? S.nation : S.polities[pol.tributeTo]?.name})` : "") })) : el("div", {}, el("div", { class: "small muted", text: "ป้องกัน" }), el("b", { class: "num", text: regionDefense(id).toFixed(1) })),
    ),
    el("div", { class: "small muted", style: "margin-top:8px", text: "ชาติพันธุ์" }),
    Object.entries(r.eth).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.02).map(([e, v]) => el("div", { class: "stat" }, el("span", { class: "small", text: DATA.ETH[e].name }), bar(v * 100), el("span", { class: "num small", text: pct(v) + "%" }))),
    el("div", { class: "small muted", style: "margin-top:8px", text: "ความเชื่อ" }),
    Object.entries(r.rels).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.02).map(([k, v]) => el("div", { class: "stat" }, el("span", { class: "small", text: relName(k) }), bar(v * 100, "jade"), el("span", { class: "num small", text: pct(v) + "%" }))),
  ));
  if (st.note) out.push(el("div", { class: "card", style: "margin-top:8px" }, el("div", { class: "small", style: "color:var(--gold)", text: "หลักฐานทางประวัติศาสตร์" }), el("p", { class: "small", text: st.note })));
  const acts = pvH && pvH.regs.length > 1 && townMode(pvH) ? [] : actionInfo(id);
  if (acts.length) {
    const reach = reachOf(id);
    out.push(el("h3", { text: "สิ่งที่ทำได้" }));
    if (r.owner !== "P" && !reach) out.push(el("p", { class: "small muted", text: "อยู่ไกลเกินไป ต้องมีพรมแดนใกล้กัน มีเรือ (เรือขุด สำเภา เดินเรือข้ามสมุทร) ถนนหลวงหรือรถไฟ (เดินทัพไกลขึ้น) หรือเครื่องบิน" }));
    const dreamBox = el("input", { type: "checkbox", id: "dreamChk", checked: UI.dream || null, onchange: (e) => { UI.dream = e.target.checked; } });
    if (acts.some((a) => a.major)) out.push(el("label", { class: "row small", style: "margin-bottom:6px" }, dreamBox, `เข้าฝันก่อนสั่ง (อิทธิพล 10, เพิ่มโอกาสผู้ปกครองทำตาม) · ตอนนี้ทำตาม ${pct(obeyChance(false))}%`));
    out.push(el("div", { class: "list" }, acts.map((a) => el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px dashed #2c251e" },
      el("div", { style: "min-width:0" }, el("div", { text: a.label }), el("div", { class: "small muted", text: [a.cost, a.hint, a.odds !== undefined ? `โอกาส ${pct(a.odds)}%` : ""].filter(Boolean).join(" · ") })),
      el("button", { class: "btn sm", disabled: !a.ok, onclick: () => runAction(id, a, dreamBox.checked) }, "ทำ")))));
  }
  if (r.owner !== "P") { const dc = dipCard(id); if (dc) out.push(dc); }
  if (r.owner === "P") { const tw = typeof townOf === "function" ? townOf(id) : null; if (tw && townMode(tw)) out.push(...townSection(tw, id)); else out.push(...regionDevSection(id)); }
  return out;
}
function runAction(id, a, dream) {
  const res = doAction(id, a.id, { dream });
  if (res.refused) { queueToast(res.msg + " ลองเข้าฝันก่อนสั่ง"); flushToasts(); renderAll(); return; }
  if (res.blocked) { queueToast(res.msg); flushToasts(); renderAll(); return; }
  if (a.odds !== undefined && ["attack", "raid", "unite", "vassal", "colonize"].includes(a.id)) { resultModal(a.label, a.odds, res.ok, res.msg); }
  else { queueToast(res.msg); flushToasts(); }
  renderAll();
  if (!UI.modal) processQueue();
}

/* ---------- Government ---------- */
function reqText(req) {
  const parts = [];
  if (req.wisdom) parts.push(`ปัญญา ${req.wisdom}+`);
  if (req.central) parts.push(`รวมศูนย์ ${req.central}+`);
  if (req.pop) parts.push(`ประชากร ${req.pop},000+`);
  (req.tech || []).forEach((t) => parts.push(DATA.TECHS[t].name));
  if (req.notGender) parts.push("ไม่ใช่ระบบชายเป็นใหญ่");
  if (req.source) parts.push("ต้องใช้ระบบสภา");
  return parts;
}
function paneGov() {
  const P = S.player, out = [el("h2", { text: "การปกครอง" }), el("p", { class: "small muted", text: "เลือกได้ทุกระบบในโลก แต่ต้องทอยชะตาว่าผู้คนจะยอมรับไหม โอกาสขึ้นกับความเข้ากันกับวัฒนธรรมผี แรงหนุนของกลุ่มอำนาจ ปัญญาของผู้คน และการเชื่อฟังของผู้ปกครอง" })];
  for (const cat in DATA.GOV) {
    const G = DATA.GOV[cat], cur = P.gov[cat];
    const cd = P.govCooldown[cat] && P.govCooldown[cat] > S.year;
    out.push(el("h3", { text: G.label }));
    out.push(el("div", {}, Object.entries(G.opts).map(([id, o]) => {
      const isCur = id === cur;
      const od = isCur ? null : govOdds(cat, id);
      const tags = [tag(`ผี ${signed(o.phi)}`, o.phi >= 8 ? "good" : o.phi <= -8 ? "warn" : "")];
      reqText(o.req || {}).forEach((t) => tags.push(tag(t)));
      if (!isCur && od.ahead) tags.push(tag(`ล้ำยุค ${od.ahead.toLocaleString("th-TH")} ปี · ${Math.ceil(od.ahead / 400)} แต้ม`, "warn"));
      if (P.ideas.includes(id)) tags.push(tag("มีตำราแล้ว", "good"));
      return el("div", { class: "opt" + (isCur ? " cur" : "") },
        el("div", { class: "row between" }, el("span", { class: "t", text: o.name }), isCur ? tag(`ใช้อยู่ตั้งแต่ ${fmtYear(P.govSince[cat])}`, "gold") : tag(`โอกาส ${pct(od.p)}%`, od.p >= 0.5 ? "good" : "warn")),
        el("div", { class: "d", text: o.desc }),
        el("div", { class: "row between" }, el("div", { class: "tags" }, tags),
          isCur ? null : el("button", { class: "btn sm", disabled: cd || P.influence < od.influence, title: cd ? `รอถึง ${fmtYear(P.govCooldown[cat])}` : "", onclick: () => openGovModal(cat, id) }, cd ? "รอ" : "ปฏิรูป")));
    })));
  }
  return out;
}
function openGovModal(cat, id) {
  const o = govOpt(cat, id);
  const build = () => {
    const od = govOdds(cat, id);
    rollModal({
      eyebrow: `ปฏิรูป${DATA.GOV[cat].label}`, title: o.name, body: o.desc, p: od.p, parts: od.parts,
      costLine: `ใช้อิทธิพลขวัญ ${od.influence}${od.tp ? ` · แต้มกาลเวลา ${od.tp}` : ""}${od.shock ? ` · ตกใจล้ำยุค +${Math.round(od.shock)}` : ""}`,
      extra: S.player.ruler.dream > 0 ? el("p", { class: "small", style: "color:var(--jade)", text: "ผู้ปกครองอยู่ในฝันของขวัญแผ่นดิน" }) : el("button", { class: "btn ghost sm", disabled: S.player.influence < 10 + od.influence, onclick: () => { dreamRuler(); build(); } }, "เข้าฝันก่อน (อิทธิพล 10, เชื่อฟังเพิ่ม)"),
      onRoll: (roll) => { const r = applyGov(cat, id, roll); return { outcome: r.outcome, text: r.outcome === "fail" ? "ชอบธรรม −8 เสถียรภาพ −10" : r.outcome === "partial" ? "ได้ระบบใหม่ แต่บ้านเมืองวุ่นวาย" : "" }; },
    });
  };
  build();
}

/* ---------- Religion ---------- */
function paneReligion() {
  const P = S.player, R = P.religion, out = [el("h2", { text: "ศาสนาและความเชื่อ" })];
  out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { style: "font-family:var(--f-head);font-size:17px", text: R.name }), tag(`ผู้นับถือ ${pct(R.base === "phi" ? 1 : religionShare())}%`, "gold")),
    R.desc ? el("p", { class: "small", text: R.desc }) : el("p", { class: "small muted", text: (DATA.RELIGIONS[R.base] || {}).desc || "" }),
    el("div", { class: "tags" }, R.doctrines.map((d) => tag(DATA.DOCTRINES[d].name, "gold")), R.syncretic ? tag("ผสานกับผี", "good") : null),
    R.base !== "phi" ? el("button", { class: "btn ghost sm", style: "margin-top:8px", disabled: P.influence < 8, onclick: () => { if (P.influence < 8) return; P.influence -= 8; R.syncretic = !R.syncretic; log(R.syncretic ? `${R.name}ผสานกับความเชื่อเรื่องผี` : `${R.name}แยกตัวจากความเชื่อเรื่องผี`, "gov"); renderAll(); } }, R.syncretic ? "แยกจากผี (อิทธิพล 8)" : "ผสานกับผี (อิทธิพล 8)") : null,
  ));
  const cd = P.relCooldown > S.year;
  { const fa = typeof faithAbroad === "function" ? faithAbroad() : null;
    if (fa) out.push(el("div", { class: "card" }, el("div", { class: "row between" }, el("b", { text: "เผยแผ่ต่างแดน" }), tag(`${fa.towns} เมืองนอกแดน`, fa.towns ? "good" : "")),
      el("div", { class: "small", text: fa.states.length ? `รัฐที่รับ${R.name}แล้ว: ${fa.states.join(", ")}` : "ยังไม่มีรัฐอื่นรับศาสนาของเรา" }),
      el("div", { class: "small muted", text: "คลิกเมืองต่างแดนบนแผนที่ แล้วกด \"ส่งธรรมทูต\" · ศาสนาแพร่ข้ามพรมแดนเองจากเมืองที่นับถือเกิน 40% · รัฐที่ผู้คนนับถือเกินครึ่งจะเปลี่ยนมานับถือ ไมตรี +15 และค่อย ๆ ดีขึ้นต่อ" }))); }
  out.push(el("label", { class: "row small", style: "margin:12px 0 4px" }, el("input", { type: "checkbox", id: "relSync", checked: UI.relSync, onchange: (e) => { UI.relSync = e.target.checked; renderPane(); } }), "รับแบบผสานกับผี (ผู้คนยอมรับง่ายขึ้น แต่ผลของหลักคำสอนเหลือ 80%)"));
  if (cd) out.push(el("p", { class: "small muted", text: `เพิ่งเปลี่ยนศาสนา รอถึง ${fmtYear(P.relCooldown)}` }));
  out.push(el("h3", { text: "ศาสนาของโลก" }));
  out.push(el("div", {}, Object.entries(DATA.RELIGIONS).filter(([k]) => k !== "custom" && k !== R.base).map(([k, rel]) => {
    const spec = { base: k, name: rel.name, doctrines: rel.doctrines, syncretic: UI.relSync && k !== "phi" };
    const od = relOdds(spec);
    const tags = [tag(`ผี ${signed(religionPhi(spec))}`, religionPhi(spec) >= 8 ? "good" : religionPhi(spec) <= -8 ? "warn" : "")];
    if (od.ahead) tags.push(tag(`ยังไม่เกิดในโลก อีก ${od.ahead.toLocaleString("th-TH")} ปี`, "warn"));
    if (rel.contact && !P.contacts[rel.contact]) tags.push(tag("ยังไม่มีผู้สอนมาถึง", "warn"));
    if (od.tp) tags.push(tag(`${od.tp} แต้ม`, "gold"));
    return el("div", { class: "opt" },
      el("div", { class: "row between" }, el("span", { class: "t", text: rel.name }), tag(`โอกาส ${pct(od.p)}%`, od.p >= 0.5 ? "good" : "warn")),
      el("div", { class: "d", text: rel.desc }),
      el("div", { class: "tags", style: "margin-bottom:6px" }, rel.doctrines.map((d) => tag(DATA.DOCTRINES[d].name))),
      el("div", { class: "row between" }, el("div", { class: "tags" }, tags), el("button", { class: "btn sm", disabled: cd || P.influence < od.influence, onclick: () => openRelModal(spec) }, "ประกาศรับ")));
  })));
  // custom builder
  const D = UI.relDraft;
  out.push(el("h3", { text: "สร้างศาสนาใหม่" }));
  const chosen = new Set(D.doctrines);
  const spec = { base: "custom", name: D.name || "ศาสนาใหม่", doctrines: D.doctrines, syncretic: UI.relSync, desc: D.summary };
  out.push(el("div", { class: "card" },
    el("div", { class: "small muted", text: "เลือกหลักคำสอน 2–4 ข้อ" }),
    el("div", { class: "tags", style: "margin:6px 0" }, Object.entries(DATA.DOCTRINES).map(([k, d]) => el("button", { class: "tag" + (chosen.has(k) ? " gold" : ""), style: "background:none;cursor:pointer", "aria-pressed": String(chosen.has(k)), title: `ผี ${signed(d.phi)}`, onclick: () => { if (chosen.has(k)) D.doctrines = D.doctrines.filter((x) => x !== k); else if (D.doctrines.length < 4) D.doctrines = [...D.doctrines, k]; renderPane(); } }, d.name))),
    el("div", { class: "row", style: "gap:6px;margin:6px 0" },
      el("button", { class: "btn ghost sm", onclick: () => { const ks = Object.keys(DATA.DOCTRINES); const n = 2 + Math.floor(Math.random() * 3); const s = new Set(); while (s.size < n) s.add(ks[Math.floor(Math.random() * ks.length)]); D.doctrines = [...s]; D.name = ""; D.summary = ""; renderPane(); } }, "สุ่มหลักคำสอน"),
      aiOn() ? el("button", { class: "btn ghost sm", disabled: D.doctrines.length < 2 || UI.relBusy, onclick: async () => { UI.relBusy = true; renderPane(); try { const r = await aiReligion(D.doctrines, UI.relSync, D.hint); D.name = r.name || D.name; D.summary = [r.creed, r.summary].filter(Boolean).join("\n") || D.summary; } catch (e) { queueToast(aiErrorText(e)); flushToasts(); } UI.relBusy = false; renderPane(); } }, UI.relBusy ? "Claude กำลังคิด…" : "ให้ Claude ตั้งชื่อและบรรยาย") : null),
    el("label", { class: "small muted", for: "relName", text: "ชื่อศาสนา" }),
    el("input", { type: "text", id: "relName", value: D.name, maxlength: 40, oninput: (e) => { D.name = e.target.value; } }),
    D.summary ? el("p", { class: "small", style: "white-space:pre-wrap", text: D.summary }) : null,
    D.doctrines.length >= 2 ? el("div", { class: "row between", style: "margin-top:8px" }, tag(`ผี ${signed(religionPhi(spec))} · โอกาส ${pct(relOdds(spec).p)}%`), el("button", { class: "btn sm", disabled: cd || P.influence < 14, onclick: () => openRelModal({ ...spec, name: D.name || "ศาสนาใหม่" }) }, "ประกาศรับ")) : null,
  ));
  return out;
}
function openRelModal(spec) {
  const build = () => {
    const od = relOdds(spec);
    rollModal({
      eyebrow: "เปลี่ยนศาสนาหลัก", title: spec.name, body: spec.syncretic ? "รับแบบผสานกับผี" : "รับแบบเคร่ง ไม่ผสานกับผี", p: od.p + (spec.base === "buddhism" && S.player.flags.buddhistMission ? 0.1 : 0), parts: od.parts,
      costLine: `อิทธิพลขวัญ ${od.influence}${od.tp ? ` · แต้มกาลเวลา ${od.tp}` : ""}${od.shock ? ` · ตกใจล้ำยุค +${Math.round(od.shock)}` : ""}`,
      extra: S.player.ruler.dream > 0 ? null : el("button", { class: "btn ghost sm", disabled: S.player.influence < 10 + od.influence, onclick: () => { dreamRuler(); build(); } }, "เข้าฝันก่อน (อิทธิพล 10)"),
      onRoll: (roll) => { const r = applyReligion(spec, roll - (spec.base === "buddhism" && S.player.flags.buddhistMission ? 0.1 : 0)); return { outcome: r.outcome, text: r.outcome === "fail" ? "ชอบธรรม −8" : "ศาสนาจะค่อยๆ แพร่ไปทั่วบ้านเมือง" }; },
    });
  };
  build();
}

/* ---------- Tech ---------- */
const MOD_LABEL = { agri: "เกษตร", mil: "กำลังรบ", trade: "การค้า", know: "ความรู้", growth: "ประชากรโต", treasury: "ทรัพย์", defense: "ป้องกัน", legitT: "ชอบธรรม", stabT: "เสถียรภาพ", centralT: "รวมศูนย์", wisdomT: "ปัญญา", cohesionT: "กลมเกลียว", capacity: "ปกครองได้", famine: "ภัยแล้ง", epidemic: "โรคระบาด", coup: "รัฐประหาร",
  output: "ผลผลิต", popCap: "รองรับประชากร", distance: "ระยะทาง", lifespan: "อายุขัย", seaRange: "ระยะเดินเรือ", landReach: "ระยะเดินทัพ", airReach: "ไปถึงทุกเมืองทางอากาศ", cohesionDiverse: "กลมเกลียวเมื่อหลากหลาย", loyalty: "ภักดี", crisis: "วิกฤตสืบทอด" };
function modsText(m) {
  if (!m) return "";
  return Object.entries(m).filter(([k]) => MOD_LABEL[k]).map(([k, v]) => {
    if (["famine", "epidemic", "coup", "distance", "crisis"].includes(k)) return `${MOD_LABEL[k]} ×${v}`;
    if (["agri", "mil", "trade", "know", "growth", "treasury", "defense", "output", "popCap"].includes(k)) return `${MOD_LABEL[k]} ${signed(v * 100)}%`;
    if (k === "airReach") return MOD_LABEL[k];
    if (k === "seaRange") return v >= 99 ? "เดินเรือได้ทั่วโลก" : `${MOD_LABEL[k]} ${v} ช่อง`;
    if (k === "landReach") return `${MOD_LABEL[k]} ${v} พื้นที่`;
    if (k === "lifespan") return `${MOD_LABEL[k]} +${v} ปี`;
    return `${MOD_LABEL[k]} ${signed(v)}`;
  }).join(" · ");
}
function knowledgeRate() { return knowledgePerYear(); }
/* paneTech lives in uidev.js */

/* ---------- Quests & future shop ---------- */
function paneQuests() {
  const P = S.player;
  const failed = { q_surviveHan: P.flags.failHan, q_freeFunan: P.flags.failFunan, q_536: P.flags.fail536 };
  return [el("h2", { text: "เควส" }), el("p", { class: "small muted", text: `ทำเควสเพื่อสะสมแต้มกาลเวลา (มี ${P.tp} แต้ม) แล้วใช้แลกของจากอนาคตในร้านอนาคต` }),
    el("div", {}, DATA.QUESTS.map((q) => {
      const done = P.quests.includes(q.id), fail = failed[q.id];
      return el("div", { class: "opt" + (done ? " cur" : ""), style: fail ? "opacity:.5" : "" },
        el("div", { class: "row between" }, el("span", { class: "t", text: (done ? "✓ " : "") + q.name }), tag(`+${q.tp} แต้ม`, done ? "good" : "gold")),
        el("div", { class: "d", text: q.desc + (fail ? " · พลาดแล้ว" : "") }));
    }))];
}
function paneFuture() {
  const P = S.player, out = [el("h2", { text: "ร้านอนาคต" }), el("p", { class: "small muted", text: `ขวัญแผ่นดินแลกความรู้ คน และระบบจากอนาคตมาช่วยบ้านเมือง (มี ${P.tp} แต้ม) ยิ่งล้ำยุค ผู้คนยิ่งตกใจ และถ้าไม่มีพื้นฐานที่จำเป็น จะได้ผลเพียง 40%` })];
  const cats = [...new Set(DATA.FUTURE.map((f) => f.cat))];
  cats.forEach((c) => {
    out.push(el("h3", { text: c }));
    out.push(el("div", {}, DATA.FUTURE.filter((f) => f.cat === c).map((f) => {
      const owned = P.future.includes(f.id), ahead = f.real - S.year, eff = futureEffectiveness(f);
      const tags = [tag(`โลกจริง ${fmtYear(f.real)}`)];
      if (ahead > 0) tags.push(tag(`ล้ำยุค ${ahead.toLocaleString("th-TH")} ปี`, "warn"));
      if (f.shock) tags.push(tag(`ตกใจ +${ahead > 0 ? f.shock : Math.round(f.shock * 0.3)}`));
      if (f.needs) tags.push(tag("ต้องมี " + f.needs.map((x) => DATA.TECHS[x].name).join(", "), eff < 1 ? "warn" : "good"));
      return el("div", { class: "opt" + (owned ? " cur" : "") },
        el("div", { class: "row between" }, el("span", { class: "t", text: f.name }), owned ? tag("ได้แล้ว", "good") : el("button", { class: "btn sm", disabled: P.tp < f.tp, onclick: () => { buyFuture(f.id); queueToast(`ได้ ${f.name}`); flushToasts(); renderAll(); } }, `${f.tp} แต้ม`)),
        el("div", { class: "d", text: f.desc + (f.mods ? ` · ${modsText(f.mods)}` : "") }), el("div", { class: "tags" }, tags));
    })));
  });
  return out;
}

/* ---------- Council (Claude) ---------- */
function aiOn() { return !!AI.sample && AI.state !== "off"; }
function aiOffNote() {
  if (!AI.ready) return el("p", { class: "small muted", text: "กำลังเชื่อมต่อ Claude…" });
  if (!AI.sample || AI.state === "off") return el("div", { class: "card small" }, "ฟีเจอร์นี้ใช้ได้เมื่อเปิดเกมใน Claude (claude.ai) และอนุญาตให้เกมถาม Claude ส่วนที่เหลือของเกมเล่นได้ตามปกติ");
  return null;
}
function paneCouncil() {
  const out = [el("h2", { text: "สภาขวัญ" }), el("p", { class: "small muted", text: "ให้ Claude ประเมินความคิดอิสระ สร้างเหตุการณ์ตามสถานการณ์จริงของบ้านเมือง และให้คำปรึกษา ทุกครั้งที่ถาม จะใช้โควตา Claude ของผู้เล่น" })];
  const off = aiOffNote(); if (off) { out.push(off); return out; }
  const D = UI.decree;
  out.push(el("h3", { text: "ข้อเสนอเสรี" }));
  out.push(el("p", { class: "small muted", text: "เขียนอะไรก็ได้ที่อยากให้บ้านเมืองทำ Claude จะประเมินว่าเป็นไปได้แค่ไหนในยุคนี้ แล้วค่อยทอยชะตา" }));
  const ta = el("textarea", { id: "decreeText", maxlength: 800, placeholder: "เช่น ตั้งสภาหมู่บ้านให้หญิงชายออกเสียงเท่ากัน", oninput: (e) => { D.text = e.target.value; } });
  ta.value = D.text;
  const ex = ["ตั้งสภาหมู่บ้านให้หญิงชายออกเสียงเท่ากัน", "ส่งเด็กหนุ่มสาวไปเรียนที่อินเดีย", "ห้ามจับเชลยมาเป็นทาส", "ตัดทางเกวียนเชื่อมแอ่งสกลนครกับโคราช", "สอนให้ทุกบ้านต้มน้ำก่อนดื่ม"];
  out.push(ta, el("div", { class: "tags", style: "margin:6px 0" }, ex.map((t) => el("button", { class: "tag", style: "background:none;cursor:pointer", onclick: () => { D.text = t; renderPane(); } }, t))));
  out.push(el("button", { class: "btn", disabled: D.busy || D.text.trim().length < 4, onclick: runDecree }, D.busy ? "Claude กำลังพิจารณา…" : "ให้ Claude ประเมิน"));
  if (D.busy && D.stream) out.push(el("div", { class: "claudebox small muted", style: "margin-top:8px", text: "กำลังเขียนคำตัดสิน…" }));
  if (D.result) {
    const r = D.result;
    out.push(el("div", { class: "card", style: "margin-top:10px" },
      el("div", { class: "row between" }, el("b", { style: "font-family:var(--f-head);font-size:16px", text: r.title }), tag(`เป็นไปได้ ${pct(r.feasibility)}%`, r.feasibility >= 0.5 ? "good" : "warn")),
      el("p", { class: "small", text: r.reasoning }),
      el("div", { class: "tags" }, r.anachronism ? tag(`ล้ำยุค ${r.anachronism}/100`, "warn") : null, tag(`ใช้อิทธิพล ${r.cost.influence} ทรัพย์ ${r.cost.treasury}`)),
      el("p", { class: "small", style: "color:var(--jade)", text: "ถ้าสำเร็จ: " + (fxText(r.success) || "ไม่มีผลที่วัดได้") + (r.lasting ? ` · ตั้ง${r.lasting.name} (${modsText(r.lasting.mods)})` : "") }),
      el("p", { class: "small", style: "color:#e39a85", text: "ถ้าล้มเหลว: " + (fxText(r.failure) || "ไม่มีผล") }),
      el("div", { class: "row", style: "gap:8px;justify-content:flex-end" },
        el("button", { class: "btn ghost sm", onclick: () => { D.result = null; renderPane(); } }, "ทิ้งข้อเสนอ"),
        el("button", { class: "btn sm", disabled: S.player.influence < r.cost.influence || S.player.treasury < r.cost.treasury, onclick: () => {
          const dec = r;
          rollModal({ eyebrow: "ข้อเสนอเสรี", title: dec.title, body: dec.reasoning, p: dec.feasibility, costLine: `อิทธิพล ${dec.cost.influence} · ทรัพย์ ${dec.cost.treasury}`, onRoll: (roll) => { D.result = null; return applyDecree(dec, roll); } });
        } }, "ประกาศใช้ (ทอยชะตา)")),
    ));
  }
  out.push(el("h3", { text: "ชะตาลิขิต" }));
  const cd = S.cooldown.fate && S.cooldown.fate > S.year;
  out.push(el("p", { class: "small muted", text: "ให้ Claude สร้างเหตุการณ์ที่อาจเกิดกับบ้านเมืองตอนนี้ อิงประวัติศาสตร์จริงของภูมิภาค แล้วปรับตามเส้นทางที่บ้านเมืองของเราเดินมา" }));
  out.push(el("button", { class: "btn ghost", disabled: UI.fateBusy || cd, onclick: runFate }, UI.fateBusy ? "Claude กำลังเขียนชะตา…" : cd ? `ชะตาครั้งถัดไป ${fmtYear(S.cooldown.fate)}` : "เปิดชะตาลิขิต"));
  out.push(el("h3", { text: "ที่ปรึกษา" }));
  out.push(el("div", { class: "chat" }, UI.chat.length ? UI.chat.map((m) => el("div", { class: "msg " + (m.role === "user" ? "me" : "ai"), text: m.content })) : el("p", { class: "small muted", text: "ถามเรื่องกลยุทธ์ หรือเรื่องประวัติศาสตร์จริงของยุคนี้ เช่น 'ควรรวมเผ่าไหนก่อน' หรือ 'คนบ้านเชียงกินอะไร'" }),
    UI.chatBusy ? el("div", { class: "msg ai", text: UI.chatStream || "กำลังคิด…" }) : null));
  const q = el("input", { type: "text", id: "askBox", placeholder: "พิมพ์คำถาม", maxlength: 400, value: UI.askText || "", oninput: (e) => { UI.askText = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) runAsk(e.target.value); } });
  out.push(el("div", { class: "row", style: "margin-top:8px;gap:6px" }, q, el("button", { class: "btn sm", disabled: UI.chatBusy, onclick: () => runAsk($("#askBox").value) }, "ถาม")));
  return out;
}
async function runDecree() {
  const D = UI.decree; if (D.busy) return;
  setSpeed(0); D.busy = true; D.stream = ""; D.result = null; renderPane();
  const gen = UI.gen;
  let res = null; try { res = await aiDecree(D.text, ({ text }) => { if (UI.gen === gen) D.stream = text; }); }
  catch (e) { if (UI.gen === gen) { queueToast(aiErrorText(e)); flushToasts(); } }
  if (UI.gen !== gen) return;
  D.result = res; D.busy = false; renderPane();
}
async function runFate() {
  if (UI.fateBusy) return;
  setSpeed(0); UI.fateBusy = true; renderPane();
  const gen = UI.gen;
  try {
    const ev = await aiFateEvent();
    if (UI.gen !== gen) return;
    S.cooldown.fate = S.year + 20;
    S.queue.unshift({ def: "claude", params: ev, minor: false });
    UI.fateBusy = false; renderPane(); processQueue();
  } catch (e) { if (UI.gen !== gen) return; queueToast(aiErrorText(e)); flushToasts(); UI.fateBusy = false; renderPane(); }
}
async function runAsk(text) {
  text = (text || "").trim(); if (!text || UI.chatBusy) return;
  UI.askText = "";
  UI.chat.push({ role: "user", content: text }); UI.chatBusy = true; UI.chatStream = ""; renderPane();
  const gen = UI.gen;
  let ans;
  try { ans = await aiAdvisor(UI.chat, ({ text: t }) => { if (UI.gen !== gen) return; UI.chatStream = t; const m = $("#pane .msg.ai:last-child"); if (m) m.textContent = t; }); }
  catch (e) { ans = aiErrorText(e); }
  if (UI.gen !== gen) return;
  UI.chat.push({ role: "assistant", content: ans });
  UI.chatBusy = false; renderPane();
  const box = $("#askBox"); if (box) box.focus();
}

/* ---------- Chronicle ---------- */
function paneChronicle() {
  const out = [el("h2", { text: "พงศาวดาร" })];
  const F = [["all", "ทั้งหมด"], ["mine", "บ้านเมืองเรา"], ["world", "โลก"], ["diverge", "จุดแยกประวัติศาสตร์"]];
  out.push(el("div", { class: "tags", style: "margin-bottom:8px" }, F.map(([k, n]) => el("button", { class: "tag" + (UI.logFilter === k ? " gold" : ""), style: "background:none;cursor:pointer", onclick: () => { UI.logFilter = k; renderPane(); } }, n))));
  if (aiOn()) {
    out.push(el("button", { class: "btn ghost sm", disabled: UI.chronBusy, onclick: async () => {
      UI.chronBusy = true; UI.chronicle = ""; renderPane();
      const gen = UI.gen; let txt;
      try { txt = await aiChronicle(({ text }) => { if (UI.gen !== gen) return; UI.chronicle = text; const b = $("#chronBox"); if (b) b.textContent = text; }); } catch (e) { txt = aiErrorText(e); }
      if (UI.gen !== gen) return;
      UI.chronicle = txt; UI.chronBusy = false; renderPane();
    } }, UI.chronBusy ? "กำลังเรียบเรียง…" : "ให้ Claude เรียบเรียงเป็นพงศาวดาร"));
    if (UI.chronicle || UI.chronBusy) out.push(el("div", { class: "claudebox", id: "chronBox", style: "margin:8px 0", text: UI.chronicle || "กำลังคิด…" }));
  }
  let items = S.log.slice().reverse();
  if (UI.logFilter === "world") items = items.filter((l) => l.k === "world");
  if (UI.logFilter === "mine") items = items.filter((l) => l.k !== "world");
  if (UI.logFilter === "diverge") items = S.divergences.slice().reverse().map((d) => ({ y: d.y, t: d.t, k: "diverge" }));
  out.push(el("div", { class: "list" }, items.slice(0, 250).map((l) => el("div", { class: "li k-" + l.k }, el("span", { class: "y", text: fmtYear(l.y) }), el("span", { class: "t", text: l.t })))));
  return out;
}

/* ---------- Research ---------- */
const METRICS = [["pop", "ประชากร"], ["regions", "จำนวนพื้นที่"], ["wisdom", "ปัญญาผู้คน"], ["legit", "ชอบธรรม"], ["stab", "เสถียรภาพ"], ["central", "รวมศูนย์"], ["cohesion", "กลมเกลียว"], ["trade", "การค้า"], ["techs", "เทคโนโลยี"], ["faith", "ผู้นับถือศาสนาหลัก %"], ["army", "กำลังรบ"]];
function paneResearch() {
  const out = [el("h2", { text: "วิจัย what-if" })];
  out.push(el("p", { class: "small muted", text: "ทุกตัวเลขในเกมเป็นสมมติฐานของโมเดล ไม่ใช่ข้อมูลจริง ใช้สำรวจคำถามว่า 'ถ้า...แล้วจะเป็นอย่างไร' ได้ แต่ไม่ควรใช้อ้างเป็นข้อเท็จจริง เลขสุ่มตั้งต้นเดียวกันและการตัดสินใจเหมือนกันจะได้ผลเดิม" }));
  out.push(el("div", { class: "small muted", text: "ดูค่า" }), pickChips({ label: "ดูค่า", cls: "sm", value: UI.chartMetric, onChange: (v) => { UI.chartMetric = v; drawChart(); },
    items: METRICS.map(([k, n]) => ({ v: k, t: n })) }));
  out.push(el("div", { style: "position:relative;width:100%;aspect-ratio:16/10;max-width:100%" }, el("canvas", { id: "chart", style: "width:100%;height:100%" })));
  out.push(el("h3", { text: `จุดแยกจากประวัติศาสตร์จริง (${S.divergences.length})` }));
  out.push(S.divergences.length ? el("div", { class: "list" }, S.divergences.slice().reverse().map((d) => el("div", { class: "li k-diverge" }, el("span", { class: "y", text: fmtYear(d.y) }), el("span", { class: "t", text: d.t })))) : el("p", { class: "small muted", text: "ยังเดินตามประวัติศาสตร์จริง" }));
  out.push(el("h3", { text: "บันทึกเกม" }));
  out.push(el("div", { class: "card small" }, [1, 2, 3].map((n) => { const si = slotInfo(n); return el("div", { class: "row between", style: "padding:4px 0;border-bottom:1px dashed #2c251e;gap:6px;flex-wrap:wrap" },
    el("span", { text: si ? `ช่อง ${n}: ${si.nation} · ${fmtYear(si.year)}${si.at ? ` · บันทึก ${si.at}` : ""}` : `ช่อง ${n}: ว่าง` }),
    el("div", { class: "row", style: "gap:4px" }, el("button", { class: "btn sm", onclick: () => { saveSlot(n); renderPane(); } }, "บันทึก"), si ? el("button", { class: "btn ghost sm", onclick: () => loadSlot(n) }, "โหลด") : null)); }),
    el("p", { class: "muted", style: "margin-top:6px", text: "เกมยังบันทึกอัตโนมัติทุกไม่กี่ปีในเกม ช่องบันทึกเก็บในเบราว์เซอร์นี้เท่านั้น ถ้าจะย้ายเครื่องให้บันทึกเป็นไฟล์" })));
  out.push(el("h3", { text: `คลังรายงานตอนจบบท (${(S.reports || []).length})` }));
  out.push((S.reports || []).length ? el("div", { class: "list" }, S.reports.map((r) => el("div", { class: "row between", style: "padding:4px 0;border-bottom:1px dashed #2c251e" }, el("span", { text: `${r.title} · ${fmtYear(r.year)}` }), el("button", { class: "btn ghost sm", onclick: () => openReport(r) }, "เปิด")))) : el("p", { class: "small muted", text: "เล่นจนจบบทแรก (ค.ศ. 600) แล้วรายงานจะเก็บไว้ที่นี่ เปิดย้อนดูได้ภายหลัง" }));
  out.push(el("h3", { text: "ข้อมูลและบันทึกเกม" }));
  out.push(el("div", { class: "card small" },
    el("div", { class: "row between" }, el("span", { text: "เลขสุ่มตั้งต้น" }), el("code", { class: "num", text: String(S.seed) })),
    el("div", { style: "margin-top:6px", text: "ขนาดตัวอักษรและปุ่ม" }), pickChips({ label: "ขนาดตัวอักษรและปุ่ม", cls: "sm", value: UI_SCALES.map(([v]) => v).find((v) => Math.abs(uiScale() - v) < 0.01), onChange: (v) => applyUiScale(v),
      items: UI_SCALES.map(([v, n], i) => ({ v, icon: ["🔤", "🔠", "🅰️", "🔍"][i] || "🔤", t: n })) }),
    el("label", { class: "row", style: "margin-top:8px;gap:6px" }, el("input", { type: "checkbox", checked: helpOpen() || null, onchange: (e) => { try { localStorage.setItem("khwan_help", e.target.checked ? "1" : "0"); } catch (x) { /* storage off */ } renderPane(); } }), "แสดงคำอธิบายยาวทุกจุด (ไม่ต้องกดเปิด)"),
    el("div", { style: "margin-top:6px", text: "ระดับความยาก" }), pickChips({ label: "ระดับความยาก", cls: "sm", value: S.difficulty || "normal", onChange: (v) => { S.difficulty = v; log(`เปลี่ยนระดับความยากเป็น${DIFFICULTY[S.difficulty].name}`, "info"); renderPane(); },
      items: Object.entries(DIFFICULTY).map(([k, v]) => ({ v: k, icon: { easy: "🌱", normal: "⚖️", hard: "🔥" }[k] || "⚖️", t: v.name, title: v.desc, stats: diffStats(k) })) }),
    el("button", { class: "btn ghost sm", style: "margin-top:6px", onclick: startTutorial }, "ดูบทสอนเล่นอีกครั้ง"),
    el("div", { style: "margin-top:6px", text: "ตัดสินใจเหตุการณ์" }), autoEvSelect(),
    el("label", { class: "row", style: "margin-top:6px" }, el("input", { type: "checkbox", checked: S.settings.pauseMinor, onchange: (e) => { S.settings.pauseMinor = e.target.checked; } }), "หยุดเกมทุกเหตุการณ์ (รวมเหตุการณ์เล็ก)"),
    el("div", { class: "row", style: "flex-wrap:wrap;gap:6px;margin-top:10px" },
      el("button", { class: "btn sm", onclick: () => exportFile(`khwan-${S.seed}-${S.year}.json`, JSON.stringify({ game: "ขวัญแผ่นดิน", version: "0.1", seed: S.seed, year: S.year, nation: S.nation, history: S.history, divergences: S.divergences, log: S.log, final: { gov: S.player.gov, religion: S.player.religion, techs: S.player.techs, techYear: S.player.techYear, future: S.player.future, quests: S.player.quests } }, null, 1)) }, "ส่งออกข้อมูลวิจัย (JSON)"),
      el("button", { class: "btn ghost sm", onclick: () => exportFile(`khwan-${S.seed}-history.csv`, toCSV(S.history)) }, "ส่งออกตาราง (CSV)"),
      el("button", { class: "btn ghost sm", onclick: () => exportFile(`khwan-save-${S.year}.json`, serialize()) }, "บันทึกเกมเป็นไฟล์"),
      el("label", { class: "btn ghost sm", style: "display:inline-block" }, "โหลดไฟล์เกม", el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: importFile })),
      el("button", { class: "btn ghost sm", onclick: openReport }, "รายงานเทียบประวัติศาสตร์"),
      el("button", { class: "btn danger sm", onclick: confirmNewGame }, "เริ่มเกมใหม่"),
    )));
  return out;
}
function toCSV(rows) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const cell = (v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  return [keys.join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join("\n");
}
async function exportFile(name, content) {
  if (UI.dl) {
    try { await UI.dl.save({ filename: name, data: content }); queueToast(`บันทึก ${name} แล้ว`); flushToasts(); return; }
    catch (e) { if (e && e.code === "declined") return; }
  }
  const ta = el("textarea", { style: "min-height:220px;font-size:12px", readonly: true }); ta.value = content;
  openModal(el("div", { class: "modal" }, el("h2", { text: name }), el("p", { class: "small muted", text: "หน้านี้บันทึกไฟล์เองไม่ได้ คัดลอกข้อความด้านล่างไปวางในไฟล์แทน" }), ta,
    el("div", { class: "row", style: "justify-content:flex-end;gap:8px;margin-top:10px" },
      el("button", { class: "btn ghost", onclick: () => { ta.select(); navigator.clipboard?.writeText(content).then(() => { queueToast("คัดลอกแล้ว"); flushToasts(); }).catch(() => {}); } }, "คัดลอก"),
      el("button", { class: "btn", onclick: closeModal }, "ปิด"))), "export");
}
function importFile(e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => { try { deserialize(rd.result); resetGameUI(); setSpeed(0); renderAll(); queueToast("โหลดเกมแล้ว"); } catch (err) { queueToast("ไฟล์นี้ไม่ใช่บันทึกเกมขวัญแผ่นดิน"); } flushToasts(); };
  rd.readAsText(f);
}
function confirmNewGame() {
  openModal(el("div", { class: "modal" }, el("h2", { text: "เริ่มเกมใหม่?" }), el("p", { text: "เกมปัจจุบันจะหายไป ถ้ายังไม่ได้บันทึกเป็นไฟล์" }),
    el("div", { class: "row", style: "justify-content:flex-end;gap:8px" }, el("button", { class: "btn ghost", onclick: closeModal }, "ยกเลิก"), el("button", { class: "btn danger", onclick: () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} resetGameUI(); closeModal(); showStart(); } }, "เริ่มใหม่"))), "confirm");
}
function drawChart() {
  const cv = $("#chart"); if (!cv || !S) return;
  const rect = cv.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(10, rect.width * dpr); cv.height = Math.max(10, rect.height * dpr);
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = rect.width, H = rect.height, pad = { l: 46, r: 10, t: 10, b: 24 };
  c.clearRect(0, 0, W, H);
  const data = S.history.map((h) => [h.y, h[UI.chartMetric]]);
  if (data.length < 2) { c.fillStyle = "#a99a80"; c.font = "12px IBM Plex Sans Thai, sans-serif"; c.fillText("ยังมีข้อมูลน้อย", pad.l, H / 2); return; }
  const x0 = data[0][0], x1 = data[data.length - 1][0];
  const yMax = Math.max(1, ...data.map((d) => d[1])) * 1.08;
  const X = (x) => pad.l + ((x - x0) / Math.max(1, x1 - x0)) * (W - pad.l - pad.r);
  const Y = (y) => H - pad.b - (y / yMax) * (H - pad.t - pad.b);
  c.strokeStyle = "#2c251e"; c.fillStyle = "#a99a80"; c.font = "11px IBM Plex Sans Thai, sans-serif"; c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const v = (yMax / 4) * i, y = Y(v); c.beginPath(); c.moveTo(pad.l, y); c.lineTo(W - pad.r, y); c.stroke(); c.fillText(UI.chartMetric === "pop" ? fmtPop(v) : Math.round(v).toString(), 2, y + 4); }
  [x0, Math.round((x0 + x1) / 2), x1].forEach((x, i) => { const s = x < 0 ? `${-x} BCE` : `${x} CE`; c.fillText(s, Math.min(W - 50, Math.max(pad.l, X(x) - (i === 2 ? 40 : i === 1 ? 20 : 0))), H - 6); });
  c.beginPath(); data.forEach(([x, y], i) => { i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)); });
  c.strokeStyle = "#d6ab52"; c.lineWidth = 2; c.stroke();
  c.lineTo(X(x1), Y(0)); c.lineTo(X(x0), Y(0)); c.closePath(); c.fillStyle = "rgba(214,171,82,.12)"; c.fill();
  const [lx, ly] = data[data.length - 1]; c.fillStyle = "#d6ab52"; c.beginPath(); c.arc(X(lx), Y(ly), 3.5, 0, 7); c.fill();
}

/* ---------- Report ---------- */
function reportData() {
  const d = derived(), P = S.player;
  const tkShare = d.mix.tk || 0;
  const ownerName = (rid) => S.regions[rid].owner === "P" ? S.nation : (S.polities[S.regions[rid].owner] || {}).name || "-";
  const thaiTk = DATA.THAI_LAND.reduce((a, id) => a + (S.regions[id].eth.tk || 0) * S.regions[id].pop, 0) / DATA.THAI_LAND.reduce((a, id) => a + S.regions[id].pop, 0);
  const ang = S.polities.angkor;
  const late = S.year >= 1300 && S.year < 1750, modern = S.year >= 1750 && S.year < 1900, colonialEra = S.year >= 1900;
  const C5 = S.player.colonial || { lost: [], treaties: 0 };
  const rows1914 = [
    ["เอกราชของเรา", P.tributeTo ? `เป็นรัฐในอารักขา/เมืองขึ้นของ${(S.polities[P.tributeTo] || {}).name}` : "เป็นอิสระ", "สยามเป็นประเทศเดียวในอุษาคเนย์ที่ไม่เป็นอาณานิคม"],
    ["ดินแดนที่เสียให้ชาติตะวันตก", C5.lost.length ? C5.lost.map((x) => `${REG[x.r].name} (${x.to} ${x.y})`).join(", ") : "ไม่เสียเลย", "ฝั่งซ้ายแม่น้ำโขง (1893) ฝั่งขวาตรงข้ามหลวงพระบางและจำปาศักดิ์ (1904) พระตะบอง เสียมราฐ (1907) ไทรบุรี กลันตัน ตรังกานู ปะลิส (1909)"],
    ["สนธิสัญญาไม่เป็นธรรม", C5.treaties ? `${C5.treaties} ฉบับ ยังมีผล` : "ไม่มี", "ยังมีผล เริ่มแก้ได้หลังสงครามโลก ยกเลิกครบ ค.ศ. 1938"],
    ["ผู้ครองพม่า", ownerName("pyu"), "อังกฤษ (พม่าเป็นมณฑลหนึ่งของอินเดียอังกฤษ)"],
    ["ผู้ครองเวียดนาม", ownerName("redriver"), "ฝรั่งเศส (อินโดจีนฝรั่งเศส รวมลาวและกัมพูชา)"],
    ["ผู้ครองเวียงจันทน์", ownerName("vte"), "ฝรั่งเศส"],
    ["ผู้ครองมลายู", ownerName("johor"), "อังกฤษ"],
    ["ผู้ครองชวา", ownerName("eastjava"), "เนเธอร์แลนด์"],
    ["ผู้ครองลูซอน", ownerName("luzon"), "สหรัฐอเมริกา"],
    ["ผู้ครองเกาหลี", ownerName("hangang"), "ญี่ปุ่น (ผนวก ค.ศ. 1910)"],
    ["จีน", ownerName("henan"), "สาธารณรัฐจีน (ตั้ง ค.ศ. 1912)"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "สยามราว 8 ล้านคน (สำมะโนครัว ค.ศ. 1911)"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "รถไฟสายเหนือและสายใต้ โทรเลข ไปรษณีย์ โรงเรียนหลวง ยังไม่มีอุตสาหกรรมหนัก"],
  ];
  const westList = Object.values(S.polities).filter((p) => p.alive && p.tag === "west" && polityRegions(p.id).length).map((p) => `${p.name} (${polityRegions(p.id).map((r) => REG[r.id].name).join(", ")})`).join(" · ") || "ไม่มี";
  const rows1800 = [
    ["ผู้ครองที่ราบเจ้าพระยา", ownerName("central"), "กรุงรัตนโกสินทร์ (ตั้ง ค.ศ. 1782)"],
    ["ผู้ครองพม่าตอนกลาง", ownerName("pyu"), "ราชวงศ์คองบอง"],
    ["ผู้ครองลุ่มปิง", ownerName("lanna"), "ล้านนาเป็นประเทศราชของสยาม (หลัง ค.ศ. 1775)"],
    ["ผู้ครองเวียงจันทน์", ownerName("vte"), "ประเทศราชของสยาม (หลัง ค.ศ. 1778)"],
    ["ผู้ครองโตนเลสาบ", ownerName("tonle"), "กัมพูชาอ่อนแอ ขึ้นกับทั้งสยามและเวียดนาม"],
    ["ชาติตะวันตกในภูมิภาค", westList, "ดัตช์ (ปัตตาเวีย มะละกา มาลูกู) สเปน (มะนิลา) อังกฤษ (ปีนัง) โปรตุเกส (ติมอร์ มาเก๊า)"],
    ["ศาสนาหลักของเรา", `${P.religion.name} (${pct(P.religion.base === "phi" ? 1 : religionShare())}%)`, "พุทธเถรวาท สังคายนาพระไตรปิฎก ค.ศ. 1788"],
    ["จีน", ownerName("henan"), "ราชวงศ์ชิง ปลายรัชกาลเฉียนหลง"],
    ["ญี่ปุ่น", ownerName("kinai"), "โชกุนโทกุงาวะ ปิดประเทศ"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "สยามราว 3–4 ล้านคน (ประมาณการ)"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "ปืนไฟและปืนใหญ่ ยังไม่มีโรงพิมพ์ในสยาม อังกฤษเริ่มปฏิวัติอุตสาหกรรม"],
  ];
  const W6 = S.player.ww || {};
  const govName = govOpt("source", P.gov.source).name;
  const blocName = ({ allies: "สัมพันธมิตร", axis: "อักษะ", west: "ค่ายสหรัฐฯ", east: "ค่ายสังคมนิยม", nonaligned: "ไม่ฝักใฝ่ฝ่ายใด" })[W6.bloc] || "ไม่ได้เลือกข้าง";
  const rows1945 = [
    ["เอกราชของเรา", P.tributeTo ? `ขึ้นกับ${(S.polities[P.tributeTo] || {}).name}` : "เป็นอิสระ", "รักษาเอกราช แม้ญี่ปุ่นเข้ามาตั้งทัพ"],
    ["ฝ่ายในสงครามโลกครั้งที่ 2", W6.freeThai ? "อยู่กับญี่ปุ่น แต่มีขบวนการใต้ดิน" : W6.axis ? "ฝ่ายอักษะ" : W6.occupied ? "ถูกยึดครอง" : W6.bloc === "allies" ? "สัมพันธมิตร" : "ไม่ได้ร่วมรบ", "ประกาศสงครามกับสหรัฐฯ และอังกฤษ แต่ขบวนการเสรีไทยทำให้สหรัฐฯ ไม่นับเป็นศัตรู"],
    ["ระบอบการปกครอง", govName, "ระบอบรัฐธรรมนูญหลัง 2475 ทหารมีบทบาทสูง"],
    ["สนธิสัญญาไม่เป็นธรรม", C5.treaties ? `${C5.treaties} ฉบับ ยังมีผล` : "ไม่มี", "ยกเลิกครบ ค.ศ. 1938"],
    ["ผู้ครองพม่า", ownerName("pyu"), "อังกฤษกลับมาหลังญี่ปุ่นแพ้ พม่าได้เอกราช ค.ศ. 1948"],
    ["ผู้ครองเวียดนาม", ownerName("redriver"), "เวียดมินห์ประกาศเอกราช ฝรั่งเศสพยายามกลับมา"],
    ["ผู้ครองชวา", ownerName("eastjava"), "ซูการ์โนประกาศเอกราช ดัตช์พยายามกลับมา"],
    ["ผู้ครองเกาหลี", `${ownerName("goguryeo")} / ${ownerName("hangang")}`, "แบ่งที่เส้นขนานที่ 38"],
    ["จีน", ownerName("henan"), "สาธารณรัฐจีน ก่อนสงครามกลางเมือง"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ไทยราว 17 ล้านคน (สำมะโน ค.ศ. 1947)"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "รถไฟ ไฟฟ้าในเมือง วิทยุ ยังไม่มีอุตสาหกรรมหนัก"],
  ];
  const rows1991 = [
    ["ระบอบการปกครอง", govName, "ประชาธิปไตยสลับรัฐประหาร (มีรัฐประหารอีกครั้ง ค.ศ. 1991)"],
    ["ฝ่ายในสงครามเย็น", blocName, "ค่ายสหรัฐฯ (SEATO) และร่วมตั้งอาเซียน"],
    ["กบฏคอมมิวนิสต์", W6.insurgency ? `${W6.insurgency} ครั้ง${W6.amnesty ? " ยุติด้วยนิรโทษกรรม" : ""}` : "ไม่มี", "สู้รบ ค.ศ. 1965–1983 ยุติด้วยคำสั่ง 66/2523"],
    ["ผู้ครองเวียดนาม", ownerName("redriver"), "สาธารณรัฐสังคมนิยมเวียดนาม"],
    ["ผู้ครองเวียงจันทน์", ownerName("vte"), "สปป.ลาว"],
    ["ผู้ครองโตนเลสาบ", ownerName("tonle"), "กัมพูชา หลังเวียดนามถอนทหาร ค.ศ. 1989"],
    ["ผู้ครองพม่า", ownerName("pyu"), "รัฐบาลทหาร"],
    ["ผู้ครองมลายู", ownerName("johor"), "มาเลเซีย"],
    ["ผู้ครองชวา", ownerName("eastjava"), "อินโดนีเซีย (ซูฮาร์โต)"],
    ["จีน", ownerName("henan"), "สาธารณรัฐประชาชนจีน ยุคปฏิรูปเปิดประเทศ"],
    ["เกาหลี", `${ownerName("goguryeo")} / ${ownerName("hangang")}`, "เกาหลีเหนือ / เกาหลีใต้"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ไทยราว 57 ล้านคน"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "โทรทัศน์ ทางหลวง นิคมอุตสาหกรรม เริ่มมีคอมพิวเตอร์"],
  ];
  const F7 = S.player.fut || {}, MP = typeof minorityPolicy === "function" ? minorityPolicy().name : "-";
  const rows2025 = [
    ["ระบอบการปกครอง", govName, "ระบอบประชาธิปไตยที่มีรัฐประหารเป็นระยะ (ล่าสุด ค.ศ. 2014)"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ไทยราว 66 ล้านคน เริ่มลดลง"],
    ["นโยบายต่อความหลากหลาย", MP, "รัฐเดี่ยว ใช้ภาษาไทยกลางเป็นหลัก ความขัดแย้งในชายแดนใต้ยังมีอยู่"],
    ["ผู้ครองพม่า", ownerName("pyu"), "เมียนมา สงครามกลางเมืองหลังรัฐประหาร ค.ศ. 2021"],
    ["ผู้ครองเวียดนาม", ownerName("redriver"), "สาธารณรัฐสังคมนิยมเวียดนาม เศรษฐกิจโตเร็ว"],
    ["จีน", ownerName("henan"), "สาธารณรัฐประชาชนจีน เศรษฐกิจใหญ่อันดับ 2 ของโลก"],
    ["เกาหลี", `${ownerName("goguryeo")} / ${ownerName("hangang")}`, "เกาหลีเหนือ / เกาหลีใต้"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "อินเทอร์เน็ต สมาร์ตโฟน รถไฟฟ้า เริ่มมี AI ยังไม่มีรถไฟความเร็วสูงเปิดใช้"],
  ];
  const rows2100 = [
    ["สงครามโลกครั้งที่ 3 (สมมติ)", F7.side ? `อยู่ฝ่าย ${({ coalition: "พันธมิตรสหรัฐฯ", china: "จีน", neutral: "เป็นกลาง", mediator: "ตัวกลาง" })[F7.side]} · ผล ${({ peace: "สันติภาพโดยเราเป็นตัวกลาง", coalition: "พันธมิตรสหรัฐฯ ชนะ", china: "จีนชนะ", stalemate: "หยุดยิงไม่มีผู้ชนะ" })[F7.result] || "-"}${F7.nuclear ? " · มีการใช้นิวเคลียร์" : ""}` : "ไม่ได้เข้าร่วม", "ไม่มีข้อมูลจริง เป็นฉากสมมติของเกม"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ประมาณการของสหประชาชาติ: ไทยราว 40 ล้านคน (ลดลงเพราะเกิดน้อย)"],
    ["เมืองหลวง", REG[P.capital].name + (lowCoastal(P.capital) ? " (ที่ราบชายฝั่ง)" : " (พ้นน้ำทะเล)"), "หลายงานวิจัยคาดว่ากรุงเทพฯ บางส่วนเสี่ยงจมน้ำภายใน ค.ศ. 2100"],
    ["ดินแดนที่จมน้ำทะเล", (F7.sunk || []).length ? [...new Set(F7.sunk)].map((r) => REG[r].name).join(", ") : "ไม่มี", "ขึ้นกับการปล่อยคาร์บอนของโลก"],
    ["นโยบายต่อความหลากหลาย", `${MP} · กลมเกลียว ${Math.round(P.cohesion)}`, "-"],
    ["วิทยาการล้ำหน้าโลก", `${domainsLeading()} จาก 15 ด้าน`, "-"],
    ["อาณานิคมบนดาวอังคาร", hasTech("mars") ? `มี (ตั้ง ค.ศ. ${P.techYear.mars})` : "ไม่มี", "ยังไม่มีใครทำได้จริง"],
  ];
  const rows = S.year >= 2090 ? rows2100 : S.year >= 2020 ? rows2025 : S.year >= 1980 ? rows1991 : S.year >= 1940 ? rows1945 : colonialEra ? rows1914 : modern ? rows1800 : late ? [
    ["ผู้ครองที่ราบเจ้าพระยา", ownerName("central"), "อยุธยา สถาปนา ค.ศ. 1351"],
    ["ผู้ครองลุ่มยม-น่าน", ownerName("yom"), "สุโขทัย (เริ่มอ่อนกำลัง)"],
    ["ผู้ครองลุ่มปิง", ownerName("lanna"), "ล้านนา (เชียงใหม่ สร้าง ค.ศ. 1296)"],
    ["คนไทในแผ่นดินไทยปัจจุบัน", `${pct(thaiTk)}% ของผู้คน`, "เป็นใหญ่ทางเหนือและที่ราบภาคกลาง ปนกับมอญ เขมร ลัวะ"],
    ["ศาสนาหลักของเรา", `${P.religion.name} (${pct(P.religion.base === "phi" ? 1 : religionShare())}%)`, "พุทธเถรวาทลังกาวงศ์ ผสมพราหมณ์และผี"],
    ["ตัวอักษร", hasTech("script") ? `มีตั้งแต่ ${fmtYear(P.techYear.script)}` : "ยังไม่มี", "ลายสือไท (ตามจารึก ค.ศ. 1283) และอักษรขอม"],
    ["เมืองพระนคร", ang && ang.alive ? `${ang.name} ${polityRegions("angkor").length} พื้นที่` : "ไม่มีแล้ว", "ยังอยู่แต่อ่อนลง อยุธยาตีพระนครครั้งแรกราว ค.ศ. 1352 (ตามพงศาวดาร)"],
    ["จีน", ownerName("henan"), "ราชวงศ์หยวน (มองโกล) กำลังเสื่อม หมิงตั้ง ค.ศ. 1368"],
    ["ความสัมพันธ์กับมองโกล", P.flags.yuanTribute ? "ส่งทูตไปหยวน" : P.tributeTo && (P.tributeTo === "yuan" || P.tributeTo === "mongol") ? "เป็นเมืองขึ้น" : "ไม่ได้ส่งบรรณาการ", "สุโขทัยส่งทูตไปหยวนหลายครั้ง"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ไม่มีข้อมูลแน่ชัด อาจราว 1–2 ล้านคนในแผ่นดินไทยปัจจุบัน"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "นาดำ เหมืองฝาย เครื่องสังคโลก เดินเรือสำเภา (ยังไม่มีการพิมพ์และดินปืนใช้ทั่วไป)"],
  ] : [
    ["ผู้ครองที่ราบเจ้าพระยา", S.regions.central.owner === "P" ? S.nation : S.polities[S.regions.central.owner].name, "นครรัฐมอญแบบทวารวดี"],
    ["ระบบปกครอง", govOpt("source", P.gov.source).name, "หัวหน้าเมืองและกษัตริย์ที่รับแนวคิดอินเดีย"],
    ["ศาสนาหลัก", `${P.religion.name} (${pct(P.religion.base === "phi" ? 1 : religionShare())}%)`, "พุทธและพราหมณ์ในเมืองใหญ่ ผีในชนบท"],
    ["ตัวอักษร", hasTech("script") ? `มีตั้งแต่ ${fmtYear(P.techYear.script)}` : "ยังไม่มี", "จารึกอักษรปัลลวะรุ่นแรกในไทยราวศตวรรษที่ 6–7"],
    ["คนไท-กะได", tkShare > 0.01 ? `${pct(tkShare)}% ของประชากร` : "ยังไม่มี", "ยังอยู่แถบกวางสี-เวียดนามเหนือ"],
    ["ประชากรในอาณาเขต", fmtPop(d.pop), "ไม่มีข้อมูลแน่ชัด"],
    ["เทคโนโลยี", `${P.techs.length} อย่าง`, "สำริด เหล็ก เมืองคูน้ำคันดิน การค้าทางทะเล"],
  ];
  const label = `${S.year >= 2090 ? "อ้างอิง (ประมาณการ ค.ศ. 2100)" : `ประวัติศาสตร์จริง (ราว ค.ศ. ${S.year >= 2020 ? 2025 : S.year >= 1980 ? 1991 : S.year >= 1940 ? 1945 : colonialEra ? 1914 : modern ? 1800 : late ? 1350 : 600})`}`;
  return { rows, label, year: S.year, nation: S.nation };
}
function openReport(snap) {
  const P = S.player, R = snap && snap.rows ? snap : reportData(), rows = R.rows;
  const fc = el("div", { class: "claudebox", style: "margin-top:8px", text: UI.forecast || "" }); if (!UI.forecast) fc.hidden = true;
  const btn = aiOn() ? el("button", { class: "btn", disabled: UI.foreBusy, onclick: async () => {
    UI.foreBusy = true; btn.disabled = true; btn.textContent = "Claude กำลังคาดการณ์ (อาจใช้เวลาหนึ่งนาที)…"; fc.hidden = false; fc.textContent = "กำลังคิด…";
    const gen = UI.gen;
    try { const f = await aiForecast(({ text }) => { fc.textContent = text; }); if (UI.gen === gen) UI.forecast = f; fc.textContent = f; } catch (e) { fc.textContent = aiErrorText(e); }
    UI.foreBusy = false; btn.disabled = false; btn.textContent = "คาดการณ์ใหม่";
  } }, UI.forecast ? "คาดการณ์ใหม่" : "ให้ Claude คาดการณ์ถึงปี 2100") : null;
  const box = el("div", { class: "modal", style: "width:min(720px,100%)" },
    el("div", { class: "eyebrow", text: `รายงาน · ${fmtYear(R.year)}${snap && snap.rows ? ` · บันทึกไว้ตอน${snap.title || "จบบท"}` : ""}` }),
    el("h2", { text: `${R.nation} เทียบกับประวัติศาสตร์จริง` }),
    el("div", { style: "overflow-x:auto" }, el("table", { style: "width:100%;border-collapse:collapse;font-size:13px" },
      el("thead", {}, el("tr", {}, ["หัวข้อ", "ไทม์ไลน์นี้", R.label].map((t) => el("th", { style: "text-align:left;color:var(--gold);padding:6px;border-bottom:1px solid var(--line)", text: t })))),
      el("tbody", {}, rows.map((r) => el("tr", {}, r.map((t, i) => el("td", { style: `padding:6px;border-bottom:1px dashed #2c251e;${i === 2 ? "color:var(--muted)" : ""}`, text: t }))))))),
    el("h3", { style: "font-family:var(--f-head);color:var(--gold);margin:14px 0 6px", text: `วิทยาการ 15 ด้านเทียบโลกจริง ณ ${fmtYear(S.year)}` }),
    el("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 12px;font-size:12.5px" }, DATA.DOMAINS.map((dm) => { const st = domainStatus(dm.id); return el("div", { class: "row between", style: "border-bottom:1px dashed #2c251e;padding:2px 0" }, el("span", { text: `${dm.short} ${st.own}/${st.total}` }), domTag(st)); })),
    el("p", { class: "small", style: "margin-top:10px", text: `เควสสำเร็จ ${P.quests.length}/${DATA.QUESTS.length} · จุดแยกจากประวัติศาสตร์ ${S.divergences.length} จุด · รัฐประหาร ${P.coups} ครั้ง` }),
    S.divergences.length ? el("div", { class: "list", style: "max-height:160px;overflow-y:auto" }, S.divergences.map((x) => el("div", { class: "li k-diverge" }, el("span", { class: "y", text: fmtYear(x.y) }), el("span", { class: "t", text: x.t })))) : null,
    el("h3", { style: "font-family:var(--f-head);color:var(--gold);margin:14px 0 6px", text: "ถ้าเดินต่อไปถึงปี 2100" }), btn, fc,
    el("div", { class: "row", style: "justify-content:flex-end;margin-top:12px" }, el("button", { class: "btn ghost", onclick: closeModal }, "ปิด")));
  openModal(box, "report");
}

/* ---------- Map ---------- */
const MAP_MODES = [["political", "การเมือง"], ["province", "หัวเมือง"], ["ethnic", "ชาติพันธุ์"], ["religion", "ศาสนา"], ["terrain", "ภูมิประเทศ"], ["loyalty", "ภักดี/ไมตรี"]];
const REL_COLORS = { phi: "#6f9460", brahman: "#c8743e", buddhism: "#dcb84c", jain: "#d0a0a0", dao: "#7fa6b8", zoroaster: "#d07a5a", christian: "#9aa8d8", islam: "#5fae8f" };
function relColor(k) { return REL_COLORS[k] || "#a07ad0"; }
const MAP_VIEWS = { sea: { name: "อุษาคเนย์", lat0: 29, lat1: -9, lon0: 91, lon1: 131 }, asia: { name: "ทั้งเอเชียตะวันออก", lat0: 45, lat1: -9, lon0: 91, lon1: 146 }, world: { name: "ทั้งโลก", lat0: 75, lat1: -58, lon0: -180, lon1: 180 } };
/* v1.28: map toolbar in the new style: a segmented view switch, then one button each for the colour mode and the layers */
const MAP_MODE_INFO = { political: ["🏳️", "ใครครองที่ไหน"], province: ["🏯", "เขตปกครองของเรา"], ethnic: ["👥", "คนกลุ่มไหนอยู่ที่ไหน"],
  religion: ["🙏", "ศาสนาที่คนนับถือมากสุด"], terrain: ["⛰️", "ภูเขา ที่ราบ ป่า ทะเล"], loyalty: ["💛", "เมืองเราภักดีแค่ไหน · เพื่อนบ้านรักเราแค่ไหน"] };
function mapPop(kind) { const cur = document.getElementById("mapPop"); const same = cur && cur.dataset.kind === kind; if (cur) cur.remove(); const lb = document.getElementById("layersBox"); if (lb) lb.remove(); return !same; }
function mapModePanel() {
  if (!mapPop("mode")) return;
  const box = el("div", { id: "mapPop", class: "mappop", role: "dialog", "aria-label": "สีแผนที่" },
    el("div", { class: "row between", style: "margin-bottom:6px" }, el("b", { text: "ระบายสีแผนที่ตาม" }), el("button", { class: "btn ghost sm", onclick: () => box.remove() }, "ปิด")),
    pickChips({ label: "สีแผนที่", value: UI.mapMode, onChange: (k) => { UI.mapMode = k; box.remove(); buildMapModes(); drawMap(); },
      items: MAP_MODES.map(([k, n]) => ({ v: k, icon: (MAP_MODE_INFO[k] || ["🗺️"])[0], t: n, sub: (MAP_MODE_INFO[k] || [])[1] })) }));
  box.dataset.kind = "mode";
  $("#map").parentElement.append(box);
}
function buildMapModes() {
  const setView = (v) => { UI.view = v; if (typeof navReset === "function") { navReset(); navButtons(); } buildMapModes(); drawMap(); };
  const mode = MAP_MODES.find(([k]) => k === UI.mapMode) || MAP_MODES[0];
  $("#mapModes").replaceChildren(
    el("div", { class: "seg", role: "group", "aria-label": "มุมมองแผนที่" },
      ...[["sea", "🌏", "อุษาคเนย์"], ["asia", "🗺️", "เอเชีย"], ["world", "🌍", "โลก"]].map(([v, ic, n]) => el("button", { "aria-pressed": String(UI.view === v), class: "viewbtn", onclick: () => setView(v) },
        el("span", { class: "ic", "aria-hidden": "true" }, ic), el("span", { text: n })))),
    el("button", { class: "mtool", title: "เลือกว่าจะระบายสีแผนที่ตามอะไร", onclick: () => mapModePanel() },
      el("span", { class: "ic", "aria-hidden": "true" }, (MAP_MODE_INFO[mode[0]] || ["🎨"])[0]), el("span", { text: mode[1] }), el("span", { class: "car", "aria-hidden": "true" }, "▾")),
    el("button", { class: "mtool", title: "เลือกชั้นที่จะแสดงบนแผนที่", onclick: () => { if (mapPop("layers")) layersPanel(); } },
      el("span", { class: "ic", "aria-hidden": "true" }, "🧩"), el("span", { text: "ชั้น" }), el("span", { class: "car", "aria-hidden": "true" }, "▾")));
}
function regionFill(id) {
  const r = S.regions[id], st = REG[id], mode = UI.mapMode;
  const terr = DATA.TERRAIN[st.terrain].color;
  if (mode === "terrain") return [terr, null, 0];
  if (mode === "political") {
    if (r.owner === "P") return [terr, "#d6ab52", 0.92];
    const pol = S.polities[r.owner];
    if (pol && pol.tributeTo === "P") return [terr, "#a2864a", 0.75];
    return [terr, pol ? pol.color : "#555", pol && pol.type === "tribe" ? 0.45 : 0.85];
  }
  if (mode === "province") {
    if (r.owner !== "P") return [terr, "#2a231c", 0.55];
    const p = provOf(id); const h = p ? provHue(p.id) : 40;
    return [terr, `hsl(${h} 45% ${p && p.type === "muang" ? 38 : 50}%)`, 0.9];
  }
  if (mode === "ethnic") { const e = domEth(r.eth); return [terr, DATA.ETH[e].color, 0.35 + r.eth[e] * 0.6]; }
  if (mode === "religion") { let b = "phi", v = 0; for (const k in r.rels) if (r.rels[k] > v) { v = r.rels[k]; b = k; } return [terr, relColor(b.startsWith("custom") ? "custom" : b), 0.4 + v * 0.55]; }
  if (mode === "loyalty") {
    if (r.owner === "P") return [terr, `hsl(${Math.round(r.loyalty * 1.2)} 55% 45%)`, 0.9];
    const pol = S.polities[r.owner]; const v = clamp((pol ? pol.rel : 0) + 50, 0, 100);
    return [terr, `hsl(${Math.round(v * 1.2)} 35% 38%)`, 0.6];
  }
  return [terr, null, 0];
}
function drawMap() {
  if (!S) return;
  const cv = $("#map"), wrap = cv.parentElement, dpr = window.devicePixelRatio || 1;
  const W = wrap.clientWidth, H = wrap.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const V = MAP_VIEWS[UI.view] || MAP_VIEWS.sea;
  const r0 = DATA.MAP.latTop - V.lat0, rows = V.lat0 - V.lat1 + 1, c0 = V.lon0 - DATA.MAP.lonLeft, cols = V.lon1 - V.lon0 + 1;
  const cs0 = Math.max(UI.view === "world" ? 0.6 : 3, Math.min((W - 16) / cols, (H - 50) / rows));
  const ox0 = (W - cs0 * cols) / 2 - c0 * cs0, oy0 = Math.max(40, (H - cs0 * rows) / 2) - r0 * cs0;
  // the view only sets the starting frame; panning reaches the whole map grid (and the view, if wider)
  const br0 = Math.min(0, r0), bc0 = Math.min(0, c0), brows = Math.max(r0 + rows, MAP.H) - br0, bcols = Math.max(c0 + cols, MAP.W) - bc0;
  const NV = typeof navApply === "function" ? navApply(cs0, ox0, oy0, W, H, bc0, br0, bcols, brows) : { cs: cs0, ox: ox0, oy: oy0 };
  const cs = NV.cs, ox = NV.ox, oy = NV.oy;
  UI.geom = { cs, ox, oy, r0, c0, rows, cols };
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#132131"); g.addColorStop(1, "#0f1924"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.beginPath(); c.rect(ox + bc0 * cs, oy + br0 * cs, bcols * cs, brows * cs); c.clip();
  if (typeof drawWorldLand === "function" && UI.view !== "sea") drawWorldLand(c, ox, oy, cs);
  // sea texture
  c.strokeStyle = "rgba(120,160,190,.07)"; c.lineWidth = 1;
  for (let r = 0; r < MAP.H; r += 1) for (let col = (r % 2); col < MAP.W; col += 2) if (!MAP.land[r][col]) { const x = ox + col * cs + cs * 0.2, y = oy + r * cs + cs * 0.55; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + cs * 0.15, y - cs * 0.15, x + cs * 0.3, y); c.quadraticCurveTo(x + cs * 0.45, y + cs * 0.15, x + cs * 0.6, y); c.stroke(); }
  // land
  const fills = {}; for (const id in S.regions) fills[id] = regionFill(id);
  const smooth = typeof drawSmoothLand === "function" && drawSmoothLand(c, ox, oy, cs, fills);
  for (let r = 0; r < MAP.H; r++) for (let col = 0; col < MAP.W; col++) {
    const id = MAP.cellRegion[r][col]; if (!id) continue;
    const [base, over, a] = fills[id]; const x = ox + col * cs, y = oy + r * cs;
    if (smooth) { // smooth fill already drawn; the motif only on cells well inside the area
      if (!(MAP.cellRegion[r - 1] && MAP.cellRegion[r - 1][col] === id && MAP.cellRegion[r + 1] && MAP.cellRegion[r + 1][col] === id && MAP.cellRegion[r][col - 1] === id && MAP.cellRegion[r][col + 1] === id)) continue;
    } else {
      c.fillStyle = base; c.fillRect(x, y, cs + 0.5, cs + 0.5);
      if (over) { c.globalAlpha = a; c.fillStyle = over; c.fillRect(x, y, cs + 0.5, cs + 0.5); c.globalAlpha = 1; }
    }
    if (S.regions[id].owner === "P" && UI.mapMode === "political" && cs >= 9 && (typeof layerOn !== "function" || layerOn("motif"))) { // woven motif
      c.fillStyle = "rgba(60,40,10,.35)"; const m = cs / 2; c.beginPath(); c.moveTo(x + m, y + m - cs * 0.2); c.lineTo(x + m + cs * 0.2, y + m); c.lineTo(x + m, y + m + cs * 0.2); c.lineTo(x + m - cs * 0.2, y + m); c.closePath(); c.fill();
    }
  }
  // edges
  const edge = (x1, y1, x2, y2, style, w, dash) => { c.strokeStyle = style; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  const thai = new Set(DATA.THAI_LAND);
  if (smooth) drawSmoothBorders(c, ox, oy, cs);
  else for (let r = 0; r < MAP.H; r++) for (let col = 0; col < MAP.W; col++) {
    const id = MAP.cellRegion[r][col]; if (!id) continue;
    const x = ox + col * cs, y = oy + r * cs;
    [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = col + dc;
      const nid = nr >= 0 && nc >= 0 && nr < MAP.H && nc < MAP.W ? MAP.cellRegion[nr][nc] : null;
      let x1, y1, x2, y2;
      if (dr === 1) { x1 = x; y1 = y + cs; x2 = x + cs; y2 = y + cs; } else if (dr === -1) { x1 = x; y1 = y; x2 = x + cs; y2 = y; } else if (dc === 1) { x1 = x + cs; y1 = y; x2 = x + cs; y2 = y + cs; } else { x1 = x; y1 = y; x2 = x; y2 = y + cs; }
      if (!nid) { edge(x1, y1, x2, y2, "rgba(214,171,82,.6)", Math.max(1, cs * 0.06)); return; }
      if (nid === id || dr === -1 || dc === -1) return; // draw each internal edge once
      const o1 = S.regions[id].owner, o2 = S.regions[nid].owner;
      if (o1 !== o2) {
        const ours = o1 === "P" || o2 === "P";
        edge(x1, y1, x2, y2, "rgba(5,3,2,.9)", Math.max(ours ? 3.4 : 2.6, cs * (ours ? 0.22 : 0.17))); // dark halo so the line reads on any fill
        edge(x1, y1, x2, y2, ours ? "#f3d27e" : "rgba(235,222,196,.55)", Math.max(ours ? 1.8 : 1, cs * (ours ? 0.12 : 0.07)));
      } else if (o1 === "P" && typeof PROV_IDX !== "undefined" && PROV_IDX[id] && PROV_IDX[id] === PROV_IDX[nid]) {
        // same town (merged เมือง): one piece of land; same monthon/province: a faint dotted line
        const pv = S.player.provinces[PROV_IDX[id]];
        if (pv && pv.type !== "muang") edge(x1, y1, x2, y2, "rgba(40,22,4,.45)", 1, [2, 3]);
      } else edge(x1, y1, x2, y2, o1 === "P" ? "rgba(40,22,4,.85)" : "rgba(8,5,3,.7)", Math.max(1.2, cs * 0.08));
    });
  }
  if (UI.showThai && smooth) drawSmoothThai(c, ox, oy, cs, thai);
  else if (UI.showThai) {
    for (let r = 0; r < MAP.H; r++) for (let col = 0; col < MAP.W; col++) {
      const id = MAP.cellRegion[r][col]; if (!id || !thai.has(id)) continue;
      const x = ox + col * cs, y = oy + r * cs;
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = col + dc; const nid = nr >= 0 && nc >= 0 && nr < MAP.H && nc < MAP.W ? MAP.cellRegion[nr][nc] : null;
        if (!nid || thai.has(nid)) return;
        let x1, y1, x2, y2;
        if (dr === 1) { x1 = x; y1 = y + cs; x2 = x + cs; y2 = y + cs; } else if (dr === -1) { x1 = x; y1 = y; x2 = x + cs; y2 = y; } else if (dc === 1) { x1 = x + cs; y1 = y; x2 = x + cs; y2 = y + cs; } else { x1 = x; y1 = y; x2 = x; y2 = y + cs; }
        edge(x1, y1, x2, y2, "rgba(255,255,255,.55)", 1.2, [3, 3]);
      });
    }
    c.setLineDash([]);
  }
  if (typeof drawRivers === "function" && layerOn("rivers")) drawRivers(c, ox, oy, cs);
  if (typeof drawRoads === "function" && layerOn("roads")) drawRoads(c, ox, oy, cs);
  if (typeof drawLinks === "function" && layerOn("roads")) drawLinks(c, ox, oy, cs);
  if (typeof layerOn !== "function" || layerOn("canals")) {
  // canals
  (S.player.canals || []).forEach((cn) => {
    const [r1, c1] = MAP.center[cn.a], [r2, c2] = MAP.center[cn.b];
    c.strokeStyle = cn.shortcut ? "#7fd3f0" : "#5aa9d6"; c.lineWidth = Math.max(2, cs * 0.18); c.setLineDash([]);
    c.beginPath(); c.moveTo(ox + c1 * cs + cs / 2, oy + r1 * cs + cs / 2); c.lineTo(ox + c2 * cs + cs / 2, oy + r2 * cs + cs / 2); c.stroke();
  });
  Object.values(S.regions).flatMap((r) => (r.projs || []).filter((p) => p.canal)).forEach((pj) => {
    const cn = pj.canal, [r1, c1] = MAP.center[cn.a], [r2, c2] = MAP.center[cn.b];
    c.strokeStyle = "rgba(90,169,214,.6)"; c.lineWidth = Math.max(1.5, cs * 0.12); c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(ox + c1 * cs + cs / 2, oy + r1 * cs + cs / 2); c.lineTo(ox + c2 * cs + cs / 2, oy + r2 * cs + cs / 2); c.stroke(); c.setLineDash([]);
  });
  }
  if (typeof drawWarMarkers === "function" && layerOn("war")) drawWarMarkers(c, ox, oy, cs);
  if (typeof drawWorldLabels === "function") drawWorldLabels(c, ox, oy, cs);
  // selection
  const sel = UI.selected || UI.hover;
  if (sel) {
    // a merged town managed as a whole is outlined as one shape
    const tw = S.regions[sel].owner === "P" && typeof townOf === "function" ? townOf(sel) : null;
    const group = new Set(tw && townMode(tw) ? tw.regs : [sel]);
    if (smooth) drawSmoothOutline(c, ox, oy, cs, group, UI.selected === sel ? "#ffffff" : "rgba(255,255,255,.6)", Math.max(2, cs * 0.12));
    else [...group].flatMap((g) => MAP.regionCells[g]).forEach(([r, col]) => {
      const x = ox + col * cs, y = oy + r * cs;
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = col + dc; const nid = nr >= 0 && nc >= 0 && nr < MAP.H && nc < MAP.W ? MAP.cellRegion[nr][nc] : null;
        if (group.has(nid)) return;
        let x1, y1, x2, y2;
        if (dr === 1) { x1 = x; y1 = y + cs; x2 = x + cs; y2 = y + cs; } else if (dr === -1) { x1 = x; y1 = y; x2 = x + cs; y2 = y; } else if (dc === 1) { x1 = x + cs; y1 = y; x2 = x + cs; y2 = y + cs; } else { x1 = x; y1 = y; x2 = x; y2 = y + cs; }
        edge(x1, y1, x2, y2, UI.selected === sel ? "#ffffff" : "rgba(255,255,255,.6)", Math.max(2, cs * 0.12));
      });
    });
  }
  // capital
  const [cr, cc] = MAP.center[S.player.capital];
  const cx = ox + cc * cs + cs / 2, cy = oy + cr * cs + cs / 2;
  c.fillStyle = "#1a120a"; c.beginPath(); c.arc(cx, cy, Math.max(3, cs * 0.28), 0, 7); c.fill();
  c.strokeStyle = "#f0cd7a"; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, Math.max(3, cs * 0.28), 0, 7); c.stroke();
  c.fillStyle = "#f0cd7a"; c.beginPath(); c.arc(cx, cy, Math.max(1.2, cs * 0.1), 0, 7); c.fill();
  // labels
  if (cs >= 12) {
    c.font = `500 ${Math.round(clamp(cs * 0.55, 10, 13))}px IBM Plex Sans Thai, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const drawn = new Set();
    for (const id in S.polities) {
      if (!layerOn("polLabels")) break;
      const p = S.polities[id]; if (!p.alive || p.type === "tribe" || id === "P") continue;
      const regs = polityRegions(id); if (!regs.length) continue;
      let sr = 0, sc = 0, n = 0; regs.forEach((r) => MAP.regionCells[r.id].forEach(([a, b]) => { sr += a; sc += b; n++; }));
      const x = ox + (sc / n) * cs + cs / 2, y = oy + (sr / n) * cs + cs / 2;
      c.lineWidth = 3; c.strokeStyle = "rgba(10,8,6,.85)"; c.strokeText(T(p.name), x, y); c.fillStyle = "#f3e7cf"; c.fillText(T(p.name), x, y); drawn.add(id);
    }
    if (cs >= 28 && layerOn("regLabels")) {
      c.font = `${Math.round(clamp(cs * 0.3, 10, 14))}px IBM Plex Sans Thai, sans-serif`; c.fillStyle = "rgba(243,231,207,.75)";
      for (const rid in S.regions) {
        if (rid === sel) continue;
        const pv = S.regions[rid].owner === "P" && typeof provOf === "function" ? provOf(rid) : null;
        if (pv && pv.type === "muang" && pv.regs.length > 1 && pv.seat !== rid) continue; // a merged town is labelled once
        const [r, col] = MAP.center[rid];
        const label = pv && pv.type === "muang" && pv.regs.length > 1 ? T(provTitle(pv)) : T(REG[rid].name).split(/[ (]/)[0];
        c.fillText(label, ox + col * cs + cs / 2, oy + r * cs + cs * 1.1);
      }
      c.font = `500 ${Math.round(clamp(cs * 0.55, 10, 13))}px IBM Plex Sans Thai, sans-serif`;
    }
    if (sel) { const [r, col] = MAP.center[sel]; const x = ox + col * cs + cs / 2, y = oy + r * cs - 4; c.lineWidth = 3; c.strokeStyle = "rgba(10,8,6,.9)"; c.strokeText(T(REG[sel].name), x, y); c.fillStyle = "#ffffff"; c.fillText(T(REG[sel].name), x, y); }
  }
  if (typeof layerOn !== "function" || layerOn("works")) drawWorkMarks(c, ox, oy, cs);
  c.restore();
  renderLegend();
}
function renderLegend() {
  const L = $("#legend"); const m = UI.mapMode; const items = [];
  const sw = (color, text) => el("span", {}, el("i", { style: `background:${color}` }), text);
  if (m === "political") { items.push(sw("#d6ab52", S.nation), sw("#a2864a", "เมืองบริวาร"), el("span", { class: "muted", text: "สีจาง = ชนเผ่า · สีเข้ม = อาณาจักร" })); }
  if (m === "ethnic") { const seen = new Set(Object.values(S.regions).map((r) => domEth(r.eth))); seen.forEach((e) => items.push(sw(DATA.ETH[e].color, DATA.ETH[e].name))); }
  if (m === "religion") { const seen = new Set(); Object.values(S.regions).forEach((r) => { let b = "phi", v = 0; for (const k in r.rels) if (r.rels[k] > v) { v = r.rels[k]; b = k; } seen.add(b); }); seen.forEach((k) => items.push(sw(relColor(k.startsWith("custom") ? "custom" : k), relName(k)))); }
  if (m === "terrain") Object.values(DATA.TERRAIN).forEach((t) => items.push(sw(t.color, t.name)));
  if (m === "province") { const ps = provList(); ps.slice(0, 10).forEach((p) => items.push(sw(`hsl(${provHue(p.id)} 45% ${p.type === "muang" ? 38 : 50}%)`, provTitle(p)))); if (ps.length > 10) items.push(el("span", { class: "muted", text: `และอีก ${ps.length - 10} เขต` })); }
  if (m === "loyalty") items.push(sw("hsl(120 55% 45%)", "ภักดี/ไมตรีสูง"), sw("hsl(0 55% 45%)", "ต่ำ"));
  L.replaceChildren(...items);
}
function cellAt(ev, tolerant) {
  const rect = $("#map").getBoundingClientRect(); const { cs, ox, oy, r0, c0, rows, cols } = UI.geom;
  const fx = (ev.clientX - rect.left - ox) / cs, fy = (ev.clientY - rect.top - oy) / cs;
  const col = Math.floor(fx), r = Math.floor(fy);
  const inside = (rr, cc) => rr >= 0 && cc >= 0 && rr < MAP.H && cc < MAP.W; // the whole grid is reachable by panning
  if (inside(r, col) && MAP.cellRegion[r][col]) return MAP.cellRegion[r][col];
  if (!tolerant) return null;
  // a tap that lands just off the coast or between cells picks the nearest land within ~12px
  const rad = Math.max(1, Math.ceil(12 / cs)); let best = null, bd = 1e9;
  for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
    const rr = r + dr, cc = col + dc; if (!inside(rr, cc) || !MAP.cellRegion[rr][cc]) continue;
    const d = Math.hypot(rr + 0.5 - fy, cc + 0.5 - fx); if (d < bd) { bd = d; best = MAP.cellRegion[rr][cc]; }
  }
  return bd * cs <= Math.max(14, cs * 0.9) ? best : null;
}
function onMapMove(ev) {
  if (!S) return;
  const id = cellAt(ev); const tip = $("#tip");
  if (id !== UI.hover) { UI.hover = id; drawMap(); }
  if (!id) {
    const ll = mapLonLat(ev), t = ll && typeof modList === "function" ? modList("worldTip", ll.lon, ll.lat, ll.px) : [];
    if (!t.length) { tip.hidden = true; return; }
    tip.replaceChildren(...t.map((x, i) => el(i ? "div" : "b", { text: x }))); tip.hidden = false;
    const wrap = $("#map").parentElement.getBoundingClientRect(); let x = ev.clientX - wrap.left + 14, y = ev.clientY - wrap.top + 14;
    if (x + 250 > wrap.width) x -= 270; if (y + 80 > wrap.height) y -= 90; tip.style.left = x + "px"; tip.style.top = y + "px"; return;
  }
  const r = S.regions[id], pol = S.polities[r.owner];
  tip.replaceChildren(el("b", { text: REG[id].name }), el("div", { text: r.owner === "P" ? S.nation : pol.name }), el("div", { class: "muted num", text: `ประชากร ${fmtPop(r.pop)} · ${DATA.ETH[domEth(r.eth)].name}` }));
  tip.hidden = false;
  const wrap = $("#map").parentElement.getBoundingClientRect();
  let x = ev.clientX - wrap.left + 14, y = ev.clientY - wrap.top + 14;
  if (x + 250 > wrap.width) x -= 270; if (y + 80 > wrap.height) y -= 90;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
/* screen point -> lon/lat (the world beyond the simulated grid uses the same 1-degree frame) */
function mapLonLat(ev) { const rect = $("#map").getBoundingClientRect(), g = UI.geom; if (!g) return null; return { lon: DATA.MAP.lonLeft + (ev.clientX - rect.left - g.ox) / g.cs, lat: DATA.MAP.latTop - (ev.clientY - rect.top - g.oy) / g.cs, px: 1 / g.cs }; }
function onMapClick(ev) {
  if (!S) return; if (typeof navTakeClick === "function" && navTakeClick()) return;
  const id = cellAt(ev, true); if (id) { selectRegion(id); return; }
  const ll = mapLonLat(ev); if (ll && typeof modHook === "function") modHook("worldClick", ll.lon, ll.lat, ll.px);
}

/* ---------- Save slots ---------- */
const SLOT_KEY = (n) => `khwan_slot_${n}`;
function slotInfo(n) { try { const raw = localStorage.getItem(SLOT_KEY(n)); if (!raw) return null; const o = JSON.parse(raw); return { nation: o.S.nation, year: o.S.year, at: o.savedAt || "", raw }; } catch (e) { return null; } }
function saveSlot(n) {
  try { const o = JSON.parse(serialize()); o.savedAt = new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }); localStorage.setItem(SLOT_KEY(n), JSON.stringify(o)); queueToast(`บันทึกช่อง ${n} แล้ว`); }
  catch (e) { queueToast("บันทึกไม่ได้ พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็มหรือถูกปิด ลองบันทึกเป็นไฟล์แทน"); }
  flushToasts();
}
function loadSlot(n) {
  const si = slotInfo(n); if (!si) return;
  try { deserialize(si.raw); resetGameUI(); closeModal(); setSpeed(0); renderAll(); queueToast(`โหลดช่อง ${n}: ${si.nation} ${fmtYear(si.year)}`); }
  catch (e) { queueToast("โหลดช่องนี้ไม่ได้ ไฟล์อาจเสียหาย"); }
  flushToasts();
}

/* ---------- Tutorial ---------- */
const TUTORIAL = [
  { title: "ยินดีต้อนรับสู่ขวัญแผ่นดิน", text: "คุณคือขวัญของแผ่นดิน วิญญาณที่อยู่เหนือผู้ปกครองทุกรุ่น ชี้นำได้แต่สั่งไม่ได้ทั้งหมด เริ่มจากชุมชนเล็กๆ ในเมืองเกิดที่คุณเลือก 2,000 ปีก่อน ค.ศ. แล้วพาบ้านเมืองไปถึง ค.ศ. 2100" },
  { sel: ".clock", title: "เวลา", text: "เกมเดินเองแบบเวลาจริง กดหยุดหรือ Space เพื่อหยุดคิด ปุ่ม 1–3 เปลี่ยนความเร็ว เกมจะหยุดเองทุกครั้งที่มีเหตุการณ์ให้ตัดสินใจ" },
  { sel: "#chips", title: "ทรัพยากรหลัก", text: "อิทธิพลขวัญใช้เข้าฝันผู้ปกครอง สยบรัฐประหาร และปฏิรูป · แต้มกาลเวลาได้จากเควส ใช้ซื้อของจากอนาคต · ทรัพย์ใช้สร้างและทำศึก" },
  { sel: ".mapwrap", title: "แผนที่", text: "แตะพื้นที่เพื่อดูผู้คน ทรัพยากร และสิ่งที่ทำได้ ปุ่มด้านบนเปลี่ยนโหมดสี (การเมือง หัวเมือง ชาติพันธุ์ ศาสนา) และซูมดูทั้งเอเชีย" },
  { sel: "#tab-overview", tab: "overview", title: "ภาพรวม", text: "ดูผู้ปกครองและค่าต่างๆ ของบ้านเมือง จัดสรรผลผลิตระหว่างอาหาร ทหาร การเรียนรู้ พิธีกรรม และการสร้าง ยิ่งลงการเรียนรู้ ผู้คนยิ่งมีปัญญา เหตุร้ายและรัฐประหารยิ่งน้อย" },
  { sel: "#tab-region", tab: "region", title: "พื้นที่", text: "เลือกพื้นที่แล้วผูกไมตรี ชวนรวมเผ่า เรียกบรรณาการ หรือยกทัพ ถ้าเป็นพื้นที่ของเรา สร้างสิ่งก่อสร้างหรือขุดคลองได้" },
  { sel: "#tab-prov", tab: "prov", title: "หัวเมือง", text: "ย้ายเมืองหลวง รวมหรือแยกเขต ตั้งเป็นเมือง มณฑล จังหวัด หรือรัฐ และเลือกนโยบายต่อคนต่างวัฒนธรรม" },
  { sel: "#tab-gov", tab: "gov", title: "การปกครองและศาสนา", text: "เปลี่ยนระบอบได้ทุกแบบในโลก ตั้งแต่สภาผู้อาวุโสถึงประชาธิปไตย และรับหรือสร้างศาสนาใหม่ ทุกครั้งต้องทอยชะตาว่าผู้คนจะยอมรับไหม" },
  { sel: "#tab-tech", tab: "tech", title: "วิทยาการ 15 ด้าน", text: "กด 'เข้าคิว' ที่วิทยาการไกลๆ เช่น จรวด เกมจะใส่ขั้นที่ต้องมีก่อนให้เอง ล้ำหน้าโลกได้แต่แพงขึ้นแบบทวีคูณ" },
  { sel: "#tab-quests", tab: "quests", title: "เควสและร้านอนาคต", text: "ทำเควสเพื่อได้แต้มกาลเวลา แล้วแลกคน ความรู้ และพิมพ์เขียวจากอนาคตในร้านอนาคต" },
  { sel: "#tab-research", tab: "research", title: "วิจัยและบันทึก", text: "ดูกราฟ จุดที่แยกจากประวัติศาสตร์จริง บันทึกเกม 3 ช่อง คลังรายงานตอนจบแต่ละบท และส่งออกข้อมูลไปวิเคราะห์ต่อ" },
  { title: "เริ่มได้เลย", text: "เกมแบ่งเป็นบทตามยุค จบแต่ละบทจะมีรายงานเทียบกับประวัติศาสตร์จริง ทุกตัวเลขเป็นสมมติฐานของเกม ลองตั้งคำถาม 'ถ้า…' แล้วเล่นเพื่อหาคำตอบ" },
];
function startTutorial() { UI.tut = 0; setSpeed(0); showTut(); }
function clearTut() { document.querySelectorAll(".tut-hi").forEach((x) => x.classList.remove("tut-hi")); const c = $("#tutCard"); if (c) c.remove(); }
function endTutorial() { clearTut(); UI.tut = null; try { localStorage.setItem("khwan_tut_done", "1"); } catch (e) { /* storage off */ } }
function showTut() {
  clearTut();
  const st = TUTORIAL[UI.tut]; if (!st) return endTutorial();
  if (st.tab && S) { UI.tab = st.tab; renderTabs(); renderPane(); }
  const target = st.sel ? document.querySelector(st.sel) : null;
  if (target) { target.classList.add("tut-hi"); target.scrollIntoView({ block: window.innerWidth <= 980 ? "center" : "nearest", inline: "nearest" }); } // keep it clear of the card on phones
  const last = UI.tut === TUTORIAL.length - 1;
  document.body.append(el("div", { class: "tut-card", id: "tutCard", role: "dialog", "aria-label": "บทสอนเล่น" },
    el("div", { class: "small muted", text: `บทสอนเล่น ${UI.tut + 1}/${TUTORIAL.length}` }),
    el("b", { style: "display:block;font-family:var(--f-head);font-size:16px;margin:2px 0 4px", text: st.title }),
    el("p", { class: "small", style: "margin:0 0 10px", text: st.text }),
    el("div", { class: "row between" },
      el("button", { class: "btn ghost sm", onclick: endTutorial }, "ข้าม"),
      el("div", { class: "row", style: "gap:6px" },
        UI.tut > 0 ? el("button", { class: "btn ghost sm", onclick: () => { UI.tut--; showTut(); } }, "ก่อนหน้า") : null,
        el("button", { class: "btn sm", onclick: () => { if (last) endTutorial(); else { UI.tut++; showTut(); } } }, last ? "เริ่มเล่น" : "ถัดไป")))));
}
function tutorialDone() { try { return !!localStorage.getItem("khwan_tut_done"); } catch (e) { return true; } }

/* ---------- Rename the realm (v1.25: any time, free; old names go to the chronicle) ---------- */
function renameNation(nm) {
  nm = String(nm || "").trim().slice(0, 30); if (!nm || nm === S.nation) return false;
  const old = S.nation; S.nation = nm; if (S.polities.P) S.polities.P.name = nm;
  if (!Array.isArray(S.nameHist)) S.nameHist = []; S.nameHist.push({ y: S.year, from: old, to: nm });
  log(`${old} เปลี่ยนชื่อเป็น ${nm}`, "gov"); return true;
}
function openRename() {
  if (!S || UI.modal) return;
  const save = () => { if (renameNation(inp.value)) { closeModal(); queueToast(`เปลี่ยนชื่อเป็น ${S.nation}`); flushToasts(); renderAll(); autosave(); } else closeModal(); };
  const inp = el("input", { type: "text", id: "renameIn", value: S.nation, maxlength: 30, onkeydown: (ev) => { if (ev.key === "Enter") save(); if (ev.key === "Escape") closeModal(); } });
  const past = (S.nameHist || []).slice(-4).map((h) => `${fmtYear(h.y)}: ${h.from} → ${h.to}`).join(" · ");
  openModal(el("div", { class: "modal", role: "dialog", "aria-modal": "true", style: "width:min(420px,100%)" },
    el("div", { class: "eyebrow", text: `เปลี่ยนชื่อบ้านเมือง · ${fmtYear(S.year)}` }),
    el("label", { class: "small muted", for: "renameIn", text: "ชื่อใหม่ (เปลี่ยนได้ทุกเมื่อ ไม่มีค่าใช้จ่าย ชื่อเดิมบันทึกในพงศาวดาร)" }), inp,
    past ? el("p", { class: "small muted", style: "margin-top:6px", text: `ชื่อเดิม: ${past}` }) : null,
    el("div", { class: "row", style: "justify-content:flex-end;gap:8px;margin-top:12px" },
      el("button", { class: "btn ghost", onclick: closeModal }, "ยกเลิก"), el("button", { class: "btn", onclick: save }, "บันทึก"))), "rename");
  setTimeout(() => { inp.focus(); inp.select(); }, 0);
}

/* ---------- Start screen ---------- */
function loadSaved() { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } }
function autosave() {
  UI.ticksSinceSave = 0; if (!S) return;
  try { localStorage.setItem(SAVE_KEY, serialize()); UI.saveFail = false; UI.lastSave = Date.now(); }
  catch (e) { if (!UI.saveFail) { UI.saveFail = true; queueToast("บันทึกอัตโนมัติไม่สำเร็จ (เบราว์เซอร์ไม่ให้เก็บข้อมูล หรือพื้นที่เต็ม) ใช้ปุ่มส่งออกเซฟแทน"); flushToasts(); } }
}
function showStart() {
  setSpeed(0);
  const saved = loadSaved(); let savedInfo = null;
  if (saved) { try { const o = JSON.parse(saved); savedInfo = `${o.S.nation} · ${fmtYear(o.S.year)}`; } catch (e) { savedInfo = null; } }
  const nameIn = el("input", { type: "text", id: "nationIn", value: "เมืองหนองหาน", maxlength: 30 });
  const seedIn = el("input", { type: "number", id: "seedIn", value: String(Math.floor(Math.random() * 1e6)) });
  let pickDiff = "normal", pickPath = "";
  const DIFF_ICON = { easy: "🌱", normal: "⚖️", hard: "🔥" };
  const diffBox = el("div", {}), pathBox = el("div", {});
  const drawDiff = () => diffBox.replaceChildren(pickChips({ label: "ระดับความยาก", cls: "wide", value: pickDiff, onChange: (v) => { pickDiff = v; drawDiff(); },
    items: Object.entries(DIFFICULTY).map(([k, v]) => ({ v: k, icon: DIFF_ICON[k] || "⚖️", t: v.name, sub: v.desc, stats: diffStats(k) })) }));
  const drawPath = () => { if (typeof pthPathCards === "function") pathBox.replaceChildren(pthPathCards(pickPath, (id) => { pickPath = id; drawPath(); }, { none: true })); };
  drawDiff(); drawPath();
  const slotBtns = [1, 2, 3].map((n) => { const si = slotInfo(n); return si ? el("button", { class: "btn ghost sm", onclick: () => loadSlot(n) }, `ช่อง ${n}: ${si.nation} · ${fmtYear(si.year)}`) : null; }).filter(Boolean);
  // v1.25: birthplace + route
  const hasOrg = typeof ORG_BIRTH !== "undefined";
  let pickReg = "sakon", pickRoute = hasOrg ? orgRoutesAt("sakon")[0].id : null;
  const eyebrow = el("div", { class: "eyebrow", text: "2,000 ปีก่อน ค.ศ. · แอ่งสกลนคร" });
  const routeBox = el("div", { class: "routes" });
  const regSel = hasOrg ? el("div", { id: "birthIn" }) : null;
  const ORG_ICON = { "ต้นตำรับ": "🏺", "หัวเมืองใหญ่": "🏯", "หัวเมือง": "🏘️", "ชุมชนเล็ก": "🛖" };
  function drawRoutes() {
    if (!hasOrg) return;
    regSel.replaceChildren(pickChips({ label: "เมืองเกิด", cls: "sm", value: pickReg, onChange: (v) => { pickReg = v; pickRoute = orgRoutesAt(v)[0].id; drawRoutes(); },
      items: ORG_BIRTH.map((id) => { const l = orgRoutesAt(id), g = REG[id]; return { v: id, icon: ORG_ICON[l[0].tier] || "🛖", t: g.name, sub: l.map((r) => r.name.replace(/^รูท/, "")).join(" / "),
        stats: [pkStat("คน", g.pop, fmtPop(g.pop * 1000), true), pkStat("", 0, DATA.TERRAIN[g.terrain].name), MAP.coastal[id] ? pkStat("", 0, "⚓ ริมทะเล") : null, pkStat("ทางเลือก", l.length, `${l.length} รูท`, true)] }; }) }));
    eyebrow.textContent = `2,000 ปีก่อน ค.ศ. · ${REG[pickReg].name}`;
    const g = REG[pickReg], who = `${g.tribe} · ${Object.keys(g.eth).map((e) => DATA.ETH[e].name).join(", ")} · ประชากร ${fmtPop(g.pop * 1000)}`;
    routeBox.replaceChildren(...orgRoutesAt(pickReg).map((rt) => el("button", { type: "button", class: "card route" + (rt.id === pickRoute ? " on" : ""), "aria-pressed": String(rt.id === pickRoute), onclick: () => { pickRoute = rt.id; drawRoutes(); } },
      el("div", { class: "row between" }, el("b", { text: rt.name }), tag(rt.tier, rt.id === "frontier" ? "" : "gold")),
      el("div", { class: "small muted", text: who }),
      el("div", { class: "small", style: "margin-top:2px", text: rt.note }),
      el("div", { class: "small", style: "color:var(--jade);margin-top:2px", text: `${rt.bonusText} · หลักไมล์ ${rt.ms.length} ข้อ รวม ${rt.ms.reduce((a, m) => a + orgMsPts(rt, m), 0)} คะแนน` }))));
  }
  drawRoutes();
  const box = el("div", { class: "modal start", role: "dialog", "aria-modal": "true" },
    eyebrow,
    el("h1", { text: "ขวัญแผ่นดิน" }),
    el("p", { class: "lede", text: "คุณคือขวัญของแผ่นดิน วิญญาณที่อยู่เหนือผู้ปกครองทุกรุ่น ชี้นำได้แต่สั่งได้ไม่หมด เริ่มจากชุมชนเล็กๆ ในเมืองเกิดที่คุณเลือก รวมชนเผ่าในแผ่นดิน เลือกระบบปกครองและศาสนาจากทั่วโลก แล้วทอยชะตาว่าผู้คนที่นับถือผีจะรับได้หรือไม่ ยิ่งผู้คนมีปัญญา บ้านเมืองยิ่งพ้นภัย" }),
    el("p", { class: "small muted", text: `ในแผ่นดินไทยตอนนี้มีผู้คน ${DATA.THAI_LAND.length} กลุ่ม (ชื่อเผ่าส่วนใหญ่เป็นชื่อสมมติที่ตั้งตามแหล่งโบราณคดีหรือภูมิภาค ส่วนชนชาติพันธุ์ตรงตามหลักฐานเท่าที่มี) ยังไม่มีคนไท ภาษาตระกูลไท-กะไดยังอยู่แถบกวางสี` }),
    hasOrg ? el("div", { style: "margin-top:12px" },
      el("div", { class: "row between", style: "gap:8px" }, el("span", { class: "small muted", text: "เมืองเกิด (หัวเมืองสำคัญมีรูทตามประวัติศาสตร์ ได้โบนัสและหลักไมล์ทำคะแนน)" }),
        el("button", { class: "btn ghost sm", type: "button", onclick: () => { pickReg = ORG_BIRTH[Math.floor(Math.random() * ORG_BIRTH.length)]; const l = orgRoutesAt(pickReg); pickRoute = l[Math.floor(Math.random() * l.length)].id; drawRoutes(); } }, "🎲 สุ่ม")),
      regSel, routeBox) : null,
    el("div", { class: "grid2", style: "margin-top:14px" },
      el("div", {}, el("label", { class: "small muted", for: "nationIn", text: "ชื่อบ้านเมือง" }), nameIn),
      el("div", {}, el("label", { class: "small muted", for: "seedIn", text: "เลขสุ่มตั้งต้น (ใช้ซ้ำเพื่อทดลองเทียบ)" }), seedIn)),
    typeof pthPathCards === "function" ? el("div", { style: "margin-top:12px" }, el("span", { class: "small muted", text: "เป้าหมายชาติ (เลือกทีหลังหรือเปลี่ยนได้ที่แท็บเป้าหมาย)" }), pathBox) : null,
    el("div", { style: "margin-top:8px" }, el("span", { class: "small muted", text: "ระดับความยาก" }), diffBox),
    slotBtns.length ? el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:8px" }, el("span", { class: "small muted", text: "โหลดจากช่องบันทึก:" }), slotBtns) : null,
    el("p", { class: "small muted", style: "margin-top:10px", text: `v${GAME_VERSION} · แผนที่อุษาคเนย์ถึงจีน เกาหลี ญี่ปุ่น และดินแดนโพ้นทะเล 62 แห่งทั่วโลก · ประวัติศาสตร์ตั้งแต่บ้านเชียงถึง ค.ศ. 2025 แล้วต่อด้วยฉากสมมติถึง ค.ศ. 2100 · ทุกเกมโลกเปลี่ยนไม่ซ้ำกัน · ผู้ปกครองทุกคนเป็นคนสมมติ` }),
    el("div", { class: "row", style: "justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap" },
      savedInfo ? el("button", { class: "btn ghost", onclick: () => { try { deserialize(saved); resetGameUI(); closeModal(); setSpeed(0); renderAll(); } catch (e) { queueToast("โหลดเกมเดิมไม่ได้"); flushToasts(); } } }, `เล่นต่อ: ${savedInfo}`) : null,
      el("button", { class: "btn", onclick: () => {
        newGame({ seed: (+seedIn.value || 1) >>> 0, nation: nameIn.value.trim() || "เมืองหนองหาน", difficulty: pickDiff, capital: pickReg, route: pickRoute, path: pickPath || null });
        resetGameUI(); UI.selected = S.player.capital; UI.tab = "overview";
        closeModal(); autosave(); renderAll();
        if (!tutorialDone()) startTutorial(); else setSpeed(1);
      } }, "เริ่มต้นแผ่นดิน")),
    el("div", { class: "card", style: "margin-top:12px" },
      el("div", { class: "small", style: "color:var(--gold)", text: "ฉากทดสอบ: เริ่มเป็นมหาอำนาจก่อนสงครามโลก" }),
      el("p", { class: "small muted", text: "เกมจำลองประวัติศาสตร์ให้เร็วๆ ตั้งแต่บ้านเชียง แล้วให้บ้านเมืองครองแผ่นดินไทย ลาว กัมพูชา และพม่าบางส่วน มีวิทยาการทันยุค ใช้เวลาจำลองราว 10–30 วินาที" }),
      el("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, [[1912, "ก่อนสงครามโลกครั้งที่ 1"], [1939, "ก่อนสงครามโลกครั้งที่ 2"]].map(([y, t]) => el("button", { class: "btn ghost sm", onclick: async (e) => {
        const btns = [...e.target.closest(".modal").querySelectorAll("button, input")]; btns.forEach((b) => { b.disabled = true; });
        resetGameUI();
        const note = e.target.closest(".card").querySelector("p");
        await startGreatPowerScenario(y, (yr) => { note.textContent = `กำลังจำลองประวัติศาสตร์… ${fmtYear(yr)}`; });
        UI.selected = S.player.capital; UI.tab = "overview";
        closeModal(); autosave(); renderAll(); setSpeed(1);
      } }, `ค.ศ. ${y} · ${t}`)))));
  openModal(box, "start");
}

/* ---------- Go ---------- */
(function start() {
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) { try { hot.ready(boot); return; } catch (e) { /* fall through */ } }
  boot(hot && hot.data ? hot.data : {});
})();

/* v1.19: hammer on towns with work in progress; gear on towns the governor looks after */
function drawWorkMarks(c, ox, oy, cs) {
  if (cs < 7) return;
  const sz = Math.round(clamp(cs * 0.5, 11, 18));
  c.save(); c.font = `${sz}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  for (const r of playerRegions()) {
    const busy = (r.projs || []).length, auto = typeof autoActive === "function" && autoActive(r.id);
    if (!busy && !auto) continue;
    const [row, col] = MAP.center[r.id], x = ox + col * cs + cs * 1.05, y = oy + row * cs - cs * 0.1;
    c.fillStyle = "rgba(10,8,6,.75)"; c.beginPath(); c.arc(x, y, sz * 0.62, 0, Math.PI * 2); c.fill();
    c.strokeStyle = auto ? "#5fbf8f" : "#d8b25a"; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = busy ? "#f3d27e" : "#9fd9b9"; c.fillText(busy ? "⚒" : "⚙", x, y + 1);
  }
  c.restore();
}
