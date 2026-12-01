/* ขวัญแผ่นดิน — v0.5, chapter four (1800–1914): the colonial age.
 * Pressure from each Western power builds up; at 100 it sends an ultimatum the player can
 * fight, settle with a treaty, cede, "hide the city" from, or turn against a rival power.
 * Loaded after history2.js. */
"use strict";

/* ---------- Western policy stances ---------- */
const COL_STANCES = {
  open:    { name: "เปิดรับตะวันตก", desc: "ค้าขายเต็มที่ ลอกแบบวิทยาการได้เร็ว ชาติตะวันตกได้สิ่งที่ต้องการโดยไม่ต้องใช้กำลัง แต่วัฒนธรรมเดิมสั่นคลอน", trade: 15, tech: 0.8, pressure: 0.75, cohesion: -4 },
  balance: { name: "ถ่วงดุล", desc: "ค้ากับทุกชาติ ไม่ให้ชาติใดได้เปรียบ (แนวทางที่สยามใช้จริง)", trade: 5, tech: 1, pressure: 1, cohesion: 0 },
  hide:    { name: "ซ่อนเมือง", desc: "ปิดเมืองท่า ทำตัวให้ยากจนและไม่น่าสนใจ ย้ายผู้คนและทรัพย์ขึ้นที่สูง ชาติตะวันตกสนใจน้อยลงมาก แต่การค้าและวิทยาการแทบหยุด", trade: -20, tech: 1.4, pressure: 0.35, cohesion: 3 },
};
/* v1.12: remember beating a Western power; envoys and pressure respect it for two generations */
function noteWin(power) { const C = colState(); if (!C.wins) C.wins = {}; C.wins[power] = S.year; }
function wonAgainst(power, years = 60) { const C = colState(); const y = C.wins && C.wins[power]; return y !== undefined && S.year - y <= years; }
function colState() {
  const P = S.player;
  if (!P.colonial) P.colonial = { stance: "balance", pressure: {}, cd: 0, treaties: 0, buffer: false, lost: [] };
  return P.colonial;
}
function westPowers() { return Object.values(S.polities).filter((p) => p.alive && p.tag === "west" && polityRegions(p.id).length > 0); }
function colStance() { return COL_STANCES[(S.player.colonial || {}).stance] || COL_STANCES.balance; }
/* hooks read by the engine */
function colonialTradeBonus() { return S.year >= 1780 && S.player.colonial ? colStance().trade : 0; }
function colonialTechMult() { return S.year >= 1780 && S.player.colonial ? colStance().tech : 1; }
function colonialCohesion() { return S.year >= 1780 && S.player.colonial ? colStance().cohesion : 0; }

/* How close a power is to the player: shares a border, can reach by sea, or only by global reach */
function powerNearness(id) {
  if (playerBorders(id)) return 1;
  const mine = playerRegions(), theirs = polityRegions(id);
  const sea = mine.some((r) => MAP.coastal[r.id] && theirs.some((t) => (MAP.seaDist[r.id] || {})[t.id] <= 14));
  if (sea) return 0.6;
  return S.year >= 1850 && mine.some((r) => MAP.coastal[r.id]) ? 0.15 : 0; // no border, no shared sea: they barely notice us
}
/* Gap between the player's arms/industry and the world, in centuries */
function techGapCenturies() { return (domainStatus("mil").behind + domainStatus("industry").behind) / 200; }

function colonialTick(dt) {
  if (S.year < 1800 || S.year > 1945 || S.ended) return; // after 1945 the colonial age is ending (v0.6 adds decolonization)
  const P = S.player, C = colState();
  if (!playerRegions().length || P.gwar) return;
  const era = S.year < 1830 ? 0.5 : S.year < 1870 ? 1 : 1.4;
  const gap = techGapCenturies();
  westPowers().forEach((w) => {
    const near = powerNearness(w.id);
    let rate = 0.9 * near * era * (1 + gap * 0.8) * colStance().pressure * (1 - P.wisdom / 400) * (1 - P.central / 400) * (C.buffer ? 0.55 : 1);
    if (P.tributeTo === w.id) rate = 0;
    if (wonAgainst(w.id, 50)) rate *= 0.5; // a power we beat treads carefully
    C.pressure[w.id] = clamp((C.pressure[w.id] || 0) + rate * dt, 0, 100);
    if (C.pressure[w.id] >= 100 && S.year >= (C.cd || 0) && !au23_pending(w.id)) { // one waiting ultimatum per power
      C.cd = S.year + 6; C.pressure[w.id] = 85;
      queueEvent("colonial_ultimatum", { power: w.id, region: ultimatumTarget(w.id), reason: "pressure" });
    }
  });
  for (const k in C.pressure) if (!S.polities[k] || !S.polities[k].alive || !polityRegions(k).length) delete C.pressure[k];
}
function ultimatumTarget(powerId) {
  const mine = playerRegions().filter((r) => r.id !== S.player.capital);
  if (!mine.length) return null;
  const capEth = S.regions[S.player.capital].eth;
  const score = (r) => r.loyalty + ethSim(r.eth, capEth) * 30 - ([...MAP.adj[r.id]].some((n) => S.regions[n].owner === powerId) ? 40 : 0) - (MAP.coastal[r.id] ? 10 : 0);
  return mine.sort((a, b) => score(a) - score(b))[0].id;
}
function hideOdds(regionId) {
  const P = S.player, terr = regionId ? REG[regionId].terrain : "plain";
  return clamp(0.28 + (["mountain", "jungle", "highland"].includes(terr) ? 0.2 : 0) + (P.colonial && P.colonial.stance === "hide" ? 0.15 : 0) + P.wisdom / 400 + P.cohesion / 400 - P.trade / 300, 0.05, 0.85);
}
function balanceOdds(powerId) {
  const P = S.player, rivals = westPowers().filter((w) => w.id !== powerId && powerNearness(w.id) >= 0.6);
  if (!rivals.length) return 0;
  // each appeal to the other powers works less well than the last
  return clamp((0.25 + P.legit / 300 + P.wisdom / 300 + (P.colonial.buffer ? 0.15 : 0) + rivals.length * 0.05) * Math.pow(0.8, P.colonial.balanceUses || 0), 0.05, 0.9);
}
function addTreaty(powerName) {
  const P = S.player, C = colState();
  C.treaties++;
  const name = "สนธิสัญญาไม่เป็นธรรม";
  const prev = P.lasting.find((l) => l.name === name);
  const n = C.treaties;
  if (prev) prev.mods = { trade: 0.12 * Math.min(n, 3), centralT: -4 * Math.min(n, 3), legitT: -3 * Math.min(n, 3) };
  else P.lasting.push({ name, mods: { trade: 0.12, centralT: -4, legitT: -3 }, desc: "สิทธิสภาพนอกอาณาเขตและภาษีขาเข้าต่ำ คนในบังคับต่างชาติไม่ต้องขึ้นศาลเรา", until: null });
  log(`ลงนามสนธิสัญญากับ${powerName} ยอมให้สิทธิสภาพนอกอาณาเขตและภาษีขาเข้าต่ำ`, "gov");
}
function renegotiateOdds() {
  const P = S.player;
  return clamp(0.15 + (P.wisdom - 40) / 150 + (P.central - 40) / 200 + (hasTech("law") ? 0.08 : 0) + (hasTech("statistics") ? 0.08 : 0) + (S.year >= 1900 ? 0.1 : 0), 0.03, 0.9);
}
function renegotiateTreaties(roll) {
  const P = S.player, C = colState(), p = renegotiateOdds();
  P.influence = Math.max(0, P.influence - 15);
  if (roll < p) { P.lasting = P.lasting.filter((l) => l.name !== "สนธิสัญญาไม่เป็นธรรม"); C.treaties = 0; P.legit = clamp(P.legit + 8, 0, 100); log("เจรจายกเลิกสนธิสัญญาไม่เป็นธรรมสำเร็จ ได้อำนาจศาลและภาษีคืน", "good"); if (S.year < 1920) addDivergence("ยกเลิกสิทธิสภาพนอกอาณาเขตได้เร็วกว่าสยามจริง (ค.ศ. 1938)"); return { outcome: "success", text: "ชอบธรรม +8" }; }
  westPowers().forEach((w) => { C.pressure[w.id] = clamp((C.pressure[w.id] || 0) + 15, 0, 100); });
  log("การเจรจายกเลิกสนธิสัญญาล้มเหลว ชาติตะวันตกไม่พอใจ", "bad");
  return { outcome: "fail", text: "แรงกดดันจากทุกชาติ +15" };
}

/* Scripted colonial expansion: AI-held regions change hands; player-held ones become ONE ultimatum per power.
 * needBase: the real move was launched from a colony next door (Java, Saigon, the Straits...). If the power holds
 * nothing near the targets it does not happen at all. Otherwise a power with no base near our land is "distant":
 * it sends at most one weaker expedition per generation, only by sea, and not against a state it cannot hope to cow.
 * Returns the regions taken from AI holders; `.demand` lists the regions demanded from the player. */
