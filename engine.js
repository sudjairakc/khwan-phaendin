/* ขวัญแผ่นดิน — simulation engine (no DOM access here) */
"use strict";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (v) => Math.round(v * 100);

/* ---------- Seeded RNG (mulberry32) ---------- */
function rng() {
  let t = (S.rng = (S.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const chance = (pPerYear, dt) => rng() < 1 - Math.pow(1 - clamp(pPerYear, 0, 0.999), dt);

/* ---------- Map geometry (derived from DATA, never saved) ---------- */
const MAP = { W: 0, H: 0, land: [], cellRegion: [], regionCells: {}, adj: {}, coastal: {}, seaDist: {}, center: {} };

function buildMap() {
  const rows = DATA.MAP.rows;
  MAP.H = rows.length; MAP.W = DATA.MAP.cols;
  MAP.land = rows.map((r) => [...r].map((ch) => ch === "#"));
  MAP.cellRegion = rows.map((r) => new Array(MAP.W).fill(null));
  const inB = (r, c) => r >= 0 && c >= 0 && r < MAP.H && c < MAP.W;
  const N8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  // Dijkstra-ish multi-source grow over land from region seeds
  const dist = rows.map(() => new Array(MAP.W).fill(Infinity));
  const pq = []; // binary min-heap on distance
  const push = (it) => { pq.push(it); let i = pq.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (pq[p][0] <= pq[i][0]) break; [pq[p], pq[i]] = [pq[i], pq[p]]; i = p; } };
  const pop = () => { const top = pq[0], last = pq.pop(); if (pq.length) { pq[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < pq.length && pq[l][0] < pq[m][0]) m = l; if (r < pq.length && pq[r][0] < pq[m][0]) m = r; if (m === i) break; [pq[m], pq[i]] = [pq[i], pq[m]]; i = m; } } return top; };
  DATA.REGIONS.forEach((g) => {
    const r = DATA.MAP.latTop - Math.floor(g.lat), c = Math.floor(g.lon) - DATA.MAP.lonLeft;
    MAP.center[g.id] = [r, c];
    dist[r][c] = 0; MAP.cellRegion[r][c] = g.id; push([0, r, c, g.id]);
  });
  while (pq.length) {
    const [d, r, c, id] = pop();
    if (d > dist[r][c]) continue;
    for (const [dr, dc] of N8) {
      const nr = r + dr, nc = c + dc;
      if (!inB(nr, nc) || !MAP.land[nr][nc]) continue;
      const nd = d + (dr && dc ? 1.42 : 1);
      if (nd < dist[nr][nc]) { dist[nr][nc] = nd; MAP.cellRegion[nr][nc] = id; push([nd, nr, nc, id]); }
    }
  }
  // unreached land (islands without a seed) -> nearest seed by straight distance
  for (let r = 0; r < MAP.H; r++) for (let c = 0; c < MAP.W; c++) {
    if (MAP.land[r][c] && !MAP.cellRegion[r][c]) {
      let best = null, bd = Infinity;
      for (const id in MAP.center) { const [sr, sc] = MAP.center[id]; const d = (sr - r) ** 2 + (sc - c) ** 2; if (d < bd) { bd = d; best = id; } }
      MAP.cellRegion[r][c] = best;
    }
  }
  DATA.REGIONS.forEach((g) => { MAP.regionCells[g.id] = []; MAP.adj[g.id] = new Set(); MAP.coastal[g.id] = false; });
  for (let r = 0; r < MAP.H; r++) for (let c = 0; c < MAP.W; c++) {
    const id = MAP.cellRegion[r][c]; if (!id) continue;
    MAP.regionCells[id].push([r, c]);
    for (const [dr, dc] of N8) {
      const nr = r + dr, nc = c + dc;
      if (!inB(nr, nc) || !MAP.land[nr][nc]) { if (inB(nr, nc) && !(dr && dc)) MAP.coastal[id] = true; continue; }
      const o = MAP.cellRegion[nr][nc]; if (o && o !== id) MAP.adj[id].add(o);
    }
  }
  // sea distance between coastal regions (BFS over sea cells, 8-neighbour)
  const coastalIds = Object.keys(MAP.coastal).filter((id) => MAP.coastal[id]);
  coastalIds.forEach((id) => {
    const seen = rows.map(() => new Array(MAP.W).fill(-1)); const q = [];
    MAP.regionCells[id].forEach(([r, c]) => {
      for (const [dr, dc] of N8) { const nr = r + dr, nc = c + dc; if (inB(nr, nc) && !MAP.land[nr][nc] && seen[nr][nc] < 0) { seen[nr][nc] = 1; q.push([nr, nc]); } }
    });
    const out = {};
    while (q.length) {
      const [r, c] = q.shift(); const d = seen[r][c]; if (d > 22) continue;
      for (const [dr, dc] of N8) {
        const nr = r + dr, nc = c + dc; if (!inB(nr, nc)) continue;
        if (MAP.land[nr][nc]) { const o = MAP.cellRegion[nr][nc]; if (o !== id && (out[o] === undefined || out[o] > d)) out[o] = d; continue; }
        if (seen[nr][nc] < 0) { seen[nr][nc] = d + 1; q.push([nr, nc]); }
      }
    }
    MAP.seaDist[id] = out;
  });
}

const REG = {}; // static region info by id
function regionStatic(id) { return REG[id]; }

/* ---------- Game state ---------- */
let S = null;

function similarity(e1, e2) {
  if (e1 === e2) return 1;
  const f1 = DATA.ETH[e1].fam, f2 = DATA.ETH[e2].fam;
  if (f1 === f2) return 0.6;
  return 0.15;
}
function domEth(eth) { let b = null, v = -1; for (const k in eth) if (eth[k] > v) { v = eth[k]; b = k; } return b; }
function ethSim(ethA, ethB) { // weighted similarity of two compositions
  let s = 0; for (const a in ethA) for (const b in ethB) s += ethA[a] * ethB[b] * similarity(a, b); return s;
}

const POLITY_HUES = [28, 200, 140, 330, 260, 90, 175, 5, 50, 300, 230, 115, 345, 65, 215, 160, 280, 15, 190, 120];
function polityColor(i) { const h = POLITY_HUES[i % POLITY_HUES.length] + Math.floor(i / POLITY_HUES.length) * 11; return `hsl(${h} 32% ${40 + (i % 3) * 6}%)`; }

function makeRuler(gender, traitsBias) {
  const g = gender || (S.player.gov.gender === "patri" ? "m" : S.player.gov.gender === "matri" ? (rng() < 0.75 ? "f" : "m") : (rng() < 0.5 ? "f" : "m"));
  const src = DATA.GOV.source.opts[S.player.gov.source];
  const title = g === "f" ? src.title[1] : src.title[0];
  const s1 = pick(DATA.NAME_SYL); let s2 = pick(DATA.NAME_SYL); if (s2 === s1) s2 = pick(DATA.NAME_SYL.filter((x) => x !== s1));
  const name = s1 + s2;
  const tkeys = Object.keys(DATA.TRAITS);
  const traits = [];
  const nT = rng() < 0.35 ? 1 : 2;
  while (traits.length < nT) { const t = traitsBias && rng() < 0.5 ? traitsBias : pick(tkeys); if (!traits.includes(t)) traits.push(t); }
  const ability = Math.round(clamp(3 + rng() * 6 + (S.player.wisdom / 40), 1, 10));
  let obedience = 50 + traits.reduce((a, t) => a + DATA.TRAITS[t].obey, 0) + Math.round((rng() - 0.5) * 20);
  return { name, title, gender: g, age: Math.round(22 + rng() * 14), traits, ability, obedience: clamp(obedience, 5, 95), dream: 0, since: S.year };
}
function rulerName(r) { return `${r.title}${r.name}`; }

function newGame(opts) {
  const seed = opts.seed >>> 0;
  S = {
    v: 1, seed, rng: seed, year: -2000, tick: 0, nation: opts.nation || "เมืองหนองหาน", difficulty: opts.difficulty || "normal",
    regions: {}, polities: {}, log: [], queue: [], fired: {}, cooldown: {}, ended: false, sandbox: false, chapter: 0,
    player: null, history: [], divergences: [], settings: { pauseMinor: false, autoResearch: true },
  };
  // polities: one tribe per region
  DATA.REGIONS.forEach((g, i) => {
    S.regions[g.id] = { id: g.id, pop: g.pop * 1000, eth: { ...g.eth }, rels: { phi: 1 }, owner: "t_" + g.id, loyalty: 60, bld: {}, custom: [], projs: [] };
    S.polities["t_" + g.id] = { id: "t_" + g.id, name: g.tribe, type: "tribe", color: polityColor(i), aggr: 0.06 + rng() * 0.12, rel: 0, tributeTo: null, alive: true, milMult: 1, faith: "phi", home: g.id };
  });
  S.polities.P = { id: "P", name: S.nation, type: "player", color: "#d4a94e", alive: true, tributeTo: null };
  const cap = opts.capital && S.regions[opts.capital] ? opts.capital : "sakon"; // v1.25: birthplace can be any town in the land
  S.regions[cap].owner = "P";
  S.polities["t_" + cap].alive = false;
  S.player = {
    capital: cap,
    legit: 55, stab: 62, central: 6, wisdom: 4, cohesion: 72, shock: 0, trade: 6,
    knowledge: 0, treasury: 25, influence: 30, tp: 3,
    alloc: { food: 50, army: 15, learn: 10, ritual: 20, build: 5 },
    gov: { source: "council", succession: "kin", gender: "bilateral", economy: "communal", provinces: "confed" },
    govSince: { source: -2000, succession: -2000, gender: -2000, economy: -2000, provinces: -2000 },
    govCooldown: {},
    religion: { base: "phi", name: DATA.RELIGIONS.phi.name, doctrines: [...DATA.RELIGIONS.phi.doctrines], syncretic: false, since: -2000, key: "phi" },
    relCooldown: -9999,
    techs: [], research: null, progress: {}, techYear: {}, rqueue: [], provinces: {}, provSeq: 1,
    future: [], ideas: [], flags: {},
    factions: {
      elders: { p: 35, s: 62 }, mediums: { p: 30, s: 66 }, warriors: { p: 20, s: 55 }, farmers: { p: 15, s: 60 },
      traders: { p: 0, s: 50 }, clergy: { p: 0, s: 50 }, scholars: { p: 0, s: 50 },
    },
    ruler: null, lastCoup: -2000, coups: 0, govChanges: 0, weariness: 0, lasting: [],
    contacts: { india: false, china: false, west: false, arab: false, japan: false }, quests: [], demoSince: null, pop536: null, actionsCd: {},
  };
  S.player.ruler = makeRuler(null, "attuned");
  // initial relations with other polities: based on cultural similarity
  const capEth = S.regions[cap].eth;
  for (const id in S.polities) {
    const p = S.polities[id]; if (id === "P" || !p.alive) continue;
    const r = S.regions[p.home];
    p.rel = Math.round(ethSim(capEth, r.eth) * 25 + (DATA.THAI_LAND.includes(p.home) ? 5 : -10));
  }
  log(`ศักราช ${fmtYear(S.year)} ${S.nation} ตั้งขึ้นที่${REG[cap].name} ${REG[cap].tribe}เลือก${rulerName(S.player.ruler)}เป็นผู้นำ`, "history");
  S.player.birth = cap;
  modHook("newGame", opts);
  recordHistory();
  return S;
}

/* ---------- Formatting ---------- */
function fmtYear(y) { return y < 0 ? `${(-y).toLocaleString("th-TH")} ปีก่อน ค.ศ.` : `ค.ศ. ${y}`; }
function fmtBE(y) { const be = y + 543; return be > 0 ? `พ.ศ. ${be}` : `${(1 - be).toLocaleString("th-TH")} ปีก่อน พ.ศ.`; }
function fmtPop(n) { if (n >= 1e6) return (n / 1e6).toFixed(2) + " ล้าน"; if (n >= 1e4) return Math.round(n / 1000).toLocaleString("th-TH") + ",000"; return Math.round(n).toLocaleString("th-TH"); }
function eraOf(y) { return DATA.ERAS.find((e) => y >= e.from && y < e.to) || DATA.ERAS[DATA.ERAS.length - 1]; }

function tidy(t) { return typeof t !== "string" ? t : t.replace(/\)(?=[\u0E01-\u0E4E])/g, ") ").replace(/([\u0E01-\u0E4E])(?=[A-Z])/g, "$1 ").replace(/(ครั้งที่ \d+)(?=[\u0E01-\u0E4E])/g, "$1 ").replace(/ล้าน คน/g, "ล้านคน"); }
function log(text, kind = "info") { text = tidy(text); S.log.push({ y: S.year, t: text, k: kind }); if (S.log.length > 600) S.log.splice(0, S.log.length - 600); }
function addDivergence(text) { S.divergences.push({ y: S.year, t: text }); log("⟡ " + text, "diverge"); }

