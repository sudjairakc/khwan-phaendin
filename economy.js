"use strict";
/* ============================================================
 * เศรษฐกิจ (v1.2): ภาษี งบประมาณ ค่าบำรุง หนี้ สินค้า คู่ค้า โลกนอกแผนที่
 * Engine calls: ecoIncome(base, d) inside tick, ecoTick(dt, d), ecoFactionTargets(target), ecoStabT()
 * Everything here is deterministic (rng() only), saved inside S.player.eco.
 * ============================================================ */

/* ---------- state ---------- */
function eco() {
  const P = S.player;
  if (!P.eco) P.eco = { tax: 20, policy: "open", loans: [], arrears: 0, closed: {}, last: null, defaults: 0, hist: [] };
  const E = P.eco;
  if (!E.loans) E.loans = [];
  if (!E.closed) E.closed = {};
  if (!E.hist) E.hist = [];
  return E;
}

/* ---------- tax ---------- */
const TAX_MIN = 5, TAX_MAX = 60, TAX_BASE = 20;
function setTax(v) { eco().tax = clamp(Math.round(v), TAX_MIN, TAX_MAX); }
/* income multiplier: 20% = 1.0, every 10 points ≈ ±0.4 with diminishing returns above 40 */
function taxMult() { const t = eco().tax; return t <= 40 ? 0.2 + t / 25 : 1.8 + (t - 40) / 50; }
function taxPressure() { return eco().tax - TAX_BASE; } // >0 = heavier than custom
function ecoStabT() { const p = taxPressure(); return p > 0 ? -p * 0.6 : -p * 0.12; }

/* ---------- trade policy ---------- */
const TRADE_POLICY = {
  open:     { name: "การค้าเสรี", desc: "รายได้จากสินค้า ×1.2 การค้า +4 พ่อค้าพอใจ แต่ช่างและชาวนาท้องถิ่นแข่งยาก", goods: 1.2, share: 1, trade: 4, fac: { traders: 8, farmers: -3 }, output: 0 },
  protect:  { name: "คุ้มครองการผลิตในประเทศ", desc: "รายได้จากสินค้า ×0.8 แต่ผลผลิต +5% ชาวนาและช่างพอใจ พ่อค้าไม่พอใจ", goods: 0.8, share: 1, trade: -4, fac: { traders: -8, farmers: 4 }, output: 0.05 },
  monopoly: { name: "พระคลังสินค้า (ผูกขาดโดยรัฐ)", desc: "รัฐซื้อขายสินค้าสำคัญเอง เงินเข้าคลังมากขึ้น ×1.35 พ่อค้าเอกชนไม่พอใจ ต้องรวมศูนย์ ≥ 30", goods: 1.0, share: 1.35, trade: -2, fac: { traders: -12, elders: 3 }, output: 0, req: { central: 30 } },
};
function setTradePolicy(id) {
  const T = TRADE_POLICY[id]; if (!T) return { ok: false, why: "ไม่มีนโยบายนี้" };
  if (T.req && T.req.central && S.player.central < T.req.central) return { ok: false, why: `ต้องรวมศูนย์ ≥ ${T.req.central}` };
  eco().policy = id; log(`${S.nation} ใช้นโยบาย${T.name}`, "gov"); return { ok: true };
}
function tradePolicy() { return TRADE_POLICY[eco().policy] || TRADE_POLICY.open; }