function colonize(spec, regs, reason, needBase) {
  const out = [], hit = [];
  out.demand = [];
  regs.forEach((rid) => {
    const r = S.regions[rid]; if (!r) return;
    if (r.owner === "P") { hit.push(rid); return; }
    const own = S.polities[r.owner]; if (own && own.tributeTo === "P") return; // player's vassals are under player's protection
    if (r.owner === spec.id) return;
    out.push(rid);
  });
  const name = au23_baseName((S.polities[spec.id] && S.polities[spec.id].alive ? S.polities[spec.id].name : null) || spec.name);
  if (needBase && !au23_near(spec.id, regs)) {
    out.length = 0;
    if (hit.length) log(`${name}ไม่มีฐานที่มั่นเหลือใกล้${hit.map(regName).join(" ")} จึงไม่อาจเรียกร้องดินแดนจาก${S.nation}${reason ? ` (ในประวัติศาสตร์จริง ${reason})` : ""}`, "world");
    return out;
  }
  const pend = au23_pending(spec.id);
  let far = !!(pend && pend.params.far);
  if (hit.length && !pend && !au23_near(spec.id, hit, out)) { // a demand already waiting simply grows
    const why = au23_farWhy(spec, hit);
    if (why) log(`${name}ไม่มีฐานที่มั่นใกล้${hit.map(regName).join(" ")} และ${why} จึงไม่ส่งคำขาดมา${reason ? ` (ในประวัติศาสตร์จริง ${reason})` : ""}`, "world");
    else far = true;
    if (why) hit.length = 0;
  }
  if (out.length || hit.length) {
    const cur = S.polities[spec.id];
    spawnPolity(WEST(Object.assign({ regions: out, aggr: 0.03, targets: [] }, spec, cur && cur.alive ? { name: cur.name, basePower: cur.basePower || spec.basePower } : {})));
    const w = S.polities[spec.id]; w.alive = true;
    if (!polityRegions(spec.id).length) w.name = au23_baseName(w.name); // "เยอรมนี (นิวกินี)" with no New Guinea is just เยอรมนี
    if (!polityRegions(spec.id).length && hit.length) w.home = hit[0]; // keeps a fleet on station until the ultimatum is settled
  }
  if (hit.length) {
    if (far && !pend) { const C = colState(); if (!C.au23_far) C.au23_far = {}; C.au23_far[spec.id] = S.year; }
    au23_demand(spec.id, hit, reason, far);
    out.demand = hit;
  }
  return out;
}
/* why a distant power (no base near our land) does NOT send an expedition; null = it does */
function au23_farWhy(spec, regs) {
  const C = colState(), last = C.au23_far && C.au23_far[spec.id];
  if (!pCoastRegs().length) return `${S.nation}ไม่มีเมืองท่าให้กองเรือเข้าถึง`;
  if (wonAgainst(spec.id)) return `ยังจำความพ่ายแพ้ต่อ${S.nation}ได้`;
  if (last !== undefined && S.year - last < 30) return "เพิ่งส่งกองเรือมาเมื่อไม่นาน";
  if (battleOdds(regionDefense(regs[0]), au23_power(spec) * 0.5) >= 0.75) return `เห็นว่า${S.nation}แข็งแกร่งเกินกว่าจะบีบจากแดนไกล`;
  return null;
}
/* strength of a power, also before it exists on the map (same home-strength formula as polityPower) */
function au23_power(spec) {
  if (S.polities[spec.id]) return polityPower(spec.id);
  return (spec.basePower || 40) * (1 + Math.max(0, S.year - 1500) / 200) * (1 + Math.max(0, S.year - 1800) / 30) * popEra(S.year);
}
/* one pending ultimatum per power: a new demand joins the one already waiting */
function au23_pending(power) { return S.queue.find((e) => e.def === "colonial_ultimatum" && e.params && e.params.power === power); }
function au23_demand(power, regs, reason, far) {
  const q = au23_pending(power);
  if (q) {
    const p = q.params, old = p.regions || (p.region ? [p.region] : []);
    p.regions = [...new Set(old.concat(regs))]; p.region = p.region || p.regions[0];
    if (reason && (!p.reason || p.reason === "pressure")) p.reason = reason;
    if (!far) p.far = false;
    return;
  }
  queueEvent("colonial_ultimatum", { power, region: regs[0], regions: regs.slice(), reason, far: !!far });
}
/* the regions an ultimatum asks for (old saves carry only `region`) */
function au23_asked(p) { return p.regions && p.regions.length ? p.regions : p.region ? [p.region] : []; }
/* v-audit: helpers so scripted colonial news follows the real map */
function aud5_owners(regs) { const o = {}; regs.forEach((r) => { o[r] = S.regions[r] ? S.regions[r].owner : null; }); return o; }
/* regions that `power` gained since the snapshot (optionally only from the given previous owners) */
function aud5_gained(power, before, from) { return Object.keys(before).filter((r) => S.regions[r] && S.regions[r].owner === power && before[r] !== power && (!from || from.includes(before[r]))); }
function aud5_real(text) { return `ในประวัติศาสตร์จริง ${text}`; }
/* log the real line if it happened in this game, otherwise keep it as a history note */
function aud5_news(happened, text) { log(happened ? text : aud5_real(text), "world"); }
/* How a power's threat reaches the player: a fleet at our port, an army at our border, or envoys */
function aud5_threat(powerId) {
  const mine = playerRegions(), theirs = polityRegions(powerId);
  const near = mine.filter((r) => MAP.coastal[r.id] && theirs.some((t) => (MAP.seaDist[r.id] || {})[t.id] <= 14)).sort((a, b) => b.pop - a.pop)[0];
  if (near) return { fleet: true, text: `ส่งเรือปืนมาจอดหน้า${REG[near.id].name}` };
  if (playerBorders(powerId)) return { fleet: false, text: "ยกทัพมาประชิดชายแดน" };
  if (pPort() && !theirs.length) return { fleet: true, text: `ส่งกองเรือจากแดนไกลมาจอดหน้า${pPort()}` }; // no colony anywhere near: the fleet sails from home
  if (pPort()) return { fleet: true, text: `ส่งเรือปืนมาจอดหน้า${pPort()}` };
  return { fleet: false, text: "ส่งทูตพร้อมกองทหารคุ้มกันมา" };
}
/* the Opium War needs a Qing China holding Canton and a British presence in the region */
function au23_opium() { return alive("qing") && alive("britain") && S.regions.guangdong.owner === "qing"; }
/* southern Chinese emigrant homelands the player holds, and where their migrants go inside our realm */
function au23_cnHome() { return ["guangdong", "fujian"].filter((r) => S.regions[r].owner === "P"); }
function au23_cnDest() { if (!["guangdong", "fujian"].includes(S.player.capital)) return pCapName(); const c = pCoastRegs().filter((r) => !["guangdong", "fujian", "hainan"].includes(r.id)).sort((a, b) => b.pop - a.pop)[0]; return c ? REG[c.id].name : pCapName(); }
const BRITAIN = { id: "britain", name: "อังกฤษ", basePower: 70 };
const FRANCE = { id: "france", name: "ฝรั่งเศส", basePower: 60 };
const DUTCH = { id: "voc", name: "เนเธอร์แลนด์ (อินเดียตะวันออก)", basePower: 45 };