/* ---------- Derived values ---------- */
function playerRegions() { return Object.values(S.regions).filter((r) => r.owner === "P"); }
function polityRegions(id) { return Object.values(S.regions).filter((r) => r.owner === id); }
function vassals() { return Object.values(S.polities).filter((p) => p.alive && p.tributeTo === "P"); }
function hasTech(t) { return S.player.techs.includes(t); }

function aiMil(pol) {
  const y = S.year;
  let m = 1 + (y >= -1000 ? 0.2 : 0) + (y >= -500 ? 0.35 : 0) + (y >= 100 ? 0.2 : 0) + (y >= 400 ? 0.1 : 0)
    + (y >= 1000 ? 0.3 : 0) + (y >= 1400 ? 0.5 : 0) + (y >= 1850 ? 1.2 : 0) + (y >= 1914 ? 1.5 : 0) + (y >= 1945 ? 2 : 0) + (y >= 2000 ? 2.5 : 0);
  return m * (pol.milMult || 1);
}
function aiAgri() { const y = S.year; return 1 + (y >= -1500 ? 0.3 : 0) + (y >= -500 ? 0.25 : 0) + (y >= 0 ? 0.2 : 0) + (y >= 300 ? 0.15 : 0) + (y >= 1000 ? 0.3 : 0) + (y >= 1600 ? 0.4 : 0) + (y >= 1900 ? 1.2 : 0) + (y >= 1960 ? 2.5 : 0) + (y >= 2000 ? 1.5 : 0); }
/* Demographic transition: how many people the same land can feed and how fast they multiply, by era.
 * Calibrated so that the lands of present-day Thailand reach roughly the real totals (≈4 million around 1800,
 * ≈20 million around 1950, ≈60 million around 2000). Applied to every state, so military balance holds. */
