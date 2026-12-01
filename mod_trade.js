"use strict";
/* ============================================================
 * mod_trade.js — เส้นทางการค้ากับรัฐบนแผนที่ · ปิดล้อมทางทะเล · คว่ำบาตร
 * State: S.player.trd = { routes: [], sanc: {pid: {since, ln, k}}, by: {pid: {until, why, ln}}, aggr, wsig, last, nextId }
 * War objects (warfare.js) only get trd_ fields: trd_blk {since}, trd_seen, trd_tk.
 * Money: route income and blockade costs go straight into the treasury in tick(). They never pass through
 * ecoBudget, so the economy tab's budget (eco().last) does not contain them; our card shows them on their own.
 * Routes are with states ON the map; expansion.js POSTS are stations beyond the map (india, arab, west…).
 * A post with the same overseas partner as a route's state (partnerOf) makes that route pay ×1.15.
 * ============================================================ */

const TRD_INF = 4, TRD_SANC_INF = 6, TRD_MAX_THIRD = 4, TRD_MAX_HOPS = 14, TRD_MAX_SANC = 3;

function trd_state() {
  const P = S.player;
  if (!P.trd) P.trd = { routes: [], sanc: {}, by: {}, aggr: 0, wsig: "", last: null, nextId: 1 };
  const T = P.trd;
  if (!Array.isArray(T.routes)) T.routes = [];
  if (!T.sanc) T.sanc = {};
  if (!T.by) T.by = {};
  if (!Number.isFinite(T.aggr)) T.aggr = 0;
  if (!Number.isFinite(T.nextId)) T.nextId = 1 + T.routes.reduce((a, r) => Math.max(a, r.id || 0), 0);
  return T;
}
function trd_avg() { return typeof avgIncome === "function" && S.player.eco ? avgIncome() : 3; }
function trd_fmt(v) { return v < 10 ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString(); }
function trd_isState(pol) { return !!(pol && pol.alive && pol.id !== "P" && pol.type !== "tribe"); }
function trd_great(pol) { return trd_isState(pol) && (pol.type === "empire" || pol.tag === "west"); }
function trd_ourPop() { return playerRegions().reduce((a, r) => a + r.pop, 0); }
function trd_typeName(t) { return t === "sea" ? "ทางทะเล" : "ทางบก"; }
function trd_maxRoutes() {
  let lv = 0; playerRegions().forEach((r) => { lv += bldLevel(r, "port") + bldLevel(r, "market"); });
  return Math.min(8, 1 + Math.floor(lv / 3));
}
function trd_routeWith(pid) { return trd_state().routes.find((r) => r.pol === pid) || null; }

/* ---------- geography ---------- */
/* land: 0-1 BFS from all our regions; our and the partner's land are free, a third party's region costs 1,
 * land of anyone at war with us is closed. Returns the fewest third-party regions crossed. */
function trd_landPath(pid) {
  const regs = S.regions, cost = {}, hops = {}, prev = {};
  let cur = [], next = [], found = null;
  for (const id in regs) if (regs[id].owner === "P") { cost[id] = 0; hops[id] = 0; cur.push(id); }
  if (!cur.length) return null;
  for (let c = 0; c <= TRD_MAX_THIRD && cur.length && !found; c++) {
    for (let i = 0; i < cur.length; i++) {
      const a = cur[i]; if (cost[a] !== c) continue;
      if (regs[a].owner === pid) { found = a; break; }
      if (hops[a] >= TRD_MAX_HOPS) continue;
      for (const b of MAP.adj[a]) {
        const o = regs[b].owner;
        if (o !== "P" && o !== pid && atWarWith(o)) continue;
        const w = o === "P" || o === pid ? 0 : 1, nc = c + w;
        if (nc > TRD_MAX_THIRD) continue;
        if (cost[b] !== undefined && (cost[b] < nc || (cost[b] === nc && hops[b] <= hops[a] + 1))) continue;
        cost[b] = nc; hops[b] = hops[a] + 1; prev[b] = a;
        (w ? next : cur).push(b);
      }
    }
    cur = next; next = [];
  }
  if (!found) return null;
  const via = [];
  for (let x = found; x !== undefined && regs[x].owner !== "P"; x = prev[x]) { const o = regs[x].owner; if (o !== pid && !via.includes(o)) via.push(o); }
  return { hops: hops[found], third: cost[found], via };
}
function trd_seaMax() {
  const m = computeMods();
  return Math.min(23, Math.max(6, m.seaRange || 0) + (hasTech("monsoon") ? 6 : 0) + (hasTech("junk") ? 3 : 0) + (hasTech("oceannav") ? 10 : 0));
}
function trd_seaLink(pid) {
  const ours = playerRegions().filter((r) => MAP.coastal[r.id]); if (!ours.length) return null;
  const theirs = polityRegions(pid).filter((r) => MAP.coastal[r.id]); if (!theirs.length) return null;
  let best = 99, to = null;
  ours.forEach((o) => { const sd = MAP.seaDist[o.id] || {}; theirs.forEach((t) => { const v = sd[t.id]; if (v !== undefined && v < best) { best = v; to = t.id; } }); });
  return to ? { dist: best, to } : null;
}
function trd_shipsNeed(dist) { return 2 + Math.floor(dist / 8); }

/* ---------- value of a route ---------- */
function trd_goodsOf(regs) { const s = {}; regs.forEach((r) => (REG[r.id].res || []).forEach((g) => { s[g] = 1; })); return s; }
function trd_price(g) { return typeof GOODS !== "undefined" && GOODS[g] ? GOODS[g].p : 1; }
function trd_goods(pid) {
  const a = trd_goodsOf(playerRegions()), b = trd_goodsOf(polityRegions(pid)); let v = 0; const gd = [];
  for (const g in b) if (!a[g]) { v += trd_price(g); gd.push(g); }
  for (const g in a) if (!b[g]) v += trd_price(g) * 0.5; // what we can sell them
  gd.sort((x, y) => trd_price(y) - trd_price(x));
  return { gf: clamp(0.5 + v * 0.08, 0.5, 1.8), gd: gd.slice(0, 3) };
}
function trd_sizeFactor(pid) { return clamp(Math.sqrt(polityPop(pid) / Math.max(1, trd_ourPop())), 0.25, 1.6); }
function trd_routeYield(rt, base) {
  const P = S.player, pol = S.polities[rt.pol];
  let f = 0.025 * rt.sz * rt.gf * (0.5 + P.trade / 100);
  f *= rt.type === "sea" ? 1.15 : 1 / (1 + 0.12 * (rt.third || 0));
  if (typeof hasTradePact === "function" && P.dip && hasTradePact(rt.pol)) f *= 1.25;
  if (pol && pol.tributeTo === "P") f *= 1.1;
  if (typeof partnerOf === "function" && typeof POSTS !== "undefined" && P.posts) {
    const pa = partnerOf(rt.pol);
    if (pa && Object.keys(P.posts).some((k) => POSTS[k] && POSTS[k].partner === pa)) f *= 1.15;
  }
  return base * f;
}

