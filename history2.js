/* ขวัญแผ่นดิน — v0.4 history, chapter three (1351–1800): Ayutthaya, Lan Xang, Ming/Qing, Melaka,
 * Portuguese/Spanish/Dutch/English/French, Taungoo and Konbaung Burma, the two falls of Ayutthaya, Thonburi, Bangkok.
 * Loaded after history.js. Dates follow mainstream scholarship; disputed ones say so in the text. */
"use strict";

/* ---------- Helpers ---------- */
const WEST = (o) => Object.assign({ type: "empire", tag: "west", aggr: 0.15, milMult: 1.3, faith: "christian" }, o);
/* A great army marches on these regions: the player gets an invasion event; AI holders lose or submit. */
/* v1.10: the Ayutthaya-era logs follow whoever really holds the Chao Phraya plain.
 * real: Ayutthaya (not our vassal) holds the plain; ours: we hold it; other: anyone else. kind: log type for `ours`. */
function ayLog(real, ours, other, kind) {
  const c = S.regions.central;
  if (c && c.owner === "P") return log(ours, kind || "war");
  if (c && c.owner === "ayutthaya" && alive("ayutthaya") && !playerVassal("ayutthaya")) return log(real, "world");
  return log(other, "world");
}
function strike(attacker, regs, mode) {
  if (!alive(attacker)) return;
  const pr = regs.find((r) => S.regions[r] && S.regions[r].owner === "P");
  if (pr) { delete S.cooldown["inv_" + attacker]; if (S.player.tributeTo !== attacker) queueEvent("invasion", { polity: attacker, region: pr }); }
  regs.forEach((rid) => {
    const r = S.regions[rid]; if (!r || r.owner === "P" || r.owner === attacker) return;
    const def = S.polities[r.owner]; if (!def || def.tributeTo === "P") return;
    if (rng() >= battleOdds(polityPower(attacker) * 0.8, regionDefense(rid))) return;
    if (mode === "vassal" && def.type !== "tribe") { def.tributeTo = attacker; }
    else { transferRegion(rid, attacker, 30); r.pop *= mode === "sack" ? 0.8 : 0.93; }
  });
}
function rename(id, name, extra) { if (alive(id)) Object.assign(S.polities[id], { name }, extra || {}); }

/* ---------- Audit helpers (v1.11): text follows the real map of this game ---------- */
function aud2_real(text) { log(`ในประวัติศาสตร์จริง ${text}`, "world"); }
function aud2_own(rid) { return S.regions[rid] ? S.regions[rid].owner : null; }
/* rid is held by `lord` or by one of its tributaries */
function aud2_under(rid, lord) { const o = aud2_own(rid); return o === lord || !!(S.polities[o] && S.polities[o].tributeTo === lord); }
/* the holder of rid is the player's vassal (returns its id) */
function aud2_pvas(rid) { const o = aud2_own(rid); return o && o !== "P" && playerVassal(o) ? o : null; }
/* spawn; only regions the player holds directly become a demand — vassal-held ones are left alone */
function aud2_spawnOrDemand(o) { const blocked = spawnPolity(o).filter((r) => aud2_own(r) === "P"); if (blocked.length) queueEvent("empire_demand", { polity: o.id, regions: blocked }); return blocked; }
/* after a strike: tell what happened to the player's own land; returns true if the player was in the way */
function aud2_hitLog(attacker, regs, note) {
  const pr = regs.find((r) => aud2_own(r) === "P");
  if (!pr) return false;
  const tail = note ? ` (ในประวัติศาสตร์จริง ${note})` : "";
  if (S.player.tributeTo === attacker) log(`${S.nation}เป็นเมืองขึ้นของ${polName(attacker)}อยู่แล้ว ทัพของเขาจึงผ่าน${regName(pr)}ไปโดยไม่สู้รบ${tail}`, "world");
  else log(`ทัพ${polName(attacker)}ยกมาตี${regName(pr)}ของ${S.nation}${tail}`, "war");
  return true;
}
/* a Burmese war on the Chao Phraya plain: strike, then log by who held the plain before the march */
function aud2_ayWar(attacker, regs, mode, real, other) {
  if (!alive(attacker)) { aud2_real(real); return false; }
  const cown = aud2_own("central");
  const ay = cown === "ayutthaya" && alive("ayutthaya") && !playerVassal("ayutthaya");
  const vas = aud2_pvas("central");
  strike(attacker, regs, mode);
  const hit = aud2_hitLog(attacker, regs, ay ? null : real);
  if (ay) log(real, "world");
  else if (vas) log(`ทัพ${polName(attacker)}ยกมาถึงลุ่มเจ้าพระยาแต่ไม่แตะ${polName(vas)}ซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง ${real})`, "world");
  else if (!hit) log(other, "world");
  return ay;
}

/* ---------- Audit 2 helpers (agent 3): scripted history fits any world ---------- */
/* a state foreign courts would send embassies to: it has a port, or it is more than a few inland towns */
function au23_notable() { return pCoastRegs().length > 0 || playerRegions().length >= 4; }
/* the Japanese home islands all belong to the player */
function au23_japanOurs() { return ["kyushu", "kinai", "kanto"].every((r) => aud2_own(r) === "P"); }
/* "อังกฤษ (EIC)" -> "อังกฤษ": a power that holds nothing on the map loses its colony label */
function au23_baseName(name) { const n = String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim(); return n || name; }
function au23_pname(id) { const p = S.polities[id]; if (!p) return polName(id); return polityRegions(id).length ? p.name : au23_baseName(p.name); }
/* the power holds a region next to (or two steps from, or a short sail from) one of the targets */
function au23_near(powerId, targets, extra) {
  const base = polityRegions(powerId).map((r) => r.id).concat(extra || []);
  if (!base.length || !targets.length) return false;
  const sea = (a, b) => MAP.coastal[a] && MAP.coastal[b] && ((MAP.seaDist[a] || {})[b] ?? 99) <= 14;
  const land = (t, b) => t === b || MAP.adj[t].has(b) || [...MAP.adj[t]].some((n) => MAP.adj[n].has(b));
  return targets.some((t) => base.some((b) => land(t, b) || sea(t, b)));
}