const POP_ERA = [[-99999, 1], [1000, 1.2], [1600, 2.2], [1800, 3.6], [1900, 6], [1950, 13], [1990, 36], [2025, 42], [2060, 40], [2100, 34]];
const GROWTH_ERA = [[-99999, 1], [1000, 1.2], [1700, 1.6], [1800, 2], [1880, 4], [1920, 8], [1950, 22], [1975, 20], [2000, 7], [2025, 1.5], [2050, 0.5], [2100, 0.3]];
function eraCurve(tab, y) {
  if (y <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (y <= tab[i][0]) { const [y0, v0] = tab[i - 1], [y1, v1] = tab[i]; return v0 + (v1 - v0) * ((y - y0) / (y1 - y0)); }
  return tab[tab.length - 1][1];
}
function popEra(y) { return eraCurve(POP_ERA, y); }
function growthEra(y) { return eraCurve(GROWTH_ERA, y); }
function polityPop(id) { return polityRegions(id).reduce((a, r) => a + r.pop, 0); }
function polityPower(id) {
  if (id === "P") return armyPower();
  const p = S.polities[id]; const pop = polityPop(id);
  // power shipped in from Europe; after 1800 it grows with industry
  const home = p.basePower ? p.basePower * (1 + Math.max(0, S.year - 1500) / 200) * (1 + Math.max(0, S.year - 1800) / 30) * popEra(S.year) : 0;
  return ((pop / 1000) * 0.12 * aiMil(p) * (p.type === "empire" ? 1.3 : 1) * (1 + (p.tadv || 0)) + home) * (p.warBoost || 1);
}

const MULT_KEYS = ["coup", "crisis", "epidemic", "famine", "distance"];
const MAX_KEYS = ["seaRange", "landReach", "airReach"];
function emptyMods() {
  return { agri: 0, mil: 0, trade: 0, know: 0, growth: 0, treasury: 0, defense: 0, build: 0,
    legitT: 0, stabT: 0, centralT: 0, wisdomT: 0, cohesionT: 0, capacity: 0, loyalty: 0, wisdomRate: 0,
    legitWisdom: 0, legitRuler: 0, cohesionDiverse: 0, loyaltyCentral: 0,
    output: 0, popCap: 0, lifespan: 0, seaRange: 0, landReach: 0, airReach: 0,
    coup: 1, crisis: 1, epidemic: 1, famine: 1, distance: 1, centralCap: 100 };
}
function addMods(m, src, scale = 1) {
  if (!src) return;
  for (const k in src) {
    if (MULT_KEYS.includes(k)) m[k] *= Math.max(0.05, 1 + (src[k] - 1) * scale);
    else if (MAX_KEYS.includes(k)) m[k] = Math.max(m[k], src[k]);
    else if (k === "centralCap") m.centralCap = Math.min(m.centralCap, src[k]);
    else if (k in m) m[k] += src[k] * scale;
  }
}
function govOpt(cat, id) { return DATA.GOV[cat].opts[id]; }
function religionScale() { const P = S.player; const sh = P.religion.base === "phi" ? 1 : religionShare(); return (0.3 + 0.7 * sh) * (P.religion.syncretic ? 0.8 : 1); }

function computeMods() {
  const P = S.player, m = emptyMods();
  for (const cat in P.gov) addMods(m, govOpt(cat, P.gov[cat]).mods);
  const rs = religionScale();
  P.religion.doctrines.forEach((d) => addMods(m, DATA.DOCTRINES[d].mods, rs));
  if (P.religion.syncretic) { addMods(m, DATA.DOCTRINES.ancestor.mods, 0.5); addMods(m, DATA.DOCTRINES.spirits.mods, 0.5); }
  P.techs.forEach((t) => { if (DATA.TECHS[t]) addMods(m, DATA.TECHS[t].mods); });
  addBuildingMods(m);
  if (typeof minorityMods === "function") addMods(m, minorityMods());
  P.future.forEach((fid) => { const f = DATA.FUTURE.find((x) => x.id === fid); if (f) addMods(m, f.mods, futureEffectiveness(f)); });
  P.ruler.traits.forEach((t) => addMods(m, DATA.TRAITS[t].mods));
  P.lasting.forEach((l) => { if (!l.until || l.until > S.year) addMods(m, l.mods); });
  if (typeof ecoMods === "function" && P.eco) ecoMods(m);
  if (P.frontier && P.frontier.lv) { m.output += P.frontier.lv * 0.03; m.know += P.frontier.lv * 0.03; }
  if (P.solar) { m.output += P.solar * 0.005; m.know += P.solar * 0.004; m.growth += P.solar * 0.0005; } // energy from the sun
  return m;
}
function futureEffectiveness(f) { if (!f.needs) return 1; const have = f.needs.filter(hasTech).length; return have === f.needs.length ? 1 : 0.4; }

function phiFitOf(gov, religion) {
  let sum = 0, n = 0;
  for (const cat in gov) {
    const o = govOpt(cat, gov[cat]); let v = o.phi;
    if (o.phiIf) {
      if (o.phiIf.doctrine && religion.doctrines.includes(o.phiIf.doctrine)) v += o.phiIf.bonus;
      if (o.phiIf.base && religion.base === o.phiIf.base) v += o.phiIf.bonus;
    }
    sum += v; n++;
  }
  sum += religionPhi(religion) * 1.5; n += 1.5;
  return sum / n;
}
function religionPhi(rel) {
  if (!rel.doctrines.length) return 0;
  const avg = rel.doctrines.reduce((a, d) => a + DATA.DOCTRINES[d].phi, 0) / rel.doctrines.length;
  return avg + (rel.syncretic ? 14 : 0);
}

function religionShare() {
  const P = S.player, key = P.religion.key; let tot = 0, a = 0;
  playerRegions().forEach((r) => { tot += r.pop; a += r.pop * (r.rels[key] || 0); });
  return tot ? a / tot : 0;
}

function playerEthMix() {
  const mix = {}; let tot = 0;
  playerRegions().forEach((r) => { for (const e in r.eth) { mix[e] = (mix[e] || 0) + r.eth[e] * r.pop; } tot += r.pop; });
  for (const e in mix) mix[e] /= tot || 1;
  return mix;
}
function diversity(mix) { let s = 0; for (const e in mix) s += mix[e] * mix[e]; return 1 - s; }

function derived() {
  ensureProvinces();
  const P = S.player, m = computeMods();
  const regs = playerRegions();
  const adm = adminTotals(regs);
  const pop = regs.reduce((a, r) => a + r.pop, 0);
  const nV = vassals().length;
  const capacity = 3 + m.capacity + P.central / 12;
  const overext = Math.max(0, adm.wReg + nV * 0.4 - capacity);
  const mix = playerEthMix(), div = diversity(mix);
  const phiFit = phiFitOf(P.gov, P.religion);
  const ruler = P.ruler;
  const obedience = clamp(ruler.obedience + (ruler.dream > 0 ? 25 : 0) + (P.legit - 50) / 5, 5, 98);
  return { m, pop, regs, nReg: regs.length, nV, capacity, overext, mix, div, phiFit, obedience, wReg: adm.wReg, taxMult: adm.taxMult, adminCentral: adm.adminCentral, ratShare: adm.ratShare };
}

function armyPower(d) {
  const P = S.player; d = d || derived();
  return (d.pop / 1000) * (P.alloc.army / 100) * (1 + d.m.mil) * (1 - P.weariness / 160) * (P.ruler.traits.includes("brave") ? 1.05 : 1);
}

function knowledgePerYear(d) {
  const P = S.player; d = d || derived();
  // v1.16: knowledge builds on knowledge — every discovery makes the next ones easier (×2 at 100 technologies)
  return Math.sqrt(d.pop / 1000) * (0.04 + P.alloc.learn / 100) * 1.5 * (1 + d.m.know) * (1 + P.wisdom / 60) * (1 + d.m.output * 0.3) * (1 + P.techs.length / 100);
}

/* ---------- Main tick ---------- */
function yearsPerTick() { return eraOf(S.year).step; }

function tick() {
  if (S.ended && !S.sandbox) return;
  const dt = yearsPerTick();
  const prevYear = S.year;
  S.year += dt; S.tick++;
  if (S.year === 0) S.year = 1; // no year zero
  const P = S.player;
  let d = derived(); const m = d.m;

  // --- population (all regions) ---
  const agriP = 1 + m.agri, agriAI = aiAgri();
  const foodMult = 0.55 + P.alloc.food / 100 * 0.9;
  for (const id in S.regions) {
    const r = S.regions[id], st = REG[id];
    const mine = r.owner === "P";
    const rfx = mine ? regionFx(r) : null;
    const pe = popEra(S.year), ge = growthEra(S.year);
    // the player's farming and city tech raise land capacity above an AI state's, with diminishing returns
    const ratio = mine ? (agriP * (1 + m.popCap + rfx.popCap)) / agriAI : 1;
    const landMult = agriAI * (ratio <= 1 ? ratio : 1 + Math.log(ratio) * 0.6);
    const cap = MAP.regionCells[id].length * st.fert * 9000 * pe * landMult;
    let g = (mine ? 0.0016 * foodMult * Math.max(0.2, 1 + m.growth + rfx.growth) * (0.7 + P.stab / 200) : 0.0013) * ge;
    r.pop = Math.max(300, r.pop + r.pop * g * (1 - r.pop / cap) * dt);
  }
  d = derived();

  // --- output & resources ---
  const O = Math.sqrt(d.pop / 1000) * 1.2 * (1 + m.agri * 0.3) * (0.6 + P.stab / 250) * (1 + m.output);
  const vTribute = vassals().reduce((a, v) => a + Math.sqrt(polityPop(v.id) / 1000) * 0.08, 0);
  const baseInc = O * (0.06 + P.alloc.build / 100 * 0.5) * (1 + m.treasury) * d.taxMult;
  if (typeof ecoBudget === "function") {
    const B = ecoBudget(baseInc, Math.max(P.trade * 0.03, baseInc * P.trade / 400), vTribute, d);
    P.treasury = Math.max(0, P.treasury + B.net * dt);
  } else {
    let income = baseInc + P.trade * 0.03 + vTribute;
    if (P.tributeTo) income *= 0.8;
    P.treasury = Math.max(0, P.treasury + (income - P.treasury * 0.006) * dt);
  }
  const knowGain = knowledgePerYear(d) * dt;
  applyKnowledge(knowGain);
  P.influence = clamp(P.influence + (0.15 + P.alloc.ritual / 100 * 0.8 + P.legit / 260 + (P.ruler.traits.includes("attuned") ? 0.15 : 0)) * diff().regen * dt, 0, 100);

  // --- trade ---
  const coastalOwned = d.regs.filter((r) => MAP.coastal[r.id]).length;
  const resCount = new Set(d.regs.flatMap((r) => REG[r.id].res)).size;
  const bldTrade = d.regs.reduce((a, r) => a + regionFx(r).trade, 0) + (typeof colonialTradeBonus === "function" ? colonialTradeBonus() : 0);
  const tradeT = clamp((typeof ecoTradeT === "function" && P.eco ? ecoTradeT() : 0) + 4 + coastalOwned * 5 + resCount * 2.5 + m.trade * 35 + bldTrade + (P.contacts.india ? 8 : 0) + (P.contacts.china ? 8 : 0) + (P.contacts.west ? 6 : 0) + (P.contacts.japan ? 4 : 0) + (P.contacts.arab ? 4 : 0) + (P.flags.jimkong ? 6 : 0) + P.factions.traders.p * 0.15, 0, 100);

  // --- stat drift ---
  const rate = 1 - Math.exp(-0.045 * dt);
  const avgSat = factionAvgSat();
  const legitT = 32 + P.alloc.ritual * 0.45 + m.legitT + d.phiFit * 0.45 + m.legitRuler * (P.ruler.ability - 5) * 4
    + m.legitWisdom * (P.wisdom - 30) * 0.5 - P.shock * 0.35 - (P.tributeTo ? 8 : 0);
  const sizeStrain = Math.sqrt(Math.max(0, d.nReg - 6)) * 3 + d.div * Math.max(0, d.nReg - 4) * 0.5; // v1.9: a big, mixed realm never runs itself
  const stabT = (typeof ecoStabT === "function" && P.eco ? ecoStabT() : 0) - sizeStrain + 28 + P.legit * 0.3 + P.cohesion * 0.22 + avgSat * 0.22 + m.stabT - Math.min(d.overext, 12) * 3 - P.weariness * 0.2 - P.shock * 0.3;
  const centralT = Math.min(m.centralCap, 4 + P.alloc.build * 0.7 * (1 + m.build) + m.centralT + (d.nReg - 1) * 1.3 + d.adminCentral);
  const wisdomT = 2 + P.alloc.learn * 0.55 + m.wisdomT;
  const cohesionT = 76 - d.div * 70 + m.cohesionT + d.div * m.cohesionDiverse + d.div * d.ratShare * 25 + (P.legit - 50) * 0.1 + (typeof colonialCohesion === "function" ? colonialCohesion() : 0) + (typeof minorityCohesion === "function" ? minorityCohesion(d.div) : 0);
  P.legit = clamp(P.legit + (clamp(legitT, 0, 100) - P.legit) * rate, 0, 100);
  P.stab = clamp(P.stab + (clamp(stabT, 0, 100) - P.stab) * rate, 0, 100);
  P.central = clamp(P.central + (clamp(centralT, 0, 100) - P.central) * rate * 0.6, 0, 100);
  P.wisdom = clamp(P.wisdom + (clamp(wisdomT, 0, 100) - P.wisdom) * rate * 0.45 * (1 + m.wisdomRate), 0, 100);
  P.cohesion = clamp(P.cohesion + (clamp(cohesionT, 0, 100) - P.cohesion) * rate, 0, 100);
  P.trade = clamp(P.trade + (tradeT - P.trade) * rate, 0, 100);
  P.shock = Math.max(0, P.shock - 0.35 * dt);
  if (P.lasting.some((l) => l.until && l.until <= S.year)) { P.lasting.filter((l) => l.until && l.until <= S.year).forEach((l) => log(`${l.name} สิ้นสุดลง`, "info")); P.lasting = P.lasting.filter((l) => !l.until || l.until > S.year); }
  P.weariness = Math.max(0, P.weariness - 1.5 * dt);
  if (P.ruler.dream > 0) P.ruler.dream = Math.max(0, P.ruler.dream - dt);

  updateFactions(d, rate);
  updateRegions(d, dt);
  if (typeof ecoTick === "function") ecoTick(dt, d);
  updateBuild();
  if (typeof autoBuildTick === "function") autoBuildTick(dt);
  updateReligionSpread(dt);
  rulerLifecycle(dt, d);
  checkCoup(dt, d);
  randomEvents(dt, d);
  aiTurn(dt);
  if (typeof colonialTick === "function") colonialTick(dt);
  if (typeof coldWarTick === "function") coldWarTick(dt);
  if (typeof minorityTick === "function") minorityTick(dt);
  if (typeof warTick === "function") warTick(dt);
  if (typeof dipTick === "function") dipTick(dt);
  if (typeof cwTick === "function") cwTick(dt);
  if (typeof dynTick === "function") dynTick(dt);
  modHook("tick", dt, d);
  historicalEvents(prevYear);
  checkQuests(d);
  if (Math.floor(S.year / 10) !== Math.floor(prevYear / 10)) recordHistory();
  const chap = DATA.CHAPTERS && DATA.CHAPTERS[S.chapter || 0];
  if (chap && S.year >= chap.end && !S.fired["chap_" + (S.chapter || 0)]) { S.fired["chap_" + (S.chapter || 0)] = true; queueEvent("ending", { ch: S.chapter || 0 }); }
  if (S.year >= DATA.END_FINAL && !S.finalDone) { S.finalDone = true; S.ended = true; S.sandbox = false; queueEvent("final_end", {}); }
}

function factionAvgSat() {
  const F = S.player.factions; let a = 0, w = 0;
  for (const k in F) { a += F[k].p * F[k].s; w += F[k].p; }
  return w ? a / w : 50;
}

function updateFactions(d, rate) {
  const P = S.player, F = P.factions, A = P.alloc;
  const target = { elders: 50, mediums: 50, warriors: 50, farmers: 50, traders: 50, clergy: 50, scholars: 50 };
  for (const cat in P.gov) { const o = govOpt(cat, P.gov[cat]); if (o.fac) for (const k in o.fac) target[k] += o.fac[k]; }
  const rs = religionScale();
  P.religion.doctrines.forEach((dd) => { const f = DATA.DOCTRINES[dd].fac; for (const k in f) target[k] += f[k] * rs; });
  if (P.religion.base !== "phi" && !P.religion.syncretic) target.mediums -= 18;
  P.future.forEach((fid) => { const f = DATA.FUTURE.find((x) => x.id === fid); if (f && f.fac) for (const k in f.fac) target[k] += f.fac[k]; });
  P.lasting.forEach((l) => { if (l.fac) for (const k in l.fac) target[k] += l.fac[k]; });
  target.warriors += (A.army - 15) * 0.8 - P.weariness * 0.15;
  target.mediums += (A.ritual - 20) * 0.6;
  target.farmers += (A.food - 50) * 0.4 - (A.army - 15) * 0.3 - (P.gov.economy === "slavery" ? 6 : 0);
  target.scholars += (A.learn - 10) * 0.7;
  target.traders += (P.trade - 30) * 0.3;
  target.elders += (P.stab - 50) * 0.2;
  if (P.tributeTo) { target.warriors -= 10; target.elders -= 5; }
  if (typeof ecoFactionTargets === "function") ecoFactionTargets(target);
  // powers
  const pw = {
    elders: 30 + (P.gov.source === "council" ? 15 : 0),
    mediums: 22 + (P.religion.base === "phi" || P.religion.syncretic ? 12 : 0) + (P.gov.source === "shaman" ? 15 : 0),
    warriors: 12 + A.army * 0.8 + (P.gov.source === "junta" ? 20 : 0),
    farmers: 14 + P.wisdom * 0.3 + (["athens", "liberal", "party"].includes(P.gov.source) ? 15 : 0),
    traders: P.trade > 12 || P.gov.economy === "market" ? P.trade * 0.45 : 0,
    clergy: P.religion.base !== "phi" ? religionShare() * 32 : 0,
    scholars: hasTech("script") ? 5 + P.wisdom * 0.4 : 0,
  };
  const tot = Object.values(pw).reduce((a, b) => a + b, 0);
  for (const k in F) {
    const tp = (pw[k] / tot) * 100;
    F[k].p = F[k].p + (tp - F[k].p) * rate;
    F[k].s = clamp(F[k].s + (clamp(target[k], 0, 100) - F[k].s) * rate, 0, 100);
  }
}

function capitalDistance(id) {
  const cap = MAP.center[S.player.capital], c = MAP.center[id];
  return Math.hypot(cap[0] - c[0], cap[1] - c[1]);
}

function updateRegions(d, dt) {
  const P = S.player, m = d.m, rate = 1 - Math.exp(-0.05 * dt);
  const capEth = S.regions[P.capital].eth;
  d.regs.forEach((r) => {
    if (r.id === P.capital) { r.loyalty = clamp(r.loyalty + (85 - r.loyalty) * rate, 0, 100); return; }
    const A = adminOf(r.id), sim = ethSim(r.eth, capEth), rfx = regionFx(r);
    const t = 52 + m.loyalty + sim * 20 + (P.legit - 50) * 0.3 + (P.cohesion - 50) * 0.3
      - Math.min(d.overext, 10) * 3.5 - adminDistance(r, m) * 1.1 + m.loyaltyCentral * (P.central - 40) * 0.3
      + A.loy + A.loyDiverse * (1 - sim) + rfx.loy + (typeof minorityLoyalty === "function" ? minorityLoyalty(sim) : 0);
    r.loyalty = clamp(r.loyalty + (clamp(t, 0, 100) - r.loyalty) * rate, 0, 100);
    if (r.loyalty < 18 && !S.cooldown["rebel_" + r.id] && chance(0.05 * (18 - r.loyalty) / 18 * (1 - P.wisdom / 160) * (typeof minorityRebelMult === "function" ? minorityRebelMult() : 1), dt)) {
      S.cooldown["rebel_" + r.id] = S.year + 40;
      queueEvent("rebellion", { region: r.id });
    }
  });
  for (const k in S.cooldown) if (S.cooldown[k] <= S.year) delete S.cooldown[k];
}

function updateReligionSpread(dt) {
  const P = S.player, key = P.religion.key;
  // AI faith spread for non-tribal states (independent of what the player believes)
  for (const id in S.polities) {
    const p = S.polities[id]; if (id === "P" || !p.alive || p.faith === "phi") continue;
    polityRegions(id).forEach((r) => { const cur = r.rels[p.faith] || 0; r.rels[p.faith] = cur + (0.7 - cur) * 0.01 * dt; normRels(r); });
  }
  if (key === "phi") return;
  if (typeof spreadFaithAbroad === "function") spreadFaithAbroad(dt);
  const fit = religionPhi(P.religion);
  const speed = 0.012 * (1 + P.alloc.ritual / 40) * (1 + fit / 40) * (P.factions.clergy.s / 60);
  playerRegions().forEach((r) => {
    const cur = r.rels[key] || 0;
    const target = r.id === P.capital ? 0.95 : 0.85;
    const nv = clamp(cur + (target - cur) * (1 - Math.exp(-Math.max(0.002, speed) * dt)), 0, 1);
    const delta = nv - cur; r.rels[key] = nv;
    // take share from other faiths proportionally
    const others = Object.keys(r.rels).filter((k) => k !== key); const os = others.reduce((a, k) => a + r.rels[k], 0);
    if (os > 0) others.forEach((k) => { r.rels[k] = Math.max(0, r.rels[k] - delta * (r.rels[k] / os)); });
  });
}
function normRels(r) { const t = Object.values(r.rels).reduce((a, b) => a + b, 0); if (t > 1.0001) for (const k in r.rels) r.rels[k] /= t; if (t < 0.9999) r.rels.phi = (r.rels.phi || 0) + (1 - t); }

/* ---------- Knowledge & research ---------- */
function techCost(id) {
  const t = DATA.TECHS[id];
  const ahead = Math.max(0, t.real - S.year - 150); // the first century and a half ahead costs little
  // being far ahead of the world gets steeply harder; a century or two is reachable, a millennium is not
  let c = t.cost * 1.7 * (1 + ahead / 400 + (ahead / 300) ** 2);
  if (S.player.histPace) { const a2 = Math.max(0, t.real - S.year - 3); c *= 1 + (a2 / 12) ** 2; } // near-historical pace (scenarios)
  if (neighborHasTech(id)) {
    const behind = S.year - t.real; // latecomers copy what already exists elsewhere, faster with more trade
    c *= 0.7 * clamp(1 - behind / 200, 0.25, 1) * (1 - S.player.trade / 250) * (t.real > 1400 && !S.player.contacts.west ? 1.15 : 1) * (typeof colonialTechMult === "function" ? colonialTechMult() : 1);
  }
  if (id === "bronze") { const res = new Set(playerRegions().flatMap((r) => REG[r.id].res)); if (res.has("copper")) c *= 0.85; if (res.has("tin")) c *= 0.85; }
  if (id === "iron" && playerRegions().some((r) => REG[r.id].res.includes("iron"))) c *= 0.8;
  if (id === "salt" && playerRegions().some((r) => REG[r.id].res.includes("salt"))) c *= 0.7;
  if (id === "script" && S.player.contacts.india) c *= 0.8;
  return Math.round(c);
}
function neighborHasTech(id) { return S.year >= DATA.TECHS[id].real; } // AI states have it by its historical date
/* v1.9: once every technology is known, knowledge pushes an open-ended frontier (each step: output and knowledge +3%) */
function frontierCost(lv) { return Math.round(30000 * 1.7 * Math.pow(1.18, lv)); }
function frontierGain(k) {
  const P = S.player; if (!P.frontier) P.frontier = { lv: 0, prog: 0 };
  P.frontier.prog += k;
  while (P.frontier.prog >= frontierCost(P.frontier.lv)) {
    P.frontier.prog -= frontierCost(P.frontier.lv); P.frontier.lv++;
    log(`${S.nation} ก้าวพ้นพรมแดนความรู้ขั้นที่ ${P.frontier.lv}`, "tech");
    if (P.frontier.lv % 5 === 0) addDivergence(`${S.nation} ก้าวพ้นพรมแดนความรู้ขั้นที่ ${P.frontier.lv}`);
  }
}
function setResearch(id) { if (!canResearch(id)) return false; S.player.research = id; return true; }
function canResearch(id) { const t = DATA.TECHS[id]; return !!t && !hasTech(id) && t.req.every(hasTech); }
function applyKnowledge(k) {
  const P = S.player;
  if (P.research && hasTech(P.research)) P.research = null;
  if (!P.research) nextResearch();
  if (!P.research) {
    if (S.year > 1900 && !Object.keys(DATA.TECHS).some(canResearch)) { frontierGain(k + P.knowledge); P.knowledge = 0; return; }
    P.knowledge += k; return;
  }
  const id = P.research;
  P.progress[id] = (P.progress[id] || 0) + k + P.knowledge; P.knowledge = 0;
  const cost = techCost(id);
  if (P.progress[id] >= cost) { P.knowledge = P.progress[id] - cost; delete P.progress[id]; grantTech(id); }
}
function grantTech(id) {
  const P = S.player, t = DATA.TECHS[id];
  if (P.techs.includes(id)) return;
  if (P.progress[id]) { P.knowledge += P.progress[id]; delete P.progress[id]; } // keep what was already learned
  P.techs.push(id); P.techYear[id] = S.year; if (P.research === id) P.research = null;
  if (t.unlock) P.contacts[t.unlock] = true;
  log(`${S.nation} ค้นพบ${t.name}`, "tech");
  const ahead = t.real - S.year;
  if (ahead >= 100) addDivergence(`${t.name} เกิดขึ้นเร็วกว่าประวัติศาสตร์ราว ${ahead.toLocaleString("th-TH")} ปี`);
  if (ahead > 300) P.shock = clamp(P.shock + Math.min(15, (ahead - 300) / 40), 0, 100); // the world is not ready for it
  queueToast(`ค้นพบ ${t.name}`);
  if (typeof sfx === "function") sfx("tech");
  if (!P.research) nextResearch();
}

/* ---------- Rulers, coups, succession ---------- */
function rulerLifecycle(dt, d) {
  const P = S.player, r = P.ruler;
  r.age += dt;
  r.regent = r.age < 16;
  const pDeath = 0.006 + Math.max(0, r.age - 42 - d.m.lifespan) * 0.0035;
  if (chance(pDeath, dt)) { succession("death"); return; }
  const term = { liberal: 8, athens: 6, rome: 5, party: 15, junta: 10 }[P.gov.source] || { election: 8, council: 12 }[P.gov.succession];
  if (term && S.year - r.since >= term * (r.ability >= 8 ? 2 : 1)) { succession("term"); return; }
  // whims
  const whims = r.traits.map((t) => DATA.TRAITS[t].whim).filter(Boolean);
  if (whims.length && !S.cooldown.whim && chance(0.02, dt)) {
    S.cooldown.whim = S.year + 25;
    const w = pick(whims);
    if (w === "war") { const tgt = attackTargets().filter((x) => { const o = S.polities[x.owner]; return o && o.tributeTo !== "P" && !(typeof dipNoWar === "function" && P.dip && dipNoWar(o.id)) && !(typeof atWarWith === "function" && P.cwars && atWarWith(o.id)); }).sort((a, b) => regionDefense(a.id) - regionDefense(b.id))[0]; if (tgt) queueEvent("whim_war", { region: tgt.id }); }
    else queueEvent("whim_" + w, {});
  }
}
function heirFor() { return (typeof dynHeir === "function" && dynHeir()) || makeRuler(); }
function succession(cause) {
  const P = S.player, old = P.ruler;
  const law = govOpt("succession", P.gov.succession);
  let crisis = law.crisis;
  if (law.crisisLowWisdom && P.wisdom < 35) crisis = law.crisisLowWisdom;
  crisis *= computeMods().crisis * (1 - P.legit / 150) * (1 - P.wisdom / 200);
  const heir = heirFor(), rival = (typeof dynRival === "function" && dynRival(heir)) || makeRuler(null, "ambitious");
  if (typeof dynCrisis === "function") crisis = clamp(crisis + dynCrisis(heir), 0, 0.95);
  log(`${rulerName(old)} ${cause === "death" ? "สิ้นชีวิต" : "พ้นจากอำนาจ"} หลังครองอำนาจ ${Math.max(1, S.year - old.since)} ปี`, "ruler");
  if (rng() < crisis) {
    queueEvent("succession_crisis", { heir, rival });
  } else {
    P.ruler = heir; heir.since = S.year;
    if (typeof dynOnNewRuler === "function") dynOnNewRuler(heir, old);
    queueEvent("new_ruler", { heir }, true);
  }
}
function checkCoup(dt, d) {
  const P = S.player, F = P.factions;
  if (S.cooldown.coup) return;
  let p = 0, worst = null, ws = 0;
  for (const k in F) {
    const f = F[k]; if (f.p < 12 || f.s >= 35) continue;
    const v = ((35 - f.s) / 35) * (f.p / 100) * 0.06;
    p += v; if (v > ws) { ws = v; worst = k; }
  }
  p *= d.m.coup * diff().bad * (1 - P.wisdom / 140) * (1 - P.legit / 200) * (P.ruler.traits.includes("paranoid") ? 0.7 : 1);
  if (worst && chance(p, dt)) { S.cooldown.coup = S.year + 20; queueEvent("coup", { faction: worst }); }
}

/* ---------- Random events ---------- */
const DIFFICULTY = {
  easy:   { name: "ง่าย", desc: "ป้องกันเมืองได้ดีขึ้น 40% อิทธิพลขวัญฟื้นเร็วขึ้น ภัยและรัฐประหารน้อยลง", def: 1.4, regen: 1.3, bad: 0.7 },
  normal: { name: "ปกติ", desc: "ตามที่ออกแบบไว้", def: 1, regen: 1, bad: 1 },
  hard:   { name: "ยาก", desc: "ป้องกันเมืองได้น้อยลง 20% อิทธิพลขวัญฟื้นช้าลง ภัยและรัฐประหารบ่อยขึ้น", def: 0.8, regen: 0.85, bad: 1.3 },
};
function diff() { return DIFFICULTY[S.difficulty] || DIFFICULTY.normal; }
function badMult() { return (1 - S.player.wisdom / 140) * diff().bad; }
function randomEvents(dt, d) {
  const P = S.player, m = d.m;
  const roll = (key, p, cd) => { if (S.cooldown[key]) return false; if (chance(p, dt)) { S.cooldown[key] = S.year + cd; return true; } return false; };
  if (roll("drought", 0.012 * badMult() * m.famine * (typeof hzdChance === "function" ? hzdChance("drought") : 1), 30)) queueEvent("drought", {});
  if (roll("epidemic", 0.008 * badMult() * m.epidemic * (typeof hzdChance === "function" ? hzdChance("epidemic") : 1), 40)) queueEvent("epidemic", {});
  if (roll("harvest", 0.012, 25)) queueEvent("harvest", {}, true);
  if (roll("genius", 0.006 + P.wisdom / 6000, 40)) queueEvent("genius", { kind: pick(["inventor", "sage", "general", "merchant"]) });
  if (roll("omen", 0.006, 50)) queueEvent("omen", {});
  if (roll("raid", 0.01 * badMult(), 30) && d.nReg > 1) queueEvent("hill_raid", {});
  if (P.shock > 35 && roll("shockfx", 0.03, 20)) queueEvent("shock", {});
  if (S.year > -400 && roll("traders", 0.008 + P.trade / 3000, 30)) queueEvent("foreign_traders", {});
  if (roll("factiondemand", 0.01, 30)) {
    const F = P.factions; const unhappy = Object.keys(F).filter((k) => F[k].p > 12 && F[k].s < 45);
    if (unhappy.length) queueEvent("faction_demand", { faction: pick(unhappy) });
  }
}

/* ---------- AI ---------- */
function attackTargets() {
  const out = new Set();
  playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { if (S.regions[o].owner !== "P") out.add(o); }));
  return [...out].map((id) => S.regions[id]);
}
function regionDefense(id) {
  const r = S.regions[id], st = REG[id];
  const terr = DATA.TERRAIN[st.terrain].def;
  if (r.owner === "P") {
    const d = derived();
    return (armyPower(d) * 0.75 + r.pop / 1000 * 0.15) * terr * (1 + d.m.defense + regionFx(r).def) * diff().def;
  }
  const pol = S.polities[r.owner];
  const share = pol.type === "tribe" ? 0.9 : 0.5;
  return (polityPower(r.owner) * share + r.pop / 1000 * 0.12) * terr;
}
function battleOdds(att, def) { const a = Math.pow(Math.max(att, 0.01), 1.6), b = Math.pow(Math.max(def, 0.01), 1.6); return a / (a + b); }