/* ---------- opening and closing routes ---------- */
function trd_routeInfo(rid, type) {
  const r = S.regions[rid]; if (!r || r.owner === "P") return null;
  const pol = S.polities[r.owner]; if (!trd_isState(pol)) return null;
  const P = S.player, T = trd_state();
  let why = "", dist = 0, ships = 0, third = 0, via = [], to = rid, structural = false;
  if (reachOf(rid) === null) { why = "ยังไม่มีทางติดต่อกับรัฐนี้"; structural = true; }
  else if (type === "land") {
    const p = trd_landPath(pol.id);
    if (!p) { why = `ไม่มีเส้นทางบก (ต้องมีแผ่นดินต่อกัน ผ่านรัฐอื่นได้ไม่เกิน ${TRD_MAX_THIRD} เมือง และไม่ผ่านรัฐที่รบกับเรา)`; structural = true; }
    else { dist = p.hops; third = p.third; via = p.via; }
  } else {
    if (!MAP.coastal[rid] && !polityRegions(pol.id).some((x) => MAP.coastal[x.id])) { why = "รัฐนี้ไม่มีเมืองท่า"; structural = true; }
    else if (!playerRegions().some((x) => MAP.coastal[x.id])) { why = "ต้องมีเมืองติดทะเล"; structural = true; }
    else {
      const s = trd_seaLink(pol.id), mx = trd_seaMax();
      if (!s || s.dist > mx) { why = `ไกลเกินกว่าเรือสินค้าจะไปถึง (ระยะทะเลได้ไม่เกิน ${mx})`; structural = true; }
      else { dist = s.dist; to = s.to; ships = trd_shipsNeed(s.dist); }
    }
  }
  const distU = type === "sea" ? dist / 3 : dist;
  const cost = Math.round(15 + trd_avg() * (0.6 + 0.08 * distU));
  const max = trd_maxRoutes();
  if (!why) why = trd_routeWith(pol.id) ? "มีเส้นทางการค้ากับรัฐนี้แล้ว"
    : atWarWith(pol.id) ? "กำลังรบกันอยู่"
    : T.sanc[pol.id] ? "เรากำลังคว่ำบาตรรัฐนี้"
    : T.by[pol.id] ? "รัฐนี้คว่ำบาตรเราอยู่"
    : T.routes.length >= max ? `เส้นทางเต็ม (${T.routes.length}/${max}) สร้างท่าเรือหรือตลาดเพิ่ม`
    : type === "sea" && fleet().n < ships ? `ต้องมีเรือรบคุ้มกันอย่างน้อย ${ships} ลำ`
    : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})`
    : P.influence < TRD_INF ? "อิทธิพลไม่พอ" : "";
  let est = 0, gf = 1, gd = [], sz = 1;
  if (!structural) {
    const g = trd_goods(pol.id); gf = g.gf; gd = g.gd; sz = trd_sizeFactor(pol.id);
    est = trd_routeYield({ pol: pol.id, type, third, gf, sz }, trd_avg());
  }
  return { pol, type, ok: !why, why, structural, cost, dist, ships, third, via, to, est, gf, gd, sz };
}
function trd_openRoute(rid, type) {
  const k = trd_routeInfo(rid, type); if (!k || !k.ok) return { ok: false, msg: k ? k.why : "ทำไม่ได้" };
  const P = S.player, T = trd_state(), pol = k.pol;
  P.treasury -= k.cost; P.influence -= TRD_INF;
  T.routes.push({ id: T.nextId++, pol: pol.id, name: pol.name, rid: k.to, type, since: S.year, dist: k.dist, ships: k.ships, third: k.third, via: k.via, path: true,
    gf: k.gf, gd: k.gd, sz: k.sz, chk: S.year + 10, dis: null, dwhy: "", st: "ok", why: "", inc: k.est });
  pol.rel = clamp(pol.rel + 6, -100, 100);
  if (type === "sea" && pol.type === "empire") addDivergenceOnce("trd_sea_" + pol.id, `${S.nation} เปิดเส้นทางเรือสินค้าตรงถึง${pol.name}`);
  const msg = `${S.nation} เปิดเส้นทางการค้า${trd_typeName(type)}กับ${pol.name}`;
  log(msg, "good");
  return { ok: true, msg: `${msg} · คาดว่าได้ราว ${trd_fmt(k.est)}/ปี` };
}
function trd_dropRoute(rt, text, kind) {
  const T = trd_state(); T.routes = T.routes.filter((x) => x !== rt);
  if (text) { log(text, kind || "info"); if (kind === "war" || kind === "bad") queueToast(text); }
}
function trd_closeRoute(id) {
  const rt = trd_state().routes.find((x) => x.id === id); if (!rt) return { ok: false, msg: "ไม่มีเส้นทางนี้แล้ว" };
  const pol = S.polities[rt.pol]; if (pol) pol.rel = clamp(pol.rel - 5, -100, 100);
  const msg = `${S.nation} ปิดเส้นทางการค้ากับ${polName(rt.pol)}`;
  trd_dropRoute(rt, msg, "info");
  return { ok: true, msg };
}
function trd_refresh(rt, pathOnly) {
  if (rt.type === "land") {
    const p = trd_landPath(rt.pol); rt.path = !!p;
    if (p) { rt.third = p.third; rt.via = p.via; rt.dist = p.hops; }
  } else if (!pathOnly) {
    const s = trd_seaLink(rt.pol); rt.path = !!(s && s.dist <= trd_seaMax());
    if (s) { rt.dist = s.dist; rt.ships = trd_shipsNeed(s.dist); }
  }
  if (!pathOnly) { const g = trd_goods(rt.pol); rt.gf = g.gf; rt.gd = g.gd; rt.sz = trd_sizeFactor(rt.pol); rt.chk = S.year + 10; }
}

/* ---------- naval blockade ---------- */
function trd_coastalEnemy(w) { return warSide(w).some((id) => polityRegions(id).some((r) => MAP.coastal[r.id])); }
function trd_enemyNavy(w) { return warSide(w).reduce((a, id) => a + enemyNavy(id), 0); }
function trd_blkCost() { return fleetUpkeep() * 0.5 + trd_avg() * 0.03; }
function trd_blockadeInfo(w) {
  if (!w || !cw().includes(w) || !trd_coastalEnemy(w)) return null;
  const P = S.player, ours = fleetStrength(), theirs = trd_enemyNavy(w), need = Math.max(2, theirs * 1.3);
  const active = !!w.trd_blk;
  const why = active ? "" : !playerRegions().some((r) => MAP.coastal[r.id]) ? "ต้องมีเมืองติดทะเล"
    : fleet().n < 3 ? "ต้องมีเรือรบอย่างน้อย 3 ลำ"
    : ours < need ? `กองเรือยังอ่อนกว่า (${Math.round(ours)} ต้องได้ ${Math.round(need)})`
    : P.influence < TRD_INF ? "อิทธิพลไม่พอ" : "";
  return { active, ours, theirs, need, cost: trd_blkCost(), ok: !active && !why, why };
}
function trd_declareBlockade(w) {
  const k = trd_blockadeInfo(w); if (!k || !k.ok) return { ok: false, msg: k ? k.why : "ปิดล้อมไม่ได้" };
  S.player.influence -= TRD_INF; w.trd_blk = { since: S.year };
  const msg = `กองเรือ${S.nation}ปิดล้อมเมืองท่าของ${polName(w.enemy)}`;
  log(msg, "war");
  return { ok: true, msg };
}
function trd_liftBlockade(w) {
  if (!w || !w.trd_blk) return { ok: false, msg: "ไม่ได้ปิดล้อมอยู่" };
  delete w.trd_blk;
  const msg = `${S.nation} ถอนกองเรือที่ปิดล้อม${polName(w.enemy)}`;
  log(msg, "info");
  return { ok: true, msg };
}

/* ---------- sanctions imposed by us ---------- */
function trd_sancWeight(pid) {
  const ours = Math.max(1, trd_ourPop()), theirs = Math.max(1, polityPop(pid));
  return { k: 0.03 + 0.07 * Math.min(1, theirs / ours), sev: 0.001 + 0.003 * Math.min(1, ours / theirs) };
}
function trd_sanctionInfo(pid) {
  const pol = S.polities[pid]; if (!trd_isState(pol)) return null;
  const T = trd_state(), P = S.player;
  if (T.sanc[pid]) return { have: true, ok: true, why: "" };
  const why = pol.tributeTo === "P" ? "เป็นเมืองบริวารของเรา" : P.tributeTo === pid ? "เราเป็นเมืองขึ้นของเขา"
    : Object.keys(T.sanc).length >= TRD_MAX_SANC ? `คว่ำบาตรได้พร้อมกันไม่เกิน ${TRD_MAX_SANC} รัฐ`
    : P.influence < TRD_SANC_INF ? "อิทธิพลไม่พอ" : "";
  return { have: false, ok: !why, why, w: trd_sancWeight(pid) };
}
function trd_sanction(pid, free) {
  const k = trd_sanctionInfo(pid); if (!k || k.have || (!k.ok && !free)) return { ok: false, msg: k ? k.why || "คว่ำบาตรอยู่แล้ว" : "ทำไม่ได้" };
  const P = S.player, T = trd_state(), pol = S.polities[pid];
  if (!free) P.influence -= TRD_SANC_INF;
  pol.rel = clamp(pol.rel - 15, -100, 100);
  if (typeof hasTradePact === "function" && P.dip && hasTradePact(pid)) setTreaty(pid, "trade", false);
  const rt = trd_routeWith(pid); if (rt) trd_dropRoute(rt, "", "");
  const ln = `คว่ำบาตร${pol.name}`;
  T.sanc[pid] = { since: S.year, ln, k: Math.round(k.w.k * 1000) / 1000 };
  addLasting(ln, { trade: -T.sanc[pid].k }, null, `ห้ามพ่อค้าค้าขายกับ${pol.name} การค้าของเราก็เสียไปด้วย`);
  const msg = `${S.nation} คว่ำบาตร${pol.name} ห้ามค้าขายด้วย`;
  log(msg, "gov");
  return { ok: true, msg };
}
function trd_unsanction(pid) {
  const T = trd_state(), s = T.sanc[pid]; if (!s) return { ok: false, msg: "ไม่ได้คว่ำบาตรรัฐนี้" };
  const P = S.player; P.lasting = P.lasting.filter((l) => l.name !== s.ln); delete T.sanc[pid];
  const pol = S.polities[pid]; if (pol) pol.rel = clamp(pol.rel + 5, -100, 100);
  const msg = `${S.nation} ยกเลิกการคว่ำบาตร${polName(pid)}`;
  log(msg, "info");
  return { ok: true, msg };
}

/* ---------- sanctions imposed on us by great powers ---------- */
function trd_concedeCost() { return Math.round(trd_avg() * 2); }
function trd_payConcession(pid, why) {
  const P = S.player, T = trd_state(), pol = S.polities[pid];
  let text;
  if (why === "persec") {
    if (P.minority && P.minority.id === "repress") { P.minority.id = "none"; P.minority.cd = S.year + 10; log(`${S.nation} ยกเลิกนโยบายกดขี่ชนกลุ่มน้อยตามข้อเรียกร้องของ${polName(pid)}`, "gov"); }
    P.legit = clamp(P.legit - 2, 0, 100); text = "เลิกนโยบายกดขี่ · ชอบธรรม −2";
  } else {
    const c = trd_concedeCost(); P.treasury = Math.max(0, P.treasury - c); T.aggr = 0;
    P.legit = clamp(P.legit - 3, 0, 100); text = `จ่ายค่าชดใช้ ${c} · ชอบธรรม −3`;
  }
  if (pol) pol.rel = clamp(pol.rel + 8, -100, 100);
  return text;
}
function trd_sanctionUs(pid, why, yrs) {
  const P = S.player, T = trd_state(), pol = S.polities[pid]; if (!trd_isState(pol)) return "";
  const k = pol.tag === "west" && S.year >= 1850 ? 0.3 : 0.2;
  const ln = `ถูก${pol.name}คว่ำบาตร`;
  T.by[pid] = { until: S.year + yrs, why, ln };
  addLasting(ln, { trade: -k }, yrs, why === "persec" ? "ประณามการกดขี่ชนกลุ่มน้อย ห้ามค้าขายกับเรา" : "ประณามการรุกรานเพื่อนบ้าน ห้ามค้าขายกับเรา");
  const rt = trd_routeWith(pid); if (rt) trd_dropRoute(rt, "", "");
  pol.rel = clamp(pol.rel - 10, -100, 100); P.cohesion = clamp(P.cohesion + 2, 0, 100);
  log(`${pol.name} คว่ำบาตร${S.nation} ${yrs} ปี`, "bad");
  return `การค้าลดลง ${yrs} ปี · กลมเกลียว +2`;
}
function trd_endSanctionOnUs(pid) {
  const T = trd_state(), B = T.by[pid]; if (!B) return { ok: false, msg: "ไม่มีการคว่ำบาตรนี้แล้ว" };
  if (B.why !== "persec" && S.player.treasury < trd_concedeCost()) return { ok: false, msg: `ทรัพย์ไม่พอ (${trd_concedeCost()})` };
  const text = trd_payConcession(pid, B.why);
  S.player.lasting = S.player.lasting.filter((l) => l.name !== B.ln); delete T.by[pid];
  log(`${polName(pid)} ยกเลิกการคว่ำบาตร${S.nation} หลังเรายอมตามเงื่อนไข`, "info");
  return { ok: true, msg: text };
}
function trd_inContact(pid) {
  const p = S.polities[pid], C = S.player.contacts || {};
  if ((p.tag === "west" && C.west) || (p.tag === "china" && C.china)) return true;
  const regs = polityRegions(pid);
  for (let i = 0; i < regs.length && i < 6; i++) if (reachOf(regs[i].id) !== null) return true;
  return false;
}
function trd_pickSanctioner() {
  const P = S.player, T = trd_state();
  const c = Object.values(S.polities).filter((p) => trd_great(p) && !T.by[p.id] && p.rel < 25 && !atWarWith(p.id) && p.tributeTo !== "P" && P.tributeTo !== p.id
    && !(typeof isAlly === "function" && P.dip && isAlly(p.id)) && polityRegions(p.id).length).sort((a, b) => a.rel - b.rel || (a.id < b.id ? -1 : 1));
  for (const p of c.slice(0, 5)) if (trd_inContact(p.id)) return p.id;
  return null;
}
EV.trd_sanctioned = {
  title: (p) => `${polName(p.pol)} คว่ำบาตร${S.nation}`,
  body: (p) => `${polName(p.pol)} ประกาศห้ามพ่อค้าและเรือสินค้าของตนค้าขายกับ${S.nation} ${p.why === "persec" ? "อ้างว่าเรากดขี่ชนกลุ่มน้อย ห้ามใช้ภาษาถิ่นและจับกุมผู้นำท้องถิ่น" : "อ้างว่าเรารุกรานเพื่อนบ้านไม่หยุด ประกาศสงครามและยึดเมืองหลายครั้งในระยะหลัง"} ถ้าไม่ยอมตามเงื่อนไข การค้าของเราจะซบเซาราว ${p.yrs} ปี`,
  choices: (p) => {
    const pol = S.polities[p.pol];
    if (!trd_isState(pol) || !polityRegions(p.pol).length) return [{ label: "รัฐนั้นล่มสลายไปแล้ว", hint: "", act: () => "ไม่มีผลอะไร" }];
    if (pol.tributeTo === "P" || S.player.tributeTo === p.pol) return [{ label: "เรื่องนี้จบไปแล้ว", hint: pol.tributeTo === "P" ? `${pol.name}เป็นเมืองบริวารของเราแล้ว` : `เราเป็นเมืองขึ้นของ${pol.name}แล้ว`, act: () => "การคว่ำบาตรไม่เกิดขึ้น" }];
    const P = S.player, T = trd_state(), c = trd_concedeCost(), out = [];
    if (p.why === "persec") out.push({ label: "เลิกนโยบายกดขี่", hint: `นโยบายความหลากหลายกลับเป็น ไม่กำหนดนโยบาย · ชอบธรรม −2 · ไมตรีกับ${pol.name} +8`, act: () => trd_payConcession(p.pol, "persec") });
    else out.push({ label: "ชดใช้และให้คำมั่นว่าจะไม่รุกราน", hint: `ทรัพย์ −${c} · ชอบธรรม −3 · ไมตรีกับ${pol.name} +8`, disabled: P.treasury < c || null, act: () => (S.player.treasury >= trd_concedeCost() ? trd_payConcession(p.pol, "aggr") : trd_sanctionUs(p.pol, p.why, p.yrs)) });
    out.push({ label: "ไม่ยอม อดทนรับการคว่ำบาตร", hint: `การค้าลดลง ${p.yrs} ปี · ปิดเส้นทางการค้ากับ${pol.name} · กลมเกลียว +2`, act: () => trd_sanctionUs(p.pol, p.why, p.yrs) });
    if (!T.sanc[p.pol] && Object.keys(T.sanc).length < TRD_MAX_SANC) out.push({ label: "คว่ำบาตรตอบโต้", hint: `เหมือนอดทนรับ และเราคว่ำบาตร${pol.name}กลับ · ไมตรี −15`, act: () => { const a = trd_sanctionUs(p.pol, p.why, p.yrs); const b = trd_sanction(p.pol, true); return [a, b.msg].filter(Boolean).join(" · "); } });
    return out;
  },
};

/* ---------- tick ---------- */
function trd_tick(dt, d) {
  const P = S.player, T = trd_state(), wars = cw();
  if (!playerRegions().length) { T.last = { inc: 0, cost: 0 }; return; }
  // aggression (for great powers' sanctions)
  for (const w of wars) {
    if (w.by === "P" && !w.trd_seen) { w.trd_seen = true; T.aggr += 12; }
    const tk = w.taken.length; if (tk > (w.trd_tk || 0)) { T.aggr += 4 * (tk - (w.trd_tk || 0)); w.trd_tk = tk; }
  }
  T.aggr = Math.max(0, T.aggr * Math.exp(-0.05 * dt));
  const wsig = wars.map((w) => warSide(w).join("+")).sort().join("|"), wsChanged = wsig !== T.wsig; T.wsig = wsig;

  // routes
  const base = trd_avg();
  let seaMult = 1, anyBlk = false, cost = 0;
  for (const w of wars) { if (w.trd_blk) anyBlk = true; if (navalBalance(w).state === "theirs") seaMult = 0.5; }
  if (anyBlk) seaMult *= 0.85;
  const hasSea = T.routes.some((r) => r.type === "sea");
  const cover = hasSea ? navyPower() / (SHIP_TIERS[bestShipTier()].pow * 3) : 0;
  let total = 0;
  for (const rt of T.routes.slice()) {
    let pol = S.polities[rt.pol];
    if (!S.regions[rt.rid] || S.regions[rt.rid].owner !== rt.pol) {
      const regs = pol && pol.alive ? polityRegions(rt.pol) : [];
      if (regs.length) { const c = (rt.type === "sea" ? regs.filter((r) => MAP.coastal[r.id]) : []).concat(regs)[0]; rt.rid = c.id; rt.chk = S.year; }
      else {
        const o = S.regions[rt.rid] && S.regions[rt.rid].owner, np = o ? S.polities[o] : null;
        if (o && o !== "P" && trd_isState(np) && !atWarWith(o) && !T.sanc[o] && !T.by[o] && !trd_routeWith(o)) {
          log(`${rt.name}ล่มสลาย พ่อค้าค้าขายต่อกับ${np.name}ที่ครองเมืองนั้นแทน`, "info");
          rt.pol = o; rt.name = np.name; rt.chk = S.year; pol = np;
        } else { trd_dropRoute(rt, `เส้นทางการค้ากับ${rt.name}สิ้นสุดลง เพราะรัฐนั้นล่มสลาย`, "info"); continue; }
      }
    }
    if (atWarWith(rt.pol)) { trd_dropRoute(rt, `สงครามกับ${polName(rt.pol)}ตัดเส้นทางการค้า${trd_typeName(rt.type)}`, "war"); continue; }
    if (S.year >= rt.chk) trd_refresh(rt, false); else if (wsChanged && rt.type === "land") trd_refresh(rt, true);
    let st = "ok", why = "";
    if (!rt.path) { st = "blk"; why = rt.type === "land" ? "ทางบกถูกตัด: ต้องผ่านดินแดนของรัฐที่รบกับเรา หรือแผ่นดินไม่ต่อกันแล้ว" : "เรือไปไม่ถึง: ไม่มีเมืองท่าที่ใกล้พอ"; }
    else if (rt.type === "sea" && fleet().n < rt.ships) { st = "idle"; why = `เรือคุ้มกันไม่พอ (ต้องมี ${rt.ships} ลำ)`; }
    else if (rt.dis != null && rt.dis > S.year) { st = "dis"; why = rt.dwhy; }
    else {
      const pDis = rt.type === "sea" ? 0.05 / (1 + cover) : 0.02 * (1 + 0.5 * (rt.third || 0)) / (1 + P.alloc.army / 25);
      if (chance(pDis, dt)) {
        rt.dis = S.year + 2 + Math.floor(rng() * 4);
        rt.dwhy = rt.type === "sea" ? `โจรสลัดปล้นขบวนเรือสินค้า หยุดถึง ${fmtYear(rt.dis)}` : `กองโจรดักปล้นกองคาราวาน หยุดถึง ${fmtYear(rt.dis)}`;
        const lost = Math.min(P.treasury, trd_routeYield(rt, base) * 0.5);
        P.treasury -= lost;
        log(`${rt.type === "sea" ? "โจรสลัดปล้นขบวนเรือสินค้า" : "กองโจรดักปล้นกองคาราวาน"}ที่ไป${polName(rt.pol)} เสียสินค้า ${trd_fmt(lost)}`, "bad");
        st = "dis"; why = rt.dwhy;
      }
    }
    let y = st === "ok" ? trd_routeYield(rt, base) : 0;
    if (rt.type === "sea") y *= seaMult;
    rt.st = st; rt.why = why; rt.inc = y; total += y;
    if (st === "ok" && pol && pol.rel < 50) pol.rel = Math.min(50, pol.rel + 0.6 * dt);
  }
  if (total > base * 0.35) { const s = (base * 0.35) / total; T.routes.forEach((r) => { r.inc *= s; }); total = base * 0.35; }
  if (P.tributeTo) total *= 0.8;

  // blockades
  for (const w of wars) {
    if (!w.trd_blk) continue;
    const side = warSide(w);
    if (!trd_coastalEnemy(w)) { delete w.trd_blk; log(`ข้าศึกไม่เหลือเมืองท่า การปิดล้อม${polName(w.enemy)}จบลง`, "info"); continue; }
    const ours = fleetStrength(), theirs = trd_enemyNavy(w);
    if (ours < theirs) {
      delete w.trd_blk; const F = fleet(), lost = Math.min(F.n, Math.max(1, Math.round(F.n * 0.1))); F.n -= lost;
      const t = `กองเรือ${polName(w.enemy)}ฝ่าแนวปิดล้อม เสียเรือ ${lost} ลำ`; log(t, "war"); queueToast(t); continue;
    }
    const f = clamp(0.4 + (ours / Math.max(0.1, theirs) - 1.3) / 3, 0.4, 1);
    w.ewear = clamp(w.ewear + 2.5 * f * dt, 0, 100);
    w.battle = clamp(w.battle + 0.4 * f * dt, -60, 60);
    w.sieges.forEach((s) => { if (MAP.coastal[s.r] && side.includes(S.regions[s.r].owner) && s.prog < 99) s.prog = Math.min(99, s.prog + siegeRate(w, s.r, true) * 0.2 * dt); });
    cost += trd_blkCost();
    P.trade = clamp(P.trade - 0.6 * dt, 0, 100);
    for (const id in S.polities) {
      const p = S.polities[id];
      if (id === "P" || !p.alive || p.type === "tribe" || side.includes(id) || p.rel <= -30) continue;
      if (trd_great(p) || trd_routeWith(id)) p.rel = Math.max(-30, p.rel - 0.4 * dt);
    }
  }

  // sanctions we impose
  const ourPop = Math.max(1, d && d.pop ? d.pop : trd_ourPop());
  for (const pid of Object.keys(T.sanc)) {
    const pol = S.polities[pid], s = T.sanc[pid];
    if (!pol || !pol.alive || !polityRegions(pid).length) { P.lasting = P.lasting.filter((l) => l.name !== s.ln); delete T.sanc[pid]; log(`การคว่ำบาตร${s.ln.replace("คว่ำบาตร", "")}สิ้นสุด เพราะรัฐนั้นไม่อยู่แล้ว`, "info"); continue; }
    if (!P.lasting.some((l) => l.name === s.ln)) P.lasting.push({ name: s.ln, mods: { trade: -s.k }, desc: `ห้ามพ่อค้าค้าขายกับ${pol.name} การค้าของเราก็เสียไปด้วย`, until: null });
    const sev = 0.001 + 0.003 * Math.min(1, ourPop / Math.max(1, polityPop(pid)));
    pol.tadv = clamp((pol.tadv || 0) - sev * dt, -0.3, 0.5);
    if (pol.rel > -60) pol.rel = Math.max(-60, pol.rel - 0.5 * dt);
  }
  // sanctions on us
  for (const pid of Object.keys(T.by)) {
    const B = T.by[pid], pol = S.polities[pid];
    if (B.until <= S.year || !pol || !pol.alive) {
      P.lasting = P.lasting.filter((l) => l.name !== B.ln); delete T.by[pid];
      log(`การคว่ำบาตรที่${pol ? pol.name : "รัฐนั้น"}ใช้กับ${S.nation}สิ้นสุดลง`, "info");
    }
  }
  if (S.year >= -300 && !(S.cooldown.trd_sanc > S.year) && !S.queue.some((e) => e.def === "trd_sanctioned")) {
    const rep = !!(P.minority && P.minority.id === "repress");
    const p = Math.min(0.06, T.aggr / 600 + (rep ? 0.012 : 0));
    if (p > 0.002 && chance(p, dt)) {
      const pid = trd_pickSanctioner();
      if (pid) {
        const why = rep && (T.aggr < 15 || rng() < 0.5) ? "persec" : "aggr";
        S.cooldown.trd_sanc = S.year + 25;
        queueEvent("trd_sanctioned", { pol: pid, why, yrs: 10 + Math.floor(rng() * 11) });
      } else S.cooldown.trd_sanc = S.year + 5;
    }
  }

  P.treasury = Math.max(0, P.treasury + (total - cost) * dt);
  T.last = { inc: total, cost, y: S.year };
}

/* ---------- actions on a foreign region ---------- */
function trd_regionActions(rid) {
  const r = S.regions[rid]; if (!r || r.owner === "P") return [];
  const pol = S.polities[r.owner]; if (!trd_isState(pol)) return [];
  if (reachOf(rid) === null) return [];
  const out = [], T = trd_state(), rt = trd_routeWith(pol.id);
  if (rt) out.push({ id: "trd_close", label: `ปิดเส้นทางการค้ากับ${pol.name}`, cost: "—", ok: true, hint: `ตอนนี้ได้ ${trd_fmt(rt.inc || 0)}/ปี · ไมตรี −5` });
  else if (!atWarWith(pol.id)) {
    const ks = ["land", "sea"].map((t) => trd_routeInfo(rid, t)).filter(Boolean);
    const shown = ks.filter((k) => !k.structural);
    (shown.length ? shown : ks.slice(0, 1)).forEach((k) => out.push({ id: k.type === "sea" ? "trd_sea" : "trd_land", label: `เปิดเส้นทางการค้า${trd_typeName(k.type)}`,
      cost: k.structural ? "—" : `ทรัพย์ ${k.cost} อิทธิพล ${TRD_INF}`, ok: k.ok,
      hint: k.why || [`คาดว่าได้ ${trd_fmt(k.est)}/ปี`, k.gd.length ? `สินค้า ${k.gd.map((g) => (GOODS[g] ? GOODS[g].name : g)).join(", ")}` : "", k.type === "sea" ? `เรือคุ้มกัน ${k.ships} ลำ` : k.via.length ? `ผ่าน${k.via.map(polName).join(", ")}` : ""].filter(Boolean).join(" · ") }));
  }
  const si = trd_sanctionInfo(pol.id);
  if (si && si.have) out.push({ id: "trd_unsanc", label: `ยกเลิกการคว่ำบาตร${pol.name}`, cost: "—", ok: true, hint: "ไมตรี +5" });
  else if (si) out.push({ id: "trd_sanc", label: `คว่ำบาตร${pol.name}`, cost: `อิทธิพล ${TRD_SANC_INF}`, ok: si.ok, hint: si.why || `ไมตรี −15 · กำลังของเขาลดลงทีละน้อย · การค้าเรา −${trd_fmt(si.w.k * 35)}` });
  if (atWarWith(pol.id)) {
    const k = trd_blockadeInfo(warWith(pol.id));
    if (k && k.active) out.push({ id: "trd_unblk", label: "ถอนกองเรือที่ปิดล้อม", cost: "—", ok: true, hint: `ค่าใช้จ่าย ${trd_fmt(k.cost)}/ปี` });
    else if (k) out.push({ id: "trd_blk", label: "ปิดล้อมทางทะเล", cost: `อิทธิพล ${TRD_INF} · ทรัพย์ ${trd_fmt(k.cost)}/ปี`, ok: k.ok, hint: k.why || `กองเรือ ${Math.round(k.ours)} ต่อ ${Math.round(k.theirs)} · ข้าศึกล้าเร็วขึ้น ล้อมเมืองท่าเร็วขึ้น การค้าเราลดลง` });
  }
  return out;
}
function trd_doAction(rid, act) {
  if (!/^trd_/.test(act)) return null;
  const r = S.regions[rid], pid = r && r.owner;
  if (act === "trd_land") return trd_openRoute(rid, "land");
  if (act === "trd_sea") return trd_openRoute(rid, "sea");
  if (act === "trd_close") { const rt = trd_routeWith(pid); return rt ? trd_closeRoute(rt.id) : { ok: false, msg: "ไม่มีเส้นทางนี้แล้ว" }; }
  if (act === "trd_sanc") return trd_sanction(pid, false);
  if (act === "trd_unsanc") return trd_unsanction(pid);
  if (act === "trd_blk") return trd_declareBlockade(warWith(pid));
  if (act === "trd_unblk") return trd_liftBlockade(warWith(pid));
  return null;
}

/* ---------- panes (run only from the UI) ---------- */
function trd_btn(label, fn, opts) {
  return el("button", Object.assign({ class: "btn ghost sm", onclick: () => { const r = fn(); queueToast(r.msg || r.why || ""); flushToasts(); renderAll(); } }, opts || {}), label);
}
function trd_ecoCard() {
  const T = trd_state(), L = T.last || { inc: 0, cost: 0 };
  const sancs = Object.keys(T.sanc), bys = Object.keys(T.by);
  if (!T.routes.length && !sancs.length && !bys.length && S.year < -500) return null;
  const stTag = (rt) => rt.st === "ok" ? tag(`+${trd_fmt(rt.inc || 0)}/ปี`, "good") : rt.st === "dis" ? tag("ถูกปล้น", "warn") : rt.st === "blk" ? tag("ถูกตัด", "warn") : tag("หยุด", "warn");
  const note = (rt) => rt.st !== "ok" && rt.why ? rt.why : [rt.gd && rt.gd.length ? `สินค้า ${rt.gd.map((g) => (GOODS[g] ? GOODS[g].name : g)).join(", ")}` : "", rt.type === "sea" ? `ระยะทะเล ${rt.dist}` : rt.via && rt.via.length ? `ผ่าน${rt.via.map(polName).join(", ")}` : `ระยะ ${rt.dist} เมือง`, `ตั้งแต่ ${fmtYear(rt.since)}`].filter(Boolean).join(" · ");
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "เส้นทางการค้ากับรัฐต่างๆ" }), tag(`${T.routes.length}/${trd_maxRoutes()} เส้นทาง`, T.routes.length ? "gold" : "")),
    el("div", { class: "small muted", text: [`รายได้จากเส้นทาง +${trd_fmt(L.inc)}/ปี`, L.cost ? `ค่าปิดล้อมทางทะเล −${trd_fmt(L.cost)}/ปี` : "", "เข้าคลังโดยตรง ไม่รวมในงบประมาณข้างบน"].filter(Boolean).join(" · ") }),
    T.routes.map((rt) => el("div", { class: "row between small", style: "gap:8px;padding:4px 0;border-bottom:1px dashed #2c251e" },
      el("div", { style: "min-width:0;flex:1" }, el("div", { text: `${polName(rt.pol)} · ${trd_typeName(rt.type)}` }), el("div", { class: "muted", text: note(rt) })),
      stTag(rt), trd_btn("ปิด", () => trd_closeRoute(rt.id), { title: "ไมตรี −5" }))),
    T.routes.length ? null : el("div", { class: "small muted", text: "เปิดเส้นทางได้จากแผงเมืองของรัฐที่ติดต่อถึง · จำนวนเส้นทางเพิ่มตามระดับท่าเรือและตลาด" }),
    sancs.length ? el("div", { class: "small", style: "margin-top:8px", text: "เรากำลังคว่ำบาตร" }) : null,
    sancs.map((pid) => el("div", { class: "row between small", style: "gap:8px" }, el("span", { text: `${polName(pid)} · ตั้งแต่ ${fmtYear(T.sanc[pid].since)}` }), trd_btn("ยกเลิก", () => trd_unsanction(pid)))),
    bys.length ? el("div", { class: "small", style: "margin-top:8px;color:var(--vermilion)", text: "ถูกคว่ำบาตร" }) : null,
    bys.map((pid) => { const B = T.by[pid], c = trd_concedeCost(); return el("div", { class: "row between small", style: "gap:8px" },
      el("span", { text: `${polName(pid)} · ${B.why === "persec" ? "เรื่องกดขี่ชนกลุ่มน้อย" : "เรื่องรุกรานเพื่อนบ้าน"} · ถึง ${fmtYear(B.until)}` }),
      trd_btn("ยอมตามเงื่อนไข", () => trd_endSanctionOnUs(pid), { title: B.why === "persec" ? "เลิกนโยบายกดขี่ · ชอบธรรม −2" : `ทรัพย์ −${c} · ชอบธรรม −3`, disabled: (B.why !== "persec" && S.player.treasury < c) || null })); }));
}
function trd_dipCard() {
  const wars = cw().filter((w) => trd_coastalEnemy(w)); if (!wars.length) return null;
  return el("div", { class: "card" },
    el("b", { text: "ปิดล้อมทางทะเล" }),
    el("div", { class: "small muted", text: "ใช้กองเรือที่เหนือกว่าปิดเมืองท่าของข้าศึก ข้าศึกล้าเร็วขึ้นและเมืองท่าแตกง่ายขึ้น แต่การค้าของเราลดลงและรัฐที่เป็นกลางไม่พอใจ" }),
    wars.map((w) => { const k = trd_blockadeInfo(w); if (!k) return null; return el("div", { class: "row between small", style: "gap:8px;padding:4px 0" },
      el("div", { style: "min-width:0;flex:1" }, el("div", { text: `${polName(w.enemy)} · กองเรือเรา ${Math.round(k.ours)} ต่อ ${Math.round(k.theirs)}` }), el("div", { class: "muted", text: k.active ? `ตั้งแต่ ${fmtYear(w.trd_blk.since)} · ค่าใช้จ่าย ${trd_fmt(k.cost)}/ปี` : k.why || `ต้องได้ ${Math.round(k.need)} · ค่าใช้จ่าย ${trd_fmt(k.cost)}/ปี` })),
      k.active ? tag("กำลังปิดล้อม", "good") : null,
      k.active ? trd_btn("ถอนกองเรือ", () => trd_liftBlockade(w)) : trd_btn("ปิดล้อม", () => trd_declareBlockade(w), { disabled: !k.ok || null, title: k.why || "" })); }));
}

/* ---------- registration ---------- */
MODS.push({
  id: "trade",
  tick(dt, d) { trd_tick(dt, d); },
  regionActions(rid) { return trd_regionActions(rid); },
  doAction(rid, act) { return trd_doAction(rid, act); },
  pane(tab) {
    if (!S || !S.player) return [];
    if (tab === "eco") return [trd_ecoCard()].filter(Boolean);
    if (tab === "dip") return [trd_dipCard()].filter(Boolean);
    return [];
  },
  load() { if (S.player.trd) trd_state(); },
  fuzz(r) {
    const P = S.player, T = trd_state(), k = r();
    if (!playerRegions().length) return;
    if (k < 0.4) {
      P.treasury += 100 + trd_avg() * 4; P.influence = Math.min(100, P.influence + 10);
      if (r() < 0.4) { P.treasury += 400; buildShips(3); }
      const ids = Object.keys(S.regions).filter((id) => S.regions[id].owner !== "P" && trd_isState(S.polities[S.regions[id].owner]));
      for (let i = 0; i < 8 && ids.length; i++) {
        const id = ids[Math.floor(r() * ids.length)];
        const a = actionInfo(id).filter((x) => x.ok && (x.id === "trd_land" || x.id === "trd_sea"));
        if (a.length) { doAction(id, a[Math.floor(r() * a.length)].id, {}); break; }
      }
    } else if (k < 0.5) { if (T.routes.length) trd_closeRoute(T.routes[Math.floor(r() * T.routes.length)].id); }
    else if (k < 0.65) {
      const s = Object.keys(T.sanc);
      if (s.length && r() < 0.4) trd_unsanction(s[Math.floor(r() * s.length)]);
      else { P.influence = Math.min(100, P.influence + TRD_SANC_INF); const c = Object.values(S.polities).filter((p) => trd_isState(p) && polityRegions(p.id).length); if (c.length) trd_sanction(c[Math.floor(r() * c.length)].id, false); }
    } else if (k < 0.82) {
      const ws = cw(); if (!ws.length) return;
      const w = ws[Math.floor(r() * ws.length)];
      if (w.trd_blk && r() < 0.3) trd_liftBlockade(w);
      else { P.treasury += 500 + trd_avg() * 5; P.influence = Math.min(100, P.influence + TRD_INF); buildShips(4); trd_declareBlockade(w); }
    } else if (k < 0.9) { T.aggr += 30; }
    else { const b = Object.keys(T.by); if (b.length) { P.treasury += trd_concedeCost(); trd_endSanctionOnUs(b[0]); } }
  },
});

GUIDE_MOD.push({
  id: "trade_routes",
  title: "เส้นทางการค้า การปิดล้อมทางทะเล และการคว่ำบาตร",
  body: [
    "เส้นทางการค้าคือการค้ากับรัฐบนแผนที่ (ไม่ใช่ชนเผ่า) ส่วนสถานีการค้าโพ้นทะเลคือดินแดนนอกแผนที่ ทั้งสองเสริมกัน: ถ้ารัฐนั้นเป็นฝ่ายเดียวกับสถานีที่เราตั้งไว้ (เช่นชาติตะวันตกกับสถานีในยุโรป) เส้นทางได้ ×1.15",
    "เปิดเส้นทางจากแผงเมืองของรัฐที่ติดต่อถึง · ทางบก: แผ่นดินต้องต่อจากเมืองเรา ผ่านดินแดนรัฐอื่นได้ไม่เกิน 4 เมือง ไม่ผ่านรัฐที่รบกับเรา · ทางทะเล: มีเมืองท่าทั้งสองฝั่ง ระยะทะเลไม่เกิน 6 (+6 มรสุม +3 สำเภา +10 เดินเรือข้ามสมุทร) และมีเรือรบคุ้มกัน 2 + ระยะ/8 ลำ",
    "ค่าเปิด = 15 + รายได้เฉลี่ย × (0.6 + 0.08 × ระยะ) และอิทธิพล 4 (ระยะทางบก = จำนวนเมืองที่ผ่าน · ทางทะเล = ช่องทะเล ÷ 3) · จำนวนเส้นทางสูงสุด = 1 + (ระดับท่าเรือ + ระดับตลาดทั้งแผ่นดิน) ÷ 3 ไม่เกิน 8",
    "รายได้ต่อปี = รายได้เฉลี่ย × 2.5% × ขนาด × สินค้า × (0.5 + การค้า/100) × ชนิดเส้นทาง · ขนาด = √(ประชากรเขา ÷ ประชากรเรา) ช่วง 0.25–1.6 · สินค้า = 0.5 + 0.08 × (ราคาสินค้าที่เขามีแต่เราไม่มี + ครึ่งหนึ่งของที่เรามีแต่เขาไม่มี) ช่วง 0.5–1.8 · ทางทะเล ×1.15 · ทางบก ÷ (1 + 0.12 × เมืองรัฐอื่นที่ผ่าน) · มีสัญญาการค้า ×1.25 · เมืองบริวาร ×1.1",
    "รวมทุกเส้นไม่เกิน 35% ของรายได้เฉลี่ย · เป็นเมืองขึ้นเขาอยู่ ×0.8 · เงินเข้าคลังโดยตรงทุกปี ไม่อยู่ในงบประมาณภาษี (จึงไม่นับซ้ำ) · ไมตรีของคู่ค้า +0.6/ปี (ไม่เกิน 50)",
    "ถูกปล้น: ทางทะเล 5%/ปี ÷ (1 + กำลังทัพเรือ ÷ (พลังเรือรุ่นล่าสุด × 3)) · ทางบก 2%/ปี × (1 + 0.5 × เมืองรัฐอื่นที่ผ่าน) ÷ (1 + งบทหาร/25) · ถูกปล้นแล้วหยุด 2–5 ปีและเสียสินค้าครึ่งปี",
    "สงครามกับคู่ค้า: ปิดเส้นทางทันที · รบกับรัฐที่เส้นทางบกผ่าน: หาทางอ้อม ถ้าไม่มีก็หยุดจนสงครามจบ · ข้าศึกคุมทะเลได้: เส้นทางทะเล ×0.5 · เรามีแนวปิดล้อมอยู่: เส้นทางทะเล ×0.85",
    "ปิดล้อมทางทะเล: รบกับรัฐที่มีเมืองติดทะเล มีเรือรบอย่างน้อย 3 ลำ และพลังกองเรือ ≥ 1.3 × กองเรือข้าศึก (กองเรือข้าศึก = เมืองติดทะเล × 0.4 × กำลังทหารตามยุค × (1 + ความก้าวหน้า) ×3 ถ้าเป็นชาติตะวันตก) อิทธิพล 4",
    "ทุกปีที่ปิดล้อม: ความล้าข้าศึก +2.5 × f คะแนนสงคราม +0.4 × f (f = 0.4–1 ตามความเหนือกว่า) ล้อมเมืองท่าข้าศึกเร็วขึ้น 20% · เราจ่าย (ค่าบำรุงกองเรือ × 0.5 + รายได้เฉลี่ย × 3%)/ปี การค้า −0.6/ปี มหาอำนาจและคู่ค้าที่เป็นกลางไมตรี −0.4/ปี · กองเรือข้าศึกแรงกว่าเรา: แนวปิดล้อมแตก เสียเรือ 10%",
    "คว่ำบาตร: อิทธิพล 6 ได้พร้อมกัน 3 รัฐ · ไมตรี −15 ทันทีแล้ว −0.5/ปี (ไม่ต่ำกว่า −60) ยกเลิกสัญญาการค้าและเส้นทางกับรัฐนั้น · ความก้าวหน้าของเขา −(0.1% + 0.3% × min(1, ประชากรเรา ÷ ประชากรเขา))/ปี ทำให้กำลังลดลง · เป้าการค้าของเรา −35 × (0.03 + 0.07 × min(1, ประชากรเขา ÷ ประชากรเรา)) · ยกเลิกได้ ไมตรี +5",
    "มหาอำนาจคว่ำบาตรเรา: ความก้าวร้าว +12 เมื่อเราประกาศสงคราม +4 ต่อเมืองที่ยึดได้ ลดลง 5%/ปี · โอกาสต่อปี = ความก้าวร้าว ÷ 600 + 1.2% ถ้ากดขี่ชนกลุ่มน้อย (สูงสุด 6%) เว้นอย่างน้อย 25 ปี · ผู้คว่ำบาตรคือจักรวรรดิหรือชาติตะวันตกที่ติดต่อกับเรา ไมตรีต่ำกว่า 25 และไม่ได้เป็นพันธมิตร",
    "ยอมตามเงื่อนไข: จ่ายรายได้เฉลี่ย × 2 (เรื่องรุกราน) หรือเลิกนโยบายกดขี่ ไมตรี +8 · อดทน: เป้าการค้า −7 (−10.5 ถ้าเป็นชาติตะวันตกหลัง ค.ศ. 1850) นาน 10–20 ปี ปิดเส้นทางกับเขา กลมเกลียว +2 · ตอบโต้ได้ด้วยการคว่ำบาตรกลับ · ยอมภายหลังได้จากการ์ดในแท็บเศรษฐกิจ",
  ],
});

Object.assign(I18N_MOD, {
  "ทางทะเล": "by sea", "ทางบก": "overland",
  "ยังไม่มีทางติดต่อกับรัฐนี้": "No contact with this state yet",
  "ไม่มีเส้นทางบก (ต้องมีแผ่นดินต่อกัน ผ่านรัฐอื่นได้ไม่เกิน ${…} เมือง และไม่ผ่านรัฐที่รบกับเรา)": "No land route (needs connected land, crossing at most {1} towns of other states and none at war with us)",
  "รัฐนี้ไม่มีเมืองท่า": "This state has no port", "ต้องมีเมืองติดทะเล": "Needs a coastal town",
  "ไกลเกินกว่าเรือสินค้าจะไปถึง (ระยะทะเลได้ไม่เกิน ${…})": "Too far for merchant ships (sea range at most {1})",
  "มีเส้นทางการค้ากับรัฐนี้แล้ว": "Already trading with this state", "กำลังรบกันอยู่": "At war with them",
  "เรากำลังคว่ำบาตรรัฐนี้": "We are sanctioning this state", "รัฐนี้คว่ำบาตรเราอยู่": "This state is sanctioning us",
  "เส้นทางเต็ม (${…}/${…}) สร้างท่าเรือหรือตลาดเพิ่ม": "Routes full ({1}/{2}): build more ports or markets",
  "ต้องมีเรือรบคุ้มกันอย่างน้อย ${…} ลำ": "Needs at least {1} warships as escort",
  "ทรัพย์ไม่พอ (${…})": "Not enough treasury ({1})", "อิทธิพลไม่พอ": "Not enough influence", "ทำไม่ได้": "Not possible",
  "${…} เปิดเส้นทางเรือสินค้าตรงถึง${…}": "{1} opens a direct merchant sea lane to {2}",
  "${…} เปิดเส้นทางการค้า${…}กับ${…}": "{1} opens a trade route {2} with {3}",
  "${…} · คาดว่าได้ราว ${…}/ปี": "{1} · expected about {2}/yr",
  "ไม่มีเส้นทางนี้แล้ว": "That route no longer exists",
  "${…} ปิดเส้นทางการค้ากับ${…}": "{1} closes its trade route with {2}",
  "ต้องมีเรือรบอย่างน้อย 3 ลำ": "Needs at least 3 warships",
  "กองเรือยังอ่อนกว่า (${…} ต้องได้ ${…})": "Our fleet is too weak ({1}, need {2})",
  "ปิดล้อมไม่ได้": "Cannot blockade",
  "กองเรือ${…}ปิดล้อมเมืองท่าของ${…}": "The fleet of {1} blockades the ports of {2}",
  "ไม่ได้ปิดล้อมอยู่": "No blockade in place",
  "${…} ถอนกองเรือที่ปิดล้อม${…}": "{1} withdraws the fleet blockading {2}",
  "เป็นเมืองบริวารของเรา": "They are our vassal", "เราเป็นเมืองขึ้นของเขา": "We are their tributary",
  "คว่ำบาตรได้พร้อมกันไม่เกิน ${…} รัฐ": "At most {1} sanctions at a time", "คว่ำบาตรอยู่แล้ว": "Already sanctioned",
  "คว่ำบาตร${…}": "Sanctions on {1}", "คว่ำบาตร": "Sanctions",
  "ห้ามพ่อค้าค้าขายกับ${…} การค้าของเราก็เสียไปด้วย": "Our merchants may not trade with {1}; our own trade suffers too",
  "${…} คว่ำบาตร${…} ห้ามค้าขายด้วย": "{1} sanctions {2} and bans all trade with them",
  "ไม่ได้คว่ำบาตรรัฐนี้": "Not sanctioning this state",
  "${…} ยกเลิกการคว่ำบาตร${…}": "{1} lifts its sanctions on {2}",
  "${…} ยกเลิกนโยบายกดขี่ชนกลุ่มน้อยตามข้อเรียกร้องของ${…}": "{1} ends its repression of minorities as {2} demanded",
  "เลิกนโยบายกดขี่ · ชอบธรรม −2": "Repression ended · Legitimacy −2",
  "จ่ายค่าชดใช้ ${…} · ชอบธรรม −3": "Paid {1} in compensation · Legitimacy −3",
  "ถูก${…}คว่ำบาตร": "Sanctioned by {1}",
  "ประณามการกดขี่ชนกลุ่มน้อย ห้ามค้าขายกับเรา": "They condemn our repression of minorities and ban trade with us",
  "ประณามการรุกรานเพื่อนบ้าน ห้ามค้าขายกับเรา": "They condemn our aggression against neighbours and ban trade with us",
  "${…} คว่ำบาตร${…} ${…} ปี": "{1} sanctions {2} for {3} years",
  "การค้าลดลง ${…} ปี · กลมเกลียว +2": "Trade down for {1} years · Cohesion +2",
  "ไม่มีการคว่ำบาตรนี้แล้ว": "That sanction has already ended",
  "${…} ยกเลิกการคว่ำบาตร${…} หลังเรายอมตามเงื่อนไข": "{1} lifts its sanctions on {2} after we met its terms",
  "${…} คว่ำบาตร${…}": "{1} sanctions {2}",
  "อ้างว่าเรากดขี่ชนกลุ่มน้อย ห้ามใช้ภาษาถิ่นและจับกุมผู้นำท้องถิ่น": "They say we repress minorities, ban local languages and arrest local leaders.",
  "อ้างว่าเรารุกรานเพื่อนบ้านไม่หยุด ประกาศสงครามและยึดเมืองหลายครั้งในระยะหลัง": "They say we never stop attacking our neighbours, declaring wars and seizing towns again and again.",
  "${…} ประกาศห้ามพ่อค้าและเรือสินค้าของตนค้าขายกับ${…} ${…} ถ้าไม่ยอมตามเงื่อนไข การค้าของเราจะซบเซาราว ${…} ปี": "{1} forbids its merchants and ships to trade with {2}. {3} If we do not meet their terms, our trade will languish for about {4} years.",
  "รัฐนั้นล่มสลายไปแล้ว": "That state has already fallen", "ไม่มีผลอะไร": "No effect",
  "เรื่องนี้จบไปแล้ว": "This matter is over", "${…}เป็นเมืองบริวารของเราแล้ว": "{1} is now our vassal", "เราเป็นเมืองขึ้นของ${…}แล้ว": "We are now a tributary of {1}",
  "การคว่ำบาตรไม่เกิดขึ้น": "The sanctions never take effect",
  "เลิกนโยบายกดขี่": "End the repression",
  "นโยบายความหลากหลายกลับเป็น ไม่กำหนดนโยบาย · ชอบธรรม −2 · ไมตรีกับ${…} +8": "Diversity policy returns to No policy · Legitimacy −2 · Relations with {1} +8",
  "ชดใช้และให้คำมั่นว่าจะไม่รุกราน": "Pay compensation and promise restraint",
  "ทรัพย์ −${…} · ชอบธรรม −3 · ไมตรีกับ${…} +8": "Treasury −{1} · Legitimacy −3 · Relations with {2} +8",
  "ไม่ยอม อดทนรับการคว่ำบาตร": "Refuse and endure the sanctions",
  "การค้าลดลง ${…} ปี · ปิดเส้นทางการค้ากับ${…} · กลมเกลียว +2": "Trade down for {1} years · trade route with {2} closed · Cohesion +2",
  "คว่ำบาตรตอบโต้": "Sanction them back",
  "เหมือนอดทนรับ และเราคว่ำบาตร${…}กลับ · ไมตรี −15": "As enduring, and we sanction {1} in return · Relations −15",
  "${…}ล่มสลาย พ่อค้าค้าขายต่อกับ${…}ที่ครองเมืองนั้นแทน": "{1} has fallen; our merchants now trade with {2}, who holds the town",
  "เส้นทางการค้ากับ${…}สิ้นสุดลง เพราะรัฐนั้นล่มสลาย": "The trade route with {1} ends because that state has fallen",
  "สงครามกับ${…}ตัดเส้นทางการค้า${…}": "War with {1} cuts the trade route {2}",
  "ทางบกถูกตัด: ต้องผ่านดินแดนของรัฐที่รบกับเรา หรือแผ่นดินไม่ต่อกันแล้ว": "Land route cut: it would cross a state at war with us, or the land no longer connects",
  "เรือไปไม่ถึง: ไม่มีเมืองท่าที่ใกล้พอ": "Ships cannot get there: no port close enough",
  "เรือคุ้มกันไม่พอ (ต้องมี ${…} ลำ)": "Too few escorts (need {1} ships)",
  "โจรสลัดปล้นขบวนเรือสินค้า หยุดถึง ${…}": "Pirates plundered the convoy; stopped until {1}",
  "กองโจรดักปล้นกองคาราวาน หยุดถึง ${…}": "Bandits ambushed the caravan; stopped until {1}",
  "โจรสลัดปล้นขบวนเรือสินค้า": "Pirates plunder the merchant convoy", "กองโจรดักปล้นกองคาราวาน": "Bandits ambush the caravan",
  "${…}ที่ไป${…} เสียสินค้า ${…}": "{1} bound for {2}; goods worth {3} lost",
  "ข้าศึกไม่เหลือเมืองท่า การปิดล้อม${…}จบลง": "The enemy has no ports left; the blockade of {1} ends",
  "กองเรือ${…}ฝ่าแนวปิดล้อม เสียเรือ ${…} ลำ": "The fleet of {1} breaks the blockade; {2} of our ships lost",
  "การคว่ำบาตร${…}สิ้นสุด เพราะรัฐนั้นไม่อยู่แล้ว": "Sanctions on {1} end because that state is gone",
  "รัฐนั้น": "that state",
  "การคว่ำบาตรที่${…}ใช้กับ${…}สิ้นสุดลง": "The sanctions {1} imposed on {2} have ended",
  "ปิดเส้นทางการค้ากับ${…}": "Close the trade route with {1}",
  "ตอนนี้ได้ ${…}/ปี · ไมตรี −5": "Earning {1}/yr now · Relations −5",
  "เปิดเส้นทางการค้า${…}": "Open a trade route {1}",
  "ทรัพย์ ${…} อิทธิพล ${…}": "Treasury {1} Influence {2}",
  "คาดว่าได้ ${…}/ปี": "Expected {1}/yr", "สินค้า ${…}": "Goods: {1}", "เรือคุ้มกัน ${…} ลำ": "{1} escort ships", "ผ่าน${…}": "via {1}",
  "ยกเลิกการคว่ำบาตร${…}": "Lift the sanctions on {1}", "ไมตรี +5": "Relations +5", "อิทธิพล ${…}": "Influence {1}",
  "ไมตรี −15 · กำลังของเขาลดลงทีละน้อย · การค้าเรา −${…}": "Relations −15 · their strength slowly declines · our trade −{1}",
  "ถอนกองเรือที่ปิดล้อม": "Withdraw the blockading fleet", "ค่าใช้จ่าย ${…}/ปี": "Costs {1}/yr", "ปิดล้อมทางทะเล": "Naval blockade",
  "อิทธิพล ${…} · ทรัพย์ ${…}/ปี": "Influence {1} · Treasury {2}/yr",
  "กองเรือ ${…} ต่อ ${…} · ข้าศึกล้าเร็วขึ้น ล้อมเมืองท่าเร็วขึ้น การค้าเราลดลง": "Fleets {1} vs {2} · the enemy tires faster, ports fall faster, our trade drops",
  "+${…}/ปี": "+{1}/yr", "ถูกปล้น": "Plundered", "ถูกตัด": "Cut", "หยุด": "Halted",
  "ระยะทะเล ${…}": "Sea distance {1}", "ระยะ ${…} เมือง": "{1} towns away", "ตั้งแต่ ${…}": "since {1}",
  "เส้นทางการค้ากับรัฐต่างๆ": "Trade routes with other states", "${…}/${…} เส้นทาง": "{1}/{2} routes",
  "รายได้จากเส้นทาง +${…}/ปี": "Route income +{1}/yr", "ค่าปิดล้อมทางทะเล −${…}/ปี": "Blockade costs −{1}/yr",
  "เข้าคลังโดยตรง ไม่รวมในงบประมาณข้างบน": "paid straight into the treasury, not part of the budget above",
  "ปิด": "Close", "ไมตรี −5": "Relations −5",
  "เปิดเส้นทางได้จากแผงเมืองของรัฐที่ติดต่อถึง · จำนวนเส้นทางเพิ่มตามระดับท่าเรือและตลาด": "Open routes from the panel of a state's town we can reach · more ports and markets allow more routes",
  "เรากำลังคว่ำบาตร": "We are sanctioning", "${…} · ตั้งแต่ ${…}": "{1} · since {2}", "ยกเลิก": "Lift",
  "ถูกคว่ำบาตร": "Sanctions against us", "เรื่องกดขี่ชนกลุ่มน้อย": "over repression of minorities", "เรื่องรุกรานเพื่อนบ้าน": "over aggression",
  "${…} · ${…} · ถึง ${…}": "{1} · {2} · until {3}", "ยอมตามเงื่อนไข": "Meet their terms", "ทรัพย์ −${…} · ชอบธรรม −3": "Treasury −{1} · Legitimacy −3",
  "ใช้กองเรือที่เหนือกว่าปิดเมืองท่าของข้าศึก ข้าศึกล้าเร็วขึ้นและเมืองท่าแตกง่ายขึ้น แต่การค้าของเราลดลงและรัฐที่เป็นกลางไม่พอใจ": "Use a stronger fleet to close the enemy's ports: the enemy tires faster and its ports fall more easily, but our trade drops and neutral states are displeased",
  "${…} · กองเรือเรา ${…} ต่อ ${…}": "{1} · our fleet {2} vs {3}",
  "ตั้งแต่ ${…} · ค่าใช้จ่าย ${…}/ปี": "since {1} · costs {2}/yr", "ต้องได้ ${…} · ค่าใช้จ่าย ${…}/ปี": "need {1} · costs {2}/yr",
  "กำลังปิดล้อม": "Blockading", "ถอนกองเรือ": "Withdraw fleet", "ปิดล้อม": "Blockade",
  "เส้นทางการค้า การปิดล้อมทางทะเล และการคว่ำบาตร": "Trade routes, naval blockades and sanctions",
  "เส้นทางการค้าคือการค้ากับรัฐบนแผนที่ (ไม่ใช่ชนเผ่า) ส่วนสถานีการค้าโพ้นทะเลคือดินแดนนอกแผนที่ ทั้งสองเสริมกัน: ถ้ารัฐนั้นเป็นฝ่ายเดียวกับสถานีที่เราตั้งไว้ (เช่นชาติตะวันตกกับสถานีในยุโรป) เส้นทางได้ ×1.15": "Trade routes are trade with states on the map (not tribes); overseas trading posts are for lands beyond the map. They complement each other: if the state belongs to the same partner as one of our posts (e.g. a Western nation and our post in Europe), the route pays ×1.15",
  "เปิดเส้นทางจากแผงเมืองของรัฐที่ติดต่อถึง · ทางบก: แผ่นดินต้องต่อจากเมืองเรา ผ่านดินแดนรัฐอื่นได้ไม่เกิน 4 เมือง ไม่ผ่านรัฐที่รบกับเรา · ทางทะเล: มีเมืองท่าทั้งสองฝั่ง ระยะทะเลไม่เกิน 6 (+6 มรสุม +3 สำเภา +10 เดินเรือข้ามสมุทร) และมีเรือรบคุ้มกัน 2 + ระยะ/8 ลำ": "Open a route from the panel of a reachable state's town · Overland: connected land from our towns, crossing at most 4 towns of other states and none at war with us · By sea: a port on both ends, sea distance at most 6 (+6 monsoon sailing, +3 junks, +10 ocean navigation) and 2 + distance/8 escort warships",
  "ค่าเปิด = 15 + รายได้เฉลี่ย × (0.6 + 0.08 × ระยะ) และอิทธิพล 4 (ระยะทางบก = จำนวนเมืองที่ผ่าน · ทางทะเล = ช่องทะเล ÷ 3) · จำนวนเส้นทางสูงสุด = 1 + (ระดับท่าเรือ + ระดับตลาดทั้งแผ่นดิน) ÷ 3 ไม่เกิน 8": "Opening cost = 15 + average income × (0.6 + 0.08 × distance) and 4 influence (overland distance = towns crossed · by sea = sea cells ÷ 3) · maximum routes = 1 + (port levels + market levels across the realm) ÷ 3, at most 8",
  "รายได้ต่อปี = รายได้เฉลี่ย × 2.5% × ขนาด × สินค้า × (0.5 + การค้า/100) × ชนิดเส้นทาง · ขนาด = √(ประชากรเขา ÷ ประชากรเรา) ช่วง 0.25–1.6 · สินค้า = 0.5 + 0.08 × (ราคาสินค้าที่เขามีแต่เราไม่มี + ครึ่งหนึ่งของที่เรามีแต่เขาไม่มี) ช่วง 0.5–1.8 · ทางทะเล ×1.15 · ทางบก ÷ (1 + 0.12 × เมืองรัฐอื่นที่ผ่าน) · มีสัญญาการค้า ×1.25 · เมืองบริวาร ×1.1": "Income per year = average income × 2.5% × size × goods × (0.5 + trade/100) × route type · size = √(their population ÷ ours), 0.25–1.6 · goods = 0.5 + 0.08 × (prices of goods they have and we lack + half of those we have and they lack), 0.5–1.8 · by sea ×1.15 · overland ÷ (1 + 0.12 × foreign towns crossed) · trade pact ×1.25 · vassal ×1.1",
  "รวมทุกเส้นไม่เกิน 35% ของรายได้เฉลี่ย · เป็นเมืองขึ้นเขาอยู่ ×0.8 · เงินเข้าคลังโดยตรงทุกปี ไม่อยู่ในงบประมาณภาษี (จึงไม่นับซ้ำ) · ไมตรีของคู่ค้า +0.6/ปี (ไม่เกิน 50)": "All routes together at most 35% of average income · while we are a tributary ×0.8 · paid straight into the treasury each year, outside the tax budget (so never counted twice) · partner relations +0.6/yr (up to 50)",
  "ถูกปล้น: ทางทะเล 5%/ปี ÷ (1 + กำลังทัพเรือ ÷ (พลังเรือรุ่นล่าสุด × 3)) · ทางบก 2%/ปี × (1 + 0.5 × เมืองรัฐอื่นที่ผ่าน) ÷ (1 + งบทหาร/25) · ถูกปล้นแล้วหยุด 2–5 ปีและเสียสินค้าครึ่งปี": "Plunder: by sea 5%/yr ÷ (1 + naval power ÷ (newest ship power × 3)) · overland 2%/yr × (1 + 0.5 × foreign towns crossed) ÷ (1 + army budget/25) · a plundered route stops for 2–5 years and loses half a year of goods",
  "สงครามกับคู่ค้า: ปิดเส้นทางทันที · รบกับรัฐที่เส้นทางบกผ่าน: หาทางอ้อม ถ้าไม่มีก็หยุดจนสงครามจบ · ข้าศึกคุมทะเลได้: เส้นทางทะเล ×0.5 · เรามีแนวปิดล้อมอยู่: เส้นทางทะเล ×0.85": "War with the partner closes the route at once · war with a state the land route crosses: it detours, or halts until the war ends · enemy controls the sea: sea routes ×0.5 · we are blockading: sea routes ×0.85",
  "ปิดล้อมทางทะเล: รบกับรัฐที่มีเมืองติดทะเล มีเรือรบอย่างน้อย 3 ลำ และพลังกองเรือ ≥ 1.3 × กองเรือข้าศึก (กองเรือข้าศึก = เมืองติดทะเล × 0.4 × กำลังทหารตามยุค × (1 + ความก้าวหน้า) ×3 ถ้าเป็นชาติตะวันตก) อิทธิพล 4": "Naval blockade: at war with a state that has coastal towns, at least 3 warships and fleet power ≥ 1.3 × the enemy navy (enemy navy = coastal towns × 0.4 × era military strength × (1 + advancement), ×3 for Western nations) · 4 influence",
  "ทุกปีที่ปิดล้อม: ความล้าข้าศึก +2.5 × f คะแนนสงคราม +0.4 × f (f = 0.4–1 ตามความเหนือกว่า) ล้อมเมืองท่าข้าศึกเร็วขึ้น 20% · เราจ่าย (ค่าบำรุงกองเรือ × 0.5 + รายได้เฉลี่ย × 3%)/ปี การค้า −0.6/ปี มหาอำนาจและคู่ค้าที่เป็นกลางไมตรี −0.4/ปี · กองเรือข้าศึกแรงกว่าเรา: แนวปิดล้อมแตก เสียเรือ 10%": "Each year of blockade: enemy exhaustion +2.5 × f, war score +0.4 × f (f = 0.4–1 by superiority), sieges of enemy ports 20% faster · we pay (fleet upkeep × 0.5 + average income × 3%)/yr, trade −0.6/yr, neutral great powers and trade partners −0.4 relations/yr · if the enemy fleet becomes stronger, the blockade breaks and we lose 10% of our ships",
  "คว่ำบาตร: อิทธิพล 6 ได้พร้อมกัน 3 รัฐ · ไมตรี −15 ทันทีแล้ว −0.5/ปี (ไม่ต่ำกว่า −60) ยกเลิกสัญญาการค้าและเส้นทางกับรัฐนั้น · ความก้าวหน้าของเขา −(0.1% + 0.3% × min(1, ประชากรเรา ÷ ประชากรเขา))/ปี ทำให้กำลังลดลง · เป้าการค้าของเรา −35 × (0.03 + 0.07 × min(1, ประชากรเขา ÷ ประชากรเรา)) · ยกเลิกได้ ไมตรี +5": "Sanctions: 6 influence, up to 3 states at once · relations −15 at once, then −0.5/yr (not below −60); trade pact and route with them end · their advancement −(0.1% + 0.3% × min(1, our population ÷ theirs))/yr, lowering their strength · our trade target −35 × (0.03 + 0.07 × min(1, their population ÷ ours)) · can be lifted: relations +5",
  "มหาอำนาจคว่ำบาตรเรา: ความก้าวร้าว +12 เมื่อเราประกาศสงคราม +4 ต่อเมืองที่ยึดได้ ลดลง 5%/ปี · โอกาสต่อปี = ความก้าวร้าว ÷ 600 + 1.2% ถ้ากดขี่ชนกลุ่มน้อย (สูงสุด 6%) เว้นอย่างน้อย 25 ปี · ผู้คว่ำบาตรคือจักรวรรดิหรือชาติตะวันตกที่ติดต่อกับเรา ไมตรีต่ำกว่า 25 และไม่ได้เป็นพันธมิตร": "Great powers sanctioning us: aggression +12 when we declare war, +4 per town taken, decays 5%/yr · chance per year = aggression ÷ 600 + 1.2% if we repress minorities (at most 6%), at least 25 years apart · the sanctioner is an empire or Western nation in contact with us, relations below 25 and not our ally",
  "ยอมตามเงื่อนไข: จ่ายรายได้เฉลี่ย × 2 (เรื่องรุกราน) หรือเลิกนโยบายกดขี่ ไมตรี +8 · อดทน: เป้าการค้า −7 (−10.5 ถ้าเป็นชาติตะวันตกหลัง ค.ศ. 1850) นาน 10–20 ปี ปิดเส้นทางกับเขา กลมเกลียว +2 · ตอบโต้ได้ด้วยการคว่ำบาตรกลับ · ยอมภายหลังได้จากการ์ดในแท็บเศรษฐกิจ": "Meet their terms: pay average income × 2 (aggression) or end the repression, relations +8 · Endure: trade target −7 (−10.5 for a Western nation after 1850) for 10–20 years, route with them closed, cohesion +2 · or sanction them back · you can still give in later from the card in the Economy tab",
});
