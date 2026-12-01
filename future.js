/* ขวัญแผ่นดิน — v0.7, chapters seven and eight (1991–2100): the present, then a clearly marked
 * fictional future: a third world war in 2030, sea-level rise, an ageing society, AI.
 * Also the diversity policy that matters for any multi-ethnic realm, in every era.
 * Loaded after ww.js. Real people stay unnamed; the future is a game scenario, not a forecast. */
"use strict";

/* ---------- Diversity policy (all eras) ---------- */
DATA.MINORITY = {
  none:       { name: "ไม่กำหนดนโยบาย", desc: "ปล่อยให้แต่ละถิ่นเป็นไปตามธรรมชาติ", loyDiverse: 0, loy: 0, cohesion: 0, cohDiv: 0, centralT: 0, legitT: 0, stabT: 0, rebel: 1, assimilate: 0 },
  plural:     { name: "อยู่ร่วมกันหลายวัฒนธรรม", desc: "รับรองภาษา ศาสนา และประเพณีของทุกกลุ่ม ให้มีตัวแทนในราชการ คนต่างวัฒนธรรมภักดีขึ้น แต่ส่วนกลางสั่งการยากขึ้น", loyDiverse: 8, loy: 1, cohesion: 0, cohDiv: 12, centralT: -2, legitT: 1, stabT: 0, rebel: 0.8, assimilate: 0 },
  assimilate: { name: "หลอมรวมเป็นหนึ่งเดียว", desc: "ใช้ภาษาและธรรมเนียมเดียวกันทั้งแผ่นดินผ่านโรงเรียนและราชการ ระยะยาวผู้คนเหมือนกันมากขึ้น ระยะสั้นคนต่างวัฒนธรรมไม่พอใจ", loyDiverse: -8, loy: 0, cohesion: 4, cohDiv: 0, centralT: 3, legitT: 0, stabT: 0, rebel: 1.3, assimilate: 0.004 },
  repress:    { name: "กดขี่และควบคุม", desc: "ห้ามใช้ภาษาถิ่น จับกุมผู้นำท้องถิ่น ย้ายคนเข้าไปตั้งถิ่น สงบได้ชั่วคราวแต่ความแค้นสะสม", loyDiverse: -14, loy: -2, cohesion: -3, cohDiv: 0, centralT: 5, legitT: -4, stabT: 4, rebel: 1.6, assimilate: 0.006 },
};
function minorityPolicy() { return DATA.MINORITY[(S.player.minority || {}).id] || DATA.MINORITY.none; }
function setMinorityPolicy(id) {
  const P = S.player, M = P.minority || (P.minority = { id: "none", cd: -9999 });
  if (M.id === id || P.influence < 10 || S.year < M.cd) return false;
  P.influence -= 10; M.id = id; M.cd = S.year + 20;
  log(`เปลี่ยนนโยบายต่อความหลากหลายเป็น${DATA.MINORITY[id].name}`, "gov");
  if (id === "repress") addDivergence(`${S.nation} ใช้นโยบายกดขี่ชนกลุ่มน้อย`);
  return true;
}
/* hooks read by the engine */
function minorityLoyalty(sim) { const M = minorityPolicy(); return M.loy + M.loyDiverse * (1 - sim); }
function minorityCohesion(div) { const M = minorityPolicy(); return M.cohesion + div * M.cohDiv; }
function minorityMods() { const M = minorityPolicy(); return { centralT: M.centralT, legitT: M.legitT, stabT: M.stabT }; }
function minorityRebelMult() { return minorityPolicy().rebel; }
function minorityTick(dt) {
  const M = minorityPolicy(); if (!M.assimilate) return;
  const P = S.player, cap = S.regions[P.capital]; if (!cap) return;
  const main = domEth(cap.eth), faith = P.religion.key;
  playerRegions().forEach((r) => {
    if (r.id === P.capital) return;
    const a = Math.min(0.3, M.assimilate * dt);
    for (const e in r.eth) r.eth[e] *= 1 - a;
    r.eth[main] = (r.eth[main] || 0) + a;
    if (faith !== "phi") { r.rels[faith] = (r.rels[faith] || 0) + a * 0.5; normRels(r); }
  });
}

/* ---------- Helpers ---------- */
function fut() { if (!S.player.fut) S.player.fut = { side: null, result: null, peace: false, nuclear: false, seawall: 0, sunk: [], kra: false }; return S.player.fut; }
function lowCoastal(rid) { return MAP.coastal[rid] && ["plain", "coast"].includes(REG[rid].terrain); }
function seaProtected(r) { return hasTech("floatcity") || bldLevel(r, "city") >= 6 || fut().seawall > S.year; }
/* audit helpers: fit the 1991–2100 text to the player's real map and size */
function aud7_ids(k) {
  return { kra: ["chaiya", "phet", "tenas"], malacca: ["kedah", "johor", "aceh", "minang", "palembang"],
    asean: ["rattanakosin", "malaya", "indonesia", "ph", "burma", "laos", "cambodia", "nvietnam", "svietnam"] }[k];
}
function aud7_mine(ids) { return (ids || []).filter((id) => S.regions[id] && S.regions[id].owner === "P"); }
function aud7_scale() {
  const n = playerRegions().length;
  if (S.player.tributeTo || n <= 3) return "small";
  const ratio = alive("prc") ? polityPower("P") / Math.max(1, polityPower("prc")) : 1;
  return n >= 12 || ratio >= 0.5 ? "great" : "mid";
}
function aud7_coalition() {
  // only real, independent partners: a state that is our vassal or China's is not in the US camp
  const a = [["japan", "ญี่ปุ่น"], ["skorea", "เกาหลีใต้"], ["ph", "ฟิลิปปินส์"], ["roc", "ไต้หวัน"]].filter(([id]) => alive(id) && !["P", "prc"].includes(S.polities[id].tributeTo)).map(([, n]) => n);
  return "สหรัฐฯ" + (a.length ? ` และพันธมิตร (${a.join(" ")})` : " และพันธมิตรนอกภูมิภาค");
}
function aud7_asean() { return au25_sea().free; }
/* audit 2: who is actually left in Southeast Asia, and what China is in this world */
function au25_short(id) { return polName(id).replace(/\s*\(.*\)$/, ""); }
function au25_list(ids) { const n = ids.map(au25_short); return n.length > 5 ? n.slice(0, 5).join(" ") + " ฯลฯ" : n.join(" "); }
function au25_sea() {
  const ids = DATA.THAI_LAND.concat(["mon", "pegu", "pyu", "shan", "arakan", "kachin", "tenas", "lpb", "xieng", "vte", "champasak", "tonle", "kampong", "delta",
    "redriver", "thanh", "champa", "kauthara", "highland", "dongnai", "kedah", "kelantan", "johor", "aceh", "minang", "palembang", "westjava", "eastjava", "nusa",
    "sabah", "sarawak", "kalsel", "kutai", "sulawesi", "luzon", "visayas", "mindanao", "moluccas", "papua_w"]).filter((id) => S.regions[id]);
  const cnt = {};
  ids.forEach((id) => { const o = S.regions[id].owner; if (o) cnt[o] = (cnt[o] || 0) + 1; });
  // a Southeast Asian state: alive, not a colonial power, and at least half its land in the region
  const states = Object.keys(cnt).filter((id) => id !== "P" && alive(id) && !isWestern(id) && cnt[id] * 2 >= polityRegions(id).length).sort((a, b) => cnt[b] - cnt[a]);
  const free = states.filter((id) => S.polities[id].tributeTo !== "P"), vassals = states.filter((id) => S.polities[id].tributeTo === "P");
  const mine = cnt.P || 0;
  return { total: ids.length, mine, free, vassals, leader: !S.player.tributeTo && free.length > 0 && free.every((id) => mine > cnt[id]) };
}
function au25_china() {
  if (!alive("prc")) return "none";
  if (S.polities.prc.tributeTo === "P") return "vassal";
  return polityRegions("prc").length <= 2 ? "rump" : "power";
}
function au25_pChina() {
  return ["guangxi", "guangdong", "fujian", "guizhou", "dian", "dali", "hunan", "jiangxi", "hainan", "zhejiang", "jiangnan", "anhui", "hubei", "sichuan",
    "shaanxi", "henan", "shandong", "hebei", "shanxi"].filter((id) => S.regions[id] && S.regions[id].owner === "P").length;
}
/* we are the one the US must face: most of China is ours, or China answers to us, and we are big */
function au26_challenger() {
  if (S.player.tributeTo) return false;
  const big = playerRegions().length >= 12 || (typeof isGreatPower === "function" && isGreatPower());
  return big && (au25_pChina() >= 6 || au25_china() === "vassal");
}
function au26_rivalFoes() { return ["usa", "japan", "skorea", "ph", "roc", "britain"].filter((id) => id === "usa" || (alive(id) && S.polities[id].tributeTo !== "P" && polityRegions(id).length)); }
function au25_aecKind() { const A = au25_sea(); return !A.free.length ? "bloc" : A.free.length === 1 ? "pair" : A.leader ? "lead" : "join"; }