function transferRegion(id, newOwner, loyalty = 30) {
  const r = S.regions[id], old = r.owner;
  r.owner = newOwner; r.loyalty = loyalty;
  if ((old === "P" || newOwner === "P") && typeof ensureProvinces === "function") ensureProvinces();
  if (old === "P" || newOwner === "P") (S.player.cwars || []).forEach((w) => { if (old === "P" && w.esieges) w.esieges = w.esieges.filter((x) => x.r !== id); if (newOwner === "P" && w.sieges) w.sieges = w.sieges.filter((x) => x.r !== id); }); // keep provinces in step with the map (a reload would do the same)
  if (newOwner !== "P") r.projs = [];
  if (newOwner !== "P" && S.polities[newOwner] && !S.polities[newOwner].alive) { const np = S.polities[newOwner]; np.alive = true; np.tributeTo = null; np.rel = 0; np.home = id; }
  if (old === "P" && newOwner === "japan" && S.year >= 1931 && S.year < 1945) { if (!S.ww2prev) S.ww2prev = {}; if (S.ww2prev[id] === undefined) S.ww2prev[id] = "P"; }
  if (old !== "P" && S.polities[old] && polityRegions(old).length === 0 && !(S.player.gwar && (S.player.gwar.enemies || []).includes(old))) { // a power at war with us lives on beyond the map
    S.polities[old].alive = false;
    if (S.player.tributeTo === old) S.player.tributeTo = null;
    for (const pid in S.polities) if (S.polities[pid].tributeTo === old) S.polities[pid].tributeTo = null;
  }
  if (old === "P" && id === S.player.capital) {
    S.player.stab = clamp(S.player.stab - 15, 0, 100); S.player.legit = clamp(S.player.legit - 10, 0, 100);
    const rest = playerRegions(); if (rest.length) { S.player.capital = rest.sort((a, b) => b.pop - a.pop)[0].id; log(`ย้ายศูนย์กลางไป${REG[S.player.capital].name}`, "war"); }
    else gameOver("ถูกกลืนหายไปจากแผ่นดิน");
  }
}