/* ---------- goods ---------- */
const GOODS = {
  salt: { name: "เกลือ", p: 0.6 }, fish: { name: "ปลาแห้ง", p: 0.6 }, iron: { name: "เหล็ก", p: 1.4 }, copper: { name: "ทองแดง", p: 1.4 },
  bronze_ore: { name: "แร่สำริด", p: 1.2 }, tin: { name: "ดีบุก", p: 2 }, gold: { name: "ทองคำ", p: 3.5 }, gem: { name: "พลอย", p: 3 },
  pearl: { name: "ไข่มุก", p: 3 }, jade: { name: "หยก", p: 3 }, elephant: { name: "ช้างและงา", p: 2.5 }, horse: { name: "ม้า", p: 1.5 },
  teak: { name: "ไม้สัก", p: 2 }, silk: { name: "ผ้าไหม", p: 2.5 }, aloewood: { name: "ไม้กฤษณา", p: 3.5 }, pepper: { name: "พริกไทย", p: 3 },
  spice: { name: "เครื่องเทศ", p: 3.5 },
  /* goods that come from development, not from a region's natural resource */
  rice: { name: "ข้าว", p: 1.5, made: true }, rubber: { name: "ยางพารา", p: 2.5, made: true }, textile: { name: "ผ้าโรงงาน", p: 2.5, made: true },
  electronics: { name: "ชิ้นส่วนอิเล็กทรอนิกส์", p: 6, made: true }, cars: { name: "รถยนต์", p: 7, made: true }, tourism: { name: "การท่องเที่ยว", p: 5, made: true },
  software: { name: "ซอฟต์แวร์และบริการดิจิทัล", p: 8, made: true },
};
/* how many "units" of each good we can sell: natural ones by region count (√ for diminishing returns) */
function ecoGoods() {
  const out = {}, regs = playerRegions(), y = S.year;
  regs.forEach((r) => (REG[r.id].res || []).forEach((g) => { if (GOODS[g]) out[g] = (out[g] || 0) + 1; }));
  const farms = regs.reduce((a, r) => a + bldLevel(r, "farm"), 0), fact = regs.reduce((a, r) => a + bldLevel(r, "industry"), 0);
  if (y >= 1700 && (hasTech("rice2") || farms >= 6)) out.rice = Math.max(1, Math.round(farms / 4));
  if (y >= 1890 && hasTech("newcrops")) { const south = regs.filter((r) => MAP.center[r.id][0] >= 35 && MAP.coastal[r.id]).length; if (south) out.rubber = south; }
  if (hasTech("factory")) out.textile = Math.max(1, Math.round(fact / 3));
  if (hasTech("semicon")) out.electronics = Math.max(1, Math.round(fact / 4));
  if (hasTech("assembly") && hasTech("automobile")) out.cars = Math.max(1, Math.round(fact / 5));
  if (hasTech("tourism")) out.tourism = Math.max(1, Math.round(regs.filter((r) => MAP.coastal[r.id] || bldLevel(r, "shrine") >= 3).length / 3));
  if (hasTech("internet") && hasTech("computer")) out.software = Math.max(1, Math.round(regs.reduce((a, r) => a + bldLevel(r, "lab"), 0) / 4));
  return out;
}

/* ---------- partners (on-map and off-map world) ---------- */
const PARTNERS = {
  india: { name: "อินเดีย", contact: "india", from: -300, buys: ["gold", "tin", "aloewood", "spice", "elephant", "gem", "rice", "textile", "electronics", "software", "cars"] },
  china: { name: "จีน", contact: "china", from: -200, buys: ["aloewood", "pepper", "elephant", "gem", "pearl", "tin", "teak", "rice", "rubber", "electronics", "tourism", "cars"] },
  arab:  { name: "อาหรับ-เปอร์เซีย", contact: "arab", from: 700, buys: ["aloewood", "spice", "pepper", "tin", "teak", "rice", "cars", "tourism"] },
  west:  { name: "ยุโรป", contact: "west", from: 1500, buys: ["pepper", "spice", "teak", "tin", "gem", "rice", "rubber", "textile", "electronics", "tourism", "software"] },
  japan: { name: "ญี่ปุ่น", contact: "japan", from: 1590, buys: ["teak", "tin", "iron", "rice", "rubber", "electronics", "tourism", "silk"] },
  usa:   { name: "อเมริกา", contact: "west", from: 1840, buys: ["rubber", "tin", "textile", "electronics", "cars", "tourism", "software"] },
};
function partnerOpen(id) {
  const T = PARTNERS[id], P = S.player;
  return S.year >= T.from && !!P.contacts[T.contact] && !eco().closed[id];
}
function partnerKnown(id) { const T = PARTNERS[id]; return S.year >= T.from && !!S.player.contacts[T.contact]; }
function togglePartner(id) {
  const E = eco(); E.closed[id] = !E.closed[id];
  log(E.closed[id] ? `${S.nation} ปิดการค้ากับ${PARTNERS[id].name}` : `${S.nation} เปิดการค้ากับ${PARTNERS[id].name}อีกครั้ง`, "info");
  if (E.closed[id] && id === "west" && S.year >= 1800 && S.year < 1945) addWestPressure(10);
}