/* ---------- Timeline 1800–1914 ---------- */
const TL_ADD3 = [
  H(1800, "h5_voc_end", () => { rename("voc", "เนเธอร์แลนด์ (อินเดียตะวันออก)"); Object.values(S.polities).forEach((p) => { if (p.tag === "west") { p.aggr = 0.03; p.targets = []; } }); log(alive("voc") ? "บริษัท VOC ล้มละลาย รัฐบาลเนเธอร์แลนด์รับอาณานิคมไปดูแลเอง" : "บริษัท VOC ล้มละลาย (ในประวัติศาสตร์จริง รัฐบาลเนเธอร์แลนด์รับอาณานิคมในหมู่เกาะไปดูแลเอง แต่ที่นี่ดัตช์ไม่เหลืออาณานิคมในภูมิภาคแล้ว)", "world"); }),
  H(1790, "h5_konbaung_calm", () => { if (alive("konbaung")) Object.assign(S.polities.konbaung, { aggr: 0.15, milMult: 2.0 }); if (alive("qing")) S.polities.qing.milMult = Math.max(S.polities.qing.milMult, 2.6); }),
  H(1802, "h5_nguyen", () => {
    const regs = ["redriver", "thanh", "champa", "kauthara", "highland", "dongnai", "delta"].filter((r) => notPlayer(r) && !isWestern(S.regions[r].owner));
    if (regs.length) { spawnPolity({ id: "nguyen", name: "เวียดนาม (ราชวงศ์เหงียน)", type: "empire", milMult: 2.3, aggr: 0.7, faith: "buddhism", regions: regs, targets: ["tonle", "kampong", "xieng", "vte"] }); if (alive("daiviet")) S.polities.daiviet.alive = polityRegions("daiviet").length > 0; log("เจ้าอนัมก๊ก (ยาลอง) รวมเวียดนามตั้งราชวงศ์เหงียน ตั้งเมืองหลวงที่เว้", "world"); }
  }),
  H(1819, "h5_singapore", () => { colonize(BRITAIN, ["johor"], "สแตมฟอร์ด แรฟเฟิลส์ต้องการตั้งสิงคโปร์"); aud5_news(S.regions.johor.owner === "britain", "แรฟเฟิลส์ตั้งสิงคโปร์ให้บริษัทอินเดียตะวันออกของอังกฤษ"); }),
  H(1824, "h5_burma1", () => {
    const before = aud5_owners(["arakan", "tenas", "manipur"]);
    colonize(BRITAIN, Object.keys(before), "สงครามอังกฤษ-พม่าครั้งที่ 1");
    if (alive("konbaung")) S.polities.konbaung.milMult = 2.0;
    const fromBurma = aud5_gained("britain", before, ["konbaung"]), got = aud5_gained("britain", before);
    if (fromBurma.length) log(`สงครามอังกฤษ-พม่าครั้งที่ 1 พม่าเสีย${fromBurma.map(regName).join(" ")}ให้อังกฤษ`, "world");
    else if (got.length) log(`อังกฤษยึด${got.map(regName).join(" ")} (ในประวัติศาสตร์จริงพม่าเสียยะไข่ ตะนาวศรี และอัสสัมในสงครามอังกฤษ-พม่าครั้งที่ 1)`, "world");
    else log(aud5_real("สงครามอังกฤษ-พม่าครั้งที่ 1 พม่าเสียยะไข่ ตะนาวศรี และอัสสัม (ค.ศ. 1824–1826)"), "world");
  }),
  H(1826, "h5_burney", () => { if (!S.player.tributeTo && alive("britain") && (playerBorders("britain") || pCoastRegs().length)) queueEvent("burney", {}); }),
  H(1827, "h5_anouvong", () => {
    let took = [];
    if (alive("rattanakosin") && alive("lanxang")) { const before = aud5_owners(regsOf(["lanxang"])); spawnPolity({ id: "rattanakosin", name: S.polities.rattanakosin.name, regions: regsOf(["lanxang"]) }); took = aud5_gained("rattanakosin", before); }
    const real = "เจ้าอนุวงศ์แห่งเวียงจันทน์ยกทัพหมายเป็นอิสระจากกรุงเทพฯ ถูกปราบ เวียงจันทน์ถูกทำลาย (ค.ศ. 1827–1828)";
    if (took.includes("vte")) log(real, "world");
    else if (took.length) log(`${polName("rattanakosin")}ปราบล้านช้างแล้วผนวก${took.map(regName).join(" ")} (${aud5_real(real)})`, "world");
    else log(aud5_real(real), "world");
  }),
  H(1830, "h5_java", () => { colonize(DUTCH, ["eastjava", "westjava"], "สงครามชวา", true); aud5_news(["eastjava", "westjava"].some((r) => S.regions[r].owner === "voc"), "ดัตช์ชนะสงครามชวา บังคับชาวนาปลูกพืชส่งออก (ระบบเพาะปลูก)"); }),
  H(1833, "h5_siam_viet", () => aud5_news(alive("rattanakosin") && alive("nguyen") && alive("angkor") && !playerVassal("angkor") && ["tonle", "kampong"].every((r) => S.regions[r].owner !== "P"), "สยามและเวียดนามรบกันเรื่องกัมพูชา (ค.ศ. 1833–1845) สุดท้ายกัมพูชาขึ้นกับทั้งสองฝ่าย")),
  H(1835, "h5_bradley", () => { if (S.player.contacts.west) queueEvent("missionary_doctor", {}); }),
  H(1830, "h5_chinese", () => queueEvent("chinese_labor", {})),
  H(1839, "h5_opium", () => {
    const real = "สงครามฝิ่น อังกฤษชนะจีน ได้ฮ่องกงและบังคับเปิดเมืองท่า (ค.ศ. 1839–1842)";
    if (au23_opium()) { S.polities.qing.milMult = 2.2; log(real, "world"); return; }
    if (S.regions.guangdong.owner === "P") log(`ไม่เกิดสงครามฝิ่นที่กวางตุ้ง เพราะ${regName("guangdong")}เป็นของ${S.nation} (ในประวัติศาสตร์จริง ${real})`, "world");
    else log(aud5_real(real), "world");
  }),
  H(1841, "h5_sarawak", () => { colonize(BRITAIN, ["sarawak"], "เจมส์ บรูคได้เป็นรายาแห่งซาราวัก"); }),
  H(1850, "h5_taiping", () => { if (alive("qing")) Object.assign(S.polities.qing, { milMult: 1.8, aggr: 0.1 }); aud5_news(alive("qing"), "กบฏไท่ผิงในจีน มีคนตายราว 20–30 ล้านคน (ค.ศ. 1850–1864)"); }),
  H(1852, "h5_burma2", () => {
    const before = aud5_owners(["pegu", "mon"]);
    colonize(BRITAIN, Object.keys(before), "สงครามอังกฤษ-พม่าครั้งที่ 2");
    const fromBurma = aud5_gained("britain", before, ["konbaung"]), got = aud5_gained("britain", before);
    if (fromBurma.includes("pegu")) log("อังกฤษยึดพม่าตอนล่างรวมทั้งย่างกุ้ง", "world");
    else if (got.length) log(`อังกฤษยึด${got.map(regName).join(" ")} (ในประวัติศาสตร์จริงอังกฤษยึดพม่าตอนล่างรวมทั้งย่างกุ้งในสงครามอังกฤษ-พม่าครั้งที่ 2)`, "world");
    else log(aud5_real("อังกฤษยึดพม่าตอนล่างรวมทั้งย่างกุ้ง (ค.ศ. 1852)"), "world");
  }),
  H(1853, "h5_perry", () => aud5_news(alive("japan"), "กองเรือดำของพลเรือจัตวาเพอร์รีบังคับญี่ปุ่นเปิดประเทศ")),
  H(1855, "h5_bowring", () => {
    const siamReal = alive("rattanakosin") && S.regions.central.owner === "rattanakosin";
    if (!S.player.tributeTo && alive("britain") && powerNearness("britain") > 0) { queueEvent("bowring", {}); log(`ทูตอังกฤษมาขอทำสนธิสัญญาการค้าที่${pCapName()} (ในประวัติศาสตร์จริงคือเซอร์จอห์น เบาริงที่กรุงเทพฯ)`, "world"); }
    else aud5_news(siamReal, "เซอร์จอห์น เบาริงมาทำสนธิสัญญาการค้ากับสยามที่กรุงเทพฯ");
  }),
  H(1858, "h5_cochin", () => { colonize(FRANCE, ["delta", "dongnai"], "ฝรั่งเศสยึดไซ่ง่อนและโคชินไชนา"); aud5_news(["delta", "dongnai"].some((r) => S.regions[r].owner === "france"), "ฝรั่งเศสบุกดานังและไซ่ง่อน (ค.ศ. 1858–1862)"); }),
  H(1860, "h5_amur", () => { colonize({ id: "russia", name: "รัสเซีย", basePower: 55 }, ["primorye"], "รัสเซียผนวกดินแดนอามูร์"); aud5_news(S.regions.primorye.owner === "russia", "รัสเซียได้ดินแดนริมแม่น้ำอามูร์และอุสซูรีจากจีน ตั้งวลาดีวอสต็อก"); }),
  H(1863, "h5_cambodia", () => {
    const regs = ["tonle", "kampong"], real = "สมเด็จพระนโรดมยอมให้กัมพูชาเป็นรัฐในอารักขาของฝรั่งเศส (ค.ศ. 1863)";
    if (regs.some((r) => S.regions[r].owner === "P")) {
      const before = aud5_owners(regs);
      const res = colonize(FRANCE, regs, "ฝรั่งเศสต้องการกัมพูชาเป็นรัฐในอารักขา", true);
      const got = aud5_gained("france", before);
      if (res.demand.length) log(`ฝรั่งเศสยื่นคำขาดเรียกดินแดนเขมรที่${S.nation}ปกครองอยู่${got.length ? ` และผนวก${got.map(regName).join(" ")}ไปแล้ว` : ""} (${aud5_real(real)})`, "bad");
      else if (got.length) log(`ฝรั่งเศสผนวก${got.map(regName).join(" ")} (${aud5_real(real)})`, "world");
      else log(aud5_real(real), "world");
      return;
    }
    if (alive("angkor")) { aud5_news(alive("france") && au23_near("france", regs) && setLord("angkor", "france"), real); return; } // a protectorate needs a French base next door
    const before = aud5_owners(regs);
    colonize(FRANCE, regs, "", true);
    const got = aud5_gained("france", before);
    if (got.length) log(`ฝรั่งเศสผนวก${got.map(regName).join(" ")} (${aud5_real(real)})`, "world"); else log(aud5_real(real), "world");
  }),
  H(1868, "h5_meiji", () => {
    if (!alive("japan")) { log(aud5_real("การปฏิรูปเมจิ ญี่ปุ่นตั้งรัฐบาลรวมศูนย์ ตั้งโรงเรียน ทหารเกณฑ์ ทางรถไฟ และโรงงาน (ค.ศ. 1868)"), "world"); return; }
    rename("japan", "จักรวรรดิญี่ปุ่น (เมจิ)", { milMult: 3.6, aggr: 0.4, tag: "modern" }); queueEvent("meiji", {}); log("การปฏิรูปเมจิ ญี่ปุ่นตั้งรัฐบาลรวมศูนย์ ตั้งโรงเรียน ทหารเกณฑ์ ทางรถไฟ และโรงงาน", "world");
  }),
  H(1873, "h5_aceh_war", () => aud5_news(alive("voc") && au23_near("voc", ["aceh"]) && S.regions.aceh.owner !== "P" && S.regions.aceh.owner !== "voc" && !playerVassal(S.regions.aceh.owner), "ดัตช์เปิดสงครามกับอาเจะห์ รบกันนานกว่า 30 ปี")),
  H(1874, "h5_pangkor", () => {
    // Pangkor (1874) was about Perak; Kedah stayed a Siamese tributary until 1909 (see h5_anglo_siam)
    const o = S.regions.kedah.owner;
    if (o !== "rattanakosin" && (S.polities[o] || {}).tributeTo !== "rattanakosin") colonize(BRITAIN, ["kedah"], "สนธิสัญญาปังกอร์ อังกฤษขยายอำนาจในรัฐมลายู", true);
  }),
  H(1879, "h5_ryukyu", () => { if (alive("japan") && notPlayer("ryukyu")) spawnPolity({ id: "japan", name: S.polities.japan.name, regions: ["ryukyu"] }); aud5_news(S.regions.ryukyu.owner === "japan", "ญี่ปุ่นผนวกริวกิวเป็นจังหวัดโอกินาวา"); }),
  H(1883, "h5_tonkin", () => {
    const before = aud5_owners(["redriver", "thanh", "champa", "kauthara", "highland"]);
    colonize(FRANCE, Object.keys(before), "ฝรั่งเศสยึดตังเกี๋ยและอันนัม", true); // launched from Saigon
    if (alive("nguyen") && !polityRegions("nguyen").length) S.polities.nguyen.alive = false;
    const fromViet = aud5_gained("france", before, ["nguyen"]), got = aud5_gained("france", before);
    const china = alive("qing") ? " จีนรบแพ้ฝรั่งเศส (ค.ศ. 1884–1885)" : "";
    if (fromViet.length) log(`${alive("nguyen") ? `ฝรั่งเศสยึด${fromViet.map(regName).join(" ")}จากเวียดนาม` : "ฝรั่งเศสยึดเวียดนามทั้งหมด"}${china}`, "world");
    else if (got.length) log(`ฝรั่งเศสยึด${got.map(regName).join(" ")} (ในประวัติศาสตร์จริงฝรั่งเศสยึดตังเกี๋ยและอันนัม ค.ศ. 1883–1885)`, "world");
    else log(aud5_real("ฝรั่งเศสยึดเวียดนามทั้งหมด จีนรบแพ้ฝรั่งเศส (ค.ศ. 1884–1885)"), "world");
  }),
  H(1884, "h5_germany", () => { colonize({ id: "germany", name: "เยอรมนี (นิวกินี)", basePower: 45 }, ["png"], "เยอรมนีตั้งอาณานิคมนิวกินี"); }),
  H(1885, "h5_burma3", () => {
    const before = aud5_owners([...new Set(["pyu", "shan", "kachin"].concat(regsOf(["konbaung"])))]);
    colonize(BRITAIN, Object.keys(before), "สงครามอังกฤษ-พม่าครั้งที่ 3");
    if (alive("konbaung") && !polityRegions("konbaung").length) S.polities.konbaung.alive = false;
    const fromBurma = aud5_gained("britain", before, ["konbaung"]), got = aud5_gained("britain", before);
    if (fromBurma.length && !alive("konbaung")) log("อังกฤษยึดมัณฑะเลย์ เนรเทศพระเจ้าธีบอ พม่าทั้งประเทศเป็นอาณานิคม", "world");
    else if (got.length) log(`อังกฤษยึด${got.map(regName).join(" ")} (ในประวัติศาสตร์จริงอังกฤษยึดมัณฑะเลย์ พม่าทั้งประเทศเป็นอาณานิคม ค.ศ. 1885)`, "world");
    else log(aud5_real("อังกฤษยึดมัณฑะเลย์ เนรเทศพระเจ้าธีบอ พม่าทั้งประเทศเป็นอาณานิคม (ค.ศ. 1885)"), "world");
  }),
  H(1890, "h5_consolidate", () => consolidate(1780)),
  H(1887, "h5_indochina", () => { if (["delta", "dongnai", "redriver", "thanh", "champa", "kauthara", "highland", "tonle", "kampong"].some((r) => S.regions[r].owner === "france")) rename("france", "ฝรั่งเศส (อินโดจีนฝรั่งเศส)"); else aud5_news(false, "ฝรั่งเศสรวมอาณานิคมเป็นสหภาพอินโดจีนฝรั่งเศส (ค.ศ. 1887)"); }),
  H(1888, "h5_sabah", () => { colonize(BRITAIN, ["sabah"], "บริษัทบอร์เนียวเหนือของอังกฤษ"); }),
  H(1893, "h5_paknam", () => {
    const laos = ["lpb", "xieng", "vte", "champasak"], SIAM = ["rattanakosin", "lanxang", "lpb_k", "cps_k"];
    const before = aud5_owners(laos);
    const res = colonize(FRANCE, laos.filter((r) => S.regions[r].owner === "P" || SIAM.includes(S.regions[r].owner) || S.regions[r].owner === "t_" + r || (S.polities[S.regions[r].owner] || {}).type === "tribe"), "วิกฤตการณ์ ร.ศ. 112 ฝรั่งเศสต้องการดินแดนฝั่งซ้ายแม่น้ำโขง", true);
    if (res.demand.length) log(`วิกฤตการณ์ ร.ศ. 112 ฝรั่งเศส${aud5_threat("france").text} ยื่นคำขาดเรียก${res.demand.map(regName).join(" ")}จาก${S.nation}`, "bad");
    const fromSiam = aud5_gained("france", before, SIAM), got = aud5_gained("france", before);
    const real = "วิกฤตการณ์ ร.ศ. 112 เรือปืนฝรั่งเศสฝ่าป้อมปากแม่น้ำเจ้าพระยาเข้ามาถึงกรุงเทพฯ สยามต้องยกดินแดนฝั่งซ้ายแม่น้ำโขง";
    if (fromSiam.length && alive("rattanakosin") && S.regions.central.owner === "rattanakosin") log(real, "world");
    else if (got.length) log(`ฝรั่งเศสผนวก${got.map(regName).join(" ")}เข้ากับอินโดจีน (ค.ศ. 1893)`, "world");
    else if (!res.demand.length) log(aud5_real(`${real} (ค.ศ. 1893)`), "world");
  }),
  H(1895, "h5_sinojap", () => {
    if (alive("japan")) { spawnPolity({ id: "japan", name: S.polities.japan.name, regions: ["taiwan"].filter(notPlayer) }); }
    if (alive("joseon") && alive("japan")) { S.polities.joseon.name = "จักรวรรดิเกาหลี"; if (S.polities.joseon.tributeTo !== "P") S.polities.joseon.tributeTo = null; } // the player's vassal stays the player's
    aud5_news(alive("japan") && S.regions.taiwan.owner === "japan", "ญี่ปุ่นชนะจีน ได้ไต้หวัน เกาหลีหลุดจากการเป็นประเทศราชของจีน");
  }),
  H(1896, "h5_buffer", () => {
    const C = colState();
    if (playerBorders("britain") && playerBorders("france") && !S.player.tributeTo) { C.buffer = true; log(`อังกฤษและฝรั่งเศสตกลงให้${S.nation}เป็นรัฐกันชนระหว่างอาณานิคมของทั้งสองฝ่าย`, "good"); }
    else aud5_news(alive("britain") && alive("france") && alive("rattanakosin") && S.regions.central.owner === "rattanakosin", "อังกฤษและฝรั่งเศสตกลงให้ลุ่มเจ้าพระยาเป็นเขตกันชน (ค.ศ. 1896)");
  }),
  H(1898, "h5_usa", () => { if (alive("spain")) { renamePolityOwning("spain", "usa", "สหรัฐอเมริกา (ฟิลิปปินส์)", { basePower: 60, tag: "west", faith: "christian" }); if (S.polities.usa) S.polities.usa.basePower = 60; } aud5_news(alive("usa"), "สงครามสเปน-อเมริกา สหรัฐได้ฟิลิปปินส์ แล้วรบกับขบวนการเอกราชฟิลิปปินส์ต่อ (ค.ศ. 1899–1902)"); }),
  H(1898, "h5_liaodong", () => { colonize({ id: "russia", name: "รัสเซีย", basePower: 55 }, ["liaodong"], "รัสเซียเช่าพอร์ตอาร์เธอร์"); }),
  H(1900, "h5_boxer", () => { if (alive("qing")) S.polities.qing.milMult = 1.5; aud5_news(alive("qing"), "กบฏนักมวยในจีน กองทัพแปดชาติยึดปักกิ่ง"); }),
  H(1904, "h5_aceh_end", () => { const res = colonize(DUTCH, ["aceh", "minang", "palembang", "kalsel", "kutai", "sulawesi"], "ดัตช์ขยายอาณานิคมทั่วหมู่เกาะ", true); if (!res.length && !res.demand.length) log(aud5_real("ดัตช์ปราบอาเจะห์และขยายอาณานิคมทั่วหมู่เกาะอินโดนีเซีย (ค.ศ. 1904)"), "world"); }),
  H(1905, "h5_tsushima", () => {
    const war = alive("japan") && alive("russia");
    if (war && S.regions.liaodong.owner === "russia") spawnPolity({ id: "japan", name: S.polities.japan.name, regions: ["liaodong"] });
    if (S.polities.russia) S.polities.russia.basePower = 40;
    if (war) queueEvent("japan_wins", {});
    aud5_news(war, "ญี่ปุ่นชนะรัสเซียที่สึชิมะ ชาติเอเชียชนะมหาอำนาจยุโรปเป็นครั้งแรกในยุคใหม่");
  }),
  H(1906, "h5_bali", () => { const res = colonize(DUTCH, ["nusa", "moluccas", "papua_w", "papua"], "ดัตช์ยึดบาหลีและหมู่เกาะตะวันออก", true); if (!res.length && !res.demand.length) log(aud5_real("ดัตช์ยึดบาหลีและหมู่เกาะตะวันออก (ค.ศ. 1906)"), "world"); }),
  H(1907, "h5_battambang", () => {
    const o = S.regions.tonle.owner, op = S.polities[o] || {};
    const real = "สยามยกพระตะบอง เสียมราฐ ให้ฝรั่งเศสแลกกับด่านซ้ายและตราด (ค.ศ. 1907)";
    if (o === "P") { colonize(FRANCE, ["tonle"], "ฝรั่งเศสต้องการพระตะบองและเสียมราฐรอบโตนเลสาบ", true); log(aud5_real(real), "world"); return; }
    if (o === "rattanakosin" || o === "t_tonle" || op.type === "tribe") colonize(FRANCE, ["tonle"], "", true);
    if (o === "rattanakosin" && S.regions.tonle.owner === "france") log(real, "world");
    else if (o !== "france" && S.regions.tonle.owner === "france") log(`ฝรั่งเศสผนวก${regName("tonle")} (${aud5_real(real)})`, "world");
    else log(aud5_real(real), "world");
  }),
  H(1909, "h5_anglo_siam", () => {
    const siamOwned = (r) => { const o = S.regions[r].owner, op = S.polities[o] || {}; return o === "rattanakosin" || (op.tributeTo === "rattanakosin" && op.type !== "empire"); };
    const regs = ["kelantan", "kedah"].filter((r) => S.regions[r].owner === "P" || siamOwned(r) || (S.polities[S.regions[r].owner] || {}).type === "tribe");
    const pRegs = regs.filter((r) => S.regions[r].owner === "P");
    const real = "สนธิสัญญาอังกฤษ-สยาม ค.ศ. 1909 สยามยกไทรบุรี กลันตัน ตรังกานู ปะลิส แลกกับเงินกู้สร้างทางรถไฟและการยกเลิกสิทธิสภาพนอกอาณาเขตบางส่วน";
    if (pRegs.length && alive("britain") && au23_near("britain", pRegs)) queueEvent("treaty1909", { regions: pRegs }); // the 1909 deal was struck from British Malaya
    else if (pRegs.length) log(`อังกฤษไม่มีฐานที่มั่นในมลายูใกล้${pRegs.map(regName).join(" ")} จึงไม่มีข้อเสนอแลกดินแดน`, "world");
    const ai = regs.filter((r) => S.regions[r].owner !== "P");
    const fromSiam = ai.filter(siamOwned), before = aud5_owners(ai);
    if (ai.length) colonize(BRITAIN, ai, "", true);
    const got = aud5_gained("britain", before);
    if (got.some((r) => fromSiam.includes(r))) log(real, "world");
    else if (got.length) log(`อังกฤษผนวก${got.map(regName).join(" ")} (${aud5_real(real)})`, "world");
    else log(aud5_real(real), "world");
  }),
  H(1910, "h5_korea", () => {
    const before = aud5_owners(["goguryeo", "hangang", "baekje", "silla"]);
    if (alive("japan")) { spawnPolity({ id: "japan", name: S.polities.japan.name, regions: Object.keys(before).filter(notPlayer) }); }
    aud5_news(aud5_gained("japan", before).length > 0, "ญี่ปุ่นผนวกเกาหลี");
  }),
  H(1911, "h5_xinhai", () => {
    if (alive("qing")) {
      const mong = ["mongol_c", "mongol_e"].filter((r) => S.regions[r].owner === "qing");
      const tib = ["tibet", "kham", "qinghai"].filter((r) => S.regions[r].owner === "qing");
      renamePolityOwning("qing", "roc", "สาธารณรัฐจีน", { type: "empire", milMult: 1.6, aggr: 0.2, tag: "china" });
      if (mong.length) spawnPolity({ id: "mongolia", name: "มองโกเลีย (บอกด์ข่าน)", type: "kingdom", milMult: 1.5, aggr: 0.1, faith: "buddhism", regions: mong });
      if (tib.length) spawnPolity({ id: "tibet13", name: "ทิเบต (ทะไลลามะที่ 13)", type: "kingdom", milMult: 1.4, aggr: 0.1, faith: "buddhism", regions: tib });
      log(`การปฏิวัติซินไฮ่ ราชวงศ์ชิงล่ม ซุน ยัตเซ็นตั้งสาธารณรัฐจีน${mong.length || tib.length ? ` ${[mong.length ? "มองโกเลีย" : "", tib.length ? "ทิเบต" : ""].filter(Boolean).join("และ")}ประกาศแยกตัว` : ""}`, "world");
    } else log(aud5_real("การปฏิวัติซินไฮ่ ราชวงศ์ชิงล่ม ซุน ยัตเซ็นตั้งสาธารณรัฐจีน มองโกเลียและทิเบตประกาศแยกตัว (ค.ศ. 1911–1912)"), "world");
  }),
];