const TL_ADD2 = [
  H(1352, "h4_angkor1", () => {
    if (alive("angkor")) S.polities.angkor.milMult = 1.4;
    if (aud2_own("central") === "ayutthaya" && !playerVassal("ayutthaya") && aud2_own("tonle") === "angkor" && !playerVassal("angkor")) log("อยุธยายกทัพตีเมืองพระนคร (ตามพงศาวดาร ยังมีข้อถกเถียงเรื่องปี)", "world");
  }),
  H(1353, "h4_lanxang", () => {
    const regs = ["lpb", "vte", "xieng"];
    if (regs.every((r) => aud2_own(r) === "P")) { queueEvent("tai_lords", { region: "lpb", name: "ล้านช้าง" }); return; }
    const free = regs.filter(notPlayer); // the player's own towns and its vassals stay as they are
    if (!free.length) { log(`เมืองลาวริมโขงอยู่ใต้${S.nation}และประเทศราช จึงไม่เกิดอาณาจักรล้านช้าง (ในประวัติศาสตร์จริง เจ้าฟ้างุ้มรวมเมืองลาวเป็นล้านช้าง ค.ศ. 1353)`, "world"); return; }
    spawnPolity({ id: "lanxang", name: "ล้านช้าง (เจ้าฟ้างุ้ม)", type: "kingdom", milMult: 1.6, aggr: 0.6, faith: "buddhism", regions: free, targets: ["sakon", "vte", "champasak", "nan", "korat"] });
    if (!alive("lanxang")) return;
    log(free.length < regs.length ? `เจ้าฟ้างุ้มยกทัพจากเขมรรวมเมืองลาวที่ไม่ได้ขึ้นกับ${S.nation}เป็นอาณาจักรล้านช้าง` : "เจ้าฟ้างุ้มยกทัพจากเขมรรวมเมืองลาวเป็นอาณาจักรล้านช้าง", "world");
  }),
  H(1368, "h4_ming", () => {
    if (!alive("yuan")) return;
    const steppe = ["mongol_c", "mongol_e", "mongol_w", "hami"].filter((r) => S.regions[r].owner === "yuan");
    renamePolityOwning("yuan", "ming", "ราชวงศ์หมิง", { type: "empire", milMult: 2.4, aggr: 0.6, tag: "china", targets: ["redriver", "dali", "liaodong", "ordos"] });
    if (steppe.length) spawnPolity({ id: "nyuan", name: "หยวนเหนือ (มองโกล)", type: "empire", milMult: 2.2, aggr: 0.8, regions: steppe, targets: ["hebei", "shanxi", "ordos"] });
    log("จูหยวนจางขับมองโกลออกจากจีน ตั้งราชวงศ์หมิง มองโกลถอยกลับไปทุ่งหญ้า", "world");
  }),
  H(1370, "h4_ming_envoy", () => { if (alive("ming") && !S.player.tributeTo) queueEvent("ming_envoy", {}); }),
  H(1378, "h4_sukhothai_vassal", () => {
    if (!alive("sukhothai") || !alive("ayutthaya") || playerVassal("ayutthaya")) return;
    if (setLord("sukhothai", "ayutthaya")) log("พระบรมราชาธิราชที่ 1 (ขุนหลวงพะงั่ว) ทำให้สุโขทัยยอมเป็นประเทศราชของอยุธยา", "world");
    else if (playerVassal("sukhothai")) log(`อยุธยาเรียกให้สุโขทัยยอมขึ้น แต่สุโขทัยเป็นประเทศราชของ${S.nation}อยู่แล้ว (ในประวัติศาสตร์จริง สุโขทัยยอมเป็นประเทศราชของอยุธยา ค.ศ. 1378)`, "world");
  }),
  H(1392, "h4_joseon", () => { if (renamePolityOwning("goryeo", "joseon", "โชซอน", { milMult: 2.0 }).length) log("อี ซองกเยตั้งราชวงศ์โชซอน รับลัทธิขงจื๊อใหม่เป็นอุดมการณ์รัฐ", "world"); }),
  H(1400, "h4_melaka", () => {
    if (aud2_own("johor") === "P") return;
    if (renameLocal("johor", "melaka", "มะละกา", { type: "kingdom", milMult: 1.4, aggr: 0.6, faith: "phi", targets: ["kedah", "pattani", "kelantan", "palembang", "minang"] }).length) log("ปรเมศวรเจ้าชายจากปาเล็มบังตั้งเมืองมะละการิมช่องแคบ", "world");
  }),
  H(1407, "h4_ming_viet", () => {
    if (!alive("ming") || !alive("daiviet")) return;
    const regs = regsOf(["daiviet"]);
    spawnPolity({ id: "ming", name: "ราชวงศ์หมิง", regions: regs });
    if (regs.some((r) => aud2_own(r) === "ming")) log("หมิงยึดไดเวียดเป็นมณฑลเจียวจื่อ", "world");
    else if (playerVassal("daiviet")) log(`หมิงไม่บุกไดเวียดซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง หมิงยึดไดเวียดเป็นมณฑลเจียวจื่อ ค.ศ. 1407)`, "world");
  }),
  H(1408, "h4_zhenghe", () => {
    const real = "กองเรือมหาสมบัติของเจิ้งเหอแล่นผ่านทะเลจีนใต้ไปถึงอินเดียและแอฟริกา (ค.ศ. 1405–1433)";
    if (!alive("ming")) { aud2_real(real); return; } // no Ming court, no treasure fleet
    if (pCoastRegs().length) queueEvent("zhenghe", {});
    log(real, "world");
  }),
  H(1414, "h4_melaka_islam", () => { if (alive("melaka")) { Object.assign(S.polities.melaka, { faith: "islam", milMult: 1.6 }); log("เจ้ามะละการับอิสลาม เมืองท่ามะละกากลายเป็นศูนย์กลางการค้าและอิสลามของภูมิภาค", "world"); } }),
  H(1428, "h4_le", () => { const regs = ["redriver", "thanh"].filter((r) => notPlayer(r) && S.regions[r].owner === "ming"); if (regs.length) { spawnPolity({ id: "daiviet", name: "ไดเวียด (ราชวงศ์เล)", type: "kingdom", milMult: 2.0, aggr: 0.8, faith: "buddhism", regions: regs, targets: ["champa", "kauthara", "highland", "xieng"] }); log("เล เหล่ยขับทัพหมิง ตั้งราชวงศ์เล", "world"); } }),
  H(1429, "h4_ryukyu", () => { if (renameLocal("ryukyu", "ryukyu_k", "อาณาจักรริวกิว", { type: "kingdom", milMult: 1.1, aggr: 0.1 }).length) log("โชฮาชิรวมโอกินาวาเป็นอาณาจักรริวกิว เป็นคนกลางการค้าระหว่างจีน ญี่ปุ่น และเมืองท่าในอุษาคเนย์", "world"); }),
  H(1430, "h4_mrauku", () => { if (S.regions.arakan.owner !== "P") renameLocal("arakan", "mrauku", "มเยาก์อู (ยะไข่)", { type: "kingdom", milMult: 1.4, aggr: 0.3 }); }),
  H(1431, "h4_angkor_fall", () => {
    if (!alive("angkor")) return;
    if (playerVassal("angkor")) { log(`เขมรซึ่งเป็นประเทศราชของ${S.nation}ยังรักษาเมืองพระนครไว้ได้ (ในประวัติศาสตร์จริง ราชสำนักเขมรย้ายลงไปทางจตุมุข ค.ศ. 1431)`, "world"); return; }
    const north = ["korat", "mun", "central", "chong", "champasak"].filter((r) => S.regions[r].owner === "angkor");
    const ayOk = alive("ayutthaya") && !playerVassal("ayutthaya");
    if (ayOk && north.length) spawnPolity({ id: "ayutthaya", name: "อยุธยา", regions: north });
    const took = north.some((r) => aud2_own(r) === "ayutthaya");
    rename("angkor", "กัมพูชา (จตุมุข)", { type: "kingdom", milMult: 1.3, aggr: 0.3 });
    if (aud2_own("tonle") === "P") log(`ราชสำนักเขมรย้ายลงไปทางจตุมุข (พนมเปญ) ห่างจากเมืองพระนครซึ่งอยู่ในมือ${S.nation}`, "world");
    else log(took ? "อยุธยาตีเมืองพระนคร ราชสำนักเขมรย้ายลงไปทางจตุมุข (พนมเปญ)" : "ราชสำนักเขมรทิ้งเมืองพระนคร ย้ายลงไปทางจตุมุข (พนมเปญ)", "world");
  }),
  H(1438, "h4_sukhothai_end", () => {
    if (!alive("sukhothai") || !alive("ayutthaya") || playerVassal("ayutthaya")) return;
    if (playerVassal("sukhothai")) { log(`สุโขทัยเป็นประเทศราชของ${S.nation} อยุธยาจึงรวมสุโขทัยไม่ได้ (ในประวัติศาสตร์จริง สุโขทัยถูกรวมเข้ากับอยุธยา ค.ศ. 1438)`, "world"); return; }
    const regs = regsOf(["sukhothai"]);
    spawnPolity({ id: "ayutthaya", name: "อยุธยา", regions: regs });
    if (regs.some((r) => aud2_own(r) === "ayutthaya")) log("สุโขทัยถูกรวมเข้ากับอยุธยา", "world");
  }),
  H(1443, "h4_hangul", () => { if (alive("joseon")) log("พระเจ้าเซจงแห่งโชซอนประดิษฐ์อักษรฮันกึล", "world"); else aud2_real("พระเจ้าเซจงแห่งโชซอนประดิษฐ์อักษรฮันกึล (ค.ศ. 1443)"); }),
  H(1455, "h4_trailok", () => { queueEvent("sakdina", {}); if (alive("ayutthaya")) S.polities.ayutthaya.milMult = 1.9; }),
  H(1460, "h4_lanna_war", () => { if (alive("ayutthaya") && alive("lanna_k") && !playerVassal("ayutthaya") && !playerVassal("lanna_k")) { S.polities.lanna_k.milMult = 1.8; log("พระเจ้าติโลกราชแห่งล้านนาและพระบรมไตรโลกนาถแห่งอยุธยารบกันหลายสิบปี", "world"); } }),
  H(1467, "h4_sengoku", () => {
    const real = "สงครามโอนิน ญี่ปุ่นแตกเป็นแคว้นของไดเมียวที่รบกันเอง";
    if (!alive("japan")) { aud2_real(`${real} (ค.ศ. 1467)`); return; }
    rename("japan", "ญี่ปุ่น (ยุคเซ็งโงกุ)", { milMult: 2.2, aggr: 0.2 }); log(real, "world");
  }),
  H(1471, "h4_vijaya", () => {
    if (!alive("daiviet")) return;
    const blocked = aud2_spawnOrDemand({ id: "daiviet", name: "ไดเวียด (ราชวงศ์เล)", regions: ["champa"].filter((r) => S.regions[r].owner !== "daiviet") });
    if (aud2_own("champa") === "daiviet") log("ไดเวียดตีวิชัย นครหลวงของจามปา จามปาเหลือเพียงดินแดนทางใต้", "world");
    else if (blocked.length) log(`ไดเวียดยกทัพลงใต้ ต้องการแดนจามปาของ${S.nation} (ในประวัติศาสตร์จริง ไดเวียดตีวิชัย ค.ศ. 1471)`, "war");
  }),
  H(1478, "h4_demak", () => { if (renamePolityOwning("majapahit", "demak", "เดมัก (สุลต่านชวา)", { faith: "islam", milMult: 1.5, aggr: 0.5 }).length) log("มัชปาหิตเสื่อม เมืองท่าชายฝั่งชวาที่รับอิสลามขึ้นมาแทน", "world"); }),
  H(1498, "h4_gama", () => log("วาสโก ดา กามาแล่นเรืออ้อมแอฟริกาถึงอินเดีย ทางทะเลจากยุโรปมาเอเชียเปิดแล้ว", "world")),
  H(1511, "h4_portugal", () => {
    if (aud2_own("johor") === "P") { queueEvent("portuguese_arrive", { demand: "johor" }); return; }
    const vas = aud2_pvas("johor");
    if (vas) log(`กองเรือโปรตุเกสมาถึงช่องแคบมะละกา แต่ไม่กล้าตี${polName(vas)}ซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง อัลบูเกร์กีตีมะละกาแตก ค.ศ. 1511)`, "world");
    else {
      spawnPolity(WEST({ id: "portugal", name: "โปรตุเกส (มะละกา)", basePower: 25, regions: ["johor"], targets: ["moluccas"] }));
      log("อัลบูเกร์กีตีมะละกาแตก โปรตุเกสเป็นชาติยุโรปชาติแรกที่ยึดเมืองในอุษาคเนย์", "world");
    }
    // an envoy goes to ports and to states worth a treaty, not to one small inland town
    if (au23_notable()) queueEvent("portuguese_arrive", {});
    else log(`ทูตโปรตุเกสไม่ได้เดินทางขึ้นมาถึง${S.nation}ซึ่งเป็นเมืองเล็กกลางแผ่นดิน (ในประวัติศาสตร์จริง ดูอาร์เต เฟร์นันเดสเป็นทูตโปรตุเกสคนแรกที่มาถึงอยุธยา ค.ศ. 1511)`, "world");
  }),
  H(1512, "h4_moluccas_pt", () => { if (alive("portugal") && notPlayer("moluccas")) spawnPolity(WEST({ id: "portugal", name: "โปรตุเกส (มะละกา)", regions: ["moluccas"] })); }),
  H(1528, "h4_johor", () => {
    // the Melaka court moved to Johor only if it lost Melaka itself; the player's vassal keeps its name
    if (!alive("melaka") || playerVassal("melaka") || aud2_own("johor") === "melaka") return;
    rename("melaka", "สุลต่านยะโฮร์", { aggr: 0.3 });
    log("ราชวงศ์มะละกาหนีไปตั้งรัฐสุลต่านยะโฮร์", "world");
  }),
  H(1520, "h4_aceh", () => { renamePolityOwning("pasai", "aceh_s", "สุลต่านอาเจะห์", { milMult: 1.7, aggr: 0.6, targets: ["johor", "minang", "kedah"] }); }),
  H(1531, "h4_taungoo", () => {
    const own = S.regions.pyu.owner;
    if (own === "P") { addDivergence(`ไม่มีราชวงศ์ตองอู เพราะพม่าตอนกลางเป็นของ${S.nation}`); return; }
    if (playerVassal(own)) { addDivergence(`ไม่มีราชวงศ์ตองอู เพราะพม่าตอนกลางเป็นประเทศราชของ${S.nation}`); return; }
    renameLocal("pyu", "taungoo", "ตองอู (ตะเบ็งชะเวตี้)", { type: "empire", milMult: 2.4, aggr: 1.3, faith: "buddhism", targets: ["pegu", "mon", "shan", "arakan", "tenas", "lanna", "west", "central", "kachin"] });
    if (!alive("taungoo")) spawnPolity({ id: "taungoo", name: "ตองอู (ตะเบ็งชะเวตี้)", type: "empire", milMult: 2.4, aggr: 1.3, faith: "buddhism", regions: ["pyu"] });
    if (alive("taungoo")) log("ตะเบ็งชะเวตี้แห่งตองอูเริ่มรวมพม่า ใช้ทหารรับจ้างโปรตุเกสและปืนไฟ", "world");
  }),
  H(1539, "h4_pegu", () => {
    if (!alive("taungoo")) return;
    const blocked = aud2_spawnOrDemand({ id: "taungoo", name: "ตองอู (ตะเบ็งชะเวตี้)", regions: ["pegu", "mon"].filter((r) => S.regions[r].owner !== "taungoo") });
    if (aud2_own("pegu") === "taungoo") log("ตองอูตีหงสาวดี ย้ายเมืองหลวงไปพะโค", "world");
    else if (blocked.includes("pegu")) log(`ตองอูยกทัพมาเรียกเอาหงสาวดีจาก${S.nation} (ในประวัติศาสตร์จริง ตองอูตีหงสาวดีและย้ายเมืองหลวงไปพะโค ค.ศ. 1539)`, "war");
  }),
  H(1543, "h4_tanegashima", () => {
    const real = "เรือโปรตุเกสถึงเกาะทาเนกาชิมะ ญี่ปุ่นลอกแบบปืนคาบชุดและผลิตได้นับหมื่นกระบอก";
    if (aud2_own("kyushu") === "P") log(`เรือโปรตุเกสแวะเกาะทาเนกาชิมะใน${regName("kyushu")}ของ${S.nation} ช่างในเมืองเริ่มลอกแบบปืนคาบชุด (ในประวัติศาสตร์จริง ${real} ค.ศ. 1543)`, "world");
    else if (alive("japan")) log(real, "world");
    else aud2_real(`${real} (ค.ศ. 1543)`);
  }),
  H(1548, "h4_suriyothai", () => { aud2_ayWar("taungoo", ["west", "central"], "take", "ตะเบ็งชะเวตี้ยกทัพตีอยุธยา (ตามพงศาวดาร สมเด็จพระสุริโยทัยสิ้นพระชนม์บนคอช้าง)", "ทัพตองอูยกลงมาที่ลุ่มเจ้าพระยา (ในประวัติศาสตร์จริงคือศึกตีอยุธยา ค.ศ. 1548)"); }),
  H(1551, "h4_bayinnaung", () => { if (!alive("taungoo")) return; rename("taungoo", "ตองอู (บุเรงนอง)", { milMult: 2.8, aggr: 1.6, targets: ["lanna", "central", "yom", "west", "phet", "lpb", "vte", "shan", "kachin", "manipur", "nan"] }); log("บุเรงนองขึ้นครองตองอู ต่อมาสร้างจักรวรรดิใหญ่ที่สุดในประวัติศาสตร์อุษาคเนย์ภาคพื้นทวีป", "world"); }),
  H(1558, "h4_lanna_burma", () => {
    const real = "บุเรงนองตีเชียงใหม่ ล้านนาอยู่ใต้พม่ากว่าสองร้อยปี";
    if (!alive("taungoo")) { aud2_real(real); return; }
    const vas = aud2_pvas("lanna");
    strike("taungoo", ["lanna", "kok", "nan"], "vassal");
    const hit = aud2_hitLog("taungoo", ["lanna", "kok", "nan"], real);
    if (aud2_own("lanna") === "P") return;
    if (aud2_under("lanna", "taungoo")) log(real, "world");
    else if (vas) log(`ทัพตองอูไม่แตะ${polName(vas)}ซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง ${real})`, "world");
    else if (!hit) log("ทัพตองอูยกขึ้นไปตีลุ่มน้ำปิงแต่ตีไม่แตก (ในประวัติศาสตร์จริง บุเรงนองตีเชียงใหม่ได้ ค.ศ. 1558)", "world");
  }),
  H(1563, "h4_white_elephant", () => { aud2_ayWar("taungoo", ["yom", "central"], "vassal", "สงครามช้างเผือก บุเรงนองบังคับให้อยุธยายอมเป็นประเทศราช", "ตองอูยกทัพใหญ่ลงมาที่ลุ่มเจ้าพระยา (สงครามช้างเผือกในประวัติศาสตร์จริง)"); }),
  H(1565, "h4_spain", () => {
    const regs = ["visayas", "luzon"].filter(notPlayer), real = "เลกัสปีจากเม็กซิโกตั้งฐานที่เซบู ค.ศ. 1565 (ตั้งมะนิลา ค.ศ. 1571)";
    if (!regs.length) { log(`กองเรือสเปนจากเม็กซิโกหาที่ตั้งฐานในหมู่เกาะไม่ได้ เพราะเกาะเหล่านั้นอยู่ใต้${S.nation} (ในประวัติศาสตร์จริง ${real})`, "world"); return; }
    spawnPolity(WEST({ id: "spain", name: "สเปน (ฟิลิปปินส์)", basePower: 30, regions: regs.slice(0, 1), targets: ["luzon", "mindanao"] }));
    log(regs[0] === "visayas" ? real : `สเปนจากเม็กซิโกตั้งฐานที่${regName(regs[0])} (ในประวัติศาสตร์จริง ${real})`, "world");
  }),
  H(1569, "h4_fall1", () => {
    const ay = aud2_ayWar("taungoo", ["central", "west", "phet"], "vassal", "เสียกรุงศรีอยุธยาครั้งที่หนึ่ง อยุธยาเป็นประเทศราชของพม่า 15 ปี", "ทัพตองอูบุกลุ่มเจ้าพระยา (ในประวัติศาสตร์จริงคือการเสียกรุงศรีอยุธยาครั้งที่หนึ่ง ค.ศ. 1569)");
    if (ay && alive("taungoo") && S.polities.ayutthaya.tributeTo !== "taungoo") setLord("ayutthaya", "taungoo");
  }),
  H(1571, "h4_manila", () => { if (alive("spain") && notPlayer("luzon")) { spawnPolity(WEST({ id: "spain", name: "สเปน (ฟิลิปปินส์)", regions: ["luzon"] })); if (aud2_own("luzon") === "spain") log("สเปนตั้งมะนิลา เรือกัลเลียนขนเงินจากเม็กซิโกมาแลกไหมจีน", "world"); } }),
  H(1584, "h4_naresuan", () => {
    if (S.player.tributeTo === "taungoo") queueEvent("naresuan", {});
    if (alive("ayutthaya") && S.polities.ayutthaya.tributeTo === "taungoo") { S.polities.ayutthaya.tributeTo = null; Object.assign(S.polities.ayutthaya, { milMult: 2.2, aggr: 1.0, targets: ["tonle", "kampong", "mon", "tenas", "lanna"] }); log("สมเด็จพระนเรศวรประกาศอิสรภาพที่เมืองแครง", "world"); }
  }),
  H(1593, "h4_nongsarai", () => {
    if (!alive("taungoo")) return;
    Object.assign(S.polities.taungoo, { milMult: 2.0, aggr: 0.6 });
    if (aud2_own("central") === "ayutthaya" && !playerVassal("ayutthaya") && !S.polities.ayutthaya.tributeTo) log("ยุทธหัตถีที่หนองสาหร่าย (ตามพงศาวดาร) จักรวรรดิตองอูเริ่มแตก", "world");
    else log("ราชสำนักตองอูแตกแยก จักรวรรดิตองอูเริ่มอ่อนแอ (ในประวัติศาสตร์จริง ยุทธหัตถีที่หนองสาหร่ายกับอยุธยา ค.ศ. 1593)", "world");
  }),
  H(1592, "h4_imjin", () => {
    const real = "โทโยโทมิ ฮิเดโยชิบุกเกาหลี หมิงส่งทัพช่วยโชซอน แม่ทัพเรืออี ซุนชินใช้เรือเต่า (สงครามอิมจิน ค.ศ. 1592–1598)";
    // the war needs a Japanese state and a Korean court that is not under the player's protection
    if (!alive("japan") || !alive("joseon") || playerVassal("japan")) { aud2_real(real); return; }
    if (playerVassal("joseon")) { log(`ญี่ปุ่นไม่กล้าบุกโชซอนซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง ${real})`, "world"); return; }
    S.polities.joseon.milMult = 1.6;
    log(alive("ming") ? real : "โทโยโทมิ ฮิเดโยชิบุกเกาหลี แม่ทัพเรืออี ซุนชินใช้เรือเต่าตัดเส้นทางเสบียง (สงครามอิมจิน ค.ศ. 1592–1598)", "world");
  }),
  H(1594, "h4_longvek", () => {
    if (!alive("ayutthaya") || !alive("angkor") || playerVassal("ayutthaya")) return;
    if (setLord("angkor", "ayutthaya")) log("อยุธยาตีละแวกของกัมพูชา กัมพูชายอมเป็นประเทศราช", "world");
    else if (playerVassal("angkor")) log(`อยุธยาไม่บุกกัมพูชาซึ่งเป็นประเทศราชของ${S.nation} (ในประวัติศาสตร์จริง อยุธยาตีละแวก ค.ศ. 1594)`, "world");
  }),
  H(1600, "h4_tokugawa", () => {
    const real = "โทกุงาวะ อิเอยาสึชนะศึกเซกิงาฮาระ ญี่ปุ่นรวมเป็นหนึ่ง";
    if (!alive("japan")) { aud2_real(`${real} (ค.ศ. 1600)`); return; }
    rename("japan", "ญี่ปุ่น (โชกุนโทกุงาวะ)", { milMult: 2.4, aggr: 0.1 }); log(real, "world");
  }),
  H(1602, "h4_voc", () => { log("ดัตช์ตั้งบริษัทอินเดียตะวันออก (VOC) บริษัทมหาชนแห่งแรกของโลก มีกองทัพและออกเหรียญเองได้", "world"); }),
  H(1605, "h4_ambon", () => {
    const regs = ["moluccas"].filter(notPlayer), prev = aud2_own("moluccas");
    if (!regs.length) { aud2_real("ดัตช์ยึดอัมบนจากโปรตุเกส ผูกขาดกานพลูและจันทน์เทศ (ค.ศ. 1605)"); return; }
    spawnPolity(WEST({ id: "voc", name: "ดัตช์ (VOC)", basePower: 45, regions: regs, targets: ["westjava", "johor", "taiwan", "nusa"] }));
    log(prev === "portugal" ? "ดัตช์ยึดอัมบนจากโปรตุเกส ผูกขาดกานพลูและจันทน์เทศ" : `ดัตช์ยึด${regName("moluccas")} ผูกขาดกานพลูและจันทน์เทศ (ในประวัติศาสตร์จริง ดัตช์ยึดอัมบนจากโปรตุเกส ค.ศ. 1605)`, "world");
  }),
  H(1610, "h4_samurai", () => {
    // when the home islands are ours the ronin are our own subjects: no foreign band of samurai arrives
    if (pCoastRegs().length && !au23_japanOurs()) queueEvent("samurai", {});
    const note = "ยามาดะ นางามาสะเป็นขุนนางคุมกองอาสาญี่ปุ่นในอยุธยา";
    const other = `พ่อค้าและโรนินญี่ปุ่นล่องเรือตราแดงมาค้าขายตามเมืองท่าในอุษาคเนย์ (ในประวัติศาสตร์จริง ${note})`;
    ayLog("ชุมชนญี่ปุ่นในอยุธยาใหญ่ขึ้น ยามาดะ นางามาสะเป็นขุนนางคุมกองอาสาญี่ปุ่น", other, other, "world");
  }),
  H(1616, "h4_laterjin", () => { const regs = ["manchu", "primorye"].filter(notPlayer); if (regs.length) { spawnPolity({ id: "qing", name: "จินยุคหลัง (แมนจู)", type: "empire", milMult: 2.6, aggr: 1.0, regions: regs, targets: ["liaodong", "liaoxi", "goguryeo", "mongol_e"] }); log("นูร์ฮาจีรวมชาวจูร์เชนตั้งจินยุคหลัง", "world"); } }),
  H(1619, "h4_batavia", () => { if (alive("voc")) { aud2_spawnOrDemand(WEST({ id: "voc", name: "ดัตช์ (VOC)", regions: ["westjava"] })); if (aud2_own("westjava") === "voc") log("ยาน ปีเตอร์โซน โกเอน ตั้งปัตตาเวีย (จาการ์ตา) เป็นศูนย์กลาง VOC ในเอเชีย", "world"); } }),
  H(1624, "h4_taiwan_nl", () => { if (alive("voc") && notPlayer("taiwan")) spawnPolity(WEST({ id: "voc", name: "ดัตช์ (VOC)", regions: ["taiwan"] })); }),
  H(1634, "h4_dzungar", () => { const regs = ["mongol_w", "hami"].filter(notPlayer); if (regs.length) spawnPolity({ id: "dzungar", name: "ซุงการ์ (มองโกลตะวันตก)", type: "empire", milMult: 2.4, aggr: 0.8, faith: "buddhism", regions: regs, targets: ["qinghai", "tibet", "mongol_c"] }); }),
  H(1636, "h4_joseon_qing", () => { if (alive("qing") && alive("joseon")) { S.polities.qing.name = "ราชวงศ์ชิง (แมนจู)"; if (setLord("joseon", "qing")) log("แมนจูตั้งชื่อราชวงศ์ชิง บุกโชซอนให้ยอมเป็นประเทศราช", "world"); } }),
  H(1639, "h4_sakoku", () => {
    const real = "ญี่ปุ่นปิดประเทศ ค้าได้เฉพาะดัตช์และจีนที่นางาซากิ";
    if (!alive("japan")) { aud2_real(`${real} (ค.ศ. 1639)`); return; }
    rename("japan", "ญี่ปุ่น (โทกุงาวะ ปิดประเทศ)", { aggr: 0.05 }); log(real, "world");
  }),
  H(1641, "h4_melaka_nl", () => { if (!alive("voc")) return; const regs = regsOf(["portugal"]).filter((r) => r !== "moluccas"); if (!regs.length) return; spawnPolity(WEST({ id: "voc", name: "ดัตช์ (VOC)", regions: regs })); if (aud2_own("johor") === "voc") log("ดัตช์ร่วมกับยะโฮร์ตีมะละกาจากโปรตุเกส", "world"); }),
  H(1644, "h4_qing", () => {
    if (!alive("qing")) return;
    spawnPolity({ id: "qing", name: "ราชวงศ์ชิง (แมนจู)", type: "empire", milMult: 2.8, aggr: 0.7, tag: "china", regions: regsOf(["ming"]).concat(["liaodong", "liaoxi"]).filter(notPlayer), targets: ["mongol_c", "mongol_e", "taiwan", "tibet", "qinghai", "hami", "mongol_w", "kham"] });
    const real = "แมนจูเข้าปักกิ่ง ตั้งราชวงศ์ชิงครองจีน ชาวจีนทางใต้จำนวนมากอพยพออกทะเล";
    if (aud2_own("hebei") === "qing") log(real, "world");
    else if (aud2_own("hebei") === "P" || aud2_pvas("hebei")) log(`แมนจูตั้งราชวงศ์ชิงแต่เข้าปักกิ่งไม่ได้ เพราะ${regName("hebei")}อยู่ใต้${S.nation} (ในประวัติศาสตร์จริง ${real} ค.ศ. 1644)`, "world");
    else log(`แมนจูตั้งราชวงศ์ชิงขยายอำนาจในแผ่นดินจีน (ในประวัติศาสตร์จริง ${real} ค.ศ. 1644)`, "world");
  }),
  H(1662, "h4_koxinga", () => { if (S.regions.taiwan.owner === "voc") { spawnPolity({ id: "zheng", name: "ตงหนิง (เจิ้งเฉิงกง)", type: "kingdom", milMult: 1.8, aggr: 0.3, tag: "china", regions: ["taiwan"] }); log("เจิ้งเฉิงกง (โคซิงก้า) ขับดัตช์ออกจากไต้หวัน", "world"); } }),
  H(1664, "h4_voc_siam", () => {
    if (!alive("voc")) return;
    if (S.player.trade > 30 && pCoastRegs().length) queueEvent("voc_blockade", {});
    const real = "ดัตช์ปิดอ่าวบังคับอยุธยาให้ทำสัญญาผูกขาดหนังกวาง และให้สิทธิสภาพนอกอาณาเขต";
    const ayOk = aud2_own("central") === "ayutthaya" && !playerVassal("ayutthaya");
    if (ayOk) log(real, "world");
    else log(`VOC ใช้เรือรบบีบเมืองท่าในภูมิภาคให้ทำสัญญาผูกขาด (ในประวัติศาสตร์จริง ค.ศ. 1664 ${real})`, "world");
  }),
  H(1683, "h4_taiwan_qing", () => { if (alive("qing") && alive("zheng")) spawnPolity({ id: "qing", name: "ราชวงศ์ชิง (แมนจู)", regions: regsOf(["zheng"]) }); }),
  H(1685, "h4_narai", () => {
    if (au23_notable()) queueEvent("narai_france", {}); // the Sun King sends embassies to ports and real kingdoms, not to one inland town
    const note = "คณะทูตเชอวาลิเย เดอ โชมองต์จากพระเจ้าหลุยส์ที่ 14 มาถึงอยุธยา คอนสแตนติน ฟอลคอนมีอำนาจในราชสำนักอยุธยา";
    if (aud2_own("central") === "ayutthaya" && !playerVassal("ayutthaya")) log(note, "world");
    else if (au23_notable()) log(`คณะทูตฝรั่งเศสจากพระเจ้าหลุยส์ที่ 14 เดินทางมาถึง${pCapName()} (ในประวัติศาสตร์จริง ${note})`, "world");
    else aud2_real(note);
  }),
  H(1688, "h4_revolution", () => {
    if (S.player.flags.french && !S.player.flags.frenchSettled) { S.player.flags.frenchSettled = true; S.cooldown.coup = 0; queueEvent("coup", { faction: "elders" }); }
    const real = "การปฏิวัติ ค.ศ. 1688 ที่ลพบุรี พระเพทราชายึดอำนาจ ประหารฟอลคอน ขับทหารฝรั่งเศส";
    if (aud2_own("central") === "ayutthaya" && !playerVassal("ayutthaya")) log(real, "world");
    else if (S.player.flags.french) log(`ขุนนางของ${S.nation}ที่ไม่พอใจที่ปรึกษาฝรั่งเศสเริ่มคิดก่อการ (ในประวัติศาสตร์จริง ${real})`, "gov");
    else aud2_real(real);
  }),
  H(1691, "h4_qing_mongol", () => { if (alive("qing") && alive("nyuan")) { const regs = regsOf(["nyuan"]); spawnPolity({ id: "qing", name: "ราชวงศ์ชิง (แมนจู)", regions: regs }); if (regs.some((r) => aud2_own(r) === "qing")) log("มองโกลคัลคายอมขึ้นต่อชิง", "world"); } }),
  H(1707, "h4_lanxang_split", () => {
    if (!alive("lanxang")) return;
    if (playerVassal("lanxang")) { log(`ล้านช้างซึ่งเป็นประเทศราชของ${S.nation}ยังรวมกันอยู่ (ในประวัติศาสตร์จริง ล้านช้างแตกเป็นหลวงพระบาง เวียงจันทน์ และจำปาศักดิ์ ค.ศ. 1707–1713)`, "world"); return; }
    const lpb = ["lpb", "xieng"].filter((r) => S.regions[r].owner === "lanxang");
    const cps = ["champasak"].filter((r) => S.regions[r].owner === "lanxang");
    if (!lpb.length && !cps.length) return; // nothing left to split
    if (lpb.length) spawnPolity({ id: "lpb_k", name: "หลวงพระบาง", type: "kingdom", milMult: 1.2, aggr: 0.2, faith: "buddhism", regions: lpb });
    if (cps.length) spawnPolity({ id: "cps_k", name: "จำปาศักดิ์", type: "kingdom", milMult: 1.1, aggr: 0.2, faith: "buddhism", regions: cps });
    if (aud2_own("vte") === "lanxang") rename("lanxang", "เวียงจันทน์");
    const split = [lpb.length && "หลวงพระบาง", cps.length && "จำปาศักดิ์"].filter(Boolean);
    log(split.length === 2 && aud2_own("vte") === "lanxang" ? "ล้านช้างแตกเป็นหลวงพระบาง เวียงจันทน์ และจำปาศักดิ์" : `${split.join("และ")}แยกตัวจากล้านช้าง (ในประวัติศาสตร์จริง ล้านช้างแตกเป็นหลวงพระบาง เวียงจันทน์ และจำปาศักดิ์)`, "world");
  }),
  H(1720, "h4_tibet_qing", () => { if (!alive("qing")) return; const regs = ["tibet", "kham", "qinghai"].filter((r) => notPlayer(r) && !isWestern(S.regions[r].owner)); spawnPolity({ id: "qing", name: "ราชวงศ์ชิง (แมนจู)", regions: regs }); if (aud2_own("tibet") === "qing") log("ชิงส่งทัพเข้าลาซา ทิเบตอยู่ใต้อำนาจชิง", "world"); }),
  H(1752, "h4_konbaung", () => {
    const own = S.regions.pyu.owner;
    if (own === "P" || playerVassal(own)) { log(`พม่าตอนกลางอยู่ใต้${S.nation} จึงไม่เกิดราชวงศ์คองบอง (ในประวัติศาสตร์จริง อลองพญาตั้งราชวงศ์คองบอง ค.ศ. 1752)`, "world"); return; }
    renameLocal("pyu", "konbaung", "คองบอง (อลองพญา)", { type: "empire", milMult: 2.7, aggr: 1.4, faith: "buddhism", targets: ["pegu", "mon", "tenas", "lanna", "central", "west", "phet", "manipur", "lpb", "vte"] });
    if (alive("taungoo")) spawnPolity({ id: "konbaung", name: "คองบอง (อลองพญา)", regions: regsOf(["taungoo", "hanthawaddy"]) });
    if (alive("konbaung")) log("อลองพญาตั้งราชวงศ์คองบอง รวมพม่าอีกครั้ง", "world");
  }),
  H(1757, "h4_dzungar_end", () => { if (alive("qing") && alive("dzungar")) { spawnPolity({ id: "qing", name: "ราชวงศ์ชิง (แมนจู)", regions: regsOf(["dzungar"]) }); if (!alive("dzungar")) log("ชิงทำลายซุงการ์ ผู้คนตายจากสงครามและไข้ทรพิษเกือบหมด", "world"); } }),
  H(1760, "h4_alaungpaya", () => { aud2_ayWar("konbaung", ["tenas", "west", "phet"], "take", "อลองพญายกทัพตีอยุธยา บาดเจ็บระหว่างล้อมเมืองและสิ้นพระชนม์ระหว่างถอยทัพ", "ทัพคองบองยกลงมาทางตะวันตกของลุ่มเจ้าพระยา (ในประวัติศาสตร์จริง อลองพญายกทัพตีอยุธยา ค.ศ. 1760)"); }),
  H(1765, "h4_hsinbyushin", () => { aud2_ayWar("konbaung", ["lanna", "lpb", "vte", "west"], "vassal", "มังระส่งทัพสองทางทั้งจากเชียงใหม่และทวาย บีบเข้าหาอยุธยา", "คองบองส่งทัพสองทางทั้งจากลุ่มน้ำปิงและทวาย (ในประวัติศาสตร์จริงบีบเข้าหาอยุธยา ค.ศ. 1765)"); }),
  H(1767, "h4_fall2", () => {
    // Ayutthaya falls only if the Konbaung army exists, and never silently when it is the player's vassal
    const fall = alive("ayutthaya") && alive("konbaung") && !playerVassal("ayutthaya");
    const ayCentral = aud2_own("central") === "ayutthaya";
    aud2_ayWar("konbaung", ["central", "west", "phet", "yom"], "sack", "เสียกรุงศรีอยุธยาครั้งที่สอง เมืองถูกเผา ผู้คนถูกกวาดต้อน (พม่าต้องถอนทัพกลับไปรบกับจีน ค.ศ. 1765–1769)", "ทัพคองบองกวาดต้อนผู้คนในลุ่มเจ้าพระยา (ในประวัติศาสตร์จริงคือการเสียกรุงศรีอยุธยาครั้งที่สอง ค.ศ. 1767)");
    if (fall) {
      if (ayCentral) S.regions.central.pop *= 0.7;
      dissolvePolity("ayutthaya"); S.fired.h4_fall2_ay = true;
      if (!ayCentral) log("ทัพคองบองตีอยุธยาแตก ราชอาณาจักรแตกเป็นชุมนุมเล็กชุมนุมน้อย", "world");
    }
    if (alive("konbaung")) Object.assign(S.polities.konbaung, { milMult: 2.0, aggr: 0.5 });
  }),
  H(1768, "h4_thonburi", () => {
    if (!S.fired.h4_fall2_ay) return; // only if Ayutthaya really fell in this timeline
    const regs = ["central", "coast", "chong", "west", "phet"].filter((r) => notPlayer(r) && !isWestern(S.regions[r].owner));
    if (!regs.length) { log(`ลุ่มเจ้าพระยาตอนล่างอยู่ใต้${S.nation}แล้ว จึงไม่มีผู้ตั้งกรุงธนบุรี (ในประวัติศาสตร์จริง พระยาตากกู้เอกราชและตั้งกรุงธนบุรี ค.ศ. 1767–1768)`, "world"); return; }
    spawnPolity({ id: "thonburi", name: "ธนบุรี (พระเจ้าตากสิน)", type: "kingdom", milMult: 2.2, aggr: 1.2, faith: "buddhism", regions: regs, targets: ["yom", "korat", "lanna", "vte", "tonle", "tambra"] });
    if (alive("thonburi")) log(regs.includes("chong") ? "พระยาตากรวบรวมคนจากจันทบูร กู้เอกราช ตั้งกรุงธนบุรี" : "พระยาตากรวบรวมคนที่หนีศึก กู้เอกราช ตั้งกรุงธนบุรี", "world");
  }),
  H(1775, "h4_lanna_siam", () => { if (!alive("thonburi")) return; spawnPolity({ id: "thonburi", name: S.polities.thonburi.name, regions: ["lanna", "kok", "yom", "korat", "nan"].filter((r) => notPlayer(r) && !isWestern(S.regions[r].owner)) }); if (aud2_own("lanna") === "thonburi") log("พระเจ้ากาวิละและพระยาจ่าบ้านร่วมกับธนบุรีขับพม่าออกจากเชียงใหม่", "world"); }),
  H(1778, "h4_vientiane", () => {
    if (!alive("thonburi")) return;
    const got = ["lanxang", "lpb_k", "cps_k"].filter((id) => alive(id) && setLord(id, "thonburi"));
    if (got.includes("lanxang") && aud2_own("vte") === "lanxang") log("ธนบุรีตีเวียงจันทน์ อัญเชิญพระแก้วมรกตมาประดิษฐาน ล้านช้างเป็นประเทศราช", "world");
    else if (got.length) log(`ธนบุรีบังคับให้${got.map(polName).join(" และ ")}ยอมเป็นประเทศราช`, "world");
    else if (aud2_own("vte") === "P" || aud2_pvas("vte")) log(`ธนบุรีไม่ได้ยกทัพขึ้นไปเวียงจันทน์ซึ่งอยู่ใต้${S.nation} (ในประวัติศาสตร์จริง ธนบุรีตีเวียงจันทน์และอัญเชิญพระแก้วมรกตลงมา ค.ศ. 1778–1779)`, "world");
  }),
  H(1782, "h4_bangkok", () => {
    if (!renamePolityOwning("thonburi", "rattanakosin", "กรุงรัตนโกสินทร์", { milMult: 2.3, aggr: 0.8 }).length) return;
    log(aud2_own("central") === "rattanakosin" ? "ราชสำนักใหม่ตั้งกรุงรัตนโกสินทร์ฝั่งตะวันออกของแม่น้ำ" : "ราชสำนักใหม่ขึ้นปกครองแทนธนบุรี ตั้งชื่อรัฐว่ากรุงรัตนโกสินทร์", "world");
  }),
  H(1785, "h4_nine_armies", () => {
    const regs = ["west", "phet", "lanna", "chaiya", "tambra"];
    const real = "สงครามเก้าทัพ คองบองยกมาเก้าทัพพร้อมกันตีกรุงรัตนโกสินทร์ ค.ศ. 1785–1786";
    if (!alive("konbaung")) { aud2_real(real); return; }
    const rk = alive("rattanakosin") && !playerVassal("rattanakosin");
    strike("konbaung", regs, "take");
    const hit = aud2_hitLog("konbaung", regs, rk ? null : real);
    if (rk) log(real, "world");
    else if (!hit) log(`คองบองยกทัพเก้าทัพลงมาพร้อมกันทั้งทางตะวันตก ลุ่มน้ำปิง และปักษ์ใต้ (ในประวัติศาสตร์จริง ${real})`, "world");
  }),
  H(1786, "h4_penang", () => {
    const own = S.regions.kedah.owner;
    if (own === "P") { queueEvent("portuguese_arrive", { demand: "kedah", who: "อังกฤษ (EIC)" }); return; }
    if (playerVassal(own)) { log(`อังกฤษหาท่าเรือในช่องแคบมะละกา แต่${polName(own)}ซึ่งเป็นประเทศราชของ${S.nation}ไม่ยกเกาะให้ (ในประวัติศาสตร์จริง ฟรานซิส ไลต์ตั้งปีนัง ค.ศ. 1786)`, "world"); return; }
    spawnPolity(WEST({ id: "britain", name: "อังกฤษ (EIC)", basePower: 70, faith: "christian", regions: ["kedah"], targets: [] }));
    log("ฟรานซิส ไลต์ตั้งปีนังให้บริษัทอินเดียตะวันออกของอังกฤษ", "world");
  }),
  H(1788, "h4_tipitaka", () => { if (alive("rattanakosin")) log("ราชสำนักรัตนโกสินทร์จัดสังคายนาพระไตรปิฎก", "world"); else aud2_real("ค.ศ. 1788 ราชสำนักรัตนโกสินทร์จัดสังคายนาพระไตรปิฎก"); }),
];


