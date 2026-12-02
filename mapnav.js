"use strict";
/* ============================================================
 * แผนที่ (v1.6): ซูม (ล้อเมาส์ นิ้วถ่าง ปุ่ม +/−) ลาก และแม่น้ำสายหลัก
 * View transform: screen = fitted * zoom + (panX, panY). Pure UI state, never saved into S.
 * ============================================================ */
const NAV = { z: 1, tx: 0, ty: 0, ptrs: new Map(), drag: null, moved: false, pinch: null, suppressClick: false, locked: false };
/* zoom lock (v1.9): keeps the current zoom and position; wheel, pinch, drag and the zoom buttons do nothing until unlocked */
try {
  NAV.locked = localStorage.getItem("khwan_zoomlock") === "1";
  const v = JSON.parse(localStorage.getItem("khwan_zoomview") || "null");
  if (NAV.locked && v && Number.isFinite(v.z)) { NAV.z = clamp(v.z, 1, 8); NAV.tx = v.tx || 0; NAV.ty = v.ty || 0; }
} catch (e) { /* storage blocked */ }
function navSaveView() { try { localStorage.setItem("khwan_zoomview", JSON.stringify({ z: NAV.z, tx: NAV.tx, ty: NAV.ty })); } catch (e) { /* ignore */ } }
function setZoomLock(on) {
  NAV.locked = !!on;
  try { localStorage.setItem("khwan_zoomlock", NAV.locked ? "1" : "0"); } catch (e) { /* ignore */ }
  if (NAV.locked) navSaveView();
  navButtons();
}
const ZMAX = 8;

/* called by drawMap with the fitted geometry; returns the zoomed geometry */
function navApply(cs0, ox0, oy0, W, H, c0, r0, cols, rows) {
  // keep at least half the canvas overlapping the map
  const left = (ox0 + c0 * cs0) * NAV.z, right = (ox0 + (c0 + cols) * cs0) * NAV.z;
  const top = (oy0 + r0 * cs0) * NAV.z, bottom = (oy0 + (r0 + rows) * cs0) * NAV.z;
  NAV.tx = clamp(NAV.tx, W * 0.5 - right, W * 0.5 - left);
  NAV.ty = clamp(NAV.ty, H * 0.5 - bottom, H * 0.5 - top);
  return { cs: cs0 * NAV.z, ox: ox0 * NAV.z + NAV.tx, oy: oy0 * NAV.z + NAV.ty };
}
function navReset() { if (NAV.locked) return; NAV.z = 1; NAV.tx = 0; NAV.ty = 0; }
function navZoomAt(px, py, factor) {
  if (NAV.locked) return;
  if (factor < 1 && NAV.z <= 1.0001 && UI.view !== "world") { // zooming out past the frame opens the wider view
    const now = Date.now(); if (now - (NAV.widen || 0) < 450) return; NAV.widen = now;
    UI.view = UI.view === "sea" ? "asia" : "world"; NAV.z = 1; NAV.tx = 0; NAV.ty = 0;
    if (typeof buildMapModes === "function") buildMapModes(); drawMap(); navButtons(); return;
  }
  const z2 = clamp(NAV.z * factor, 1, zmax());
  if (z2 === NAV.z) return;
  NAV.tx = px - (px - NAV.tx) * (z2 / NAV.z);
  NAV.ty = py - (py - NAV.ty) * (z2 / NAV.z);
  NAV.z = z2;
  drawMap(); navButtons();
}
function navCenterZoom(factor) { const cv = $("#map"); navZoomAt(cv.clientWidth / 2, cv.clientHeight / 2, factor); }
/* bring a region into view when it is selected from a list */
function navFocus(id) {
  if (NAV.locked || !UI.geom) return;
  const { cs, ox, oy } = UI.geom, [r, c] = MAP.center[id], cv = $("#map");
  const x = ox + c * cs, y = oy + r * cs;
  if (x < 20 || y < 50 || x > cv.clientWidth - 20 || y > cv.clientHeight - 20) { NAV.tx += cv.clientWidth / 2 - x; NAV.ty += cv.clientHeight / 2 - y; }
}