/* ---------- Timeline 1991–2100 ---------- */
const TL_ADD5 = [
  // real events (neutral wording)
  H(1992, "h7_may92", () => { if (S.player.gov.source === "junta" && S.player.wisdom >= 50) queueEvent("may1992", {}); log("(ในประวัติศาสตร์จริง) เหตุการณ์พฤษภาคม 1992 ในไทย ผู้ชุมนุมเรียกร้องให้นายกรัฐมนตรีมาจากการเลือกตั้ง", "world"); }),
  H(1997, "h7_tomyum", () => {
    queueEvent("asian_crisis", {});
    const gd = S.regions.guangdong && S.regions.guangdong.owner;
    const hk = gd === "prc" && alive("prc") ? " อังกฤษคืนฮ่องกงให้จีน" : gd === "P" ? ` (ในประวัติศาสตร์จริงอังกฤษคืนฮ่องกงให้จีนในปีนี้ ในเกมนี้ฝั่งกวางตุ้งเป็นของ${S.nation})` : " (ในประวัติศาสตร์จริงอังกฤษคืนฮ่องกงให้จีนในปีนี้)";
    log(`วิกฤตต้มยำกุ้ง ค่าเงินในเอเชียดิ่งทั่วภูมิภาค (ในประวัติศาสตร์จริงเริ่มจากไทยลอยค่าเงินบาท)${hk}`, "world");
  }),
  H(1999, "h7_timor", () => log(alive("indonesia") && S.regions.nusa && S.regions.nusa.owner === "indonesia" ? "ติมอร์ตะวันออกลงประชามติแยกจากอินโดนีเซีย (เอกราช ค.ศ. 2002)" : "(ในประวัติศาสตร์จริง) ติมอร์ตะวันออกลงประชามติแยกจากอินโดนีเซีย ได้เอกราช ค.ศ. 2002", "world")),
  H(2002, "h7_30baht", () => { if (!hasTech("uhc")) queueEvent("uhc2002", {}); else log("(ในประวัติศาสตร์จริง) ไทยเริ่มหลักประกันสุขภาพถ้วนหน้า 30 บาทรักษาทุกโรค", "world"); }),
  H(2004, "h7_tsunami", () => { const hit = playerRegions().filter((r) => MAP.coastal[r.id] && ["chaiya", "tambra", "tenas", "kedah", "aceh"].includes(r.id)); ["aceh", "tenas", "kedah"].forEach((r) => { if (S.regions[r] && S.regions[r].owner !== "P") S.regions[r].pop *= 0.97; }); if (hit.length) queueEvent("tsunami", { regions: hit.map((r) => r.id) });
    // if the player holds most of the struck coast, the toll falls mostly on the player, not on "14 countries"
    if (hit.length >= 3) log(`สึนามิมหาสมุทรอินเดียซัดชายฝั่งอันดามันและสุมาตรา ชายฝั่งที่เสียหายหนักส่วนใหญ่อยู่ในดินแดนของ${S.nation} (ในประวัติศาสตร์จริงคนตายราว 230,000 คนใน 14 ประเทศ)`, "world");
    else log("สึนามิมหาสมุทรอินเดียซัดชายฝั่งอันดามันและสุมาตรา คนตายราว 230,000 คนใน 14 ประเทศ", "world"); }),
  H(2008, "h7_gfc", () => { S.player.treasury *= 0.9; log("วิกฤตการเงินโลก", "world"); }),
  H(2011, "h7_flood", () => {
    const o = S.regions.central && S.regions.central.owner;
    if (o === "P") queueEvent("flood2011", {});
    log(`มหาอุทกภัยในลุ่มเจ้าพระยา${o && o !== "P" && alive(o) ? ` (${polName(o)})` : ""} ทุ่งและเมืองริมน้ำจมน้ำหลายเดือน`, "world");
  }),
  H(2015, "h7_aec", () => {
    const A = au25_sea(), lord = S.player.tributeTo;
    if (!A.free.length && !A.vassals.length) {
      // nobody left to join: no event, only the real-history note
      if (A.mine * 2 >= A.total) log(`(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้อุษาคเนย์แทบทั้งหมดเป็นแผ่นดินของ${S.nation} ไม่เหลือรัฐอื่นให้รวมกลุ่ม`, "world");
      else log("(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้แทบไม่เหลือรัฐอิสระอื่นในอุษาคเนย์ให้รวมกลุ่ม", "world");
      return;
    }
    if (lord) {
      // a tributary is not invited in its own name
      if (A.free.length >= 2) log(`ตั้งประชาคมเศรษฐกิจอาเซียน (${au25_list(A.free)}) ${S.nation}เป็นเมืองขึ้นของ${au25_short(lord)} จึงไม่ได้รับเชิญโดยตรง`, "world");
      else log("(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้แทบไม่เหลือรัฐอิสระอื่นในอุษาคเนย์ให้รวมกลุ่ม", "world");
      return;
    }
    const k = au25_aecKind();
    queueEvent("aec", {});
    if (k === "bloc") log(`(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้รัฐที่เหลือในอุษาคเนย์ล้วนเป็นเมืองขึ้นของ${S.nation}`, "world");
    else if (k === "pair") log(`(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้เหลือรัฐอิสระอื่นในอุษาคเนย์เพียง${au25_short(A.free[0])}`, "world");
    else if (k === "lead") log(`รัฐอิสระในอุษาคเนย์ชวน${S.nation}ซึ่งเป็นรัฐใหญ่ที่สุดให้นำตั้งตลาดร่วม (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน)`, "world");
    else log("ตั้งประชาคมเศรษฐกิจอาเซียน", "world");
  }),
  H(2020, "h7_covid", () => queueEvent("covid", {})),
  H(2021, "h7_myanmar", () => { if (alive("burma") && S.polities.burma.tributeTo === "P") log(`(ในประวัติศาสตร์จริง) กองทัพเมียนมายึดอำนาจ เกิดสงครามกลางเมืองทั่วประเทศ ในเกมนี้พม่าเป็นเมืองขึ้นของ${S.nation}`, "world"); else if (alive("burma")) { rename("burma", "เมียนมา (สงครามกลางเมือง)"); log("กองทัพเมียนมายึดอำนาจ เกิดสงครามกลางเมืองทั่วประเทศ", "world"); } else log("(ในประวัติศาสตร์จริง) กองทัพเมียนมายึดอำนาจ เกิดสงครามกลางเมืองทั่วประเทศ", "world"); }),
  H(2023, "h7_ai_boom", () => { queueEvent("ai_boom", {}); log("โมเดลภาษาขนาดใหญ่แพร่หลายทั่วโลก", "world"); }),
  // fictional scenario from here
  H(2026, "h7_scenario", () => log("— ต่อจากนี้เป็นฉากสมมติของเกม ไม่ใช่การพยากรณ์ —", "diverge")),
  H(2028, "h7_tension", () => {
    const c = au25_china();
    if (c === "power") log(`(ฉากสมมติ) ความตึงเครียดในทะเลจีนใต้${alive("roc") ? "และช่องแคบไต้หวัน" : ""}พุ่งสูง กองเรือของหลายชาติประจันหน้ากัน`, "world");
    else if (au25_pChina() >= 6) log(`(ฉากสมมติ) ${S.nation}ซึ่งครองแผ่นดินจีนส่วนใหญ่กลายเป็นคู่ท้าชิงของสหรัฐฯ กองเรือสองฝ่ายประจันหน้ากันในทะเลจีนใต้`, "world");
    else if (c === "vassal") log(`(ฉากสมมติ) กองเรือของหลายชาติประจันหน้ากันในแปซิฟิก แต่จีนเป็นเมืองขึ้นของ${S.nation} จึงไม่ได้ท้าชิงสหรัฐฯ`, "world");
    else if (c === "rump") log("(ฉากสมมติ) กองเรือของหลายชาติประจันหน้ากันในแปซิฟิก แต่จีนแผ่นดินใหญ่ในโลกนี้เหลือเพียงรัฐเล็กที่ท้าชิงสหรัฐฯ ไม่ได้", "world");
    else log("(ฉากสมมติ) กองเรือของหลายชาติประจันหน้ากันในแปซิฟิก แต่โลกนี้ไม่มีจีนแผ่นดินใหญ่ที่จะท้าชิงสหรัฐฯ", "world");
  }),
  H(2030, "h7_ww3", () => {
    const c = au25_china();
    if (c === "power") { queueEvent("ww3_start", {}); return; }
    if (au26_challenger()) { queueEvent("ww3_rival", {}); return; } // we hold China (or China answers to us): the rivalry is ours
    fut().nowar = true; // the fictional China-vs-US war needs an independent, sizeable China
    if (au25_pChina() >= 6) log(`(ฉากสมมติ) ${S.nation}กับสหรัฐฯ ต่างถอยคนละก้าว ความตึงเครียดจึงไม่ลุกลามเป็นสงครามโลกครั้งที่ 3 (ในฉากสมมติเดิมจีนกับสหรัฐฯ รบกันในปีนี้)`, "world");
    else if (c === "vassal") log(`(ฉากสมมติ) จีนเป็นเมืองขึ้นของ${S.nation} ไม่มีมหาอำนาจใดท้าชิงสหรัฐฯ สงครามโลกครั้งที่ 3 จึงไม่เกิดขึ้น`, "world");
    else if (c === "rump") log("(ฉากสมมติ) จีนแผ่นดินใหญ่ในโลกนี้เหลือเพียงรัฐเล็ก ความตึงเครียดในแปซิฟิกจึงไม่ลุกลามเป็นสงครามโลกครั้งที่ 3", "world");
    else log("(ฉากสมมติ) ไม่มีจีนแผ่นดินใหญ่ในโลกนี้ ความตึงเครียดในแปซิฟิกจึงไม่ลุกลามเป็นสงครามโลกครั้งที่ 3", "world");
  }),
  H(2030, "h7_ageing", () => queueEvent("ageing", {})),
  H(2031, "h7_malacca", () => { if (!fut().nowar) queueEvent("malacca", {}); }),
  H(2032, "h7_cyber", () => queueEvent("cyberwar", {})),
  H(2033, "h7_brink", () => { if (!fut().nowar && (au25_china() === "power" || fut().side === "challenger")) queueEvent("nuclear_brink", {}); }),
  H(2035, "h7_ww3_end", () => ww3End()),
  H(2040, "h7_agi", () => queueEvent("agi", {})),
  H(2040, "h7_sea1", () => seaRise(1)),
  H(2055, "h7_sea2", () => seaRise(2)),
  H(2060, "h7_mars", () => log("(ฉากสมมติ) มนุษย์ตั้งฐานถาวรแห่งแรกบนดาวอังคาร", "world")),
  H(2070, "h7_sea3", () => seaRise(3)),
  H(2085, "h7_sea4", () => seaRise(4)),
];