function aiTurn(dt) {
  const P = S.player;
  for (const id in S.polities) {
    const pol = S.polities[id];
    if (id === "P" || !pol.alive) continue;
    // relation drift
    const home = S.regions[pol.home] || polityRegions(id)[0]; if (!home) { pol.alive = false; continue; }
    const base = ethSim(home.eth, S.regions[P.capital].eth) * 18 - (pol.type === "empire" ? 12 : 0) + (typeof dipRelBonus === "function" && P.dip ? dipRelBonus(id) : 0);
    pol.rel = clamp(pol.rel + (base - pol.rel) * (1 - Math.exp(-0.01 * dt)), -100, 100);
    if (pol.tributeTo === "P") continue;
    const mine = polityRegions(id); if (!mine.length) continue;
    if (!chance(pol.aggr * 0.012 / (1 + mine.length / 12), dt)) continue; // big empires expand more slowly
    const cand = new Set();
    mine.forEach((r) => MAP.adj[r.id].forEach((o) => { if (S.regions[o].owner !== id) cand.add(o); }));
    if (!cand.size) continue;
    const pref = pol.targets ? [...cand].filter((c) => pol.targets.includes(c)) : [];
    const tgtId = pref.length ? pick(pref) : pick([...cand]);
    const tgt = S.regions[tgtId];
    if (tgt.owner === "P") {
      if (P.tributeTo === id || pol.rel > 25 || (P.flags.yuanTribute && (id === "yuan" || id === "mongol"))) continue;
      if (pol.tag === "west" && S.year >= 1800) continue; // colonial powers act through ultimatums
      if (S.cooldown["inv_" + id]) continue;
      if (typeof dipNoWar === "function" && P.dip && dipNoWar(id)) continue;
      if (typeof atWarWith === "function" && P.cwars && atWarWith(id)) continue; // the war system handles it
      const att = polityPower(id) * 0.8;
      if (att < regionDefense(tgtId) * 0.7) continue;
      S.cooldown["inv_" + id] = S.year + 35;
      if (!(typeof cwAIDeclare === "function" && cwAIDeclare(id, tgtId))) queueEvent("invasion", { polity: id, region: tgtId });
      continue;
    }
    const owner = S.polities[tgt.owner];
    if (owner && owner.tributeTo === id) continue;
    if (owner && owner.tributeTo === "P" && pol.rel > -30) continue;
    if (typeof dipAIAllied === "function" && P.dip && dipAIAllied(id, tgt.owner)) continue;
    if (typeof dipAllyAttacked === "function" && P.dip && dipAllyAttacked(id, tgt.owner, tgtId)) continue;
    const att = polityPower(id) * 0.8, def = regionDefense(tgtId) * (typeof dipAIDefMult === "function" && P.dip ? dipAIDefMult(tgt.owner, id) : 1);
    if (rng() < battleOdds(att, def)) {
      const wasVassal = owner && owner.tributeTo === "P";
      transferRegion(tgtId, id, 35);
      tgt.pop *= 0.92;
      if (wasVassal || DATA.THAI_LAND.includes(tgtId) || pol.type !== "tribe") log(`${pol.name} ยึด${REG[tgtId].name}`, "war");
      if (wasVassal) { pol.rel -= 20; }
    }
  }
}

/* ---------- Spawning historical polities ---------- */
function spawnPolity(o) {
  const id = o.id;
  if (!S.polities[id]) {
    const n = Object.keys(S.polities).length;
    S.polities[id] = { id, name: o.name, type: o.type || "kingdom", color: o.color || polityColor(n + 3), aggr: o.aggr || 0.5, rel: o.rel || -5, tributeTo: null, alive: true, milMult: o.milMult || 1.3, faith: o.faith || "phi", home: o.regions[0], targets: o.targets || null, tag: o.tag || null, basePower: o.basePower || 0, born: S.year };
  } else {
    const p = S.polities[id];
    if (!p.alive) { p.tributeTo = null; p.rel = o.rel !== undefined ? o.rel : 0; } // a revived polity starts with no old allegiances
    Object.assign(p, { alive: true, name: o.name, aggr: o.aggr || p.aggr, targets: o.targets || p.targets });
    ["type", "milMult", "faith", "tag", "basePower"].forEach((k) => { if (o[k] !== undefined) p[k] = o[k]; });
  }
  const blocked = [];
  o.regions.forEach((rid) => {
    const r = S.regions[rid];
    if (r.owner === id) return;
    if (r.owner === "P") { blocked.push(rid); return; }
    const own = S.polities[r.owner];
    if (own && own.tributeTo === "P" && o.respectPlayerVassals !== false) { blocked.push(rid); return; }
    transferRegion(rid, id, 50);
  });
  return blocked;
}
function renamePolityOwning(oldId, newId, name, extra = {}) {
  const regs = polityRegions(oldId).map((r) => r.id);
  if (!regs.length) return [];
  const p = S.polities[oldId];
  // remember who served whom before the old polity dies inside spawnPolity/transferRegion
  const playerServed = S.player.tributeTo === oldId;
  const servants = Object.keys(S.polities).filter((pid) => pid !== oldId && S.polities[pid].tributeTo === oldId);
  const ownLord = p.tributeTo, rel = p.rel;
  spawnPolity({ id: newId, name, type: extra.type || p.type, aggr: extra.aggr ?? p.aggr, milMult: extra.milMult ?? p.milMult, faith: extra.faith || p.faith, regions: regs, targets: extra.targets, tag: extra.tag || p.tag, color: p.color, basePower: extra.basePower ?? p.basePower });
  const np = S.polities[newId];
  if (oldId !== newId) {
    if (playerServed) S.player.tributeTo = newId;
    servants.forEach((pid) => { if (S.polities[pid]) S.polities[pid].tributeTo = newId; });
    if (ownLord && ownLord !== newId && (ownLord === "P" || (S.polities[ownLord] && S.polities[ownLord].alive))) np.tributeTo = ownLord;
    if (ownLord === "P") np.rel = Math.max(np.rel, rel);
  }
  return regs;
}
/* Rename only a small local polity; if the region is held by a bigger state, the new polity takes just that region */
function renameLocal(rid, newId, name, extra = {}) {
  const r = S.regions[rid]; if (!r || r.owner === "P") return [];
  const own = S.polities[r.owner];
  if (own && own.tributeTo === "P") return []; // the player's vassal keeps its own identity
  if (own && (own.type === "tribe" || own.type === "chiefdom") && polityRegions(own.id).length <= 2) return renamePolityOwning(own.id, newId, name, extra);
  spawnPolity(Object.assign({ id: newId, name, type: extra.type || "kingdom", regions: [rid] }, extra, { regions: [rid] }));
  if (S.polities[newId]) S.polities[newId].home = rid;
  return [rid];
}
function isChinese(id) { const p = S.polities[id]; return p && p.tag === "china"; }
function isWestern(id) { const p = S.polities[id]; return p && p.tag === "west"; }

/* ---------- Event queue ---------- */
/* ---------- v1.18: module hooks (world modules register here; see MODULE_API.md) ---------- */
const MODS = [], I18N_MOD = {}, GUIDE_MOD = [];
function modHook(name, ...a) { const out = []; for (const m of MODS) { const f = m[name]; if (typeof f !== "function") continue; const v = f(...a); if (v !== undefined && v !== null) out.push(v); } return out; }
function modList(name, ...a) { return modHook(name, ...a).flat(); }
function queueEvent(def, params, minor = false) { S.queue.push({ def, params, minor }); }
let toastSink = [];
function queueToast(t) { toastSink.push(t); }

/* ---------- Effects ---------- */
function applyFx(fx) {
  if (!fx) return;
  const P = S.player;
  const keys = ["legit", "stab", "central", "wisdom", "cohesion", "shock", "weariness"];
  keys.forEach((k) => { if (fx[k]) P[k] = clamp(P[k] + fx[k], 0, 100); });
  if (fx.treasury) P.treasury = Math.max(0, P.treasury + fx.treasury);
  if (fx.influence) P.influence = clamp(P.influence + fx.influence, 0, 100);
  if (fx.tp) P.tp = Math.max(0, P.tp + fx.tp);
  if (fx.knowledge) applyKnowledge(fx.knowledge);
  if (fx.trade) P.trade = clamp(P.trade + fx.trade, 0, 100);
  if (fx.popPct) playerRegions().forEach((r) => { r.pop = Math.max(300, r.pop * (1 + fx.popPct / 100)); });
  if (fx.loyalty) playerRegions().forEach((r) => { r.loyalty = clamp(r.loyalty + fx.loyalty, 0, 100); });
  if (fx.fac) for (const k in fx.fac) if (P.factions[k]) P.factions[k].s = clamp(P.factions[k].s + fx.fac[k], 0, 100);
  if (fx.contact) P.contacts[fx.contact] = true;
  if (fx.flag) P.flags[fx.flag] = true;
  if (fx.obedience) P.ruler.obedience = clamp(P.ruler.obedience + fx.obedience, 5, 95);
}
function fxText(fx) {
  if (!fx) return "";
  const L = { legit: "ชอบธรรม", stab: "เสถียรภาพ", central: "รวมศูนย์", wisdom: "ปัญญา", cohesion: "กลมเกลียว", shock: "ตกใจล้ำยุค", weariness: "เหนื่อยล้าจากศึก", treasury: "ทรัพย์", influence: "อิทธิพลขวัญ", tp: "แต้มกาลเวลา", knowledge: "ความรู้", trade: "การค้า", popPct: "ประชากร %", loyalty: "ภักดี", obedience: "เชื่อฟัง" };
  const parts = [];
  for (const k in L) if (fx[k] && Math.abs(fx[k]) >= 0.5) parts.push(`${L[k]} ${fx[k] > 0 ? "+" : ""}${Math.round(fx[k])}`);
  if (fx.fac) for (const k in fx.fac) parts.push(`${DATA.FACTIONS[k].short} ${fx.fac[k] > 0 ? "+" : ""}${Math.round(fx.fac[k])}`);
  return parts.join(" · ");
}

/* ---------- Player actions ---------- */
function landSteps(id, max) {
  let frontier = new Set(playerRegions().map((r) => r.id)); const seen = new Set(frontier);
  for (let s = 1; s <= max; s++) {
    const next = new Set();
    frontier.forEach((f) => MAP.adj[f].forEach((n) => { if (!seen.has(n)) { seen.add(n); next.add(n); } }));
    if (next.has(id)) return s;
    frontier = next;
  }
  return Infinity;
}
function reachOf(id) {
  const P = S.player; const mine = playerRegions(); const m = computeMods();
  const steps = landSteps(id, Math.max(2, m.landReach));
  if (steps <= Math.max(1, m.landReach)) return "land";
  const near2 = steps <= 2;
  const seaRange = m.seaRange;
  const bySea = seaRange && MAP.coastal[id] && mine.some((r) => MAP.coastal[r.id] && (MAP.seaDist[r.id][id] ?? 99) <= seaRange);
  if (bySea) return "sea";
  if (near2) return "near";
  if (m.airReach) return "air";
  return null;
}
function obeyChance(dream) { const d = derived(); return clamp(d.obedience / 100 + 0.25 + (dream ? 0.35 : 0), 0.1, 0.98); }
function obeyCheck(dream) {
  if (dream) { if (S.player.influence < 10) return { ok: false, blocked: true, msg: "อิทธิพลขวัญไม่พอสำหรับเข้าฝัน" }; S.player.influence -= 10; S.player.ruler.dream = 15; }
  if (rng() < obeyChance(dream)) return { ok: true };
  log(`${rulerName(S.player.ruler)}ไม่ยอมทำตามเสียงขวัญ`, "ruler");
  return { ok: false, refused: true, msg: `${rulerName(S.player.ruler)} ไม่ยอมทำตาม` };
}