/* ---------- Events ---------- */
Object.assign(EV, {
  colonial_ultimatum: {
    title: (p) => `คำขาดจาก${au23_pname(p.power)}`,
    body: (p) => {
      const C = colState(), asked = au23_asked(p);
      const regs = asked.filter((r) => S.regions[r] && S.regions[r].owner === "P"), gone = asked.filter((r) => !regs.includes(r) && REG[r]);
      const names = (l) => l.map(regName).join(" ");
      const want = regs.length ? `ต้องการ${names(regs)}${gone.length ? ` (${names(gone)}ไม่ได้อยู่ในมือเราแล้ว)` : ""}` : gone.length ? `เคยต้องการ${names(gone)} แต่ตอนนี้ดินแดนนั้นไม่ได้อยู่ในมือเราแล้ว` : `ต้องการให้${S.nation}เป็นรัฐในอารักขา`;
      const farNote = p.far && !polityRegions(p.power).length ? "กองเรือนี้มาจากแดนไกล ไม่มีฐานที่มั่นใกล้ ๆ จึงสู้ได้ไม่เต็มกำลัง " : "";
      return `${au23_pname(p.power)} ${aud5_threat(p.power).text}พร้อมคำขาด${p.reason && p.reason !== "pressure" ? ` (${p.reason})` : ""} ${want} อาวุธของพวกเขามาจากโรงงานอุตสาหกรรมของชาติตะวันตก ${farNote}${C.treaties ? `เราลงนามสนธิสัญญาไม่เป็นธรรมไปแล้ว ${C.treaties} ฉบับ` : ""}`;
    },
    choices: (p) => {
      const P = S.player, C = colState(), w = S.polities[p.power];
      const force = aud5_threat(p.power).fleet ? "เรือปืน" : "กองทัพ";
      if (!w || !w.alive) return [{ label: `${force}ถอยไปเอง`, hint: "", act: () => "สถานการณ์คลี่คลาย" }];
      const asked = au23_asked(p), regs = asked.filter((r) => S.regions[r] && S.regions[r].owner === "P");
      if (asked.length && !regs.length) return [{ label: "สิ่งที่เขาต้องการไม่ได้อยู่ในมือเราแล้ว", hint: `${force}ถอยไป`, act: () => "คำขาดตกไป" }];
      const reg = regs[0] || null, names = regs.map(regName).join(" ");
      const canCede = regs.length && playerRegions().length > regs.length; // giving everything up is not "keeping the rest"
      const cede = (keep) => { regs.forEach((r) => { if (S.regions[r].owner === "P") { transferRegion(r, p.power, keep); C.lost.push({ y: S.year, r, to: w.name }); } }); };
      const front = reg || P.capital;
      const odds = battleOdds(regionDefense(front), polityPower(p.power) * (p.far && !polityRegions(p.power).length ? 0.5 : 0.8)); // a fleet far from any base fights at half strength
      const out = [];
      out.push({ label: "สู้", hint: `โอกาสชนะ ${pct(odds)}% · ชนะ: แรงกดดัน −60 ชอบธรรม +8 · แพ้: เสีย${canCede ? names : "เอกราช"} และค่าปฏิกรรมสงคราม`, act: () => {
        P.weariness = clamp(P.weariness + 15, 0, 100);
        if (rng() < odds) { noteWin(p.power); C.pressure[p.power] = 25; P.legit = clamp(P.legit + 8, 0, 100); addDivergence(`${S.nation} รบชนะ${w.name}`); return `ขับ${force}ของ${w.name}ออกไปได้ (โอกาส ${pct(odds)}%)`; }
        P.treasury = Math.round(P.treasury * 0.6); P.legit = clamp(P.legit - 10, 0, 100); C.pressure[p.power] = 30;
        if (canCede) { cede(30); return `แพ้ศึก เสีย${names}ให้${w.name} และต้องจ่ายค่าปฏิกรรมสงคราม`; }
        P.tributeTo = p.power; return `แพ้ศึก ${S.nation} กลายเป็นรัฐในอารักขาของ${w.name}`;
      } });
      out.push({ label: "ทำสนธิสัญญาแลกกับเอกราช", hint: "ทรัพย์ −20% การค้า + รวมศูนย์และชอบธรรมลดลงทุกปี แรงกดดัน −50", act: () => { P.treasury = Math.round(P.treasury * 0.8); addTreaty(w.name); C.pressure[p.power] = 35; fx({ contact: "west" }); return `ลงนามสนธิสัญญาไม่เป็นธรรมกับ${w.name}`; } });
      if (canCede) out.push({ label: `ยก${names}ให้ เพื่อรักษาส่วนที่เหลือ`, hint: "ชอบธรรม −10 แรงกดดัน −70 (แบบที่สยามจริงทำหลายครั้ง)", act: () => { cede(40); C.pressure[p.power] = 15; return fx({ legit: -10 }) + ` · เสีย${names}`; } });
      out.push({ label: "ซ่อนเมือง ทำให้ดูไม่คุ้มที่จะยึด", hint: `โอกาส ${pct(hideOdds(reg))}% · ย้ายผู้คนและทรัพย์ขึ้นที่สูง${pPort() ? " ปิดท่าเรือ" : ""} · สำเร็จ: แรงกดดัน −45 การค้า −10 · ล้มเหลว: ถูกยึด`, act: () => {
        const ok = rng() < hideOdds(reg);
        regs.forEach((r) => { S.regions[r].pop *= 0.95; });
        if (ok) { C.pressure[p.power] = 40; P.trade = clamp(P.trade - 10, 0, 100); addDivergence(`${S.nation} หลบคำขาดของ${w.name}ด้วยการซ่อนเมือง`); return `${w.name} เห็นว่าไม่คุ้มที่จะยึด จึงถอยไป`; }
        C.pressure[p.power] = 30;
        if (canCede) { cede(25); return `ซ่อนไม่สำเร็จ ${w.name} ยึด${names}`; }
        P.tributeTo = p.power; return `ซ่อนไม่สำเร็จ กลายเป็นรัฐในอารักขาของ${w.name}`;
      } });
      const bo = balanceOdds(p.power);
      if (bo > 0) out.push({ label: "ขอให้ชาติตะวันตกอื่นช่วยคาน", hint: `อิทธิพล −15 โอกาส ${pct(bo)}% · สำเร็จ: แรงกดดัน −60 และได้เป็นรัฐกันชน · ล้มเหลว: ต้องยอมทำสนธิสัญญา`, disabled: P.influence < 15, act: () => {
        P.influence -= 15;
        C.balanceUses = (C.balanceUses || 0) + 1;
        if (rng() < bo) { C.pressure[p.power] = Math.max(0, Math.min(C.pressure[p.power] || 0, 85) - 60); C.buffer = true; return `ชาติตะวันตกอื่นคัดค้าน ${w.name} ต้องถอย ${S.nation} เป็นรัฐกันชน`; }
        addTreaty(w.name); C.pressure[p.power] = Math.min(C.pressure[p.power] || 0, 40); return "ไม่มีใครช่วย ต้องลงนามสนธิสัญญา";
      } });
      return out;
    },
  },
  burney: {
    title: () => (wonAgainst("britain") ? "อังกฤษส่งทูตมาขอเจรจาค้าขาย" : "ทูตอังกฤษมาขอทำสนธิสัญญา"),
    body: () => wonAgainst("britain")
      ? `อังกฤษเพิ่งแพ้ศึกให้${S.nation} คราวนี้ทูตของเขามาถึง${pCapName()}อย่างระมัดระวัง ไม่ได้มายื่นเงื่อนไข แต่มาขอเปิดการค้า เราเป็นฝ่ายกำหนดเงื่อนไขได้ (ในประวัติศาสตร์จริง สยามลงนามสนธิสัญญาเบอร์นีย์ ค.ศ. 1826 ในฐานะฝ่ายที่ต้องรักษาตัว)`
      : `${["arakan", "tenas", "manipur"].some((r) => S.regions[r].owner === "britain") && polityRegions("konbaung").length ? "อังกฤษเพิ่งชนะพม่า" : "อังกฤษกำลังขยายอำนาจในภูมิภาค"} ส่งทูตมาถึง${pCapName()} ขอให้${S.nation}เปิดการค้าและลดภาษีปากเรือ (ในประวัติศาสตร์จริงคือสนธิสัญญาเบอร์นีย์ ค.ศ. 1826)`,
    choices: () => wonAgainst("britain") ? [
      { label: "ทำสัญญาตามเงื่อนไขของเรา", hint: "การค้า +8 ทรัพย์ +ค่าธรรมเนียมเปิดท่า ติดต่อตะวันตก แรงกดดันอังกฤษ −30 ไม่มีสิทธิพิเศษให้อังกฤษ", act: () => { const C = colState(); C.pressure.britain = Math.max(0, (C.pressure.britain || 0) - 30); const fee = Math.round(10 + (typeof avgIncome === "function" && S.player.eco ? avgIncome() * 2 : 10)); S.player.treasury += fee; addDivergenceOnce("burney_win", `${S.nation} ทำสนธิสัญญาการค้ากับอังกฤษในฐานะผู้ชนะ`); return fx({ trade: 8, legit: 3, contact: "west" }) + ` · ทรัพย์ +${fee}`; } },
      { label: "ค้าขายได้แต่ไม่ทำสนธิสัญญา", hint: "การค้า +4 ติดต่อตะวันตก", act: () => fx({ trade: 4, contact: "west" }) },
      { label: "ไม่รับทูต", hint: "ชอบธรรม +4 แรงกดดันอังกฤษ +5", act: () => { const C = colState(); C.pressure.britain = (C.pressure.britain || 0) + 5; return fx({ legit: 4 }); } },
    ] : [
      { label: "ลงนามแบบจำกัด", hint: "การค้า +5 แรงกดดันอังกฤษ −20 ติดต่อตะวันตก", act: () => { const C = colState(); C.pressure.britain = Math.max(0, (C.pressure.britain || 0) - 20); return fx({ trade: 5, contact: "west" }); } },
      { label: "ปฏิเสธ", hint: "ชอบธรรม +3 แรงกดดันอังกฤษ +20", act: () => { const C = colState(); C.pressure.britain = (C.pressure.britain || 0) + 20; return fx({ legit: 3 }); } },
    ],
  },
  bowring: {
    title: () => "สนธิสัญญาเบาริง",
    body: () => `อังกฤษต้องการให้${S.nation}เก็บภาษีขาเข้าเพียง 3% ค้าข้าวและฝิ่นได้เสรี และให้คนในบังคับอังกฤษขึ้นศาลกงสุล ${au23_opium() ? "จีนเพิ่งแพ้สงครามฝิ่น " : ""}ทุกคนรู้ว่าปฏิเสธแล้วจะเกิดอะไร (ในประวัติศาสตร์จริงสยามลงนามสนธิสัญญาเบาริง ค.ศ. 1855 แล้วการส่งออกข้าวเพิ่มขึ้นมหาศาล)`,
    choices: () => [
      ...(wonAgainst("britain") ? [{ label: "ทำสัญญาการค้าแบบเท่าเทียม (เราเคยชนะอังกฤษ)", hint: "การค้า +10 ทรัพย์ +20 ไม่เสียอำนาจศาล ไม่มีสนธิสัญญาไม่เป็นธรรม แรงกดดันอังกฤษ −30", act: () => { const C = colState(); C.pressure.britain = Math.max(0, (C.pressure.britain || 0) - 30); S.player.treasury += 20; addDivergenceOnce("bowring_equal", `${S.nation} ทำสนธิสัญญาการค้ากับอังกฤษอย่างเท่าเทียม`); return fx({ trade: 10, legit: 4 }); } }] : []),
      { label: "ลงนาม", hint: "การค้า +12 ทรัพย์ +30 ได้สนธิสัญญาไม่เป็นธรรม แรงกดดันทุกชาติ −30", act: () => { addTreaty("อังกฤษ"); const C = colState(); westPowers().forEach((w) => { C.pressure[w.id] = Math.max(0, (C.pressure[w.id] || 0) - 30); }); return fx({ trade: 12, treasury: 30, contact: "west" }); } },
      { label: "ต่อรองให้คงภาษีบางส่วน", hint: `อิทธิพล −10 โอกาส ${pct(clamp(0.2 + S.player.wisdom / 200 + S.player.legit / 300, 0.05, 0.85))}% · สำเร็จ: ได้การค้าโดยไม่เสียอำนาจศาล`, disabled: S.player.influence < 10, act: () => { S.player.influence -= 10; if (rng() < clamp(0.2 + S.player.wisdom / 200 + S.player.legit / 300, 0.05, 0.85)) { addDivergence("ต่อรองสนธิสัญญาเบาริงได้โดยไม่เสียอำนาจศาล"); return fx({ trade: 8, contact: "west" }); } addTreaty("อังกฤษ"); return fx({ trade: 10 }); } },
      { label: "ปฏิเสธ", hint: "ชอบธรรม +5 แรงกดดันอังกฤษ +45", act: () => { const C = colState(); C.pressure.britain = (C.pressure.britain || 0) + 45; return fx({ legit: 5 }); } },
    ],
  },
  missionary_doctor: {
    title: () => "หมอสอนศาสนาจากอเมริกา",
    body: () => `หมอมิชชันนารีชาวอเมริกันเดินทางมาถึง${pCapName()} ปลูกฝีกันไข้ทรพิษ ผ่าตัด และตั้งโรงพิมพ์ (ในประวัติศาสตร์จริง หมอแดน บีช บรัดเลย์มาถึงกรุงเทพฯ ค.ศ. 1835 และพิมพ์หนังสือพิมพ์บางกอกรีคอร์เดอร์)`,
    choices: () => [
      { label: "สนับสนุนให้ตั้งโรงพิมพ์และปลูกฝี", hint: "ความรู้ +120 ปัญญา +4 นักบวชไม่พอใจเล็กน้อย", act: () => { if (!hasTech("printing")) S.player.progress.printing = (S.player.progress.printing || 0) + 300; if (!hasTech("vaccine")) S.player.progress.vaccine = (S.player.progress.vaccine || 0) + 300; return fx({ knowledge: 120, wisdom: 4, fac: { clergy: -4 } }); } },
      { label: "ให้รักษาคนได้ ห้ามเผยแผ่ศาสนา", hint: "ความรู้ +60", act: () => fx({ knowledge: 60 }) },
      { label: "ไม่อนุญาต", hint: "หมอผีพอใจ", act: () => fx({ fac: { mediums: 4 } }) },
    ],
  },
  chinese_labor: {
    title: () => "แรงงานจีนอพยพ",
    body: () => au23_cnHome().length
      ? `ชาวจีนแต้จิ๋วและฮกเกี้ยนใน${au23_cnHome().map(regName).join("และ")}ของ${S.nation}เองหนีความยากจนย้ายถิ่นมาหางานที่${au23_cnDest()} เป็นแรงงาน ช่างฝีมือ และพ่อค้า (ในประวัติศาสตร์จริงพวกเขาอพยพออกนอกจีนไปเป็นกำลังหลักของการค้าข้าว เหมืองดีบุก และสวนยางในเมืองท่าอุษาคเนย์)`
      : pPort() ? `ชาวจีนแต้จิ๋ว ฮกเกี้ยน และไหหลำหนีความยากจนลงเรือมาขึ้นที่${pPort()} เป็นแรงงาน ช่างฝีมือ และพ่อค้า ต่อมาเป็นกำลังหลักของการค้าข้าว เหมืองดีบุก และสวนยาง` : `ชาวจีนหนีความยากจนเดินทางตามเส้นทางการค้ามาถึง${pCapName()} เป็นแรงงาน ช่างฝีมือ และพ่อค้า (ในประวัติศาสตร์จริงชาวจีนแต้จิ๋ว ฮกเกี้ยน และไหหลำลงเรือมาเป็นกำลังหลักของการค้าข้าว เหมืองดีบุก และสวนยางในเมืองท่า)`,
    choices: () => [
      { label: "ต้อนรับ ให้ทำงานและค้าขายได้เสรี", hint: `ประชากร +4% การค้า +6 ชาวจีนใน${pPort() ? "เมืองท่าและ" : ""}เมืองหลวงเพิ่ม กลมเกลียว −3`, act: () => { playerRegions().filter((r) => MAP.coastal[r.id] || r.id === S.player.capital).forEach((r) => shiftEth(r.id, "han", 0.08)); return fx({ popPct: 4, trade: 6, cohesion: -3 }); } },
      { label: "รับแต่ให้ขึ้นกับนายอากรและต้องผสมกลมกลืน", hint: "การค้า +3 ทรัพย์ +15", act: () => { playerRegions().filter((r) => r.id === S.player.capital).forEach((r) => shiftEth(r.id, "han", 0.04)); return fx({ trade: 3, treasury: 15 }); } },
      { label: "จำกัดการเข้าเมือง", hint: "กลมเกลียว +2", act: () => fx({ cohesion: 2 }) },
    ],
  },
  meiji: {
    title: () => "ข่าวการปฏิรูปเมจิ",
    body: () => "ญี่ปุ่นล้มระบบโชกุน ส่งคนไปเรียนยุโรป ตั้งกระทรวง โรงเรียน ทหารเกณฑ์ และโรงงานรัฐ ภายใน 40 ปีกลายเป็นมหาอำนาจ ในประวัติศาสตร์จริงสยามก็ปฏิรูปในช่วงเดียวกัน (ตั้งกระทรวง ค.ศ. 1892 ตั้งมณฑลเทศาภิบาล ค.ศ. 1897)",
    choices: () => [
      { label: "ปฏิรูปทั้งระบบแบบเมจิ", hint: "รวมศูนย์ +10/ปี ปัญญา +8/ปี ความรู้ +20% ตกใจ +15 ผู้อาวุโสและหมอผีไม่พอใจมาก", act: () => { fx({ shock: 15, legit: -5, fac: { elders: -15, mediums: -10, scholars: 10 } }); addDivergence("ปฏิรูปประเทศแบบเมจิทั้งระบบ"); return addLasting("กระทรวงและโรงเรียนแบบตะวันตก", { centralT: 10, wisdomT: 8, know: 0.2, capacity: 2 }, null, "ข้าราชการกินเงินเดือน โรงเรียนหลวง ทหารประจำการ"); } },
      { label: "ปฏิรูปทีละขั้น", hint: "รวมศูนย์ +5/ปี ปัญญา +4/ปี", act: () => addLasting("ปฏิรูปราชการทีละขั้น", { centralT: 5, wisdomT: 4, capacity: 1 }, null, "ตั้งกระทรวงและโรงเรียนทีละแห่ง") },
      { label: "รักษาแบบแผนเดิม", hint: "ผู้อาวุโสพอใจ แรงกดดันจากตะวันตกเพิ่มเร็วขึ้น", act: () => { const C = colState(); westPowers().forEach((w) => { C.pressure[w.id] = (C.pressure[w.id] || 0) + 10; }); return fx({ fac: { elders: 6 } }); } },
    ],
  },
  japan_wins: {
    title: () => "ญี่ปุ่นชนะรัสเซีย",
    body: () => "ข่าวกองเรือรัสเซียแตกพ่ายที่ช่องแคบสึชิมะไปทั่วเอเชีย นักชาตินิยมตั้งแต่อินเดียถึงเวียดนามเชื่อว่าเอเชียก็ทันตะวันตกได้",
    choices: () => [
      { label: "ส่งนักเรียนไปเรียนญี่ปุ่น", hint: "ความรู้ +80 ติดต่อญี่ปุ่น", act: () => fx({ knowledge: 80, contact: "japan" }) },
      { label: "ใช้เป็นแรงบันดาลใจปลุกชาติ", hint: "กลมเกลียว +5 ชอบธรรม +3", act: () => fx({ cohesion: 5, legit: 3 }) },
    ],
  },
  treaty1909: {
    title: () => "อังกฤษขอแลกดินแดนมลายู",
    body: (p) => `อังกฤษเสนอให้เงินกู้สร้างทางรถไฟ${colState().treaties ? "และยกเลิกสิทธิสภาพนอกอาณาเขตสำหรับคนในบังคับอังกฤษ" : ""} แลกกับ${p.regions.map(regName).join(" ")} (ในประวัติศาสตร์จริงสยามยกไทรบุรี กลันตัน ตรังกานู ปะลิสให้อังกฤษ ค.ศ. 1909)`,
    choices: (p) => !p.regions.some((r) => S.regions[r].owner === "P") ? [{ label: "ดินแดนที่อังกฤษขอไม่ได้อยู่ในมือเราแล้ว", hint: "ข้อเสนอตกไป", act: () => "ข้อเสนอตกไป" }] : [
      { label: "ตกลง", hint: "เสียดินแดน ทรัพย์ +60 ยกเลิกสนธิสัญญาไม่เป็นธรรมได้ ถ้ามี", act: () => { p.regions.forEach((r) => { if (S.regions[r].owner === "P") { transferRegion(r, "britain", 40); colState().lost.push({ y: S.year, r, to: "อังกฤษ" }); } }); S.player.lasting = S.player.lasting.filter((l) => l.name !== "สนธิสัญญาไม่เป็นธรรม"); colState().treaties = 0; if (!hasTech("railway")) S.player.progress.railway = (S.player.progress.railway || 0) + 800; return fx({ treasury: 60 }); } },
      { label: "ปฏิเสธ", hint: "แรงกดดันอังกฤษ +40", act: () => { const C = colState(); C.pressure.britain = (C.pressure.britain || 0) + 40; return fx({ legit: 2 }); } },
    ],
  },
});