/* ---------- WW3 (fictional) ---------- */
function ww3End() {
  const F = fut();
  if (F.nowar || F.result) return;
  if (F.side === "challenger" || F.side === "detente" || F.side === "race") { F.result = F.side; return; } // our own rivalry ends through gw_end / its lasting effects
  if (F.peace) { log(`(ฉากสมมติ) สงครามจบด้วยสนธิสัญญาสันติภาพที่${S.nation}เป็นตัวกลาง`, "world"); queueEvent("ww3_end", { result: "peace" }); F.result = "peace"; return; }
  let pc = 0.42, pb = 0.25;
  if (F.side === "coalition") pc += 0.08; if (F.side === "china") pb += 0.08;
  const r = rng(), result = !alive("prc") ? "coalition" : r < pc ? "coalition" : r < pc + pb ? "china" : "stalemate";
  F.result = result;
  if (result === "china" && alive("prc")) { spawnPolity({ id: "prc", name: S.polities.prc.name, regions: ["taiwan"].filter(notPlayer) }); S.polities.prc.aggr = 0.4; }
  if (result === "coalition" && alive("prc")) Object.assign(S.polities.prc, { milMult: 2.2, aggr: 0.1 });
  queueEvent("ww3_end", { result });
}
/* ---------- Sea-level rise (fictional pace, real direction) ---------- */
function seaRise(n) {
  const P = S.player;
  Object.values(S.regions).forEach((r) => { if (r.owner !== "P" && lowCoastal(r.id)) r.pop *= 0.96; });
  const mine = playerRegions().filter((r) => lowCoastal(r.id) && !seaProtected(r));
  log(`(ฉากสมมติ) น้ำทะเลสูงขึ้นอีกระลอก (ครั้งที่ ${n}) ที่ราบชายฝั่งทั่วเอเชียเจอน้ำท่วมถาวร`, "world");
  if (mine.length) queueEvent("sea_rise", { n, regions: mine.map((r) => r.id) });
}