function actionInfo(regionId) {
  const r = S.regions[regionId], P = S.player, reach = reachOf(regionId);
  const owner = r.owner, pol = S.polities[owner];
  const out = [];
  if (owner === "P") {
    out.push({ id: "rouse", label: "ปลุกขวัญเมือง", cost: "อิทธิพล 8", ok: P.influence >= 8, hint: "ภักดี +15" });
    if (regionId !== P.capital) out.push({ id: "capital", label: "ตั้งเป็นเมืองหลวง", cost: `อิทธิพล 15 ทรัพย์ ${capitalCost()}`, ok: P.influence >= 15 && P.treasury >= capitalCost(), hint: "ชอบธรรม −5 ผู้ปกครองต้องยอม", major: true });
    if (regionId !== P.capital) out.push({ id: "release", label: "ปล่อยเป็นเมืองบริวาร", cost: "—", ok: true, hint: "ลดภาระการปกครอง ยังได้บรรณาการ" });
    out.push(...modList("ownActions", regionId));
    return out;
  }
  if (!pol) return out;
  if (typeof relActions === "function") out.push(...relActions(regionId));
  out.push(...modList("regionActions", regionId));
  const isV = pol.tributeTo === "P";
  const big = pol.type !== "tribe";
  const diplo = reach !== null;
  const land = reach === "land" || (reach === "sea" && hasTech("monsoon"));
  if (isV) {
    out.push({ id: "integrate", label: "ผนวกรวมเป็นหนึ่งเดียว", cost: "อิทธิพล 10", ok: P.influence >= 10 && P.central >= 12, hint: "ต้องรวมศูนย์ 12+ โอกาสขึ้นกับไมตรี" });
    out.push({ id: "gift", label: "ส่งของกำนัล", cost: "ทรัพย์ 15", ok: P.treasury >= 15, hint: "ไมตรี +" });
    return out;
  }
  const cdG = S.cooldown["gift_" + pol.id], cdU = S.cooldown["unite_" + pol.id];
  out.push({ id: "gift", label: "ส่งของกำนัล", cost: "ทรัพย์ 15", ok: diplo && P.treasury >= 15 && !cdG, hint: cdG ? `ส่งได้อีกครั้ง ${fmtYear(cdG)}` : "ไมตรี +12–22" });
  out.push({ id: "rite", label: "ร่วมพิธีเลี้ยงผี", cost: "อิทธิพล 6", ok: diplo && P.influence >= 6, hint: "ได้ผลดีถ้านับถือผีเหมือนกัน" });
  out.push({ id: "marry", label: "ดองสายสัมพันธ์ด้วยการแต่งงาน", cost: "ทรัพย์ 25 อิทธิพล 8", ok: diplo && P.treasury >= 25 && P.influence >= 8 && pol.rel >= 15, hint: "ต้องมีไมตรี 15+" });
  if (!big) out.push({ id: "unite", label: "ชักชวนรวมเผ่า", cost: "อิทธิพล 12", ok: diplo && P.influence >= 12 && pol.rel >= 40 && !cdU, hint: cdU ? `ชวนได้อีกครั้ง ${fmtYear(cdU)}` : "ต้องมีไมตรี 40+", odds: diplo ? uniteOdds(regionId) : 0 });
  if (pol.id !== P.tributeTo) out.push({ id: "vassal", label: "เรียกให้ส่งบรรณาการ", cost: "อิทธิพล 8", ok: diplo && P.influence >= 8 && !(S.cooldown["vas_" + pol.id] > S.year), hint: "ต้องมีกำลังเหนือกว่ามาก", odds: diplo ? vassalOdds(regionId) : 0, major: true });
  const needWar = (pol.type === "kingdom" || pol.type === "empire") && typeof atWarWith === "function";
  if (needWar && !atWarWith(pol.id)) {
    const di = declareInfo(regionId);
    if (di) out.push({ id: "declare", label: "ประกาศสงคราม", cost: "อิทธิพล 5", ok: di.ok, hint: di.why || `${di.pact ? "ผิดสัญญา! ชอบธรรม −15 · " : ""}ทัพเรา ${Math.round(armyPower())} ต่อ ${Math.round(polityPower(pol.id))}${armyPower() < polityPower(pol.id) * 0.6 ? " (เสี่ยงมาก)" : ""} · ล้อมเมืองทีละแห่ง`, major: true });
  } else {
    out.push({ id: "attack", label: "ยกทัพตี", cost: "ทรัพย์ 10", ok: land && P.treasury >= 10, hint: land ? "" : "ต้องมีพรมแดนติดกัน (หรือเดินเรือตามมรสุมได้)", odds: land ? battleOdds(armyPower(), regionDefense(regionId)) : 0, major: true });
  }
  if (needWar && atWarWith(pol.id)) { const w = warWith(pol.id); const inT = siegeTargets(w).includes(regionId); out.push({ id: "siege", label: "ล้อมเมือง", cost: "—", ok: inT && w.sieges.length < maxFronts(w), hint: !inT ? (w.sieges.some((s) => s.r === regionId) ? "กำลังล้อมอยู่" : "ต้องติดพรมแดน หรือคุมทะเลได้") : `แนวรบ ${w.sieges.length}/${maxFronts(w)} · เร็วราว ${Math.round(siegeRate(w, regionId, true))}%/ปี` }); }
  out.push({ id: "raid", label: "กวาดต้อนผู้คน", cost: "ทรัพย์ 8", ok: land && P.treasury >= 8, hint: "ได้คนมาแต่ไม่ได้เมือง", odds: land ? battleOdds(armyPower() * 1.25, regionDefense(regionId)) : 0, major: true });
  if (typeof expActions === "function") out.push(...expActions(regionId));
  if (big && isChinese(owner) && P.contacts.china && !P.flags.jimkong) out.push({ id: "jimkong", label: "จิ้มก้อง (ส่งเครื่องราชบรรณาการเพื่อค้าขาย)", cost: "ทรัพย์ 30", ok: P.treasury >= 30, hint: "การค้า + ชอบธรรม + ไม่เสียเอกราช" });
  return out;
}
function uniteOdds(id) {
  const P = S.player, r = S.regions[id], pol = S.polities[r.owner], d = derived();
  const ratio = armyPower(d) / (armyPower(d) + polityPower(r.owner) + 0.01);
  const sim = ethSim(r.eth, S.regions[P.capital].eth);
  return clamp(0.12 + pol.rel / 220 + (ratio - 0.5) * 0.45 + sim * 0.2 + P.legit / 400 + d.phiFit / 220 - d.overext * 0.08, 0.03, 0.95);
}
function vassalOdds(id) {
  const r = S.regions[id], pol = S.polities[r.owner];
  const ratio = armyPower() / (polityPower(r.owner) + 0.01);
  return clamp(0.1 + (ratio - 1.6) * 0.2 + pol.rel / 300 + (pol.type === "tribe" ? 0.05 : -0.15) - vassals().length * 0.07, 0.02, 0.85);
}

function doAction(regionId, act, opts = {}) {
  const P = S.player, r = S.regions[regionId], pol = S.polities[r.owner], st = REG[regionId];
  const res = (ok, msg) => { log(msg, ok ? "good" : "bad"); return { ok, msg }; };
  const info = actionInfo(regionId).find((a) => a.id === act);
  if (!info || !info.ok) return { ok: false, blocked: true, msg: info ? (info.hint || "ตอนนี้ทำไม่ได้") : "ตอนนี้ทำไม่ได้" };
  switch (act) {
    case "rouse": if (P.influence < 8) return { ok: false, blocked: true, msg: "อิทธิพลไม่พอ" }; P.influence -= 8; r.loyalty = clamp(r.loyalty + 15, 0, 100); return res(true, `ปลุกขวัญเมือง${st.name} ความภักดีเพิ่มขึ้น`);
    case "capital": {
      if (P.influence < 15 + (opts.dream ? 10 : 0) || P.treasury < capitalCost()) return { ok: false, blocked: true, msg: opts.dream ? "อิทธิพลไม่พอสำหรับเข้าฝันและย้ายเมืองหลวง (ต้องใช้ 25)" : "อิทธิพลหรือทรัพย์ไม่พอ" };
      const o = obeyCheck(opts.dream); if (!o.ok) return { ok: false, msg: o.msg, refused: o.refused, blocked: o.blocked };
      const cost = capitalCost(); P.influence -= 15; P.treasury -= cost;
      const old = P.capital; P.capital = regionId; P.legit = clamp(P.legit - 5, 0, 100); r.loyalty = Math.max(r.loyalty, 70);
      ensureProvinces(); const pv = provOf(regionId); if (pv) pv.seat = regionId;
      if (REG[old]) log(`ย้ายเมืองหลวงจาก${REG[old].name}`, "gov");
      return res(true, `ตั้ง${st.name}เป็นเมืองหลวง`);
    }
    case "release": {
      const nid = "t_" + regionId; spawnPolity({ id: nid, name: REG[regionId].tribe, type: "tribe", regions: [], aggr: 0.1, milMult: 1 });
      transferRegion(regionId, nid, 60); // spawnPolity never takes player land by itself
      S.polities[nid].tributeTo = "P"; S.polities[nid].rel = 45; S.polities[nid].home = regionId;
      return res(true, `ปล่อย${st.name}เป็นเมืองบริวาร`);
    }
    case "gift": {
      P.treasury -= 15; S.cooldown["gift_" + pol.id] = S.year + 6; const sim = ethSim(r.eth, S.regions[P.capital].eth);
      const g = 12 + sim * 10; pol.rel = clamp(pol.rel + g, -100, 100);
      return res(true, `ส่งของกำนัลถึง${pol.name} ไมตรี +${Math.round(g)}`);
    }
    case "rite": {
      P.influence -= 6; const same = pol.faith === "phi" && (P.religion.base === "phi" || P.religion.syncretic);
      const g = 8 + (same ? 10 : 0); pol.rel = clamp(pol.rel + g, -100, 100);
      return res(true, `ร่วมพิธีเลี้ยงผีกับ${pol.name} ไมตรี +${g}`);
    }
    case "marry": {
      P.treasury -= 25; P.influence -= 8; pol.rel = clamp(pol.rel + 22, -100, 100);
      if (pol.type === "tribe" && rng() < 0.18 && armyPower() > polityPower(r.owner)) { annex(pol.id, 65); return res(true, `การแต่งงานเชื่อม${pol.name}เข้ากับ${S.nation}เป็นหนึ่งเดียว`); }
      return res(true, `ดองสายสัมพันธ์กับ${pol.name} ไมตรี +22`);
    }
    case "unite": {
      P.influence -= 12; S.cooldown["unite_" + pol.id] = S.year + 15; const p = uniteOdds(regionId);
      if (rng() < p) { annex(pol.id, 62); return res(true, `${pol.name} ยอมรวมเข้ากับ${S.nation}`); }
      pol.rel -= 12; return res(false, `${pol.name} ปฏิเสธการรวมเผ่า`);
    }
    case "vassal": {
      if (pol.id === P.tributeTo) return { ok: false, blocked: true, msg: "เป็นเจ้าเหนือหัวของเราอยู่ ต้องประกาศอิสรภาพก่อน" };
      if (P.influence < 8 + (opts.dream ? 10 : 0)) return { ok: false, blocked: true, msg: opts.dream ? "อิทธิพลไม่พอสำหรับเข้าฝันและเรียกบรรณาการ (ต้องใช้ 18)" : "อิทธิพลไม่พอ" };
      const o = obeyCheck(opts.dream); if (!o.ok) return { ok: false, msg: o.msg, refused: o.refused, blocked: o.blocked };
      P.influence -= 8; const p = vassalOdds(regionId);
      if (rng() < p) { pol.tributeTo = "P"; pol.rel = clamp(pol.rel - 5, -100, 100); return res(true, `${pol.name} ยอมส่งบรรณาการ เป็นเมืองบริวารของ${S.nation}`); }
      pol.rel -= 20; S.cooldown["vas_" + pol.id] = S.year + 10; return res(false, `${pol.name} ปฏิเสธและมองเราเป็นศัตรู`);
    }
    case "attack": case "raid": {
      const o = obeyCheck(opts.dream); if (!o.ok) return { ok: false, msg: o.msg, refused: o.refused, blocked: o.blocked };
      P.treasury -= act === "attack" ? 10 : 8;
      const betray = typeof dipBetray === "function" ? dipBetray(pol.id) : "";
      if (betray) queueToast(betray.replace(" · ", ""));
      const att = armyPower() * (act === "raid" ? 1.25 : 1), def = regionDefense(regionId);
      const p = battleOdds(att, def), win = rng() < p;
      P.weariness = clamp(P.weariness + (win ? 10 : 18), 0, 100);
      neighborsOf(regionId).forEach((pid) => { if (pid !== "P" && S.polities[pid] && pid !== r.owner) S.polities[pid].rel -= 4; });
      if (win) {
        pol.rel -= 30;
        if (act === "attack") {
          r.pop *= 0.9; const nm = pol.name, wr = typeof warWith === "function" ? warWith(pol.id) : null; annexRegion(regionId, 25); if (wr) { wr.taken.push(regionId); wr.sieges = wr.sieges.filter((s) => s.r !== regionId); }
          return res(true, `ทัพ${S.nation}ตี${st.name}ของ${nm}แตก (โอกาส ${pct(p)}%)`);
        }
        const moved = r.pop * 0.25; r.pop -= moved; const cap = S.regions[P.capital];
        mixEth(cap, r.eth, moved); cap.pop += moved; pol.rel -= 15;
        return res(true, `กวาดต้อนผู้คน ${fmtPop(moved)} คนจาก${st.name}มาไว้ที่${REG[P.capital].name}`);
      }
      playerRegions().forEach((x) => { x.pop *= 0.985; }); P.legit = clamp(P.legit - 6, 0, 100); pol.rel -= 15;
      return res(false, `ทัพ${S.nation}แตกพ่ายที่${st.name} (โอกาส ${pct(p)}%)`);
    }
    case "declare": {
      const di = declareInfo(regionId); if (!di || !di.ok) return { ok: false, blocked: true, msg: di ? di.why : "ประกาศสงครามไม่ได้" };
      const o = obeyCheck(opts.dream); if (!o.ok) return { ok: false, msg: o.msg, refused: o.refused, blocked: o.blocked };
      P.influence -= 5; declareWar(pol.id, "P");
      const w = warWith(pol.id); if (w && siegeTargets(w).includes(regionId)) startSiege(w, regionId);
      return res(true, `ประกาศสงครามกับ${pol.name} เริ่มล้อม${st.name}`);
    }
    case "siege": {
      const w = warWith(pol.id); if (!w) return { ok: false, blocked: true, msg: "ไม่ได้อยู่ในสงคราม" };
      const r2 = startSiege(w, regionId); return r2.ok ? res(true, r2.msg) : { ok: false, blocked: true, msg: r2.why };
    }
    case "integrate": {
      P.influence -= 10; const p = clamp(0.35 + pol.rel / 200 + P.central / 200, 0.05, 0.95);
      if (rng() < p) { annex(pol.id, 58); return res(true, `${pol.name} ผนวกรวมเป็นส่วนหนึ่งของ${S.nation}`); }
      pol.rel -= 10; return res(false, `${pol.name} ยังไม่พร้อมผนวกรวม`);
    }
    case "jimkong": {
      P.treasury -= 30; P.flags.jimkong = true; pol.rel = clamp(pol.rel + 30, -100, 100); P.legit = clamp(P.legit + 4, 0, 100);
      return res(true, `ส่งคณะทูตจิ้มก้องไปยัง${pol.name} เปิดการค้ากับจีน`);
    }
  }
  for (const m of MODS) if (typeof m.doAction === "function") { const ex = m.doAction(regionId, act, opts); if (ex) return ex; }
  if (typeof expDoAction === "function") { const ex = expDoAction(regionId, act, opts); if (ex) return ex; }
  return { ok: false, msg: "ทำไม่ได้" };
}
function neighborsOf(regionId) { return [...new Set([...MAP.adj[regionId]].map((o) => S.regions[o].owner))]; }
function mixEth(target, srcEth, amount) {
  const tot = target.pop + amount;
  const mix = {};
  for (const e in target.eth) mix[e] = (target.eth[e] * target.pop) / tot;
  for (const e in srcEth) mix[e] = (mix[e] || 0) + (srcEth[e] * amount) / tot;
  target.eth = mix;
}
function annexRegion(id, loyalty) {
  const old = S.regions[id].owner;
  transferRegion(id, "P", loyalty);
  const r = S.regions[id];
  if (r.rels[S.player.religion.key] === undefined) r.rels[S.player.religion.key] = 0;
  if (S.polities[old] && !S.polities[old].alive && S.polities[old].type !== "tribe") addDivergence(`${S.nation} ทำลาย${S.polities[old].name}`);
}
function annex(polId, loyalty) { polityRegions(polId).forEach((r) => annexRegion(r.id, loyalty)); S.polities[polId].alive = false; }