function bindMapNav(cv) {
  cv.style.touchAction = "none";
  cv.addEventListener("wheel", (e) => {
    if (!S || NAV.locked) return; // locked: let the page scroll normally
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    navZoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.2 : 1 / 1.2);
  }, { passive: false });
  cv.addEventListener("pointerdown", (e) => {
    if (!S) return;
    cv.setPointerCapture(e.pointerId);
    NAV.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    NAV.moved = false;
    if (NAV.ptrs.size === 1) NAV.drag = { x: e.clientX, y: e.clientY };
    if (NAV.ptrs.size === 2) { const [a, b] = [...NAV.ptrs.values()]; NAV.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: NAV.z }; NAV.drag = null; }
  });
  cv.addEventListener("pointermove", (e) => {
    if (!NAV.ptrs.has(e.pointerId)) return;
    NAV.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (NAV.locked) { const p0 = NAV.drag; if (p0 && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) NAV.moved = true; return; }
    if (NAV.ptrs.size === 2 && NAV.pinch) {
      const [a, b] = [...NAV.ptrs.values()], r = cv.getBoundingClientRect();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      NAV.moved = true;
      navZoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, (NAV.pinch.z * d / NAV.pinch.d) / NAV.z);
      return;
    }
    if (NAV.drag) {
      const dx = e.clientX - NAV.drag.x, dy = e.clientY - NAV.drag.y;
      if (!NAV.moved && Math.hypot(dx, dy) < (e.pointerType === "touch" ? 9 : 5)) return;
      NAV.moved = true; NAV.tx += dx; NAV.ty += dy; NAV.drag = { x: e.clientX, y: e.clientY };
      $("#tip").hidden = true; drawMap();
    }
  });
  const end = (e) => {
    NAV.ptrs.delete(e.pointerId);
    if (NAV.ptrs.size < 2) NAV.pinch = null;
    if (!NAV.ptrs.size) { if (NAV.moved) NAV.suppressClick = true; NAV.drag = null; }
  };
  cv.addEventListener("pointerup", (e) => { end(e); if (!NAV.locked && NAV.z > 1) navSaveView(); });
  cv.addEventListener("pointercancel", end);
}
/* a drag must not also select a region */
function navTakeClick() { if (NAV.suppressClick) { NAV.suppressClick = false; return true; } return false; }

function navButtons() {
  let box = document.getElementById("zoomBox");
  const wrap = $("#map").parentElement;
  if (!box) {
    box = el("div", { id: "zoomBox", class: "zoombox", role: "group", "aria-label": "ซูมแผนที่" },
      el("button", { "aria-label": "ซูมเข้า", title: "ซูมเข้า (หรือหมุนล้อเมาส์)", onclick: () => navCenterZoom(1.5) }, "+"),
      el("button", { "aria-label": "ซูมออก", title: "ซูมออก", onclick: () => navCenterZoom(1 / 1.5) }, "−"),
      el("button", { "aria-label": "ดูทั้งแผนที่", title: "ดูทั้งแผนที่", onclick: () => { navReset(); drawMap(); navButtons(); } }, "⟲"),
      el("button", { id: "zoomLock", "aria-label": "ล็อกการซูม", title: "ล็อกการซูมและตำแหน่งแผนที่ (ล้อเมาส์จะเลื่อนหน้าแทน)", onclick: () => setZoomLock(!NAV.locked) }, ""));
    wrap.append(box);
  }
  const bs = box.querySelectorAll("button");
  bs[0].disabled = NAV.locked || NAV.z >= zmax();
  bs[1].disabled = NAV.locked || NAV.z <= 1;
  bs[2].disabled = NAV.locked || NAV.z <= 1;
  bs[3].textContent = NAV.locked ? "🔒" : "🔓";
  bs[3].setAttribute("aria-pressed", String(NAV.locked));
  bs[3].title = typeof T === "function" ? T(NAV.locked ? "ปลดล็อกการซูม" : "ล็อกการซูมและตำแหน่งแผนที่") : "";
}