/* ---------- world prices (shocks by real and fictional history) ---------- */
const PRICE_SHOCKS = [
  { from: 1629, to: 1640, name: "เงินจากโลกใหม่ทะลักเข้าเอเชีย", all: 1.1 },
  { from: 1929, to: 1936, name: "เศรษฐกิจตกต่ำครั้งใหญ่", all: 0.5 },
  { from: 1939, to: 1946, name: "สงครามโลกครั้งที่ 2: ต้องการดีบุกและยาง", all: 0.8, g: { tin: 2.2, rubber: 2.2, rice: 1.4 } },
  { from: 1950, to: 1953, name: "สงครามเกาหลี: ราคาวัตถุดิบพุ่ง", all: 1.1, g: { tin: 1.6, rubber: 1.8 } },
  { from: 1973, to: 1976, name: "วิกฤตน้ำมัน", all: 0.85 },
  { from: 1985, to: 1996, name: "ทุนญี่ปุ่นย้ายฐานผลิตมาอุษาคเนย์", all: 1.1, g: { electronics: 1.4, cars: 1.3 } },
  { from: 1997, to: 2000, name: "วิกฤตการเงินเอเชีย", all: 0.7 },
  { from: 2008, to: 2010, name: "วิกฤตการเงินโลก", all: 0.8 },
  { from: 2020, to: 2022, name: "โรคระบาดโลก: การท่องเที่ยวหยุด", all: 0.9, g: { tourism: 0.15 } },
  { from: 2030, to: 2035, name: "สงครามโลกครั้งที่ 3 (สมมติ): เส้นทางเดินเรือถูกตัด", all: 0.6, only: () => !(S.player.fut && S.player.fut.nowar) },
];
function priceShock(g) {
  let m = 1;
  PRICE_SHOCKS.forEach((s) => { if (S.year >= s.from && S.year < s.to && (!s.only || s.only())) { m *= (s.g && s.g[g]) || s.all; } });
  return m;
}
function activeShocks() { return PRICE_SHOCKS.filter((s) => S.year >= s.from && S.year < s.to && (!s.only || s.only())); }
/* export demand of one partner for what we can sell (before the economy-size scaling) */
function partnerDemand(id, goods) {
  if (!partnerOpen(id)) return 0;
  const T = PARTNERS[id], P = S.player;
  let v = 0;
  T.buys.forEach((g) => { if (goods[g]) v += GOODS[g].p * Math.sqrt(goods[g]) * priceShock(g); });
  const access = 0.35 + P.trade / 120 + (typeof dipTradeBonus === "function" ? dipTradeBonus(id) : 0) + (typeof postTradeBonus === "function" && P.posts ? postTradeBonus(id) : 0);
  return v * access;
}
/* exports scale with the size of our own economy: each partner can add up to 15% of production income, saturating */
function goodsBreakdown(base) {
  const goods = ecoGoods(), per = {}, pol = tradePolicy().goods; let G = 0, total = 0;
  for (const id in PARTNERS) { const g = partnerDemand(id, goods); G += g; per[id] = base * 0.15 * (1 - Math.exp(-g / 20)) * pol; total += per[id]; }
  return { total, per, G };
}
function partnerIncome(id) { const E = eco(); return (E.last && E.last.per && E.last.per[id]) || 0; }

/* ---------- upkeep ---------- */
function buildingUpkeep() {
  let u = 0;
  playerRegions().forEach((r) => { for (const line in r.bld || {}) { const lv = r.bld[line]; for (let i = 0; i < lv; i++) u += DATA.BUILD_COST[i] * 0.003; } });
  return u;
}