function dreamRuler() {
  const P = S.player; if (P.influence < 10) return false;
  P.influence -= 10; P.ruler.dream = 20; log(`ขวัญแผ่นดินเข้าฝัน${rulerName(P.ruler)}`, "ruler"); return true;
}
function declareIndependence() {
  const P = S.player, o = P.tributeTo; if (!o) return null;
  const pol = S.polities[o]; P.tributeTo = null; pol.rel -= 40; P.legit = clamp(P.legit + 6, 0, 100);
  log(`${S.nation} ประกาศอิสรภาพจาก${pol.name}`, "gov");
  const border = playerRegions().filter((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === o));
  if (border.length && pol.alive) {
    const tgt = border.sort((a, b) => regionDefense(a.id) - regionDefense(b.id))[0].id;
    if (typeof declareWar === "function" && pol.type !== "tribe" && pol.type !== "chiefdom") { const w = declareWar(o, o); if (w) w.esieges.push({ r: tgt, prog: 0, y: S.year }); }
    else { delete S.cooldown["inv_" + o]; queueEvent("invasion", { polity: o, region: tgt }); }
  }
  return pol.name;
}

function setAlloc(k, v) {
  const A = S.player.alloc; v = clamp(Math.round(v), 0, 100);
  const others = Object.keys(A).filter((x) => x !== k);
  const rest = 100 - v; const sum = others.reduce((a, x) => a + Math.max(0, A[x]), 0);
  const raw = others.map((x) => (sum ? Math.max(0, A[x]) / sum : 1 / others.length) * rest);
  const fl = raw.map(Math.floor); let left = rest - fl.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  A[k] = v; others.forEach((x, i) => { A[x] = fl[i]; });
}

/* ---------- Government reform ---------- */
function yearsAhead(origin) { return Math.max(0, origin - S.year); }
function govOdds(cat, id) {
  const P = S.player, o = govOpt(cat, id), d = derived();
  const parts = [];
  let p = 0.5;
  const newGov = { ...P.gov, [cat]: id };
  const phi = phiFitOf(newGov, P.religion);
  const phiPart = (o.phi + (o.phiIf && ((o.phiIf.doctrine && P.religion.doctrines.includes(o.phiIf.doctrine)) || (o.phiIf.base && P.religion.base === o.phiIf.base)) ? o.phiIf.bonus : 0)) / 100;
  p += phiPart; parts.push(["เข้ากับวัฒนธรรมผี", phiPart]);
  let sup = 0; for (const k in o.fac || {}) sup += (P.factions[k].p / 100) * o.fac[k];
  const supPart = sup / 60; p += supPart; parts.push(["แรงหนุนจากกลุ่มอำนาจ", supPart]);
  const req = o.req || {};
  let def = 0;
  if (req.wisdom && P.wisdom < req.wisdom) def += (req.wisdom - P.wisdom) / 60;
  if (req.central && P.central < req.central) def += (req.central - P.central) / 70;
  if (req.pop && d.pop < req.pop * 1000) def += 0.15;
  const ideaDiscount = P.ideas.includes(id) ? 10 : 0;
  if (req.wisdom && ideaDiscount) def = Math.max(0, def - ideaDiscount / 60);
  (req.tech || []).forEach((t) => { if (!hasTech(t)) def += 0.25; });
  if (req.notGender && P.gov.gender === req.notGender && cat !== "gender") def += 0.3;
  if (req.source && !req.source.includes(P.gov.source)) def += 0.3;
  if (def) { p -= def; parts.push(["ผู้คนและบ้านเมืองยังไม่พร้อม", -def]); }
  const obPart = (d.obedience - 50) / 250; p += obPart; parts.push(["ผู้ปกครองเห็นด้วย", obPart]);
  const shockPart = -P.shock / 250; if (shockPart) { p += shockPart; parts.push(["ความตกใจล้ำยุค", shockPart]); }
  const ahead = P.ideas.includes(id) ? 0 : yearsAhead(o.origin);
  const tp = ahead ? Math.ceil(ahead / 400) : 0;
  const shock = ahead ? Math.min(40, ahead / 60) : 0;
  if (ahead && P.tp < tp) { p -= 0.15; parts.push(["ไม่มีแต้มพอ เป็นความคิดที่โลกยังไม่รู้จัก", -0.15]); }
  return { p: clamp(p, 0.03, 0.97), parts, tp: P.tp >= tp ? tp : 0, shock, ahead, influence: 12, phiAfter: phi, req };
}
function applyGov(cat, id, roll) {
  const P = S.player, o = govOpt(cat, id), od = govOdds(cat, id);
  P.influence = Math.max(0, P.influence - od.influence); P.tp -= od.tp;
  P.govCooldown[cat] = S.year + 15;
  let outcome;
  if (roll < od.p) outcome = "success"; else if (roll < od.p + 0.15) outcome = "partial"; else outcome = "fail";
  if (outcome !== "fail") {
    const old = govOpt(cat, P.gov[cat]).name;
    P.gov[cat] = id; P.govSince[cat] = S.year; P.govChanges++;
    P.shock = clamp(P.shock + od.shock, 0, 100);
    if (o.fac) for (const k in o.fac) P.factions[k].s = clamp(P.factions[k].s + o.fac[k] * 0.5, 0, 100);
    if (outcome === "partial") { P.stab = clamp(P.stab - 12, 0, 100); P.legit = clamp(P.legit - 5, 0, 100); }
    else P.legit = clamp(P.legit + 3, 0, 100);
    if (cat === "source") { const t = P.ruler.gender === "f" ? o.title[1] : o.title[0]; P.ruler.title = t; }
    log(`${S.nation} เปลี่ยน${DATA.GOV[cat].label}จาก${old}เป็น${o.name}${outcome === "partial" ? " ท่ามกลางความวุ่นวาย" : ""}`, "gov");
    if (od.ahead >= 100) addDivergence(`ใช้ระบบ${o.name}เร็วกว่าที่โลกรู้จักราว ${od.ahead.toLocaleString("th-TH")} ปี`);
  } else {
    P.legit = clamp(P.legit - 8, 0, 100); P.stab = clamp(P.stab - 10, 0, 100);
    log(`การปฏิรูปเป็น${o.name}ล้มเหลว ผู้คนไม่ยอมรับ`, "bad");
    if (od.p < 0.3 && roll > 0.92) { S.cooldown.coup = 0; queueEvent("coup", { faction: worstFaction() }); }
  }
  return { outcome, odds: od };
}
function worstFaction() { const F = S.player.factions; return Object.keys(F).filter((k) => F[k].p > 8).sort((a, b) => F[a].s - F[b].s)[0] || "warriors"; }

/* ---------- Religion change ---------- */
function relOdds(spec) {
  const P = S.player, d = derived();
  const base = DATA.RELIGIONS[spec.base];
  const rel = { base: spec.base, doctrines: spec.doctrines, syncretic: spec.syncretic };
  const parts = []; let p = 0.45;
  const phi = religionPhi(rel) / 100; p += phi; parts.push(["เข้ากับความเชื่อผีเดิม", phi]);
  const mediumPart = spec.base === "phi" || spec.syncretic ? 0.05 : -(P.factions.mediums.p / 100) * 0.35; p += mediumPart; parts.push(["หมอผีต่อต้าน/ยอมรับ", mediumPart]);
  let contactPart = 0;
  if (base.contact && !P.contacts[base.contact]) contactPart = -0.2;
  if (spec.base === "buddhism" && P.flags.lanka) { p += 0.15; parts.push(["พระสงฆ์ลังกาวงศ์มาเผยแผ่", 0.15]); }
  if (contactPart) { p += contactPart; parts.push(["ไม่มีผู้สอนศาสนานี้ในภูมิภาค", contactPart]); }
  const ob = (d.obedience - 50) / 250; p += ob; parts.push(["ผู้ปกครองเห็นด้วย", ob]);
  const ritual = (P.alloc.ritual - 20) / 200; p += ritual; parts.push(["ทรัพยากรด้านพิธีกรรม", ritual]);
  const ahead = yearsAhead(base.origin);
  const tp = (ahead ? Math.ceil(ahead / 400) + 1 : 0) + (contactPart ? 1 : 0);
  const shock = ahead ? Math.min(35, ahead / 50) : contactPart ? 6 : 0;
  if (P.tp < tp) { p -= 0.15; parts.push(["แต้มกาลเวลาไม่พอ", -0.15]); }
  return { p: clamp(p, 0.03, 0.97), parts, tp: P.tp >= tp ? tp : 0, shock, ahead, influence: 14 };
}
function applyReligion(spec, roll) {
  const P = S.player, od = relOdds(spec);
  P.influence = Math.max(0, P.influence - od.influence); P.tp -= od.tp; P.relCooldown = S.year + 20;
  const outcome = roll < od.p ? "success" : roll < od.p + 0.15 ? "partial" : "fail";
  if (outcome === "fail") { P.legit = clamp(P.legit - 8, 0, 100); P.factions.mediums.s = clamp(P.factions.mediums.s - 5, 0, 100); log(`ความพยายามเปลี่ยนศาสนาล้มเหลว`, "bad"); return { outcome, odds: od }; }
  const key = spec.base === "custom" ? "custom_" + S.year : spec.base;
  P.religion = { base: spec.base, name: spec.name, doctrines: spec.doctrines.slice(0, 4), syncretic: !!spec.syncretic, since: S.year, key, desc: spec.desc || "" };
  playerRegions().forEach((r) => { r.rels[key] = r.rels[key] || (r.id === P.capital ? 0.3 : 0.06); normRels(r); });
  if (DATA.RELIGIONS[key]) DATA.RELIGIONS[key].name = DATA.RELIGIONS[key].name; // keep static
  RELIGION_NAMES[key] = spec.name;
  P.shock = clamp(P.shock + od.shock, 0, 100);
  if (outcome === "partial") { P.stab = clamp(P.stab - 12, 0, 100); }
  log(`${S.nation} รับ${spec.name}เป็นศาสนาหลัก${spec.syncretic ? " (ผสานกับผี)" : ""}`, "gov");
  if (od.ahead >= 100) addDivergence(`รับ${spec.name}ก่อนที่ศาสนานี้จะเกิดในโลกจริงราว ${od.ahead.toLocaleString("th-TH")} ปี`);
  return { outcome, odds: od };
}
const RELIGION_NAMES = {};
function relName(key) { if (RELIGION_NAMES[key]) return RELIGION_NAMES[key]; if (DATA.RELIGIONS[key]) return DATA.RELIGIONS[key].name; return "ศาสนาใหม่"; }