/* ---------- Events ---------- */
Object.assign(EV, {
  may1992: {
    title: () => "ประชาชนชุมนุมต้านรัฐบาลทหาร",
    body: () => `ผู้นำกองทัพขึ้นเป็นหัวหน้ารัฐบาลโดยไม่ผ่านการเลือกตั้ง ประชาชน${aud7_scale() === "small" ? "นับพัน" : "นับแสน"}ชุมนุมกลาง${pCapName()} เรียกร้องให้ผู้นำมาจากการเลือกตั้ง (ในประวัติศาสตร์จริงคือเหตุการณ์พฤษภาคม 1992 ที่กรุงเทพฯ)`,
    choices: (p) => EV.student_uprising.choices(p),
  },
  asian_crisis: {
    title: () => "วิกฤตการเงินเอเชีย",
    body: () => `เงินทุนต่างชาติไหลออกจากเอเชีย ค่าเงินของ${S.nation}ดิ่ง บริษัทล้มละลายจำนวนมาก กองทุนการเงินระหว่างประเทศ (IMF) เสนอเงินกู้พร้อมเงื่อนไขรัดเข็มขัด (ในประวัติศาสตร์จริงวิกฤตเริ่มจากไทยลอยค่าเงินบาท)`,
    choices: () => [
      { label: "รับเงินกู้ IMF ตามเงื่อนไข", hint: "ทรัพย์ +30 เสถียรภาพ −6 ชอบธรรม −4", act: () => fx({ treasury: 30, stab: -6, legit: -4 }) },
      { label: "คุมการไหลของเงินทุน (แบบที่มาเลเซียทำจริง)", hint: "การค้า −6 เสถียรภาพ +2", act: () => fx({ trade: -6, stab: 2 }) },
      { label: "พึ่งตนเอง เศรษฐกิจพอเพียง", hint: "กลมเกลียว +3 ผลผลิตโตช้าลง 10 ปี", act: () => addLasting("ฟื้นเศรษฐกิจแบบพึ่งตนเอง", { output: -0.05, cohesionT: 3 }, 10, "ลดหนี้ต่างประเทศ ส่งเสริมชุมชน") },
    ],
  },
  uhc2002: {
    title: () => "หลักประกันสุขภาพถ้วนหน้า",
    body: () => `ในประวัติศาสตร์จริงไทยเริ่มโครงการ 30 บาทรักษาทุกโรคใน ค.ศ. 2002 คนจนในชนบทเข้าถึงโรงพยาบาลได้เป็นครั้งแรก ${S.nation}จะตั้งระบบแบบเดียวกันหรือไม่`,
    choices: () => [
      { label: "ตั้งระบบให้ทุกคน", hint: "ทรัพย์ −40 ชาวนาพอใจ ได้วิทยาการหลักประกันสุขภาพเร็วขึ้น", disabled: S.player.treasury < 40, act: () => { S.player.treasury -= 40; if (!hasTech("uhc")) S.player.progress.uhc = (S.player.progress.uhc || 0) + 3000; return fx({ legit: 4, fac: { farmers: 10 } }); } },
      { label: "ยังไม่ทำ", hint: "", act: () => "ยังใช้ระบบเดิม" },
    ],
  },
  tsunami: {
    title: () => "สึนามิ",
    body: (p) => { const m = aud7_mine(p.regions); return `คลื่นยักษ์จากแผ่นดินไหวนอกสุมาตราซัดเข้าชายฝั่ง${(m.length ? m : p.regions).map(regName).join(" ")} ทั้งชาวบ้านและนักท่องเที่ยวเสียชีวิตจำนวนมาก`; },
    choices: (p) => [
      { label: "ระดมกู้ภัย ตั้งระบบเตือนภัย", hint: "ทรัพย์ −30 ประชากรในพื้นที่ −1%", act: () => { S.player.treasury = Math.max(0, S.player.treasury - 30); p.regions.forEach((r) => { if (S.regions[r].owner === "P") S.regions[r].pop *= 1 - 0.01 * (typeof hzdMult === "function" ? hzdMult("tsunami", r) : 1); }); return fx({ legit: 3 }); } },
      { label: "รับความช่วยเหลือจากนานาชาติ", hint: "ประชากรในพื้นที่ −2% ไมตรีกับต่างชาติดีขึ้น", act: () => { p.regions.forEach((r) => { if (S.regions[r].owner === "P") S.regions[r].pop *= 1 - 0.02 * (typeof hzdMult === "function" ? hzdMult("tsunami", r) : 1); }); return fx({ trade: 2 }); } },
    ],
  },
  flood2011: {
    title: () => "มหาอุทกภัย",
    body: () => `น้ำเหนือหลากลงลุ่มเจ้าพระยาพร้อมกัน เขื่อนปล่อยน้ำช้าเกินไป นิคมอุตสาหกรรมใน${regName("central")}${S.player.capital === "central" ? "และเมืองหลวงของเรา" : ""}จมน้ำหลายเดือน`,
    choices: () => [
      { label: "ผันน้ำเข้าทุ่ง ปกป้องเมืองและโรงงาน", hint: "ชาวนาไม่พอใจ ผลผลิตเสียหายน้อย", act: () => fx({ fac: { farmers: -8, traders: 4 } }) },
      { label: "แบ่งรับน้ำเท่าๆ กัน", hint: "ทรัพย์ −15% เสถียรภาพ −4", act: () => { S.player.treasury *= 1 - 0.15 * (typeof hzdMult === "function" ? hzdMult("flood", "central") : 1); return fx({ stab: -4 }); } },
    ],
  },
  aec: {
    // four shapes: join ASEAN (normal) · lead the bloc (we are the biggest state) · a two-state free-trade deal ·
    // a common market with our own vassals when no independent state is left
    title: () => { const k = au25_aecKind(), A = au25_sea(); return k === "bloc" ? `ตลาดร่วมของ${S.nation}กับเมืองขึ้น` : k === "pair" ? `เขตการค้าเสรีกับ${au25_short(A.free[0])}` : k === "lead" ? "ประชาคมเศรษฐกิจอุษาคเนย์" : "ประชาคมเศรษฐกิจอาเซียน"; },
    body: () => {
      const k = au25_aecKind(), A = au25_sea(), vs = A.vassals.length ? ` เมืองขึ้นของเรา (${au25_list(A.vassals)}) จะเข้าร่วมด้วย` : "";
      if (k === "bloc") return A.vassals.length
        ? `ไม่เหลือรัฐอิสระอื่นในอุษาคเนย์แล้ว รัฐที่เหลือ (${au25_list(A.vassals)}) ล้วนเป็นเมืองขึ้นของ${S.nation} ขุนนางเสนอให้รวมเป็นตลาดเดียว เปิดสินค้า บริการ และแรงงานระหว่างกัน (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน ค.ศ. 2015)`
        : `อุษาคเนย์แทบทั้งหมดเป็นแผ่นดินของ${S.nation}แล้ว ขุนนางเสนอให้ยกเลิกด่านภาษีระหว่างหัวเมือง รวมเป็นตลาดเดียว (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน ค.ศ. 2015)`;
      if (k === "pair") return `รัฐอิสระอื่นในอุษาคเนย์เหลือเพียง${au25_short(A.free[0])} ซึ่งเสนอเปิดตลาดสินค้า บริการ และแรงงานฝีมือระหว่างกันกับ${S.nation}${vs} (ในประวัติศาสตร์จริงอาเซียนสิบประเทศตั้งประชาคมเศรษฐกิจในปีนี้)`;
      if (k === "lead") return `${S.nation}เป็นรัฐใหญ่ที่สุดในอุษาคเนย์ รัฐอิสระที่เหลือ (${au25_list(A.free)}) ขอให้เรานำตั้งตลาดร่วม เปิดสินค้า บริการ และแรงงานฝีมือระหว่างกัน${vs} (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน)`;
      return `ประเทศอาเซียน (${au25_list(A.free)}) ตกลงเปิดตลาดสินค้า บริการ และแรงงานฝีมือระหว่างกัน และชวน${S.nation}เข้าร่วม${vs}`;
    },
    choices: () => {
      const k = au25_aecKind();
      return [
        { label: k === "bloc" ? "รวมเป็นตลาดเดียวเต็มที่" : k === "lead" ? "นำตั้งประชาคม เปิดตลาดเต็มที่" : "เปิดตลาดเต็มที่", hint: "การค้า +8 ชาวนาไม่พอใจเล็กน้อย", act: () => fx({ trade: 8, fac: { farmers: -3, traders: 6 } }) },
        { label: "เปิดบางส่วน", hint: "การค้า +4", act: () => fx({ trade: 4 }) },
      ];
    },
  },
  covid: {
    title: () => "โรคระบาดใหญ่",
    body: () => "ไวรัสโคโรนาสายพันธุ์ใหม่ระบาดทั่วโลก การท่องเที่ยวหยุดสนิท",
    choices: () => [
      { label: "ปิดเมือง ตรวจ ติดตาม และเร่งฉีดวัคซีน", hint: `การค้า −8 ทรัพย์ −20% ประชากร −${(0.3 * epi()).toFixed(1)}%`, act: () => { S.player.treasury *= 0.8; return fx({ trade: -8, popPct: -0.3 * epi() }); } },
      { label: "เปิดเศรษฐกิจต่อ", hint: `ประชากร −${(1.2 * epi()).toFixed(1)}% เสถียรภาพ −4`, act: () => fx({ popPct: -1.2 * epi(), stab: -4 }) },
    ],
  },
  ai_boom: {
    title: () => "ยุค AI",
    body: () => "ปัญญาประดิษฐ์ที่เขียน แปล และเขียนโปรแกรมได้แพร่ไปทุกที่ ประเทศที่มีคนเรียนสูงและมีข้อมูลดิจิทัลได้เปรียบ",
    choices: () => [
      { label: "ลงทุนสร้าง AI ของเราเอง", hint: "ทรัพย์ −60 ความรู้ +300 วิจัย AI เร็วขึ้น", disabled: S.player.treasury < 60, act: () => { S.player.treasury -= 60; if (!hasTech("ai")) S.player.progress.ai = (S.player.progress.ai || 0) + 4000; return fx({ knowledge: 300 }); } },
      { label: "ใช้ AI ของต่างชาติ", hint: "ผลผลิต +5% นาน 15 ปี", act: () => addLasting("ใช้บริการ AI ต่างชาติ", { output: 0.05 }, 15, "สะดวกแต่ข้อมูลอยู่ต่างประเทศ") },
      { label: "ระวังไว้ก่อน", hint: "", act: () => "รอดูผล" },
    ],
  },
  ww3_start: {
    title: () => "สงครามโลกครั้งที่ 3 (ฉากสมมติ)",
    body: () => {
      const P = S.player, sc = aud7_scale(), coast = pCoastRegs().length > 0;
      let s = `การปะทะในทะเลจีนใต้ลามเป็นสงครามระหว่างจีนกับ${aud7_coalition()} `;
      if (sc === "great") s += `ทั้งสองฝ่ายต่างเร่งดึง${S.nation}ซึ่งเป็นมหาอำนาจในภูมิภาคไปเป็นพันธมิตร`;
      else if (sc === "small") s += `แม้${S.nation}เป็นรัฐเล็ก${coast ? "" : "ที่ไม่มีทางออกทะเล"} ทั้งสองฝ่ายก็ยังกดดันให้เลือกข้าง${coast ? " เพราะต้องการท่าเรือของเรา" : " เพราะถนนและท่อส่งน้ำมันต้องผ่านดินแดนเรา"}`;
      else s += `ทั้งสองฝ่ายกดดันให้${S.nation}และเพื่อนบ้านเลือกข้าง`;
      if (playerBorders("prc")) s += " ดินแดนของเราติดพรมแดนจีนโดยตรง";
      if (P.tributeTo === "prc") s += ` และ${S.nation}ยังส่งบรรณาการให้จีน การเข้ากับอีกฝ่ายคือการแข็งข้อ`;
      else if (P.tributeTo && alive(P.tributeTo)) s += ` ${S.nation}ยังเป็นเมืองขึ้นของ${au25_short(P.tributeTo)} จะเลือกข้างต่างจากเจ้าเหนือหัวต้องระวัง`;
      if (au25_pChina() >= 3) s += ` ส่วนหนึ่งของแผ่นดินจีนเดิมอยู่ในมือเรา จีนจึงมองเราเป็นศัตรูอยู่แล้ว`;
      return s + " (นี่คือฉากสมมติของเกม ไม่ใช่การพยากรณ์)";
    },
    choices: () => [
      { label: "เข้าร่วมฝ่ายพันธมิตรสหรัฐฯ", hint: `กำลังรบ +30% ผลผลิต −10% ถึง ค.ศ. 2036 เสียการค้ากับจีน${playerBorders("prc") ? " ติดพรมแดนจีน จะถูกบุก" : ""}${S.player.tributeTo === "prc" ? " แข็งข้อต่อจีนผู้เป็นเจ้าเหนือหัว" : ""}`, act: () => { fut().side = "coalition"; if (playerBorders("prc")) { const b = playerRegions().find((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === "prc")); delete S.cooldown.inv_prc; queueEvent("invasion", { polity: "prc", region: b.id }); } fx({ trade: -10 }); return addLasting("เศรษฐกิจสงคราม", { mil: 0.3, output: -0.1 }, 6, "โรงงานผลิตอาวุธ เกณฑ์ทหาร"); } },
      { label: "เข้าร่วมฝ่ายจีน", hint: au25_pChina() >= 1 ? `จีนไม่ยอมรับเราเป็นพันธมิตร เพราะเรายึดดินแดนจีนไว้ ${au25_pChina()} พื้นที่` : "ถูกตะวันตกคว่ำบาตร การค้าและผลผลิตลดลงถึง ค.ศ. 2036", disabled: au25_pChina() >= 1 || null, act: () => { fut().side = "china"; if (S.polities.prc) S.polities.prc.rel = 60; return addLasting("ถูกคว่ำบาตรจากตะวันตก", { trade: -0.2, output: -0.1 }, 6, "ส่งออกไปยุโรปและอเมริกาไม่ได้"); } },
      { label: "วางตัวเป็นกลาง", hint: "การค้า −10% ถึง ค.ศ. 2035", act: () => { fut().side = "neutral"; return addLasting("การค้าโลกหยุดชะงัก", { trade: -0.1 }, 5, pCoastRegs().length ? "เส้นทางเดินเรือถูกตัด" : "สินค้าที่ต้องผ่านท่าเรือเพื่อนบ้านถูกตัด"); } },
      { label: "เป็นกลางและเสนอตัวเป็นตัวกลางเจรจา", hint: "อิทธิพล −20 ต้องมีชอบธรรม 55+ จะมีโอกาสหยุดสงครามได้ใน ค.ศ. 2033", disabled: S.player.influence < 20 || S.player.legit < 55, act: () => { S.player.influence -= 20; fut().side = "mediator"; return "เสนอตัวเป็นตัวกลาง"; } },
    ],
  },
  ww3_rival: {
    title: () => "สหรัฐฯ ตั้งแนวปิดล้อมเรา (ฉากสมมติ)",
    body: () => {
      const cn = au25_pChina(), v = au25_china() === "vassal";
      const why = cn >= 6 ? `${S.nation}ครองแผ่นดินจีน ${cn} พื้นที่` : `จีนเป็นเมืองขึ้นของ${S.nation}`;
      return `${why} สหรัฐฯ เห็นเราเป็นคู่ท้าชิงอันดับหนึ่ง จึงรวม${gwList(au26_rivalFoes())}ตั้งแนวปิดล้อมในแปซิฟิก เรือรบประจันหน้ากันในทะเลจีนใต้${v ? " และเรียกร้องให้เราปล่อยจีนเป็นอิสระ" : ""} (ในฉากสมมติเดิม จีนเป็นฝ่ายท้าชิง แต่ในโลกนี้คือเรา · ฉากสมมติของเกม ไม่ใช่การพยากรณ์)`;
    },
    choices: () => {
      const foes = au26_rivalFoes(), P = S.player, v = au25_china() === "vassal";
      return [
        { label: `เผชิญหน้า รบกับ${gwList(foes)}`, hint: "สงครามโลกครั้งที่ 3 กับเรา จบ ค.ศ. 2035 ชนะ: ชอบธรรม +12 และคุมแปซิฟิก · แพ้: ถูกจำกัดกองทัพ", act: () => {
          fut().side = "challenger"; if (typeof startWar === "function") startWar("สงครามโลกครั้งที่ 3 (ฉากสมมติ)", au26_rivalFoes(), 2035, { boost: 2.2 });
          return addLasting("เศรษฐกิจสงคราม", { mil: 0.3, agri: -0.1 }, 6, "ระดมทุกอย่างเพื่อสงคราม"); } },
        { label: "เจรจาลดความตึงเครียด แบ่งเขตอิทธิพล", hint: "ชอบธรรม +4 การค้า −5% 10 ปี ไม่มีสงคราม", act: () => { fut().side = "detente"; fut().nowar = true; addLasting("สนธิสัญญาแบ่งเขตอิทธิพล", { trade: -0.05 }, 10, "ข้อตกลงกับสหรัฐฯ"); return fx({ legit: 4 }); } },
        { label: "แข่งสะสมอาวุธ ไม่ยิงก่อน", hint: "กำลังรบ +20% ผลผลิต −8% 15 ปี (สงครามเย็นรอบใหม่)", act: () => { fut().side = "race"; fut().nowar = true; return addLasting("สงครามเย็นรอบใหม่", { mil: 0.2, agri: -0.08 }, 15, "แข่งอาวุธกับสหรัฐฯ"); } },
        v ? { label: "ปล่อยจีนเป็นอิสระเพื่อสันติภาพ", hint: "จีนเลิกเป็นเมืองขึ้น ชอบธรรม +6 สหรัฐฯ ถอนแนวปิดล้อม", act: () => { if (S.polities.prc) { S.polities.prc.tributeTo = null; S.polities.prc.rel = 20; } fut().nowar = true; fut().side = "detente"; return fx({ legit: 6 }); } } : null,
      ].filter(Boolean);
    },
  },
  ageing: {
    title: () => "สังคมสูงวัย",
    body: () => "คนเกิดน้อยลงมาก คนวัยทำงานลดลงทุกปี ผู้สูงอายุมีสัดส่วนเกินหนึ่งในสี่ (ไทยจริงเป็นสังคมสูงวัยระดับสุดยอดในราว ค.ศ. 2030)",
    choices: () => [
      { label: "เปิดรับแรงงานย้ายถิ่น", hint: "ประชากร +4% กลมเกลียว −4", act: () => fx({ popPct: 4, cohesion: -4 }) },
      { label: "ใช้หุ่นยนต์และระบบอัตโนมัติแทนแรงงาน", hint: hasTech("automation") ? "ผลผลิต +12% ถาวร" : "ต้องมีโรงงานอัตโนมัติก่อน ตอนนี้ได้ผลครึ่งเดียว", act: () => addLasting("หุ่นยนต์ดูแลและผลิตแทนคน", { output: hasTech("automation") ? 0.12 : 0.06 }, null, "หุ่นยนต์ในโรงงาน โรงพยาบาล และบ้านพักผู้สูงอายุ") },
      { label: "จ่ายเงินให้มีลูก", hint: "ทรัพย์ −50 ประชากรโต +10% ถาวร", disabled: S.player.treasury < 50, act: () => { S.player.treasury -= 50; return addLasting("สวัสดิการเด็กเกิดใหม่", { growth: 0.1 }, null, "เงินอุดหนุนเด็กและศูนย์เลี้ยงเด็กฟรี"); } },
      { label: "ไม่ทำอะไร", hint: "ประชากรโต −20% ถาวร", act: () => addLasting("ประชากรหดตัว", { growth: -0.2 }, null, "คนเกิดน้อยกว่าคนตาย") },
    ],
  },
  malacca: {
    title: () => "ช่องแคบมะละกาถูกปิด (ฉากสมมติ)",
    body: () => {
      const strait = aud7_mine(aud7_ids("malacca")), kra = aud7_mine(aud7_ids("kra"));
      let s = `เรือรบและทุ่นระเบิดปิดช่องแคบมะละกา${strait.length ? `หน้าชายฝั่ง${strait.map(regName).join(" ")}ของเรา` : ""} เรือสินค้าครึ่งหนึ่งของโลกต้องอ้อม ราคาน้ำมันพุ่ง`;
      if (!pCoastRegs().length) s += ` แม้${S.nation}ไม่มีทางออกทะเล น้ำมันและสินค้าที่ผ่านท่าเรือเพื่อนบ้านก็แพงขึ้นมาก`;
      if (S.player.flags.kra && kra.length) return s + " แต่เรามีคลองข้ามคอคอดอยู่แล้ว";
      if (S.player.flags.kra) return s + " คลองข้ามคอคอดที่เราเคยขุดตอนนี้อยู่นอกดินแดนของเรา";
      return s + (kra.length ? ` มีคนเสนอให้ขุดคลองข้ามคอคอดกระผ่าน${kra.map(regName).join(" ")}ของเรา` : " มีคนเสนอให้ขุดคลองข้ามคอคอดกระ แต่คอคอดไม่ได้อยู่ในดินแดนของเรา") + " (แนวคิดที่มีมาตั้งแต่ ค.ศ. 1677)";
    },
    choices: () => {
      const kraOk = aud7_mine(aud7_ids("kra")).length > 0;
      if (S.player.flags.kra && kraOk) return [{ label: "เปิดคลองข้ามคอคอดที่เรามีอยู่แล้วให้เรือทั้งโลก", hint: "การค้า +12 ทรัพย์ +80 ทุกฝ่ายต้องง้อเรา", act: () => fx({ trade: 12, treasury: 80, legit: 4 }) }, { label: "ปิดคลองไม่ให้ฝ่ายใดใช้", hint: "เป็นกลางแท้ ชอบธรรม +2", act: () => fx({ legit: 2 }) }];
      return [
        { label: "ขุดคลองข้ามคาบสมุทร", hint: kraOk ? "ทรัพย์ −200 การค้า +20% ถาวร ภักดี −2" : "ต้องมีดินแดนบนคอคอด", disabled: !kraOk || S.player.flags.kra || S.player.treasury < 200, act: () => { S.player.treasury -= 200; fut().kra = true; S.player.flags.kra = true; addDivergence(`${S.nation} ขุดคลองข้ามคอคอดกระสำเร็จ`); fx({ loyalty: -2 }); return addLasting("คลองข้ามคอคอด", { trade: 0.2 }, null, "เส้นทางเดินเรือใหม่ระหว่างอ่าวไทยและอันดามัน"); } },
        { label: "สร้างสะพานเศรษฐกิจทางบก (ท่าเรือ+รถไฟ)", hint: kraOk ? "ทรัพย์ −80 การค้า +8% นาน 30 ปี" : "ต้องมีดินแดนบนคอคอด", disabled: !kraOk || S.player.treasury < 80, act: () => { S.player.treasury -= 80; return addLasting("แลนด์บริดจ์", { trade: 0.08 }, 30, "ท่าเรือสองฝั่งเชื่อมด้วยรถไฟและท่อน้ำมัน"); } },
        { label: "ปันส่วนน้ำมัน รอให้จบ", hint: "เสถียรภาพ −5", act: () => fx({ stab: -5 }) },
      ];
    },
  },
  cyberwar: {
    title: () => "สงครามไซเบอร์ (ฉากสมมติ)",
    body: () => "ระบบไฟฟ้า ธนาคาร และโรงพยาบาลถูกโจมตีทางไซเบอร์ ข่าวปลอมจาก AI ระบาดทุกช่องทาง",
    choices: () => {
      const strong = hasTech("quantumnet") || hasTech("ai");
      return [
        { label: "ตั้งกองบัญชาการไซเบอร์", hint: strong ? "ทรัพย์ −40 ป้องกันได้" : "ทรัพย์ −40 ยังไม่มีวิทยาการพอ ป้องกันได้ครึ่งเดียว", disabled: S.player.treasury < 40, act: () => { S.player.treasury -= 40; return strong ? fx({ legit: 2 }) : fx({ stab: -3 }); } },
        { label: "ตัดอินเทอร์เน็ตต่างประเทศชั่วคราว", hint: "การค้า −6 ปัญญา −3", act: () => fx({ trade: -6, wisdom: -3 }) },
        { label: "สอนประชาชนให้รู้ทันข่าวปลอม", hint: "ปัญญา +3 เสถียรภาพ −3", act: () => fx({ wisdom: 3, stab: -3 }) },
      ];
    },
  },
  nuclear_brink: {
    title: () => "ปากเหวนิวเคลียร์ (ฉากสมมติ)",
    body: () => { const side = fut().side; if (side === "challenger") return `${S.nation}กับ${aud7_coalition()} ต่างขู่ใช้อาวุธนิวเคลียร์ทางยุทธวิธี โลกเหลือเวลาไม่กี่วันก่อนหายนะ เราเป็นคู่สงครามโดยตรง (ฉากสมมติ)`; return `จีนและ${aud7_coalition()} ขู่ใช้อาวุธนิวเคลียร์ทางยุทธวิธี โลกเหลือเวลาไม่กี่วันก่อนหายนะ${side === "coalition" || side === "china" ? ` ${S.nation}อยู่ในสงครามด้วย จึงเป็นตัวกลางไม่ได้` : ""}`; },
    choices: () => {
      const F = fut(), P = S.player;
      const pm = clamp(0.25 + P.legit / 250 + P.wisdom / 300 + (F.side === "mediator" ? 0.2 : 0) + (hasTech("nuke") ? 0.05 : 0), 0.05, 0.85);
      const direct = F.side === "challenger" ? [{ label: "เสนอหยุดยิงกับสหรัฐฯ โดยตรง", hint: `อิทธิพล −15 โอกาส ${pct(pm)}% · สำเร็จ: สงครามจบเสมอ ชอบธรรม +6`, disabled: P.influence < 15 || null,
        act: () => { P.influence -= 15; if (rng() < pm) { if (P.gwar) P.gwar.until = S.year; log(`(ฉากสมมติ) ${S.nation}กับสหรัฐฯ ตกลงหยุดยิงก่อนถึงหายนะนิวเคลียร์`, "good"); return fx({ legit: 6 }); } return "สหรัฐฯ ยังไม่ยอมหยุดยิง"; } }] : [];
      return [
        ...direct,
        { label: "เป็นตัวกลางเจรจาหยุดยิง", hide: F.side === "challenger", hint: `อิทธิพล −15 โอกาส ${pct(pm)}% · สำเร็จ: สงครามจบ ชอบธรรม +15`, disabled: P.influence < 15 || ["coalition", "china", "challenger"].includes(F.side), act: () => { P.influence -= 15; if (rng() < pm) { F.peace = true; addDivergence(`${S.nation} เป็นตัวกลางหยุดสงครามโลกครั้งที่ 3`); return fx({ legit: 15, trade: 6 }); } return fx({ legit: -3 }) + " · การเจรจาล้มเหลว"; } },
        { label: "สร้างหลุมหลบภัยและสำรองอาหาร", hint: "ทรัพย์ −50 ถ้าเกิดหายนะจะเสียหายน้อยลง", disabled: P.treasury < 50, act: () => { P.treasury -= 50; F.shelter = true; return "เตรียมรับมือ"; } },
        { label: "รอดูเหตุการณ์", hint: "", act: () => { if (rng() < (F.side === "challenger" ? 0.2 : 0.12)) { F.nuclear = true; Object.values(S.regions).forEach((r) => { r.pop *= 0.96; }); playerRegions().forEach((r) => { r.pop *= F.shelter ? 0.99 : 0.95; }); log("(ฉากสมมติ) มีการใช้อาวุธนิวเคลียร์ทางยุทธวิธี ฝุ่นและควันทำให้พืชผลทั่วโลกเสียหาย", "bad"); return "เกิดหายนะนิวเคลียร์จำกัดวง ประชากรทั่วโลกลดลง"; } return "ทั้งสองฝ่ายถอยจากปากเหว"; } },
      ].filter((c) => !c.hide);
    },
  },
  ww3_end: {
    title: () => "สงครามโลกครั้งที่ 3 จบ (ฉากสมมติ)",
    body: (p) => ({ peace: `ทั้งสองฝ่ายลงนามสันติภาพโดยมี${S.nation}เป็นตัวกลาง`, coalition: alive("prc") ? "ฝ่ายพันธมิตรสหรัฐฯ ชนะ จีนยอมหยุดยิงและถอนกำลังจากทะเลจีนใต้" : "ฝ่ายพันธมิตรสหรัฐฯ ชนะ รัฐบาลจีนแผ่นดินใหญ่ล่มสลายไประหว่างสงคราม", china: S.regions.taiwan && S.regions.taiwan.owner === "prc" ? "จีนชนะ ได้ไต้หวันและคุมทะเลจีนใต้" : "จีนชนะ คุมทะเลจีนใต้ได้", stalemate: "ไม่มีใครชนะ หยุดยิงตามแนวเดิม ทุกฝ่ายบอบช้ำ" })[p.result],
    choices: (p) => {
      const F = fut(), won = (F.side === "coalition" && p.result === "coalition") || (F.side === "china" && p.result === "china");
      const lost = (F.side === "coalition" && p.result === "china") || (F.side === "china" && p.result === "coalition");
      return [{ label: "ฟื้นฟูบ้านเมือง", hint: won ? "ฝ่ายชนะ: ชอบธรรม +8 การค้า +6 ความรู้ +500" : lost ? "ฝ่ายแพ้: ทรัพย์ −30% ชอบธรรม −10 ถูกคว่ำบาตรถึง ค.ศ. 2045" : "ชอบธรรม +3", act: () => {
        S.player.lasting = S.player.lasting.filter((l) => !["เศรษฐกิจสงคราม", "ถูกคว่ำบาตรจากตะวันตก", "การค้าโลกหยุดชะงัก"].includes(l.name));
        if (won) return fx({ legit: 8, trade: 6, knowledge: 500 });
        if (lost) { S.player.treasury *= 0.7; addLasting("มาตรการลงโทษหลังสงคราม", { trade: -0.15 }, 10, "ข้อจำกัดการค้าและเทคโนโลยี"); return fx({ legit: -10 }); }
        return fx({ legit: 3 });
      } }];
    },
  },
  agi: {
    title: () => "ปัญญาประดิษฐ์ทั่วไป (ฉากสมมติ)",
    body: () => "AI ที่คิดได้ทุกเรื่องเท่าหรือเกินมนุษย์ปรากฏขึ้น งานจำนวนมากหายไป แต่การค้นพบใหม่เกิดเร็วขึ้นหลายเท่า",
    choices: () => [
      { label: "ใช้เต็มที่ แจกเงินพื้นฐานให้ทุกคน", hint: "ผลผลิต +30% ความรู้ +50% ทรัพย์ −20%/ครั้ง เสถียรภาพ −5", act: () => { S.player.treasury *= 0.8; fx({ stab: -5 }); return addLasting("AI ทั่วไปและเงินพื้นฐาน", { output: 0.3, know: 0.5 }, null, "คนทำงานน้อยลง รัฐแจกเงินทุกเดือน"); } },
      { label: "ใช้แบบควบคุม", hint: "ผลผลิต +12% ความรู้ +20%", act: () => addLasting("AI ภายใต้การกำกับ", { output: 0.12, know: 0.2 }, null, "ใช้เฉพาะงานที่ผ่านการตรวจสอบ") },
      { label: "ห้ามใช้", hint: "นักบวชและผู้อาวุโสพอใจ ตามหลังโลก", act: () => fx({ fac: { clergy: 6, elders: 6 } }) },
    ],
  },
  sea_rise: {
    title: (p) => `น้ำทะเลหนุน ระลอกที่ ${p.n} (ฉากสมมติ)`,
    body: (p) => `ที่ลุ่มริมทะเลใน${(aud7_mine(p.regions).length ? aud7_mine(p.regions) : p.regions).map(regName).join(" ")} เริ่มจมใต้น้ำถาวร น้ำเค็มรุกเข้านาข้าว${p.regions.includes(S.player.capital) ? " เมืองหลวงของเราก็อยู่ในพื้นที่เสี่ยง" : ""}`,
    choices: (p) => {
      const P = S.player, cost = 60 + p.regions.length * 30;
      const inland = playerRegions().filter((r) => !lowCoastal(r.id)).sort((a, b) => b.pop - a.pop)[0];
      const out = [
        { label: "สร้างกำแพงกั้นทะเลและประตูน้ำ", hint: `ทรัพย์ −${cost} ป้องกันได้ 30 ปี`, disabled: P.treasury < cost, act: () => { P.treasury -= cost; fut().seawall = S.year + 30; return "สร้างกำแพงกั้นทะเล"; } },
        { label: "ถอยร่น ย้ายผู้คนขึ้นที่สูง", hint: "ประชากรในพื้นที่ −10% ย้ายไปอยู่ที่สูง ภักดีในพื้นที่ −5", act: () => { p.regions.forEach((rid) => { const r = S.regions[rid]; if (r.owner !== "P") return; const moved = r.pop * 0.1; r.pop -= moved; r.loyalty = clamp(r.loyalty - 5, 0, 100); if (inland) inland.pop += moved; }); return "ผู้คนย้ายขึ้นที่สูง"; } },
      ];
      if (inland && p.regions.includes(P.capital)) out.push({ label: `ย้ายเมืองหลวงไป${regName(inland.id)}`, hint: "ชอบธรรม −3 อิทธิพล −10", disabled: P.influence < 10, act: () => { P.influence -= 10; P.capital = inland.id; ensureProvinces(); addDivergence(`${S.nation} ย้ายเมืองหลวงหนีน้ำทะเลไป${regName(inland.id)}`); return fx({ legit: -3 }); } });
      out.push({ label: "ไม่ทำอะไร", hint: "ประชากรในพื้นที่ −8% เสถียรภาพ −5", act: () => { p.regions.forEach((rid) => { if (S.regions[rid].owner === "P") S.regions[rid].pop *= 1 - 0.08 * (typeof hzdMult === "function" ? hzdMult("sea", rid) : 1); }); fut().sunk.push(...p.regions); return fx({ stab: -5 }); } });
      return out;
    },
  },
});