/* ---------- loans ---------- */
const LENDERS = {
  temple:  { name: "วัดและเศรษฐีในเมือง", from: -3000, to: 9999, rate: 0.12, cap: 3, foreign: false },
  chinese: { name: "พ่อค้าจีน", from: 900, to: 1950, rate: 0.1, cap: 5, foreign: true, contact: "china" },
  indian:  { name: "พ่อค้าอินเดีย-อาหรับ", from: 300, to: 1900, rate: 0.11, cap: 4, foreign: true, contact: "india" },
  europe:  { name: "ธนาคารยุโรป", from: 1820, to: 1945, rate: 0.06, cap: 12, foreign: true, contact: "west", colonial: true },
  bonds:   { name: "พันธบัตรรัฐบาล", from: 1900, to: 9999, rate: 0.05, cap: 10, foreign: false, tech: "centralbank" },
  world:   { name: "ธนาคารโลกและกองทุนระหว่างประเทศ", from: 1946, to: 9999, rate: 0.04, cap: 15, foreign: true, contact: "west", austerity: true },
};
function avgIncome() { const E = eco(); return Math.max(2, E.last ? E.last.gross : 2); }
function totalDebt() { return eco().loans.reduce((a, l) => a + l.amount, 0); }
function lenderInfo(id) {
  const L = LENDERS[id], P = S.player;
  if (S.year < L.from || S.year >= L.to) return null;
  if (L.contact && !P.contacts[L.contact]) return null;
  if (L.tech && !hasTech(L.tech)) return null;
  const inc = avgIncome(), debtRatio = totalDebt() / inc;
  const rate = clamp(L.rate + debtRatio * 0.004 + Math.max(0, 50 - P.stab) / 1000 + eco().defaults * 0.03, 0.02, 0.35);
  const room = Math.max(0, Math.round(inc * L.cap - eco().loans.filter((l) => l.lender === id).reduce((a, l) => a + l.amount, 0)));
  const why = eco().arrears > 0 ? "ยังค้างชำระดอกเบี้ยอยู่" : room < 5 ? "กู้เต็มวงเงินแล้ว" : eco().loans.length >= 6 ? "มีหนี้หลายก้อนเกินไป" : "";
  return { id, name: L.name, rate, room, ok: !why, why, L };
}
function takeLoan(id, amount) {
  const k = lenderInfo(id); if (!k) return { ok: false, why: "ยังไม่มีผู้ให้กู้รายนี้" };
  if (!k.ok) return k;
  amount = clamp(Math.round(amount), 1, k.room);
  eco().loans.push({ lender: id, amount, rate: Math.round(k.rate * 1000) / 1000, y: S.year });
  S.player.treasury += amount;
  log(`${S.nation} กู้เงิน ${amount} จาก${k.name} ดอกเบี้ยปีละ ${Math.round(k.rate * 100)}%`, "info");
  return { ok: true, msg: `ได้ทรัพย์ ${amount}` };
}
function repayLoan(idx, amount) {
  const E = eco(), l = E.loans[idx]; if (!l) return { ok: false, why: "ไม่มีหนี้ก้อนนี้" };
  amount = Math.min(l.amount, Math.round(amount ?? l.amount), Math.floor(S.player.treasury));
  if (amount <= 0) return { ok: false, why: "ทรัพย์ไม่พอ" };
  S.player.treasury -= amount; l.amount -= amount;
  if (l.amount <= 0.5) E.loans.splice(idx, 1);
  if (!E.loans.length) E.arrears = 0;
  log(`ชำระหนี้${LENDERS[l.lender].name} ${amount}`, "info");
  return { ok: true, msg: `ชำระ ${amount}` };
}
function interestDue() { return eco().loans.reduce((a, l) => a + l.amount * l.rate, 0); }