/* ---------- Chapters ---------- */
DATA.CHAPTERS[2].next = "บทที่สี่ต่อทันที: ยุคอาณานิคม สนธิสัญญาเบาริง วิกฤต ร.ศ. 112 จนถึงสงครามโลกครั้งที่ 1 ค.ศ. 1914";
DATA.CHAPTERS[2].nextShort = "บทที่สี่ถึง ค.ศ. 1914";
DATA.CHAPTERS.push({ end: 1914, title: "จบบทที่สี่", era: "รุ่งอรุณของสงครามโลก", next: "หลังจากนี้เล่นต่อแบบ sandbox ถึง ค.ศ. 2100 (สงครามโลกและสงครามเย็นจะมาใน v0.6)", nextShort: "sandbox ถึง ค.ศ. 2100", reportYear: 1914 });

TIMELINE.push(...TL_ADD3);
TIMELINE.sort((a, b) => a.y - b.y);

/* ---------- Old saves: Western powers spawned before v0.5 had no home strength ---------- */
function migrateV5() {
  const base = { portugal: 25, spain: 30, voc: 45, britain: 70, france: 60, usa: 60, russia: 55, germany: 45 };
  for (const id in base) if (S.polities[id] && !S.polities[id].basePower) S.polities[id].basePower = base[id];
}