/* ---------- Future shop ---------- */
function buyFuture(fid) {
  const P = S.player, f = DATA.FUTURE.find((x) => x.id === fid);
  if (!f || P.future.includes(fid) || P.tp < f.tp) return false;
  P.tp -= f.tp; P.future.push(fid);
  const ahead = yearsAhead(f.real);
  P.shock = clamp(P.shock + (ahead > 0 ? f.shock : f.real < S.year - 10 ? 0 : f.shock * 0.3), 0, 100);
  if (f.now) applyFx(f.now);
  if (f.flag) P.flags[f.flag] = true;
  if (f.grantIdea) f.grantIdea.forEach((i) => { if (!P.ideas.includes(i)) P.ideas.push(i); });
  if (f.grantTech && !hasTech(f.grantTech)) grantTech(f.grantTech);
  log(`ขวัญแผ่นดินนำ "${f.name}" มาจากอนาคต`, "future");
  if (ahead >= 100) addDivergence(`ได้${f.name}ก่อนโลกจริงราว ${ahead.toLocaleString("th-TH")} ปี`);
  return true;
}

/* ---------- Quests ---------- */
function questDone(id) { return S.player.quests.includes(id); }
function checkQuests(d) {
  const P = S.player, regs = d.regs, ids = regs.map((r) => r.id);
  const res = new Set(regs.flatMap((r) => REG[r.id].res));
  const has = (q, cond) => { if (!questDone(q) && cond) completeQuest(q); };
  has("q_unite3", regs.length >= 3);
  has("q_basins", ids.includes("sakon") && ids.includes("korat"));
  has("q_pop100", d.pop >= 100000);
  has("q_sea", regs.some((r) => MAP.coastal[r.id]));
  has("q_bronzeEarly", hasTech("bronze") && P.techYear.bronze <= -1200);
  has("q_ironEarly", hasTech("iron") && P.techYear.iron <= -700);
  has("q_metals", res.has("copper") && res.has("tin"));
  has("q_wisdom25", P.wisdom >= 25);
  has("q_gov", P.govChanges >= 1);
  has("q_faith", P.religion.key !== "phi" && religionShare() >= 0.5);
  has("q_regions8", regs.length >= 8);
  has("q_nocoup", S.year - P.lastCoup >= 300);
  has("q_scriptEarly", hasTech("script") && P.techYear.script < 1);
  if (S.year >= -100 && !questDone("q_surviveHan") && !P.flags.failHan) {
    if (P.tributeTo && isChinese(P.tributeTo)) P.flags.failHan = true; else completeQuest("q_surviveHan");
  }
  has("q_peninsula", ids.includes("chaiya") || ids.includes("tambra"));
  has("q_trade60", P.trade >= 60);
  if (S.year >= 300 && !questDone("q_freeFunan") && !P.flags.failFunan) { if (P.tributeTo === "funan") P.flags.failFunan = true; else completeQuest("q_freeFunan"); }
  if (P.tributeTo === "funan" && S.year < 300) P.flags.failFunan = true;
  const big = Object.values(d.mix).filter((v) => v >= 0.1).length;
  has("q_harmony", P.cohesion >= 70 && big >= 3);
  has("q_regions15", regs.length >= 15);
  has("q_wisdom50", P.wisdom >= 50);
  const demo = ["athens", "rome", "liberal"].includes(P.gov.source);
  if (demo && P.demoSince === null) P.demoSince = S.year; if (!demo) P.demoSince = null;
  has("q_demo100", demo && S.year - P.demoSince >= 100);
  if (S.year >= 530 && P.pop536 === null) P.pop536 = d.pop;
  if (S.year >= 545 && P.pop536 !== null && !questDone("q_536") && !P.flags.fail536) { if (d.pop >= P.pop536 * 0.9) completeQuest("q_536"); else P.flags.fail536 = true; }
  checkDevQuests();
}
function completeQuest(id) {
  const q = DATA.QUESTS.find((x) => x.id === id); if (!q) return;
  S.player.quests.push(id); S.player.tp += q.tp;
  log(`สำเร็จเควส "${q.name}" ได้แต้มกาลเวลา +${q.tp}`, "quest");
  queueToast(`เควสสำเร็จ: ${q.name} (+${q.tp} แต้ม)`);
}

/* ---------- History & research data ---------- */
function recordHistory() {
  const d = derived(), P = S.player;
  S.history.push({ y: S.year, pop: Math.round(d.pop), regions: d.nReg, vassals: d.nV, legit: Math.round(P.legit), stab: Math.round(P.stab), central: Math.round(P.central), wisdom: Math.round(P.wisdom), cohesion: Math.round(P.cohesion), trade: Math.round(P.trade), techs: P.techs.length, builds: totalBuildLevels(), leads: domainsLeading(), faith: Math.round(religionShare() * 100), army: Math.round(armyPower(d) * 10) / 10, gov: P.gov.source, religion: P.religion.name });
}
function gameOver(reason) { S.ended = true; S.sandbox = false; S.gameOver = reason; queueEvent("gameover", { reason }); }

/* ---------- State summary for Claude prompts ---------- */
function stateSummary() {
  const d = derived(), P = S.player;
  const gov = Object.keys(P.gov).map((c) => `${DATA.GOV[c].label}: ${govOpt(c, P.gov[c]).name}`).join("; ");
  const mix = Object.entries(d.mix).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, v]) => `${DATA.ETH[e].name} ${pct(v)}%`).join(", ");
  const F = Object.entries(P.factions).filter(([, f]) => f.p > 5).map(([k, f]) => `${DATA.FACTIONS[k].short}(อำนาจ ${Math.round(f.p)}, พอใจ ${Math.round(f.s)})`).join(", ");
  const neigh = new Set(); d.regs.forEach((r) => MAP.adj[r.id].forEach((o) => { const ow = S.regions[o].owner; if (ow !== "P") neigh.add(ow); }));
  const nb = [...neigh].slice(0, 8).map((id) => `${S.polities[id].name}(${S.polities[id].type}, ไมตรี ${Math.round(S.polities[id].rel)})`).join(", ");
  const recent = S.log.slice(-8).map((l) => `${fmtYear(l.y)}: ${l.t}`).join("\n");
  return [
    `ปี: ${fmtYear(S.year)} (${eraOf(S.year).name})`,
    `ชื่อบ้านเมือง: ${S.nation}; ศูนย์กลาง: ${REG[P.capital].name}`,
    `พื้นที่ที่ครอง (${d.nReg}): ${d.regs.map((r) => REG[r.id].name).join(", ")}; เมืองบริวาร ${d.nV}`,
    `ประชากร: ${fmtPop(d.pop)} คน; ชาติพันธุ์: ${mix}`,
    `ผู้ปกครอง: ${rulerName(P.ruler)} อายุ ${Math.round(P.ruler.age)} นิสัย ${P.ruler.traits.map((t) => DATA.TRAITS[t].name).join("/")} ความสามารถ ${P.ruler.ability}/10 เชื่อฟังขวัญ ${Math.round(d.obedience)}`,
    `การปกครอง: ${gov}`,
    `ศาสนา: ${P.religion.name} (หลักคำสอน: ${P.religion.doctrines.map((x) => DATA.DOCTRINES[x].name).join(", ")}${P.religion.syncretic ? "; ผสานกับผี" : ""}; ผู้นับถือ ${pct(religionShare())}%)`,
    `ค่า (0-100): ชอบธรรม ${Math.round(P.legit)}, เสถียรภาพ ${Math.round(P.stab)}, รวมศูนย์ ${Math.round(P.central)}, ปัญญาของผู้คน ${Math.round(P.wisdom)}, กลมเกลียว ${Math.round(P.cohesion)}, การค้า ${Math.round(P.trade)}, ตกใจล้ำยุค ${Math.round(P.shock)}`,
    `ทรัพย์ ${Math.round(P.treasury)}, อิทธิพลขวัญ ${Math.round(P.influence)}, แต้มกาลเวลา ${P.tp}, กำลังรบ ${armyPower(d).toFixed(1)}`,
    `เทคโนโลยีล่าสุด: ${P.techs.slice(-15).map((t) => DATA.TECHS[t].name).join(", ") || "ยังไม่มี"} (รวม ${P.techs.length}); ของจากอนาคต: ${P.future.map((f) => DATA.FUTURE.find((x) => x.id === f).name).join(", ") || "ไม่มี"}`,
    `สถาบันพิเศษ: ${P.lasting.map((l) => l.name + (l.until ? ` (ถึง ${fmtYear(l.until)})` : "")).join(", ") || "ไม่มี"}`,
    S.player.gwar ? `กำลังทำ${S.player.gwar.name}กับ ${S.player.gwar.enemies.map((e) => (S.polities[e] || {}).name).join(", ")} ถึง ค.ศ. ${S.player.gwar.until}` : "",
    `นโยบายต่อความหลากหลาย: ${typeof minorityPolicy === "function" ? minorityPolicy().name : "-"}`,
    P.fut && P.fut.side ? `สงครามโลกครั้งที่ 3 (ฉากสมมติ): อยู่ฝ่าย ${({ coalition: "พันธมิตรสหรัฐฯ", china: "จีน", neutral: "เป็นกลาง", mediator: "ตัวกลางเจรจา" })[P.fut.side]}${P.fut.result ? `; ผล ${P.fut.result}` : ""}` : "",
    P.ww ? `สงครามโลก/สงครามเย็น: ฝ่าย ${({ allies: "สัมพันธมิตร", axis: "อักษะ", west: "ค่ายสหรัฐฯ", east: "ค่ายสังคมนิยม", nonaligned: "ไม่ฝักใฝ่ฝ่ายใด" })[P.ww.bloc] || "ไม่ได้เลือก"}${P.ww.freeThai ? "; มีขบวนการใต้ดินต่อต้านญี่ปุ่น" : ""}${P.ww.occupied ? "; เคยถูกญี่ปุ่นยึดครอง" : ""}; กบฏคอมมิวนิสต์ ${P.ww.insurgency} ครั้ง${P.ww.amnesty ? " (นิรโทษกรรมแล้ว)" : ""}` : "",
    P.colonial ? `ภัยอาณานิคม: นโยบาย${(COL_STANCES[P.colonial.stance] || {}).name}; แรงกดดัน ${Object.entries(P.colonial.pressure).map(([k, v]) => `${(S.polities[k] || {}).name} ${Math.round(v)}/100`).join(", ") || "-"}; สนธิสัญญาไม่เป็นธรรม ${P.colonial.treaties} ฉบับ; เสียดินแดน ${P.colonial.lost.length} แห่ง${P.colonial.buffer ? "; เป็นรัฐกันชน" : ""}` : "",
    `เขตปกครอง: ${provList().map((p) => `${provTitle(p)}(${p.regs.length} พื้นที่)`).join(", ")}`,
    `สิ่งก่อสร้างเด่น: ${d.regs.map((r) => { const b = Object.entries(r.bld || {}).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => DATA.BUILD[k].lv[v - 1][0]); const c = (r.custom || []).map((x) => x.name); return b.length || c.length ? `${REG[r.id].name}: ${b.concat(c).join("/")}` : null; }).filter(Boolean).slice(0, 10).join("; ") || "ยังไม่มี"}`,
    `ระดับการพัฒนาเทียบโลก: ${DATA.DOMAINS.map((dm) => { const st = domainStatus(dm.id); return `${dm.short} ${st.own}/${st.total}${st.ahead ? ` นำ ${st.ahead} ปี` : st.behind ? ` ตาม ${st.behind} ปี` : ""}`; }).join(", ")}`,
    `กลุ่มอำนาจ: ${F}`,
    `เพื่อนบ้าน: ${nb}`,
    `ติดต่อ: อินเดีย ${P.contacts.india ? "ใช่" : "ไม่"}, จีน ${P.contacts.china ? "ใช่" : "ไม่"}; เป็นเมืองขึ้นของ: ${P.tributeTo ? S.polities[P.tributeTo].name : "ไม่มี (อิสระ)"}`,
    `เหตุการณ์ล่าสุด:\n${recent}`,
  ].join("\n");
}

/* ---------- Save / load ---------- */
function serialize() { return JSON.stringify({ S, RELIGION_NAMES }); }
function deserialize(json) {
  const o = JSON.parse(json);
  if (!o || !o.S || !o.S.player) throw new Error("ไฟล์บันทึกไม่ถูกต้อง");
  const prev = S;
  try {
    S = o.S;
    if (typeof migrateV3 === "function") migrateV3();
    if (typeof migrateV5 === "function") migrateV5();
    migrateDev();
    modHook("load");
    derived();
  } catch (err) { S = prev; throw new Error("ไฟล์บันทึกเสียหาย"); }
  Object.assign(RELIGION_NAMES, o.RELIGION_NAMES || {});
  return S;
}

function initStatic() { DATA.REGIONS.forEach((g) => { REG[g.id] = g; }); buildMap(); }
initStatic();