/* ---------- main hooks ---------- */
/* called from tick(): returns the full treasury change per year and records the budget */
function ecoBudget(base, tradeInc, tribute, d) {
  const P = S.player, E = eco(), pol = tradePolicy();
  const taxInc = base * taxMult() * pol.share;
  const gb = goodsBreakdown(base), goods = gb.total * pol.share + (typeof postIncome === "function" && P.posts ? postIncome(base) : 0);
  let gross = taxInc + tradeInc + tribute + goods;
  const tributeOut = P.tributeTo ? gross * 0.2 : 0;
  gross -= tributeOut;
  const upkeep = Math.min(buildingUpkeep(), gross * 0.3) + (typeof fleetUpkeep === "function" && P.fleet ? fleetUpkeep() : 0) + (typeof airUpkeep === "function" && P.air ? airUpkeep() : 0); // works cost at most 30% of revenue; the fleet is paid in full
  const interest = interestDue();
  const decay = P.treasury * 0.006;
  E.last = { per: gb.per, G: gb.G, tax: taxInc, trade: tradeInc, tribute, goods, tributeOut, upkeep, interest, decay, gross, net: gross - upkeep - interest - decay };
  return E.last;
}
function ecoTick(dt, d) {
  const P = S.player, E = eco();
  if (!E.last) return;
  // interest: paid from the treasury; if it ran dry, the unpaid part becomes arrears
  if (E.loans.length && P.treasury <= 0.5 && E.last.net < 0) E.arrears += dt; else if (E.arrears > 0 && P.treasury > interestDue()) E.arrears = Math.max(0, E.arrears - dt);
  if (E.arrears >= 3 && !S.queue.some((e) => e.def === "debt_default") && !(S.cooldown.default > S.year)) { S.cooldown.default = S.year + 15; queueEvent("debt_default", {}); }
  // heavy tax slowly costs regional loyalty and growth
  const p = taxPressure();
  if (p > 0) d.regs.forEach((r) => { r.loyalty = clamp(r.loyalty - p * 0.025 * dt, 0, 100); });
  if (Math.floor(S.year / 10) !== Math.floor((S.year - dt) / 10)) { E.hist.push({ y: S.year, g: Math.round(E.last.gross), n: Math.round(E.last.net), debt: Math.round(totalDebt()), goods: Math.round(E.last.goods), tax: Math.round(E.last.tax*10)/10, up: Math.round(E.last.upkeep*10)/10, dec: Math.round(E.last.decay*10)/10, tr: Math.round(E.last.trade*10)/10 }); if (E.hist.length > 250) E.hist.shift(); }
}
function ecoFactionTargets(t) {
  const p = taxPressure(), pol = tradePolicy();
  t.farmers -= p * 0.6; t.traders -= p * 0.25; t.elders -= p * 0.15;
  for (const k in pol.fac) t[k] += pol.fac[k];
  if (eco().arrears > 0) { t.traders -= 8; t.elders -= 4; }
}
function ecoMods(m) { const pol = tradePolicy(); m.output += pol.output; return m; }
function ecoTradeT() { return tradePolicy().trade + (typeof dipTradeT === "function" && S.player.dip ? dipTradeT() : 0); }

/* ---------- default event ---------- */
EV.debt_default = {
  title: () => "คลังไม่มีเงินจ่ายหนี้",
  body: () => {
    const fl = eco().loans.filter((l) => LENDERS[l.lender].foreign).length;
    return `${S.nation} ค้างดอกเบี้ยมาหลายปี เจ้าหนี้ ${eco().loans.map((l) => LENDERS[l.lender].name).filter((v, i, a) => a.indexOf(v) === i).join(", ")} ทวงถาม${fl && S.year >= 1820 && S.year < 1945 ? (!eco().loans.some((l) => LENDERS[l.lender].colonial) ? " เจ้าหนี้ต่างชาติขู่ยึดสินค้าและเลิกค้าขายด้วย" : au21_westNear() ? " เจ้าหนี้ต่างชาติขู่ส่งเรือรบมาเก็บภาษีศุลกากรเอง แบบที่เกิดกับอียิปต์และจีน" : " เจ้าหนี้ต่างชาติขู่ยึดสินค้าและเลิกค้าขายด้วย (ในประวัติศาสตร์จริงเจ้าหนี้ยุโรปส่งเรือรบมาคุมด่านภาษีที่อียิปต์และจีน แต่ในแผ่นดินนี้ไม่มีกองเรือตะวันตกอยู่ใกล้)") : ""}`;
  },
  choices: () => {
    const P = S.player, E = eco(), debt = Math.round(totalDebt());
    const out = [
      { label: "รัดเข็มขัด ขึ้นภาษีและตัดงบ", hint: "ภาษี +10 เสถียรภาพ −8 ล้างค้างชำระ", act: () => { setTax(E.tax + 10); P.stab = clamp(P.stab - 8, 0, 100); E.arrears = 0; addLasting("มาตรการรัดเข็มขัด", { stabT: -3, growth: -0.03 }, 10, "ตัดงบทุกกรมเพื่อจ่ายหนี้", { farmers: -6 }); return "รัดเข็มขัด 10 ปี"; } },
      { label: "เบี้ยวหนี้ทั้งหมด", hint: `ล้างหนี้ ${debt} ชอบธรรม −10 กู้แพงขึ้นตลอดไป${E.loans.some((l) => LENDERS[l.lender].colonial) && au21_westNear() ? " แรงกดดันอาณานิคม +40" : ""}`, act: () => {
        const col = E.loans.some((l) => LENDERS[l.lender].colonial);
        E.loans = []; E.arrears = 0; E.defaults++; P.legit = clamp(P.legit - 10, 0, 100); P.factions.traders.s = clamp(P.factions.traders.s - 15, 0, 100);
        if (col) addWestPressure(40);
        log(`${S.nation} ประกาศไม่ชำระหนี้`, "bad"); return "ล้างหนี้ แต่เครดิตเสีย"; } },
    ];
    const terr = playerRegions().filter((r) => r.id !== P.capital);
    if (E.loans.some((l) => LENDERS[l.lender].foreign) && terr.length > 2) out.push({ label: "ให้เจ้าหนี้ต่างชาติเก็บภาษีศุลกากรแทน", hint: "ล้างค้างชำระ การค้า −10 ชอบธรรม −6 รายได้จากสินค้าหาย 20 ปี", act: () => { E.arrears = 0; P.trade = clamp(P.trade - 10, 0, 100); P.legit = clamp(P.legit - 6, 0, 100); E.loans.forEach((l) => { l.amount *= 0.6; }); addLasting("ศุลกากรอยู่ในมือเจ้าหนี้", { trade: -0.15 }, 20, "ต่างชาติคุมด่านภาษีเพื่อหักหนี้"); return "หนี้ลดลง 40%"; } });
    return out;
  },
};
/* audit-2 (au21_): is any Western power still holding land on the map (so colonial threats mean something)? */
function au21_westNear() { return typeof westPowers === "function" && westPowers().length > 0; }
function addWestPressure(v) {
  if (typeof colState !== "function" || typeof westPowers !== "function") return;
  const C = colState(); westPowers().forEach((w) => { C.pressure[w.id] = clamp((C.pressure[w.id] || 0) + v, 0, 100); });
}