/* ---------- Audit 2 (agent 3): English for new/changed text in history2.js and colonial.js ---------- */
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  // history2.js
  "กองเรือมหาสมบัติของเจิ้งเหอแล่นผ่านทะเลจีนใต้ไปถึงอินเดียและแอฟริกา (ค.ศ. 1405–1433)": "Zheng He's treasure fleets sail across the South China Sea to India and Africa (1405–1433)",
  "พระเจ้าเซจงแห่งโชซอนประดิษฐ์อักษรฮันกึล": "King Sejong of Joseon creates the Hangul alphabet",
  "พระเจ้าเซจงแห่งโชซอนประดิษฐ์อักษรฮันกึล (ค.ศ. 1443)": "King Sejong of Joseon creates the Hangul alphabet (1443)",
  "สงครามโอนิน ญี่ปุ่นแตกเป็นแคว้นของไดเมียวที่รบกันเอง": "The Ōnin War: Japan splinters into warring daimyo domains",
  "สงครามโอนิน ญี่ปุ่นแตกเป็นแคว้นของไดเมียวที่รบกันเอง (ค.ศ. 1467)": "The Ōnin War: Japan splinters into warring daimyo domains (1467)",
  "ทูตโปรตุเกสไม่ได้เดินทางขึ้นมาถึง${…}ซึ่งเป็นเมืองเล็กกลางแผ่นดิน (ในประวัติศาสตร์จริง ดูอาร์เต เฟร์นันเดสเป็นทูตโปรตุเกสคนแรกที่มาถึงอยุธยา ค.ศ. 1511)": "No Portuguese envoy travels inland to {1}, a small town far from the sea (in real history Duarte Fernandes was the first Portuguese envoy to reach Ayutthaya, 1511)",
  "เรือโปรตุเกสถึงเกาะทาเนกาชิมะ ญี่ปุ่นลอกแบบปืนคาบชุดและผลิตได้นับหมื่นกระบอก": "A Portuguese ship reaches Tanegashima; Japan copies the matchlock and makes tens of thousands",
  "เรือโปรตุเกสถึงเกาะทาเนกาชิมะ ญี่ปุ่นลอกแบบปืนคาบชุดและผลิตได้นับหมื่นกระบอก (ค.ศ. 1543)": "A Portuguese ship reaches Tanegashima; Japan copies the matchlock and makes tens of thousands (1543)",
  "เรือโปรตุเกสแวะเกาะทาเนกาชิมะใน${…}ของ${…} ช่างในเมืองเริ่มลอกแบบปืนคาบชุด (ในประวัติศาสตร์จริง ${…} ค.ศ. 1543)": "A Portuguese ship calls at Tanegashima in {1} of {2}; local smiths begin copying the matchlock (in real history: {3}, 1543)",
  "โทโยโทมิ ฮิเดโยชิบุกเกาหลี หมิงส่งทัพช่วยโชซอน แม่ทัพเรืออี ซุนชินใช้เรือเต่า (สงครามอิมจิน ค.ศ. 1592–1598)": "Toyotomi Hideyoshi invades Korea; Ming sends armies to help Joseon and Admiral Yi Sun-sin uses turtle ships (Imjin War, 1592–1598)",
  "โทโยโทมิ ฮิเดโยชิบุกเกาหลี แม่ทัพเรืออี ซุนชินใช้เรือเต่าตัดเส้นทางเสบียง (สงครามอิมจิน ค.ศ. 1592–1598)": "Toyotomi Hideyoshi invades Korea; Admiral Yi Sun-sin's turtle ships cut his supply lines (Imjin War, 1592–1598)",
  "ญี่ปุ่นไม่กล้าบุกโชซอนซึ่งเป็นประเทศราชของ${…} (ในประวัติศาสตร์จริง ${…})": "Japan does not dare invade Joseon, a vassal of {1} (in real history: {2})",
  "โทกุงาวะ อิเอยาสึชนะศึกเซกิงาฮาระ ญี่ปุ่นรวมเป็นหนึ่ง": "Tokugawa Ieyasu wins at Sekigahara and Japan is unified",
  "โทกุงาวะ อิเอยาสึชนะศึกเซกิงาฮาระ ญี่ปุ่นรวมเป็นหนึ่ง (ค.ศ. 1600)": "Tokugawa Ieyasu wins at Sekigahara and Japan is unified (1600)",
  "ญี่ปุ่นปิดประเทศ ค้าได้เฉพาะดัตช์และจีนที่นางาซากิ": "Japan closes itself off; only the Dutch and Chinese may trade, at Nagasaki",
  "ญี่ปุ่นปิดประเทศ ค้าได้เฉพาะดัตช์และจีนที่นางาซากิ (ค.ศ. 1639)": "Japan closes itself off; only the Dutch and Chinese may trade, at Nagasaki (1639)",
  "ดัตช์ยึดอัมบนจากโปรตุเกส ผูกขาดกานพลูและจันทน์เทศ": "The Dutch take Ambon from Portugal and monopolise cloves and nutmeg",
  "ดัตช์ยึดอัมบนจากโปรตุเกส ผูกขาดกานพลูและจันทน์เทศ (ค.ศ. 1605)": "The Dutch take Ambon from Portugal and monopolise cloves and nutmeg (1605)",
  "ดัตช์ยึด${…} ผูกขาดกานพลูและจันทน์เทศ (ในประวัติศาสตร์จริง ดัตช์ยึดอัมบนจากโปรตุเกส ค.ศ. 1605)": "The Dutch take {1} and monopolise cloves and nutmeg (in real history they took Ambon from Portugal, 1605)",
  "แมนจูเข้าปักกิ่ง ตั้งราชวงศ์ชิงครองจีน ชาวจีนทางใต้จำนวนมากอพยพออกทะเล": "The Manchus enter Beijing and found the Qing dynasty; many southern Chinese emigrate overseas",
  "แมนจูตั้งราชวงศ์ชิงแต่เข้าปักกิ่งไม่ได้ เพราะ${…}อยู่ใต้${…} (ในประวัติศาสตร์จริง ${…} ค.ศ. 1644)": "The Manchus found the Qing dynasty but cannot enter Beijing, because {1} is under {2} (in real history: {3}, 1644)",
  "แมนจูตั้งราชวงศ์ชิงขยายอำนาจในแผ่นดินจีน (ในประวัติศาสตร์จริง ${…} ค.ศ. 1644)": "The Manchus found the Qing dynasty and spread across China (in real history: {1}, 1644)",
  "เลกัสปีจากเม็กซิโกตั้งฐานที่เซบู ค.ศ. 1565 (ตั้งมะนิลา ค.ศ. 1571)": "Legazpi, sailing from Mexico, sets up a base at Cebu in 1565 (Manila follows in 1571)",
  "กองเรือสเปนจากเม็กซิโกหาที่ตั้งฐานในหมู่เกาะไม่ได้ เพราะเกาะเหล่านั้นอยู่ใต้${…} (ในประวัติศาสตร์จริง ${…})": "The Spanish fleet from Mexico finds nowhere to base itself, because the islands are under {1} (in real history: {2})",
  "สเปนจากเม็กซิโกตั้งฐานที่${…} (ในประวัติศาสตร์จริง ${…})": "Spain, sailing from Mexico, sets up a base at {1} (in real history: {2})",
  // colonial.js
  "บริษัท VOC ล้มละลาย (ในประวัติศาสตร์จริง รัฐบาลเนเธอร์แลนด์รับอาณานิคมในหมู่เกาะไปดูแลเอง แต่ที่นี่ดัตช์ไม่เหลืออาณานิคมในภูมิภาคแล้ว)": "The VOC goes bankrupt (in real history the Dutch state took over its island colonies, but here the Dutch have no colonies left in the region)",
  "${…}ไม่มีฐานที่มั่นเหลือใกล้${…} จึงไม่อาจเรียกร้องดินแดนจาก${…} (ในประวัติศาสตร์จริง ${…})": "{1} has no foothold left near {2}, so it cannot demand land from {3} (in real history: {4})",
  "${…}ไม่มีฐานที่มั่นเหลือใกล้${…} จึงไม่อาจเรียกร้องดินแดนจาก${…}": "{1} has no foothold left near {2}, so it cannot demand land from {3}",
  "${…}ไม่มีฐานที่มั่นใกล้${…} และ${…} จึงไม่ส่งคำขาดมา (ในประวัติศาสตร์จริง ${…})": "{1} has no base near {2}, and {3}, so it sends no ultimatum (in real history: {4})",
  "${…}ไม่มีฐานที่มั่นใกล้${…} และ${…} จึงไม่ส่งคำขาดมา": "{1} has no base near {2}, and {3}, so it sends no ultimatum",
  "${…}ไม่มีเมืองท่าให้กองเรือเข้าถึง": "{1} has no port a fleet could reach",
  "ยังจำความพ่ายแพ้ต่อ${…}ได้": "it still remembers its defeat by {1}",
  "เพิ่งส่งกองเรือมาเมื่อไม่นาน": "it sent a fleet only recently",
  "เห็นว่า${…}แข็งแกร่งเกินกว่าจะบีบจากแดนไกล": "it judges {1} too strong to coerce from so far away",
  "ส่งกองเรือจากแดนไกลมาจอดหน้า${…}": "Sent a fleet from far away to anchor off {1}",
  "ต้องการ${…} (${…}ไม่ได้อยู่ในมือเราแล้ว)": "demands {1} ({2} is no longer ours)",
  "เคยต้องการ${…} แต่ตอนนี้ดินแดนนั้นไม่ได้อยู่ในมือเราแล้ว": "once wanted {1}, but that land is no longer ours",
  "กองเรือนี้มาจากแดนไกล ไม่มีฐานที่มั่นใกล้ ๆ จึงสู้ได้ไม่เต็มกำลัง ": "This fleet has come from far away with no base nearby, so it cannot fight at full strength.",
  "กองเรือนี้มาจากแดนไกล ไม่มีฐานที่มั่นใกล้ ๆ จึงสู้ได้ไม่เต็มกำลัง เราลงนามสนธิสัญญาไม่เป็นธรรมไปแล้ว ${…} ฉบับ": "This fleet has come from far away with no base nearby, so it cannot fight at full strength. We have already signed {1} unequal treaties",
  "ไม่เกิดสงครามฝิ่นที่กวางตุ้ง เพราะ${…}เป็นของ${…} (ในประวัติศาสตร์จริง ${…})": "No Opium War at Canton, because {1} belongs to {2} (in real history: {3})",
  "ฝรั่งเศสรวมอาณานิคมเป็นสหภาพอินโดจีนฝรั่งเศส (ค.ศ. 1887)": "France joins its colonies into the Indochinese Union (1887)",
  "ดัตช์ปราบอาเจะห์และขยายอาณานิคมทั่วหมู่เกาะอินโดนีเซีย (ค.ศ. 1904)": "The Dutch subdue Aceh and extend their rule across the Indonesian islands (1904)",
  "ดัตช์ยึดบาหลีและหมู่เกาะตะวันออก (ค.ศ. 1906)": "The Dutch take Bali and the eastern islands (1906)",
  "อังกฤษไม่มีฐานที่มั่นในมลายูใกล้${…} จึงไม่มีข้อเสนอแลกดินแดน": "Britain has no foothold in Malaya near {1}, so no land-swap offer comes",
  "ชาวจีนแต้จิ๋วและฮกเกี้ยนใน${…}ของ${…}เองหนีความยากจนย้ายถิ่นมาหางานที่${…} เป็นแรงงาน ช่างฝีมือ และพ่อค้า (ในประวัติศาสตร์จริงพวกเขาอพยพออกนอกจีนไปเป็นกำลังหลักของการค้าข้าว เหมืองดีบุก และสวนยางในเมืองท่าอุษาคเนย์)": "Teochew and Hokkien people from {1}, part of {2} itself, flee poverty and move to {3} to work as labourers, craftsmen and traders (in real history they emigrated out of China and became the backbone of the rice trade, tin mines and rubber estates in Southeast Asian ports)",
});