/* ---------- rivers: [lon, lat] polylines, approximate courses of the main rivers ---------- */
const RIVERS = [
  { name: "โขง", w: 1.4, pts: [[94.5, 33.5], [96.5, 31], [98.8, 28.5], [99.4, 26], [100.3, 22], [100.1, 20.3], [101, 19.9], [102.1, 19.9], [101.7, 18.4], [102.6, 17.97], [104, 17.4], [104.75, 16.5], [105.8, 15.2], [105.95, 13.5], [105.5, 12], [104.9, 11.55], [105.6, 10.5], [106.6, 9.8]] },
  { name: "เจ้าพระยา-ปิง", w: 1.2, pts: [[98.6, 19.6], [98.98, 18.8], [98.9, 17.6], [99.5, 16.5], [100.12, 15.7], [100.3, 15], [100.55, 14.35], [100.5, 13.75], [100.58, 13.4]] },
  { name: "น่าน", w: 0.9, pts: [[100.8, 19.3], [100.75, 18.4], [100.25, 16.8], [100.12, 15.7]] },
  { name: "มูล", w: 0.9, pts: [[101.8, 14.6], [103, 15.1], [104.3, 15.2], [105.4, 15.3], [105.8, 15.3]] },
  { name: "ชี", w: 0.8, pts: [[101.8, 16.6], [103, 16.3], [104, 15.6], [104.4, 15.25]] },
  { name: "สาละวิน", w: 1.2, pts: [[93.5, 32], [96.5, 29.8], [98.2, 27.5], [98.9, 25], [98.6, 22], [97.8, 19.5], [97.7, 17.5], [97.6, 16.5]] },
  { name: "อิระวดี", w: 1.3, pts: [[97.6, 26.5], [97.4, 25.4], [96.2, 23.5], [96.1, 22], [95, 20.5], [95.2, 18.8], [95.3, 17.5], [95.2, 16.2], [95, 15.8]] },
  { name: "แม่น้ำแดง", w: 1.1, pts: [[100.5, 24.6], [102.5, 23.2], [103.97, 22.5], [105.2, 21.3], [105.85, 21], [106.6, 20.3]] },
  { name: "แยงซี", w: 1.5, pts: [[91.5, 33.5], [97.5, 31.5], [99.3, 28.5], [100.2, 26.9], [102, 26.2], [104.6, 28.8], [106.5, 29.5], [110, 31], [111.3, 30.7], [114.3, 30.6], [116, 29.7], [118.8, 32], [121.8, 31.4]] },
  { name: "ฮวงโห", w: 1.4, pts: [[96, 35], [101.5, 35.8], [103.8, 36], [106.2, 38.4], [107, 40.5], [109.8, 40.6], [111.2, 39.5], [110.4, 35.5], [110.3, 34.6], [113.6, 34.9], [116, 36.5], [118.9, 37.7]] },
  { name: "จูเจียง", w: 1.1, pts: [[104, 25], [106.5, 23.9], [109.4, 23.4], [111.3, 23.5], [113.2, 23.1], [113.6, 22.4]] },
  { name: "โตนเลสาบ", w: 1, pts: [[103.4, 13.2], [104, 12.9], [104.9, 11.6]] },
];
function drawRivers(c, ox, oy, cs) {
  if (cs < 4) return;
  const lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft;
  c.save(); c.lineJoin = "round"; c.lineCap = "round";
  RIVERS.forEach((rv) => {
    c.beginPath();
    rv.pts.forEach(([lon, lat], i) => { const x = ox + (lon - ll) * cs, y = oy + (lt - lat) * cs; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.strokeStyle = "rgba(10,20,30,.45)"; c.lineWidth = Math.max(1.5, cs * 0.12 * rv.w) + 1.5; c.stroke();
    c.strokeStyle = "rgba(96,156,204,.9)"; c.lineWidth = Math.max(1, cs * 0.12 * rv.w); c.stroke();
  });
  if (cs >= 14) {
    c.fillStyle = "rgba(150,195,230,.85)"; c.font = `italic ${Math.round(clamp(cs * 0.4, 9, 13))}px IBM Plex Sans Thai, sans-serif`; c.textAlign = "center";
    RIVERS.forEach((rv) => { const [lon, lat] = rv.pts[Math.floor(rv.pts.length / 2)]; c.fillText(T(rv.name), ox + (lon - ll) * cs, oy + (lt - lat) * cs - cs * 0.3); });
  }
  c.restore();
}

/* ---------- v1.11: map layers the player can switch on and off ---------- */
const LAYERS = {
  rivers: { name: "แม่น้ำ", on: true }, roads: { name: "ถนนและทางรถไฟ", on: true }, canals: { name: "คลอง", on: true },
  polLabels: { name: "ชื่อรัฐ", on: true }, regLabels: { name: "ชื่อพื้นที่ (เมื่อซูม)", on: true }, war: { name: "ศึกและการล้อมเมือง", on: true },
  motif: { name: "ลายดินแดนของเรา", on: true }, works: { name: "งานก่อสร้างและระบบอัตโนมัติ", on: true }, thai: { name: "เส้นแดนไทยปัจจุบัน", on: false },
};
try { const saved = JSON.parse(localStorage.getItem("khwan_layers") || "{}"); for (const k in saved) if (LAYERS[k]) LAYERS[k].on = !!saved[k]; } catch (e) { /* storage blocked */ }
function layerOn(k) { return k === "thai" ? !!UI.showThai : !LAYERS[k] || LAYERS[k].on; }
function setLayer(k, on) {
  if (k === "thai") UI.showThai = on; else LAYERS[k].on = on;
  LAYERS.thai.on = !!UI.showThai;
  try { const o = {}; for (const x in LAYERS) o[x] = LAYERS[x].on; localStorage.setItem("khwan_layers", JSON.stringify(o)); } catch (e) { /* ignore */ }
  drawMap();
}
function layersPanel() {
  const wrap = $("#map").parentElement; let box = document.getElementById("layersBox");
  if (box) { box.remove(); return; }
  const IC = { rivers: "🌊", roads: "🛤️", canals: "🛶", polLabels: "🏷️", regLabels: "🔤", war: "⚔️", motif: "🪷", works: "🏗️", thai: "🇹🇭" };
  const keys = Object.keys(LAYERS);
  const draw = () => box.replaceChildren(
    el("div", { class: "row between", style: "margin-bottom:6px" }, el("b", { text: "ชั้นที่แสดงบนแผนที่" }), el("button", { class: "btn ghost sm", onclick: () => box.remove() }, "ปิด")),
    pickChips({ multi: true, all: true, label: "ชั้นแผนที่", cls: "sm", value: keys.filter(layerOn), onChange: (v) => { keys.forEach((k) => setLayer(k, v.includes(k))); draw(); },
      items: keys.map((k) => ({ v: k, icon: IC[k] || "🧩", t: LAYERS[k].name })) }));
  box = el("div", { id: "layersBox", class: "layersbox mappop", role: "dialog", "aria-label": "ชั้นแผนที่" });
  draw();
  wrap.append(box);
}

/* roads: our neighbouring regions that both have a road line are joined; the style follows the lower level */
function drawRoads(c, ox, oy, cs) {
  if (cs < 9) return; // too cluttered when the whole map is shown
  const mine = Object.values(S.regions).filter((r) => r.owner === "P");
  const ids = new Set(mine.map((r) => r.id));
  c.save(); c.lineCap = "round";
  mine.forEach((r) => MAP.adj[r.id].forEach((n) => {
    if (n < r.id || !ids.has(n)) return;
    const lv = Math.min(bldLevel(r, "road"), bldLevel(S.regions[n], "road"));
    if (lv < 1) return;
    const [r1, c1] = MAP.center[r.id], [r2, c2] = MAP.center[n];
    const x1 = ox + c1 * cs + cs / 2, y1 = oy + r1 * cs + cs / 2, x2 = ox + c2 * cs + cs / 2, y2 = oy + r2 * cs + cs / 2;
    const line = (style, w, dash) => { c.strokeStyle = style; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
    if (lv >= 4) { line("rgba(20,14,8,.55)", Math.max(2, cs * 0.09)); line("rgba(216,210,196,.75)", Math.max(1, cs * 0.05)); } // highways and beyond
    else if (lv === 3) { line("rgba(42,32,24,.8)", Math.max(1.8, cs * 0.08)); line("rgba(233,225,207,.8)", Math.max(0.8, cs * 0.035), [cs * 0.14, cs * 0.14]); } // railway with ties
    else if (lv === 2) line("rgba(176,138,85,.85)", Math.max(1.2, cs * 0.06)); // royal road
    else line("rgba(150,115,70,.9)", Math.max(1.2, cs * 0.07), [cs * 0.2, cs * 0.15]); // cart track
  }));
  c.setLineDash([]); c.restore();
}

/* ---------- v1.14: smooth map — region outlines and coasts as curves instead of 1° steps ----------
 * The grid boundary is cut into chains between junctions (points where three or more areas meet);
 * every chain is smoothed once and shared by both sides, so neighbours never leave gaps. */
const GEO = { built: false };
function geoHash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function buildGeometry() {
  const H = MAP.H, W = MAP.W, face = (r, c) => (r < 0 || c < 0 || r >= H || c >= W ? "~" : MAP.cellRegion[r][c] || "~");
  const vk = (r, c) => r * (W + 1) + c;
  const edges = [], inc = new Map();
  const addEdge = (r1, c1, r2, c2, a, b) => {
    const e = { v1: vk(r1, c1), v2: vk(r2, c2), p1: [c1, r1], p2: [c2, r2], key: a < b ? a + "|" + b : b + "|" + a, a, b, used: false };
    const i = edges.push(e) - 1;
    [e.v1, e.v2].forEach((v) => { if (!inc.has(v)) inc.set(v, []); inc.get(v).push(i); });
  };
  for (let r = 0; r <= H; r++) for (let c = 0; c < W; c++) { const a = face(r - 1, c), b = face(r, c); if (a !== b) addEdge(r, c, r, c + 1, a, b); }
  for (let r = 0; r < H; r++) for (let c = 0; c <= W; c++) { const a = face(r, c - 1), b = face(r, c); if (a !== b) addEdge(r, c, r + 1, c, a, b); }
  const isJunction = (v) => { const L = inc.get(v) || []; return L.length !== 2 || edges[L[0]].key !== edges[L[1]].key; };
  const chains = [];
  const walk = (startV, ei) => {
    const key = edges[ei].key, pts = [];
    let v = startV, cur = ei;
    const first = edges[cur]; pts.push(first.v1 === v ? first.p1 : first.p2);
    while (true) {
      const e = edges[cur]; e.used = true;
      const nv = e.v1 === v ? e.v2 : e.v1; const np = e.v1 === v ? e.p2 : e.p1; pts.push(np);
      v = nv;
      if (isJunction(v)) return { pts, key, v0: startV, v1: v, closed: false };
      const nxt = (inc.get(v) || []).find((j) => !edges[j].used && edges[j].key === key);
      if (nxt === undefined) return { pts, key, v0: startV, v1: v, closed: v === startV };
      cur = nxt;
    }
  };
  for (const [v, L] of inc) if (isJunction(v)) L.forEach((ei) => { if (!edges[ei].used) chains.push(walk(v, ei)); });
  edges.forEach((e, ei) => { if (!e.used) { const ch = walk(e.v1, ei); ch.closed = true; chains.push(ch); } });
  // coastline detail (deterministic jitter on sea edges), then Chaikin smoothing
  chains.forEach((ch) => {
    const [a, b] = ch.key.split("|"); ch.a = a; ch.b = b; ch.sea = a === "~" || b === "~";
    let p = ch.pts.map((q) => q.slice());
    if (ch.sea) p = p.map((q, i) => (ch.closed || (i > 0 && i < p.length - 1) ? [q[0] + (geoHash(q[0] * 7 + 1, q[1] * 13 + 3) - 0.5) * 0.35, q[1] + (geoHash(q[0] * 11 + 5, q[1] * 3 + 7) - 0.5) * 0.35] : q));
    for (let it = 0; it < 3; it++) {
      const out = [];
      if (!ch.closed) out.push(p[0]);
      const n = p.length - (ch.closed ? 1 : 0);
      for (let i = 0; i < (ch.closed ? n : p.length - 1); i++) {
        const A = p[i], B = p[(i + 1) % (ch.closed ? n : p.length)];
        out.push([A[0] * 0.75 + B[0] * 0.25, A[1] * 0.75 + B[1] * 0.25], [A[0] * 0.25 + B[0] * 0.75, A[1] * 0.25 + B[1] * 0.75]);
      }
      if (!ch.closed) out.push(p[p.length - 1]); else out.push(out[0]);
      p = out;
    }
    ch.sp = p;
  });
  // region outlines assembled from the shared chains
  const byRegion = {};
  chains.forEach((ch, i) => { [ch.a, ch.b].forEach((f) => { if (f !== "~") (byRegion[f] || (byRegion[f] = [])).push(i); }); });
  const loops = {};
  for (const rid in byRegion) {
    const list = byRegion[rid], used = new Set(), L = [];
    list.forEach((ci) => { if (chains[ci].closed && !used.has(ci)) { used.add(ci); L.push(chains[ci].sp); } });
    const ends = new Map();
    list.forEach((ci) => { const ch = chains[ci]; if (ch.closed) return; [ch.v0, ch.v1].forEach((v) => { if (!ends.has(v)) ends.set(v, []); ends.get(v).push(ci); }); });
    for (const ci of list) {
      if (used.has(ci)) continue;
      used.add(ci);
      let pts = chains[ci].sp.slice(), endV = chains[ci].v1; const startV = chains[ci].v0;
      let guard = 0;
      while (endV !== startV && guard++ < 500) {
        const nxt = (ends.get(endV) || []).find((j) => !used.has(j)); if (nxt === undefined) break;
        used.add(nxt); const ch = chains[nxt];
        const fwd = ch.v0 === endV; const seg = fwd ? ch.sp : ch.sp.slice().reverse();
        pts = pts.concat(seg.slice(1)); endV = fwd ? ch.v1 : ch.v0;
      }
      L.push(pts);
    }
    loops[rid] = L;
  }
  Object.assign(GEO, { built: true, chains, loops });
}
function geoPath(c, loops, ox, oy, cs) {
  c.beginPath();
  loops.forEach((pts) => { pts.forEach(([x, y], i) => { const X = ox + x * cs, Y = oy + y * cs; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath(); });
}
function geoChain(c, ch, ox, oy, cs) { c.beginPath(); ch.sp.forEach(([x, y], i) => { const X = ox + x * cs, Y = oy + y * cs; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); }
/* fills every area; returns false if the geometry is not available (the caller then draws squares) */
function drawSmoothLand(c, ox, oy, cs, fills) {
  if (!GEO.built) { try { buildGeometry(); } catch (e) { console.error(e); GEO.built = false; return false; } }
  for (const rid in GEO.loops) {
    const f = fills[rid]; if (!f) continue; const [base, over, a] = f;
    geoPath(c, GEO.loops[rid], ox, oy, cs);
    c.fillStyle = base; c.fill("evenodd");
    if (over) { c.globalAlpha = a; c.fillStyle = over; c.fill("evenodd"); c.globalAlpha = 1; }
  }
  return true;
}
/* borders with the same meaning as before: realm edges bold, our provinces faint, merged towns none */
function drawSmoothBorders(c, ox, oy, cs) {
  c.save(); c.lineJoin = "round"; c.lineCap = "round";
  const stroke = (ch, style, w, dash) => { c.strokeStyle = style; c.lineWidth = w; c.setLineDash(dash || []); geoChain(c, ch, ox, oy, cs); c.stroke(); };
  for (const ch of GEO.chains) {
    if (ch.sea) { stroke(ch, "rgba(214,171,82,.6)", Math.max(1, cs * 0.06)); continue; }
    const o1 = S.regions[ch.a].owner, o2 = S.regions[ch.b].owner;
    if (o1 !== o2) {
      const ours = o1 === "P" || o2 === "P";
      stroke(ch, "rgba(5,3,2,.9)", Math.max(ours ? 3.4 : 2.6, cs * (ours ? 0.22 : 0.17)));
      stroke(ch, ours ? "#f3d27e" : "rgba(235,222,196,.55)", Math.max(ours ? 1.8 : 1, cs * (ours ? 0.12 : 0.07)));
    } else if (o1 === "P" && typeof PROV_IDX !== "undefined" && PROV_IDX[ch.a] && PROV_IDX[ch.a] === PROV_IDX[ch.b]) {
      const pv = S.player.provinces[PROV_IDX[ch.a]];
      if (pv && pv.type !== "muang") stroke(ch, "rgba(40,22,4,.45)", 1, [2, 3]);
    } else stroke(ch, o1 === "P" ? "rgba(40,22,4,.85)" : "rgba(8,5,3,.7)", Math.max(1.2, cs * 0.08));
  }
  c.setLineDash([]); c.restore();
}
/* outline of a set of areas (selection, a merged town) */
function drawSmoothOutline(c, ox, oy, cs, group, style, w) {
  c.save(); c.lineJoin = "round"; c.strokeStyle = style; c.lineWidth = w;
  for (const ch of GEO.chains) { const ina = group.has(ch.a), inb = group.has(ch.b); if (ina !== inb) { geoChain(c, ch, ox, oy, cs); c.stroke(); } }
  c.restore();
}
function drawSmoothThai(c, ox, oy, cs, thai) {
  c.save(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2; c.setLineDash([3, 3]);
  for (const ch of GEO.chains) { if (ch.sea) continue; const ina = thai.has(ch.a), inb = thai.has(ch.b); if (ina !== inb) { geoChain(c, ch, ox, oy, cs); c.stroke(); } }
  c.setLineDash([]); c.restore();
}

/* ---------- v1.14: the world beyond the playable map ---------- */
const WORLD_SPOTS = { india: [78, 22], arab: [45, 27], west: [22, 61], usa: [-62, -12], africa: [20, 5] };
/* v1.21: the wider world by era (labels only; states the game simulates also show relations/war) */
const WORLD_STATES = [
  // [name, lon, lat, from, to, tier (1 = shown zoomed out), game polity id]
  ["อียิปต์โบราณ", 31, 27, -3000, -30, 1], ["เปอร์เซีย", 53, 32, -550, 651, 1], ["จักรวรรดิโรมัน", 12, 43, -27, 476, 1], ["ไบแซนไทน์", 29, 40, 476, 1453, 1],
  ["อาณาจักรอักซุม", 39, 14, 100, 940, 2], ["รัฐเคาะลีฟะฮ์", 44, 33, 632, 1258, 1], ["จักรวรรดิแฟรงก์", 6, 48, 481, 888, 2], ["มองโกล", 103, 47, 1206, 1368, 1],
  ["มาลี", -4, 16, 1235, 1600, 2], ["อินคา", -72, -13, 1438, 1533, 1], ["แอซเท็ก", -99, 19, 1428, 1521, 1], ["ออตโตมัน", 33, 39, 1299, 1922, 1],
  ["โมกุล", 77, 26, 1526, 1857, 1], ["ซาฟาวิด", 52, 33, 1501, 1736, 2],
  ["โปรตุเกส", -8.2, 39.6, 1139, 9999, 2, "portugal"], ["สเปน", -3.7, 40.2, 1479, 9999, 1, "spain"], ["อังกฤษ", -2, 53.5, 1066, 1707, 1, "britain"], ["สหราชอาณาจักร", -2, 53.5, 1707, 9999, 1, "britain"],
  ["ฝรั่งเศส", 2.3, 46.6, 987, 9999, 1, "france"], ["เนเธอร์แลนด์", 5.3, 52.4, 1581, 9999, 2, "voc"], ["ปรัสเซีย", 13, 52.5, 1701, 1871, 2], ["เยอรมนี", 11, 51, 1871, 9999, 1, "germany"],
  ["อิตาลี", 12.5, 42.5, 1861, 9999, 2], ["ออสเตรีย", 15, 47.5, 1804, 9999, 2], ["รัสเซีย", 48, 57, 1547, 1922, 1, "russia"], ["สหภาพโซเวียต", 48, 57, 1922, 1991, 1, "ussr"], ["รัสเซีย", 48, 57, 1991, 9999, 1, "russia"],
  ["สหรัฐอเมริกา", -98, 39, 1776, 9999, 1, "usa"], ["แคนาดา", -100, 57, 1867, 9999, 2], ["เม็กซิโก", -102, 23.5, 1821, 9999, 2], ["บราซิล", -51, -10, 1822, 9999, 1], ["อาร์เจนตินา", -64, -35, 1816, 9999, 2],
  ["อาณานิคมสเปนในอเมริกา", -70, -5, 1533, 1821, 2], ["ออสเตรเลีย", 134, -25, 1901, 9999, 1], ["อินเดีย", 78, 22, 1947, 9999, 1], ["บริติชราช", 78, 22, 1858, 1947, 1],
  ["ปากีสถาน", 69, 30, 1947, 9999, 2], ["อิหร่าน", 53, 32, 1736, 9999, 2], ["ตุรกี", 33, 39, 1923, 9999, 2], ["อียิปต์", 30, 27, 1922, 9999, 2], ["ซาอุดีอาระเบีย", 45, 24, 1932, 9999, 2],
  ["แอฟริกาใต้", 25, -29, 1910, 9999, 2], ["ไนจีเรีย", 8, 9.5, 1960, 9999, 2], ["เอธิโอเปีย", 39, 9, 1270, 9999, 2], ["สหภาพยุโรป", 8, 49, 1993, 9999, 1],
];
function drawWorldStates(c, ox, oy, cs) {
  const lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft, far = cs < 2.2; // zoomed far out: only the big ones
  c.save(); c.textAlign = "center"; c.textBaseline = "middle";
  const shown = new Set();
  for (const [name, lon, lat, from, to, tier, pid] of WORLD_STATES) {
    if (S.year < from || S.year >= to || (far && tier > 1)) continue;
    if (lon >= ll && lat <= lt && lat > lt - MAP.H && lon < ll + MAP.W) continue; // inside the simulated map
    const key = lon + "," + lat; if (shown.has(key)) continue; shown.add(key);
    const X = ox + (lon - ll) * cs, Y = oy + (lt - lat) * cs;
    const p = pid && S.polities[pid] && S.polities[pid].alive ? S.polities[pid] : null;
    const war = p && typeof atWarWith === "function" && atWarWith(pid), held = p ? polityRegions(pid).length : 0;
    c.fillStyle = p ? p.color || "#c9b27a" : "rgba(220,205,170,.75)"; c.strokeStyle = "rgba(10,8,6,.9)"; c.lineWidth = 1.5;
    c.beginPath(); c.arc(X, Y, tier === 1 ? 4 : 3, 0, Math.PI * 2); c.fill(); c.stroke();
    c.font = `${tier === 1 ? 600 : 500} ${tier === 1 ? 12.5 : 11}px IBM Plex Sans Thai, sans-serif`; c.lineWidth = 3;
    const nm = T(name); c.strokeText(nm, X, Y - 11); c.fillStyle = war ? "#ff8a7a" : tier === 1 ? "#f3e7cf" : "rgba(243,231,207,.8)"; c.fillText(nm, X, Y - 11);
    if (p && !far) { const sub = war ? T("กำลังรบกับเรา") : held ? T(`อาณานิคมในเอเชีย ${held} เมือง`) : T(`ไมตรี ${Math.round(p.rel || 0)}`); c.font = "10.5px IBM Plex Sans Thai, sans-serif"; c.strokeText(sub, X, Y + 12); c.fillStyle = "rgba(235,222,196,.85)"; c.fillText(sub, X, Y + 12); }
  }
  c.restore();
}
/* the distant powers the game knows as states: drawn at home when they exist (v1.21) */
const POWER_HOMES = { britain: [-2, 53.5], france: [2.3, 46.6], germany: [11, 51], voc: [5.3, 52.4], portugal: [-8.2, 39.6], spain: [-3.7, 40.2], russia: [48, 57], ussr: [48, 57], usa: [-98, 39] };
function drawPowerLabels(c, ox, oy, cs) {
  const lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft;
  c.save(); c.textAlign = "center"; c.textBaseline = "middle";
  for (const id in POWER_HOMES) {
    const p = S.polities[id]; if (!p || !p.alive) continue;
    if (id === "russia" && S.polities.ussr && S.polities.ussr.alive) continue;
    const [lon, lat] = POWER_HOMES[id], X = ox + (lon - ll) * cs, Y = oy + (lt - lat) * cs;
    const name = T(p.name.replace(/\s*\(.*\)$/, "")), held = polityRegions(id).length;
    const war = typeof atWarWith === "function" && atWarWith(id);
    const sub = war ? T("กำลังรบกับเรา") : held ? T(`อาณานิคมในเอเชีย ${held} เมือง`) : T(`ไมตรี ${Math.round(p.rel || 0)}`);
    c.fillStyle = p.color || "#c9b27a"; c.strokeStyle = "rgba(10,8,6,.9)"; c.lineWidth = 2;
    c.beginPath(); c.arc(X, Y, 5, 0, Math.PI * 2); c.fill(); c.stroke();
    c.font = "600 12.5px IBM Plex Sans Thai, sans-serif"; c.lineWidth = 3;
    c.strokeText(name, X, Y - 13); c.fillStyle = war ? "#ff8a7a" : "#f3e7cf"; c.fillText(name, X, Y - 13);
    c.font = "11px IBM Plex Sans Thai, sans-serif"; c.strokeText(sub, X, Y + 14); c.fillStyle = "rgba(235,222,196,.85)"; c.fillText(sub, X, Y + 14);
  }
  c.restore();
}
function zmax() { return UI.view === "world" ? 20 : ZMAX; }
/* real coastlines (Natural Earth) everywhere outside the playable grid; inside it the game's own land is drawn */
function drawWorldLand(c, ox, oy, cs) {
  if (typeof WORLD_LAND === "undefined") return;
  const lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft, gx = ox, gy = oy, gw = MAP.W * cs, gh = MAP.H * cs;
  c.save();
  c.beginPath(); c.rect(-1e5, -1e5, 2e5, 2e5); c.rect(gx, gy, gw, gh); c.clip("evenodd"); // everything except the game grid
  c.beginPath();
  WORLD_LAND.forEach((ring) => { for (let i = 0; i < ring.length; i += 2) { const X = ox + (ring[i] - ll) * cs, Y = oy + (lt - ring[i + 1]) * cs; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); });
  c.fillStyle = "#2f3a2c"; c.fill("evenodd");
  // coast line, broken where a ring jumps across the 180° meridian (no lines across the whole map)
  c.beginPath();
  WORLD_LAND.forEach((ring) => { let px = null; for (let i = 0; i < ring.length; i += 2) { const X = ox + (ring[i] - ll) * cs, Y = oy + (lt - ring[i + 1]) * cs; if (px === null || Math.abs(ring[i] - px) > 90) c.moveTo(X, Y); else c.lineTo(X, Y); px = ring[i]; } });
  c.strokeStyle = "rgba(214,171,82,.35)"; c.lineWidth = 1; c.stroke();
  c.restore();
  // frame of the playable area
  c.save(); c.strokeStyle = "rgba(214,171,82,.35)"; c.setLineDash([4, 4]); c.strokeRect(gx, gy, gw, gh); c.setLineDash([]); c.restore();
}
/* labels for the off-map world (economy.js WORLD) in the world view */
function drawWorldLabels(c, ox, oy, cs) {
  if (typeof modHook === "function") modHook("drawWorld", c, ox, oy, cs, UI.view); // overseas territories etc. (drawn under the labels)
  if (typeof WORLD === "undefined" || UI.view !== "world") return;
  const lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft, far = cs < 2.2, L = [];
  // states first (big ones win), then the continent notes; anything that would overlap is skipped
  for (const [name, lon, lat, from, to, tier, pid] of WORLD_STATES) {
    if (S.year < from || S.year >= to || (far && tier > 1)) continue;
    if (lon >= ll && lat <= lt && lat > lt - MAP.H && lon < ll + MAP.W) continue;
    const p = pid && S.polities[pid] && S.polities[pid].alive ? S.polities[pid] : null;
    const war = p && typeof atWarWith === "function" && atWarWith(pid), held = p ? polityRegions(pid).length : 0;
    L.push({ x: ox + (lon - ll) * cs, y: oy + (lt - lat) * cs, prio: tier, dot: p ? p.color || "#c9b27a" : "rgba(220,205,170,.8)", name: T(name),
      sub: p && !far ? (war ? T("กำลังรบกับเรา") : held ? T(`อาณานิคมในเอเชีย ${held} เมือง`) : T(`ไมตรี ${Math.round(p.rel || 0)}`)) : "", col: war ? "#ff8a7a" : tier === 1 ? "#f3e7cf" : "rgba(243,231,207,.82)", big: tier === 1 });
  }
  WORLD.forEach((w) => {
    const sp = WORLD_SPOTS[w.id]; if (!sp) return;
    const known = typeof partnerKnown === "function" && PARTNERS[w.id] ? partnerKnown(w.id) : false;
    L.push({ x: ox + (sp[0] - ll) * cs, y: oy + (lt - sp[1]) * cs, prio: 3, name: T(w.name), sub: far ? "" : T(worldEra(w)), col: known ? "#f3d27e" : "#cfc4ad", big: true, region: true });
  });
  L.sort((a, b) => a.prio - b.prio);
  const boxes = [], hit = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  c.save(); c.textAlign = "center"; c.textBaseline = "middle"; c.strokeStyle = "rgba(10,8,6,.9)";
  for (const l of L) {
    c.font = `${l.big ? 600 : 500} ${l.region ? 13 : l.big ? 12.5 : 11}px IBM Plex Sans Thai, sans-serif`;
    const w = Math.max(c.measureText(l.name).width, l.sub ? c.measureText(l.sub).width * 0.9 : 0) + 6;
    const top = l.y - (l.dot ? 18 : 9), bot = l.y + (l.sub ? 20 : 8);
    const b = { x0: l.x - w / 2, x1: l.x + w / 2, y0: top, y1: bot };
    if (hit(b)) continue; boxes.push(b);
    const ny = l.dot ? l.y - 11 : l.y;
    if (l.dot) { c.fillStyle = l.dot; c.lineWidth = 1.5; c.beginPath(); c.arc(l.x, l.y, l.big ? 4 : 3, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.lineWidth = 3; c.strokeText(l.name, l.x, ny); c.fillStyle = l.col; c.fillText(l.name, l.x, ny);
    if (l.sub) { c.font = "10.5px IBM Plex Sans Thai, sans-serif"; const sy = l.dot ? l.y + 12 : l.y + 15; c.strokeText(l.sub, l.x, sy); c.fillStyle = "rgba(235,222,196,.85)"; c.fillText(l.sub, l.x, sy); }
  }
  c.restore();
}