/* ---------- Decision events ---------- */
Object.assign(EV, {
  ming_envoy: {
    title: () => "ทูตหมิงมาเชิญให้จิ้มก้อง",
    body: () => `จักรพรรดิหงอู่ส่งทูตไปทั่วแดนใต้ ทูตมาถึง${pCapName()} ใครส่งเครื่องราชบรรณาการจะได้ค้าขายกับจีน (หมิงห้ามเอกชนออกทะเล การค้ากับจีนต้องผ่านระบบบรรณาการเท่านั้น) ในประวัติศาสตร์จริง อยุธยาส่งทูตไปหมิงบ่อยที่สุดชาติหนึ่ง`,
    choices: () => [
      { label: "ส่งทูตจิ้มก้อง", hint: "การค้า +8 ชอบธรรม −2 ติดต่อจีน ไม่เสียเอกราช", act: () => { S.player.flags.jimkong = true; if (S.polities.ming) S.polities.ming.rel = 50; return fx({ trade: 8, legit: -2, contact: "china" }); } },
      { label: "ไม่ส่ง", hint: "ชอบธรรม +2", act: () => fx({ legit: 2 }) },
    ],
  },
  zhenghe: {
    title: () => "กองเรือของเจิ้งเหอ",
    body: () => `เรือมหาสมบัติหลายสิบลำ ทหารนับหมื่น แล่นเข้ามา${pPort() ? "ถึงเมืองท่า" + pPort() : "ในน่านน้ำ"} ขันทีเจิ้งเหอนำเครื่องถ้วยและผ้าไหมมาแลก และเชิญให้ส่งทูตไปจีน`,
    choices: () => [
      { label: "ต้อนรับและค้าขาย", hint: "การค้า +6 ทรัพย์ +15 ความรู้ +40 ติดต่อจีน", act: () => fx({ trade: 6, treasury: 15, knowledge: 40, contact: "china" }) },
      { label: "ถวายของกำนัลแล้วให้ผ่านไป", hint: "ทรัพย์ −10", act: () => fx({ treasury: -Math.min(10, S.player.treasury) }) },
      { label: "ปิดท่าเรือ", hint: "ชอบธรรม +2 การค้า −3", act: () => fx({ legit: 2, trade: -3 }) },
    ],
  },
  sakdina: {
    title: () => "ปฏิรูปราชการและศักดินา",
    body: () => {
      const how = "จัดราชการเป็นฝ่ายทหาร (กลาโหม) ฝ่ายพลเรือน (มหาดไทย) และจตุสดมภ์ (เวียง วัง คลัง นา) และกำหนดศักดินาให้ทุกคนตั้งแต่เจ้านายจนถึงไพร่ เพื่อรู้ว่าใครคุมคนเท่าไร";
      if (S.regions.central && S.regions.central.owner === "P") return `ขุนนางของ${S.nation}เสนอให้${how} (ในประวัติศาสตร์จริง อยุธยาปฏิรูปแบบนี้ในรัชกาลพระบรมไตรโลกนาถ ราว ค.ศ. 1455)`;
      if (alive("ayutthaya")) return `ราว ค.ศ. 1455 อยุธยา${how} ขุนนางของ${S.nation}เสนอให้ทำตามบ้าง`;
      return `ขุนนางของ${S.nation}เสนอให้${how} (ในประวัติศาสตร์จริง อยุธยาปฏิรูปแบบนี้ราว ค.ศ. 1455)`;
    },
    choices: () => [
      { label: "จัดระบบศักดินาและไพร่", hint: "รวมศูนย์ +8/ปี เสถียรภาพ +3 รัฐประหาร ×0.85 กลมเกลียว −3 ผู้อาวุโสพอใจ ชาวนาไม่พอใจ", act: () => addLasting("ระบบศักดินาและไพร่", { centralT: 8, stabT: 3, coup: 0.85, cohesionT: -3 }, null, "ทุกคนมีศักดินาตามตำแหน่ง ไพร่ต้องสังกัดมูลนาย", { elders: 8, farmers: -8 }) },
      { label: "ตั้งกรมกองแต่ไม่ผูกคนกับมูลนาย", hint: "รวมศูนย์ +5/ปี ปัญญา +2/ปี ต้องใช้อิทธิพล 12", disabled: S.player.influence < 12, act: () => { S.player.influence -= 12; return addLasting("ราชการแบบกรมกองอิสระ", { centralT: 5, wisdomT: 2 }, null, "ข้าราชการกินเงินเดือน ไพร่ไม่ต้องสังกัดมูลนาย", { scholars: 5 }); } },
      { label: "คงแบบเดิม", hint: "", act: () => "บ้านเมืองปกครองแบบเดิม" },
    ],
  },
  portuguese_arrive: {
    title: (p) => `${p.who || "โปรตุเกส"}มาถึง`,
    body: (p) => p.demand
      ? `เรือรบของ${p.who || "โปรตุเกส"}พร้อมปืนใหญ่จอดหน้าเมืองท่า${regName(p.demand)}ของเรา ขอตั้งสถานีการค้าและป้อม`
      : `ดูอาร์เต เฟร์นันเดสทูตโปรตุเกสมาถึง${pPort() ? "เมืองท่า" + pPort() : pCapName()} ${alive("portugal") ? "ค.ศ. 1511 หลังโปรตุเกสยึดมะละกา" : "(ในประวัติศาสตร์จริง เขามาหลังโปรตุเกสยึดมะละกา ค.ศ. 1511)"} เขาเสนอปืนไฟ ทหารรับจ้าง และการค้า แลกกับสิทธิตั้งสถานีการค้าและสร้างโบสถ์`,
    choices: (p) => {
      const P = S.player, out = [];
      if (p.demand && S.regions[p.demand].owner !== "P") return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(p.demand)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "เรือรบแล่นออกไป" }];
      if (p.demand) {
        out.push({ label: "ให้เช่าที่ตั้งสถานีการค้า", hint: "การค้า +8 ติดต่อตะวันตก ภักดีในพื้นที่ −10", act: () => { S.regions[p.demand].loyalty = clamp(S.regions[p.demand].loyalty - 10, 0, 100); return fx({ trade: 8, contact: "west" }); } });
        out.push({ label: "ไม่ยอม รบถ้าจำเป็น", hint: "ชอบธรรม +4 อาจถูกโจมตี", act: () => { const id = p.who ? "britain" : "portugal"; if (!S.polities[id]) spawnPolity(WEST({ id, name: p.who || "โปรตุเกส (มะละกา)", basePower: p.who ? 70 : 25, regions: [] })); S.polities[id].alive = true; S.polities[id].home = p.demand; queueEvent("invasion", { polity: id, region: p.demand }); return fx({ legit: 4 }); } });
        return out;
      }
      out.push({ label: "ทำสัญญาค้าขาย จ้างทหารปืนไฟ", hint: "ติดต่อตะวันตก การค้า +6 กำลังรบ +15% นาน 60 ปี มิชชันนารีเข้ามาได้", act: () => { fx({ trade: 6, contact: "west" }); return addLasting("ทหารอาสาโปรตุเกส", { mil: 0.15, defense: 0.1 }, 60, "ทหารรับจ้างถือปืนไฟ"); } });
      out.push({ label: "ค้าขายได้ ห้ามสร้างโบสถ์", hint: "ติดต่อตะวันตก การค้า +4 หมอผีและนักบวชพอใจ", act: () => fx({ trade: 4, contact: "west", fac: { mediums: 3, clergy: 3 } }) });
      out.push({ label: "ไม่รับฝรั่ง", hint: "ชอบธรรม +2", act: () => fx({ legit: 2 }) });
      return out;
    },
  },
  naresuan: {
    title: () => "โอกาสประกาศอิสรภาพ",
    body: () => `บุเรงนองสิ้นพระชนม์แล้ว (ค.ศ. 1581) ราชสำนักพะโคแตกแยก ในประวัติศาสตร์จริงสมเด็จพระนเรศวรประกาศอิสรภาพที่เมืองแครง ค.ศ. 1584 ตอนนี้${S.nation}เป็นเมืองขึ้นของตองอู`,
    choices: () => [
      { label: "หลั่งน้ำทักษิโณทก ประกาศอิสรภาพ", hint: "ชอบธรรม +10 นักรบพอใจ ตองอูจะยกทัพมา", act: () => { const n = declareIndependence(); return fx({ legit: 4, fac: { warriors: 8 } }) + ` · ประกาศอิสรภาพจาก${n}`; } },
      { label: "ยังไม่ใช่เวลา", hint: "เสถียรภาพ +2", act: () => fx({ stab: 2 }) },
    ],
  },
  samurai: {
    title: () => "ซามูไรและพ่อค้าญี่ปุ่น",
    body: () => "หลังสงครามรวมญี่ปุ่น โรนินจำนวนมากล่องเรือตราแดงมาค้าขายและรับจ้างรบ หนังกวางและไม้ฝางจากที่นี่ขายดีในญี่ปุ่น",
    choices: () => [
      { label: "ตั้งกองอาสาญี่ปุ่น", hint: "ทรัพย์ −20 กำลังรบ +12% นาน 30 ปี ติดต่อญี่ปุ่น", disabled: S.player.treasury < 20, act: () => { S.player.treasury -= 20; fx({ contact: "japan" }); return addLasting("กองอาสาญี่ปุ่น", { mil: 0.12 }, 30, "ซามูไรรับจ้าง ฝีมือดีแต่อาจเข้าข้างฝ่ายใดฝ่ายหนึ่งในราชสำนัก", { warriors: 4 }); } },
      { label: "ค้าขายอย่างเดียว", hint: "การค้า +4 ติดต่อญี่ปุ่น", act: () => fx({ trade: 4, contact: "japan" }) },
      { label: "ไม่ให้ตั้งชุมชน", hint: "", act: () => "พ่อค้าญี่ปุ่นไปค้าที่อื่น" },
    ],
  },
  voc_blockade: {
    title: () => "ดัตช์ปิดเมืองท่า",
    body: () => `เรือรบของ VOC ปิดทางเข้า${pPort() ? "เมืองท่า" + pPort() : "เมืองท่าของเรา"} เรียกร้องสิทธิผูกขาดซื้อหนังกวาง และให้คนดัตช์ที่ทำผิดขึ้นศาลดัตช์ (สิทธิสภาพนอกอาณาเขต) (ในประวัติศาสตร์จริง อยุธยายอมทำสัญญานี้ ค.ศ. 1664)`,
    choices: () => !alive("voc") || !pCoastRegs().length ? [{ label: "เรือดัตช์ถอยไปแล้ว", hint: "", act: () => "เรือดัตช์แล่นออกไป" }] : [
      { label: "ยอมทำสัญญา", hint: "ทรัพย์ +20 การค้า −6 ชอบธรรม −4", act: () => { S.player.flags.vocTreaty = true; return fx({ treasury: 20, trade: -6, legit: -4 }); } },
      { label: "ดึงอังกฤษและฝรั่งเศสมาคานอำนาจ", hint: "อิทธิพล −10 การค้า +3 ติดต่อตะวันตก", disabled: S.player.influence < 10, act: () => { S.player.influence -= 10; return fx({ trade: 3, contact: "west" }); } },
      { label: "สู้", hint: `โอกาสราว ${pct(battleOdds(regionDefense((playerRegions().find((r) => MAP.coastal[r.id]) || playerRegions()[0]).id), polityPower("voc") * 0.8))}%`, act: () => { const r = (playerRegions().find((x) => MAP.coastal[x.id]) || playerRegions()[0]).id; S.polities.voc.home = S.polities.voc.home || "westjava"; return fightInvader("voc", r); } },
    ],
  },
  narai_france: {
    title: () => "ฝรั่งเศสในราชสำนัก",
    body: () => `พระเจ้าหลุยส์ที่ 14 หวังให้ผู้ปกครองของเราเข้ารีต ${pPort() ? `ขอส่งทหารมาตั้งที่เมืองท่า${pPort()}` : `ส่งคณะทูตและทหารเดินทางขึ้นมาถึง${pCapName()}`} นักผจญภัยชาวยุโรปที่รับราชการกับเราช่วยเจรจา ขุนนางและพระสงฆ์ไม่พอใจมาก (ในประวัติศาสตร์จริง ฟอลคอนขุนนางกรีกในราชสำนักอยุธยาเป็นคนกลาง ฝรั่งเศสตั้งทหารที่บางกอกและมะริด แล้วถูกขับออกหลังการปฏิวัติ ค.ศ. 1688)`,
    choices: () => [
      { label: "ผูกมิตรกับฝรั่งเศสเต็มที่", hint: "ติดต่อตะวันตก ความรู้ +100 กำลังรบ +15% นาน 40 ปี ผู้อาวุโสและนักบวชไม่พอใจมาก อาจเกิดรัฐประหาร", act: () => { S.player.flags.french = true; fx({ contact: "west", knowledge: 100, fac: { elders: -14, clergy: -14 } }); addDivergence(`${S.nation} ผูกมิตรกับฝรั่งเศสแทนที่จะขับออก`); return addLasting("ที่ปรึกษาและทหารฝรั่งเศส", { mil: 0.15, know: 0.1 }, 40, "วิศวกร นักดาราศาสตร์เยซูอิต และทหารฝรั่งเศส"); } },
      { label: "ค้ากับทุกชาติอย่างสมดุล", hint: "การค้า +5 ชอบธรรม +2 ติดต่อตะวันตก", act: () => fx({ trade: 5, legit: 2, contact: "west" }) },
      { label: "ขับฝรั่งออกทั้งหมด", hint: "การค้า −8 ผู้อาวุโสและหมอผีพอใจ", act: () => { addDivergence(`${S.nation} ปิดประเทศจากชาติตะวันตก`); return fx({ trade: -8, fac: { elders: 6, mediums: 6 } }); } },
    ],
  },
});

/* ---------- Chapters ---------- */
DATA.CHAPTERS[1].next = "บทที่สามต่อทันที: อยุธยา ล้านช้าง พม่า และพ่อค้าตะวันตก ถึง ค.ศ. 1800";
DATA.CHAPTERS[1].nextShort = "บทที่สามถึง ค.ศ. 1800";
DATA.CHAPTERS.push({ end: 1800, title: "จบบทที่สาม", era: "ต้นกรุงรัตนโกสินทร์", next: "หลังจากนี้เล่นต่อแบบ sandbox ถึง ค.ศ. 2100 (ยุคอาณานิคมจะมาใน v0.5)", nextShort: "sandbox ถึง ค.ศ. 2100", reportYear: 1800 });

TIMELINE.push(...TL_ADD2);
TIMELINE.sort((a, b) => a.y - b.y);