/* ---------- Chapters ---------- */
DATA.CHAPTERS[5].next = "บทที่เจ็ดต่อทันที: วิกฤตต้มยำกุ้ง สึนามิ น้ำท่วมใหญ่ โรคระบาด ยุค AI ถึงปัจจุบัน ค.ศ. 2025";
DATA.CHAPTERS[5].nextShort = "บทที่เจ็ดถึง ค.ศ. 2025";
DATA.CHAPTERS.push({ end: 2025, title: "จบบทที่เจ็ด", era: "ปัจจุบัน", next: "บทสุดท้ายเป็นฉากสมมติ: สงครามโลกครั้งที่ 3 ปี 2030 สังคมสูงวัย AI และน้ำทะเลหนุน จนถึง ค.ศ. 2100", nextShort: "บทสุดท้ายถึง ค.ศ. 2100", reportYear: 2025 });

TIMELINE.push(...TL_ADD5);
TIMELINE.sort((a, b) => a.y - b.y);

/* ---------- v1.9: far-future items, so the shop still has something after the real timeline runs out ---------- */
DATA.FUTURE.push(
  { id: "f_fusionmini", cat: "ไกลอนาคต", name: "เตาปฏิกรณ์ฟิวชันขนาดเล็ก", real: 2120, tp: 8, shock: 6, desc: "พลังงานสะอาดราคาถูกในทุกเมือง", mods: { output: 0.15, treasury: 0.1 } },
  { id: "f_nanowall", cat: "ไกลอนาคต", name: "กำแพงทะเลวัสดุนาโน", real: 2110, tp: 6, shock: 4, desc: "กันน้ำทะเลหนุน ที่ราบชายฝั่งกลับมาทำกินได้", mods: { popCap: 0.12, growth: 0.03 } },
  { id: "f_aigov", cat: "ไกลอนาคต", name: "ระบบราชการ AI ที่ตรวจสอบได้", real: 2150, tp: 8, shock: 8, desc: "ทุกคำสั่งเปิดให้ประชาชนตรวจดูได้", mods: { centralT: 6, stabT: 4 } },
  { id: "f_agecure", cat: "ไกลอนาคต", name: "ยาชะลอวัย", real: 2130, tp: 7, shock: 8, desc: "คนทำงานได้นานขึ้น สังคมสูงวัยกลับมีพลัง", mods: { lifespan: 15, growth: 0.03 } },
  { id: "f_seacity", cat: "ไกลอนาคต", name: "เมืองลอยน้ำและใต้ทะเล", real: 2200, tp: 10, shock: 10, desc: "อยู่อาศัยบนทะเลที่เคยกลืนแผ่นดิน", mods: { popCap: 0.3, trade: 0.1 } },
  { id: "f_neurolearn", cat: "ไกลอนาคต", name: "การเรียนรู้ผ่านประสาท", real: 2250, tp: 10, shock: 12, desc: "เรียนสิ่งที่เคยใช้สิบปีได้ในไม่กี่เดือน", mods: { know: 0.4, wisdomT: 6 } },
);