/* ---------- off-map world (for the panel) ---------- */
const WORLD = [
  { id: "india", name: "อนุทวีปอินเดีย", eras: [[-3000, "แคว้นต่างๆ ในลุ่มคงคา"], [-322, "จักรวรรดิโมริยะ"], [-185, "แคว้นต่างๆ ทางใต้และเหนือ"], [320, "จักรวรรดิคุปตะ"], [550, "ปัลลวะ โจฬะ และแคว้นทางเหนือ"], [850, "จักรวรรดิโจฬะ (ยกทัพเรือมาศรีวิชัย ค.ศ. 1025)"], [1206, "สุลต่านเดลี"], [1526, "จักรวรรดิโมกุล"], [1757, "บริษัทอินเดียตะวันออกของอังกฤษ"], [1858, "บริติชราช"], [1947, "อินเดียและปากีสถาน"], [1991, "อินเดียเปิดเศรษฐกิจ"], [2026, "อินเดียประชากรมากที่สุดในโลก (สมมติต่อจากจริง)"]] },
  { id: "arab", name: "ตะวันออกกลาง", eras: [[-3000, "เมโสโปเตเมียและเปอร์เซีย"], [224, "เปอร์เซียซาซาเนียน"], [632, "รัฐกาหลิบอาหรับ"], [750, "อับบาซิยะฮ์ แห่งแบกแดด"], [1258, "มองโกลทำลายแบกแดด"], [1453, "ออตโตมันและเปอร์เซียซาฟาวิด"], [1918, "อาณัติอังกฤษ-ฝรั่งเศส"], [1945, "รัฐอาหรับและอิหร่าน (ยุคน้ำมัน)"]] },
  { id: "west", name: "ยุโรป", eras: [[-3000, "เมดิเตอร์เรเนียนโบราณ"], [-27, "จักรวรรดิโรมัน"], [476, "อาณาจักรหลังโรมันและไบแซนไทน์"], [1096, "ยุโรปยุคกลางและสงครามครูเสด"], [1498, "โปรตุเกสเดินเรือถึงอินเดีย"], [1600, "ฮอลันดาและอังกฤษตั้งบริษัทการค้า"], [1760, "การปฏิวัติอุตสาหกรรม"], [1870, "จักรวรรดินิยมยุโรป"], [1945, "ยุโรปหลังสงคราม"], [1993, "สหภาพยุโรป"]] },
  { id: "usa", name: "ทวีปอเมริกา", eras: [[-3000, "อารยธรรมพื้นเมือง (ยังไม่มีใครในเอเชียรู้จัก)"], [1492, "สเปนและโปรตุเกสยึดโลกใหม่ เงินไหลเข้าเอเชียผ่านมะนิลา"], [1776, "สหรัฐอเมริกาประกาศเอกราช"], [1898, "สหรัฐฯ ยึดฟิลิปปินส์"], [1945, "สหรัฐฯ มหาอำนาจโลก"], [1991, "สหรัฐฯ มหาอำนาจเดียว"], [2026, "ขั้วอำนาจหลายขั้ว (สมมติ)"]] },
  { id: "africa", name: "แอฟริกา", eras: [[-3000, "อียิปต์โบราณและอาณาจักรต่างๆ"], [700, "เมืองท่าสวาฮีลีค้ากับอินเดียและจีน"], [1405, "กองเรือเจิ้งเหอถึงแอฟริกาตะวันออก"], [1880, "ยุโรปแบ่งแอฟริกา"], [1960, "ยุคเอกราช"], [2030, "ประชากรวัยทำงานมากที่สุดในโลก (สมมติต่อจากจริง)"]] },
];
function worldEra(w) { let cur = w.eras[0][1]; w.eras.forEach(([y, t]) => { if (S.year >= y) cur = t; }); return cur; }