/* ---------- audit 2: English for the new world-aware lines ---------- */
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  " (ในประวัติศาสตร์จริงอังกฤษคืนฮ่องกงให้จีนในปีนี้ ในเกมนี้ฝั่งกวางตุ้งเป็นของ${…})": " (In real history Britain returned Hong Kong to China this year; in this game the Guangdong coast belongs to {1})",
  "สึนามิมหาสมุทรอินเดียซัดชายฝั่งอันดามันและสุมาตรา ชายฝั่งที่เสียหายหนักส่วนใหญ่อยู่ในดินแดนของ${…} (ในประวัติศาสตร์จริงคนตายราว 230,000 คนใน 14 ประเทศ)": "The Indian Ocean tsunami strikes the Andaman coast and Sumatra; most of the worst-hit shore lies in {1} (in real history about 230,000 people died in 14 countries)",
  "(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้อุษาคเนย์แทบทั้งหมดเป็นแผ่นดินของ${…} ไม่เหลือรัฐอื่นให้รวมกลุ่ม": "(In real history ASEAN founded its Economic Community this year) In this game almost all of Southeast Asia belongs to {1}; no other state is left to form a bloc",
  "ตั้งประชาคมเศรษฐกิจอาเซียน (${…}) ${…}เป็นเมืองขึ้นของ${…} จึงไม่ได้รับเชิญโดยตรง": "The ASEAN Economic Community is founded ({1}); {2} is a tributary of {3} and is not invited in its own name",
  "(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้รัฐที่เหลือในอุษาคเนย์ล้วนเป็นเมืองขึ้นของ${…}": "(In real history ASEAN founded its Economic Community this year) In this game every remaining state in Southeast Asia is a vassal of {1}",
  "(ในประวัติศาสตร์จริงอาเซียนตั้งประชาคมเศรษฐกิจในปีนี้) ในเกมนี้เหลือรัฐอิสระอื่นในอุษาคเนย์เพียง${…}": "(In real history ASEAN founded its Economic Community this year) In this game the only other independent state left in Southeast Asia is {1}",
  "(ในประวัติศาสตร์จริง) กองทัพเมียนมายึดอำนาจ เกิดสงครามกลางเมืองทั่วประเทศ ในเกมนี้พม่าเป็นเมืองขึ้นของ${…}": "(In real history) The Myanmar military seizes power and civil war breaks out nationwide; in this game Burma is a vassal of {1}",
  "(ฉากสมมติ) ${…}ซึ่งครองแผ่นดินจีนส่วนใหญ่กลายเป็นคู่ท้าชิงของสหรัฐฯ กองเรือสองฝ่ายประจันหน้ากันในทะเลจีนใต้": "(Fictional scenario) {1}, which holds most of China, becomes the challenger of the United States; the two fleets face off in the South China Sea",
  "(ฉากสมมติ) กองเรือของหลายชาติประจันหน้ากันในแปซิฟิก แต่จีนเป็นเมืองขึ้นของ${…} จึงไม่ได้ท้าชิงสหรัฐฯ": "(Fictional scenario) Fleets of many nations face off in the Pacific, but China is a vassal of {1} and does not challenge the United States",
  "(ฉากสมมติ) กองเรือของหลายชาติประจันหน้ากันในแปซิฟิก แต่จีนแผ่นดินใหญ่ในโลกนี้เหลือเพียงรัฐเล็กที่ท้าชิงสหรัฐฯ ไม่ได้": "(Fictional scenario) Fleets of many nations face off in the Pacific, but mainland China in this world is only a small state that cannot challenge the United States",
  "(ฉากสมมติ) ${…}กับสหรัฐฯ ต่างถอยคนละก้าว ความตึงเครียดจึงไม่ลุกลามเป็นสงครามโลกครั้งที่ 3 (ในฉากสมมติเดิมจีนกับสหรัฐฯ รบกันในปีนี้)": "(Fictional scenario) {1} and the United States each step back, so the tension does not become World War III (in the original scenario China and the US go to war this year)",
  "(ฉากสมมติ) จีนเป็นเมืองขึ้นของ${…} ไม่มีมหาอำนาจใดท้าชิงสหรัฐฯ สงครามโลกครั้งที่ 3 จึงไม่เกิดขึ้น": "(Fictional scenario) China is a vassal of {1}; no great power challenges the United States, so World War III never happens",
  "(ฉากสมมติ) จีนแผ่นดินใหญ่ในโลกนี้เหลือเพียงรัฐเล็ก ความตึงเครียดในแปซิฟิกจึงไม่ลุกลามเป็นสงครามโลกครั้งที่ 3": "(Fictional scenario) Mainland China in this world is only a small state, so tensions in the Pacific do not escalate into World War III",
  "ผู้นำกองทัพขึ้นเป็นหัวหน้ารัฐบาลโดยไม่ผ่านการเลือกตั้ง ประชาชน${…}ชุมนุมกลาง${…} เรียกร้องให้ผู้นำมาจากการเลือกตั้ง (ในประวัติศาสตร์จริงคือเหตุการณ์พฤษภาคม 1992 ที่กรุงเทพฯ)": "The army leader becomes head of government without an election. {1} of people rally in central {2}, demanding that the leader be chosen by election (in real history, the May 1992 events in Bangkok)",
  "นับพัน": "Thousands", "นับแสน": "Hundreds of thousands",
  "ตลาดร่วมของ${…}กับเมืองขึ้น": "A common market of {1} and its vassals",
  "เขตการค้าเสรีกับ${…}": "Free trade area with {1}",
  "ประชาคมเศรษฐกิจอุษาคเนย์": "Southeast Asian Economic Community",
  " เมืองขึ้นของเรา (${…}) จะเข้าร่วมด้วย": " Our vassals ({1}) will join too",
  "ไม่เหลือรัฐอิสระอื่นในอุษาคเนย์แล้ว รัฐที่เหลือ (${…}) ล้วนเป็นเมืองขึ้นของ${…} ขุนนางเสนอให้รวมเป็นตลาดเดียว เปิดสินค้า บริการ และแรงงานระหว่างกัน (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน ค.ศ. 2015)": "No other independent state is left in Southeast Asia; the remaining states ({1}) are all vassals of {2}. Officials propose merging them into one market for goods, services and labor (in real history, the ASEAN Economic Community of 2015)",
  "อุษาคเนย์แทบทั้งหมดเป็นแผ่นดินของ${…}แล้ว ขุนนางเสนอให้ยกเลิกด่านภาษีระหว่างหัวเมือง รวมเป็นตลาดเดียว (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน ค.ศ. 2015)": "Almost all of Southeast Asia now belongs to {1}. Officials propose abolishing the toll posts between provinces to make one market (in real history, the ASEAN Economic Community of 2015)",
  "รัฐอิสระอื่นในอุษาคเนย์เหลือเพียง${…} ซึ่งเสนอเปิดตลาดสินค้า บริการ และแรงงานฝีมือระหว่างกันกับ${…}${…} (ในประวัติศาสตร์จริงอาเซียนสิบประเทศตั้งประชาคมเศรษฐกิจในปีนี้)": "The only other independent state left in Southeast Asia is {1}, which offers {2} an open market in goods, services and skilled labor{3} (in real history the ten ASEAN countries founded their Economic Community this year)",
  "${…}เป็นรัฐใหญ่ที่สุดในอุษาคเนย์ รัฐอิสระที่เหลือ (${…}) ขอให้เรานำตั้งตลาดร่วม เปิดสินค้า บริการ และแรงงานฝีมือระหว่างกัน${…} (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน)": "{1} is the largest state in Southeast Asia. The remaining independent states ({2}) ask us to lead a common market in goods, services and skilled labor{3} (in real history, the ASEAN Economic Community)",
  "ประเทศอาเซียน (${…}) ตกลงเปิดตลาดสินค้า บริการ และแรงงานฝีมือระหว่างกัน และชวน${…}เข้าร่วม${…}": "ASEAN countries ({1}) agree to open markets for goods, services and skilled labor among themselves, and invite {2} to join{3}",
  "รัฐอิสระในอุษาคเนย์ชวน${…}ซึ่งเป็นรัฐใหญ่ที่สุดให้นำตั้งตลาดร่วม (ในประวัติศาสตร์จริงคือประชาคมเศรษฐกิจอาเซียน)": "The independent states of Southeast Asia ask {1}, the largest among them, to lead a common market (in real history, the ASEAN Economic Community)",
  "รวมเป็นตลาดเดียวเต็มที่": "Merge fully into one market",
  "นำตั้งประชาคม เปิดตลาดเต็มที่": "Lead the community and fully open the market",
  " ${…}ยังเป็นเมืองขึ้นของ${…} จะเลือกข้างต่างจากเจ้าเหนือหัวต้องระวัง": " {1} is still a vassal of {2}; taking a different side from its overlord is risky",
  " ส่วนหนึ่งของแผ่นดินจีนเดิมอยู่ในมือเรา จีนจึงมองเราเป็นศัตรูอยู่แล้ว": " Part of China's old land is in our hands, so China already sees us as an enemy",
  "กำลังรบ +30% ผลผลิต −10% ถึง ค.ศ. 2036 เสียการค้ากับจีน${…}${…}": "Combat strength +30% Output −10% until 2036 CE Lose trade with China{1}{2}",
  " แข็งข้อต่อจีนผู้เป็นเจ้าเหนือหัว": " Defies China, our overlord",
});
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {"จีนไม่ยอมรับเราเป็นพันธมิตร เพราะเรายึดดินแดนจีนไว้ ${…} พื้นที่": "China won't have us as an ally: we hold {1} areas of Chinese land", "สหรัฐฯ ตั้งแนวปิดล้อมเรา (ฉากสมมติ)": "The US moves to contain us (fictional)", "${…}ครองแผ่นดินจีน ${…} พื้นที่": "{1} holds {2} areas of China", "จีนเป็นเมืองขึ้นของ${…}": "China is a vassal of {1}", "${…} สหรัฐฯ เห็นเราเป็นคู่ท้าชิงอันดับหนึ่ง จึงรวม${…}ตั้งแนวปิดล้อมในแปซิฟิก เรือรบประจันหน้ากันในทะเลจีนใต้${…} (ในฉากสมมติเดิม จีนเป็นฝ่ายท้าชิง แต่ในโลกนี้คือเรา · ฉากสมมติของเกม ไม่ใช่การพยากรณ์)": "{1}. The US sees us as its main rival and gathers {2} into a Pacific containment line; warships face off in the South China Sea{3} (in the original scenario China is the challenger, but in this world it is us · a fictional scenario, not a forecast)", " และเรียกร้องให้เราปล่อยจีนเป็นอิสระ": " and it demands that we set China free", "เผชิญหน้า รบกับ${…}": "Stand firm and fight {1}", "สงครามโลกครั้งที่ 3 กับเรา จบ ค.ศ. 2035 ชนะ: ชอบธรรม +12 และคุมแปซิฟิก · แพ้: ถูกจำกัดกองทัพ": "World War III against us, ends 2035 · win: legitimacy +12 and the Pacific · lose: army limits", "สงครามโลกครั้งที่ 3 (ฉากสมมติ)": "World War III (fictional)", "เศรษฐกิจสงคราม": "War economy", "ระดมทุกอย่างเพื่อสงคราม": "Everything mobilised for war", "เจรจาลดความตึงเครียด แบ่งเขตอิทธิพล": "Negotiate détente and split spheres of influence", "ชอบธรรม +4 การค้า −5% 10 ปี ไม่มีสงคราม": "Legitimacy +4, trade −5% for 10 years, no war", "สนธิสัญญาแบ่งเขตอิทธิพล": "Spheres-of-influence treaty", "ข้อตกลงกับสหรัฐฯ": "Agreement with the US", "แข่งสะสมอาวุธ ไม่ยิงก่อน": "Arms race, never fire first", "กำลังรบ +20% ผลผลิต −8% 15 ปี (สงครามเย็นรอบใหม่)": "Army +20%, output −8% for 15 years (a new cold war)", "สงครามเย็นรอบใหม่": "A new cold war", "แข่งอาวุธกับสหรัฐฯ": "Arms race with the US", "ปล่อยจีนเป็นอิสระเพื่อสันติภาพ": "Free China for peace", "จีนเลิกเป็นเมืองขึ้น ชอบธรรม +6 สหรัฐฯ ถอนแนวปิดล้อม": "China is no longer our vassal, legitimacy +6, the US stands down", "${…}กับ${…} ต่างขู่ใช้อาวุธนิวเคลียร์ทางยุทธวิธี โลกเหลือเวลาไม่กี่วันก่อนหายนะ เราเป็นคู่สงครามโดยตรง (ฉากสมมติ)": "{1} and {2} both threaten tactical nuclear weapons; the world is days from disaster and we are a direct party (fictional)", "เสนอหยุดยิงกับสหรัฐฯ โดยตรง": "Offer the US a ceasefire directly", "อิทธิพล −15 โอกาส ${…}% · สำเร็จ: สงครามจบเสมอ ชอบธรรม +6": "Influence −15, odds {1}% · success: the war ends in a draw, legitimacy +6", "(ฉากสมมติ) ${…}กับสหรัฐฯ ตกลงหยุดยิงก่อนถึงหายนะนิวเคลียร์": "(fictional) {1} and the US agree a ceasefire before nuclear disaster", "สหรัฐฯ ยังไม่ยอมหยุดยิง": "The US won't stop yet", "จีนซึ่งเป็นเมืองขึ้นของ${…}เปิดประเทศ": "China, a vassal of {1}, opens up"});