/* ---------- money and influence sinks (v1.7: late-game treasuries had nothing to buy) ---------- */
function grantInfo() {
  const P = S.player, cd = S.cooldown.grant > S.year ? S.cooldown.grant : 0;
  const spend = Math.floor(P.treasury * 0.25);
  const k = Math.round(spend * 0.4 * (1 + P.wisdom / 100));
  return { spend, k, ok: !cd && spend >= 10 && !!P.research, why: cd ? `ให้ทุนได้อีกครั้ง ${fmtYear(cd)}` : !P.research ? "ยังไม่ได้เลือกวิจัย" : spend < 10 ? "ทรัพย์น้อยเกินไป" : "" };
}
function researchGrant() {
  const g = grantInfo(); if (!g.ok) return { ok: false, why: g.why };
  S.player.treasury -= g.spend; S.cooldown.grant = S.year + 10; applyKnowledge(g.k);
  log(`${S.nation} ให้ทุนนักปราชญ์และสำนักวิจัย ${g.spend} ได้ความรู้ ${g.k}`, "info");
  return { ok: true, msg: `ความรู้ +${g.k}` };
}
function meritInfo() {
  const P = S.player, cd = S.cooldown.merit > S.year ? S.cooldown.merit : 0;
  const spend = Math.floor(P.treasury * 0.2);
  return { spend, ok: !cd && spend >= 10, why: cd ? `ทำได้อีกครั้ง ${fmtYear(cd)}` : spend < 10 ? "ทรัพย์น้อยเกินไป" : "" };
}
function greatMerit() {
  const m = meritInfo(), P = S.player; if (!m.ok) return { ok: false, why: m.why };
  P.treasury -= m.spend; S.cooldown.merit = S.year + 15;
  P.legit = clamp(P.legit + 4, 0, 100); P.stab = clamp(P.stab + 3, 0, 100); P.cohesion = clamp(P.cohesion + 3, 0, 100);
  playerRegions().forEach((r) => { r.loyalty = clamp(r.loyalty + 6, 0, 100); });
  log(`${S.nation} จัดงานบุญใหญ่ สร้างศาสนสถานและโรงทานทั่วแผ่นดิน`, "good");
  return { ok: true, msg: "ชอบธรรม +4 เสถียรภาพ +3 กลมเกลียว +3 ความภักดีทุกเมือง +6" };
}
/* spirit influence that overflows can be stored as time points for the future shop */
function storeMerit() {
  const P = S.player; if (P.influence < 60) return { ok: false, why: "ต้องมีอิทธิพล 60" };
  P.influence -= 50; P.tp += 1; return { ok: true, msg: "แต้มกาลเวลา +1" };
}
