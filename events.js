/* ขวัญแผ่นดิน — events: historical timeline + decision events */
"use strict";

/* audit helpers (aud1_): keep scripted world news in line with the actual map */
function aud1_n(id) { return S.polities[id] && S.polities[id].alive ? polityRegions(id).length : 0; }
function aud1_live(id) { return aud1_n(id) > 0; }
/* a scripted spawn/rename that got no land (all blocked by the player or the player's vassals) must not leave a landless "alive" polity behind */
function aud1_settle(...ids) { ids.forEach((id) => { const p = S.polities[id]; if (p && p.alive && !p.basePower && polityRegions(id).length === 0) p.alive = false; }); }
/* world news for something that happened in real history but not on this map */
function aud1_hist(text, here) { log(`ในประวัติศาสตร์จริง ${text} (ในแผ่นดินนี้${here || "ไม่เป็นเช่นนั้น"})`, "world"); }
/* demand only the player's own regions, and never from the player's own vassal */
function aud1_demand(polId, blocked) {
  const mine = (blocked || []).filter((r) => S.regions[r] && S.regions[r].owner === "P");
  const pol = S.polities[polId];
  if (mine.length && pol && pol.tributeTo !== "P") queueEvent("empire_demand", { polity: polId, regions: mine });
  return mine;
}
/* audit-2 helpers (au21_): events must read right in any world state */
/* a power with no land left on the map drops its colony label: "เยอรมนี (นิวกินี)" → "เยอรมนี" */
function au21_pname(id) { const p = S.polities[id]; if (!p) return polName(id); return polityRegions(id).length ? p.name : p.name.replace(/\s*\([^)]*\)\s*$/, ""); }
/* world era for flavour text: 0 before 1500, 1 early modern, 2 from 1850 (steam, colonies), 3 from 1950 */
function au21_era() { return S.year >= 1950 ? 3 : S.year >= 1850 ? 2 : S.year >= 1500 ? 1 : 0; }
/* how an attacker reaches a region: over a shared border, by sea, or through someone else's land */
function au21_route(polId, rid) { if ([...MAP.adj[rid]].some((o) => S.regions[o].owner === polId)) return "land"; return MAP.coastal[rid] ? "sea" : "far"; }

/* ---------- Historical timeline (world changes on dated years) ---------- */
const TIMELINE = [
  { y: -1800, id: "h_farmers", run: () => queueEvent("farmers_arrive", {}) },
  { y: -1500, id: "h_austro", run: () => { ["luzon", "visayas", "mindanao", "sabah"].forEach((r) => { S.regions[r].pop *= 1.25; }); log("ชาวออสโตรนีเซียนจากไต้หวันแล่นเรือลงใต้ ตั้งถิ่นฐานทั่วหมู่เกาะ", "world"); } },
  { y: -1200, id: "h_bronze", run: () => { if (!hasTech("bronze")) queueEvent("bronze_news", {}); } },
  { y: -1000, id: "h_dongson", run: () => {
      renamePolityOwning("t_redriver", "vanlang", "วันลาง (วัฒนธรรมดองซอน)", { type: "chiefdom", milMult: 1.3, aggr: 0.35, tag: "viet", targets: ["thanh"] }); aud1_settle("vanlang");
      if (pOwns("redriver")) log(`วัฒนธรรมดองซอนรุ่งเรืองในลุ่มแม่น้ำแดงของ${S.nation} (ในประวัติศาสตร์จริงตำนานเวียดนามเรียกยุคนี้ว่ายุคกษัตริย์หุ่ง)`, "world");
      else log("วัฒนธรรมดองซอนรุ่งเรืองในลุ่มแม่น้ำแดง ตำนานเวียดนามเรียกยุคนี้ว่ายุคกษัตริย์หุ่ง", "world");
    } },
  { y: -800, id: "h_chu", run: () => { renamePolityOwning("t_hunan", "chu", "รัฐฉู่", { type: "kingdom", milMult: 1.5, aggr: 0.35, tag: "china", targets: ["jiangxi", "guizhou"] }); aud1_settle("chu"); if (aud1_live("chu")) log("รัฐฉู่ขยายอำนาจลงสู่ลุ่มน้ำแยงซีตอนกลาง", "world"); else aud1_hist("รัฐฉู่ขยายอำนาจลงสู่ลุ่มน้ำแยงซีตอนกลาง"); } },
  { y: -600, id: "h_drum", run: () => { if (S.player.trade > 12 || playerRegions().some((r) => [...MAP.adj[r.id]].some((o) => S.regions[o].owner === "vanlang"))) queueEvent("drum_trade", {}); } },
  { y: -500, id: "h_iron", run: () => { log("การถลุงเหล็กแพร่เข้าสู่อุษาคเนย์", "world"); if (!hasTech("iron")) queueEvent("iron_news", {}); } },
  { y: -400, id: "h_india", run: () => queueEvent("india_beads", {}) },
  { y: -390, id: "h_dian", run: () => { renamePolityOwning("t_dian", "dian", "อาณาจักรเตียน", { type: "kingdom", milMult: 1.35, aggr: 0.3 }); aud1_settle("dian"); if (aud1_live("dian")) log("อาณาจักรเตียนรุ่งเรืองรอบทะเลสาบเตียนฉือ", "world"); else aud1_hist("อาณาจักรเตียนรุ่งเรืองรอบทะเลสาบเตียนฉือ"); } },
  { y: -334, id: "h_yue", run: () => { if (aud1_live("chu")) { const n0 = aud1_n("chu"); spawnPolity({ id: "chu", name: "รัฐฉู่", regions: ["jiangxi"] }); if (aud1_n("chu") > n0) log("รัฐฉู่ตีแคว้นเยว่แตก ชาวเยว่จำนวนมากหนีลงใต้", "world"); } } },
  { y: -257, id: "h_aulac", run: () => { renamePolityOwning("vanlang", "aulac", "เอิวหลัก (อานเซืองเวือง)", { milMult: 1.35 }); aud1_settle("aulac"); if (aud1_live("aulac")) log("อานเซืองเวืองตั้งอาณาจักรเอิวหลัก สร้างป้อมโกลอา", "world"); else aud1_hist("อานเซืองเวืองตั้งอาณาจักรเอิวหลักในลุ่มแม่น้ำแดง สร้างป้อมโกลอา"); } },
  { y: -250, id: "h_ashoka", run: () => queueEvent("ashoka_mission", {}) },
  { y: -221, id: "h_qin", run: () => { renamePolityOwning("chu", "qin", "ราชวงศ์ฉิน", { type: "empire", milMult: 1.9, aggr: 1.1, tag: "china", targets: ["guangdong", "guangxi", "fujian"] }); aud1_settle("qin"); if (aud1_live("qin")) log("ฉินซีฮ่องเต้รวมแผ่นดินจีน", "world"); else aud1_hist("ฉินซีฮ่องเต้รวมแผ่นดินจีน"); } },
  { y: -214, id: "h_qin_south", run: () => {
      if (!aud1_live("qin")) { aud1_hist("ทัพฉินนับแสนบุกลงใต้ ยึดดินแดนไป่เยว่ (หลิงหนาน)"); return; }
      const n0 = aud1_n("qin");
      const blocked = spawnPolity({ id: "qin", name: "ราชวงศ์ฉิน", type: "empire", milMult: 1.9, aggr: 1.1, tag: "china", regions: ["guangdong", "guangxi", "fujian", "guizhou"] });
      if (aud1_n("qin") > n0) log("ทัพฉินนับแสนบุกลงใต้ ยึดดินแดนไป่เยว่ (หลิงหนาน)", "world");
      if (aud1_demand("qin", blocked).length) log(`ทัพฉินบุกลงใต้มาถึงพรมแดน${S.nation}`, "world");
    } },
  { y: -206, id: "h_han", run: () => { renamePolityOwning("qin", "han", "ราชวงศ์ฮั่น", { type: "empire", milMult: 1.9, aggr: 0.6, tag: "china" }); aud1_settle("han"); if (aud1_live("han")) log("ราชวงศ์ฉินล่ม ราชวงศ์ฮั่นขึ้นครองจีน", "world"); else aud1_hist("ราชวงศ์ฉินล่ม ราชวงศ์ฮั่นขึ้นครองจีน"); } },
  { y: -204, id: "h_nanyue", run: () => {
      const regs = ["guangdong", "guangxi"].filter((r) => S.regions[r].owner === "han");
      if (regs.length) { spawnPolity({ id: "nanyue", name: "หนานเยว่ (จ้าวถัว)", type: "kingdom", milMult: 1.6, aggr: 0.7, tag: "china", regions: regs, targets: ["redriver", "thanh", "hainan"] }); log("จ้าวถัวแยกตัวตั้งอาณาจักรหนานเยว่", "world"); }
    } },
  { y: -179, id: "h_nanyue_aulac", run: () => {
      if (!aud1_live("nanyue")) return;
      const hadAulac = aud1_live("aulac"), before = ["redriver", "thanh"].filter((r) => S.regions[r].owner !== "nanyue");
      spawnPolity({ id: "nanyue", name: "หนานเยว่ (จ้าวถัว)", regions: ["redriver", "thanh"].filter((r) => S.regions[r].owner !== "P") });
      const got = before.filter((r) => S.regions[r].owner === "nanyue");
      if (hadAulac && !aud1_live("aulac")) log("หนานเยว่ผนวกเอิวหลัก", "world");
      else if (got.length) log(`หนานเยว่แผ่อำนาจลงใต้ถึง${got.map(regName).join(" และ ")}`, "world");
    } },
  { y: -111, id: "h_han_south", run: () => {
      if (!aud1_live("han")) { aud1_hist("ฮั่นอู่ตี้พิชิตหนานเยว่ ตั้งเขตปกครองเจียวจื่อถึงลุ่มแม่น้ำแดง"); return; }
      const hadNY = aud1_live("nanyue"), n0 = aud1_n("han");
      const regs = new Set(["guangdong", "guangxi", "redriver", "thanh", "hainan", "fujian"]);
      if (S.polities.nanyue) polityRegions("nanyue").forEach((r) => regs.add(r.id));
      const blocked = spawnPolity({ id: "han", name: "ราชวงศ์ฮั่น", type: "empire", milMult: 2.0, aggr: 0.9, tag: "china", regions: [...regs], targets: ["champa", "dian", "xsbn"] });
      if (S.polities.nanyue) S.polities.nanyue.alive = polityRegions("nanyue").length > 0;
      if (aud1_n("han") > n0) log(`${hadNY && !aud1_live("nanyue") ? "ฮั่นอู่ตี้พิชิตหนานเยว่" : "ทัพฮั่นบุกลงใต้"}${S.regions.redriver.owner === "han" ? " ตั้งเขตปกครองเจียวจื่อถึงลุ่มแม่น้ำแดง" : ""}`, "world");
      aud1_demand("han", blocked);
    } },
  { y: -110, id: "h_yue_refugees", run: () => {
      // refugees only flee if a northern empire actually took the Yue lands; if the player holds them, the Yue are already our people
      if (["guangdong", "guangxi", "fujian"].some((r) => isChinese(S.regions[r].owner))) queueEvent("yue_refugees", {});
      else aud1_hist("ทัพฮั่นพิชิตดินแดนไป่เยว่ ชาวเยว่จำนวนมากหนีลงใต้", pOwns("guangdong", "guangxi", "fujian") ? `ดินแดนไป่เยว่อยู่กับ${S.nation} จึงไม่มีใครต้องหนี` : "ไม่มีทัพจีนบุกดินแดนไป่เยว่");
    } },
  { y: -109, id: "h_dian_han", run: () => { if (aud1_live("dian") && aud1_live("han") && setLord("dian", "han")) log("อาณาจักรเตียนยอมขึ้นต่อฮั่น", "world"); } },
  { y: -100, id: "h_pyu", run: () => { renamePolityOwning("t_pyu", "pyu", "นครรัฐปยู (ศรีเกษตร)", { type: "kingdom", milMult: 1.3, aggr: 0.3 }); aud1_settle("pyu"); if (aud1_live("pyu")) log("นครรัฐปยูเกิดขึ้นในลุ่มอิระวดี", "world"); else aud1_hist("นครรัฐปยูเกิดขึ้นในลุ่มอิระวดี"); } },
  { y: 40, id: "h_trung", run: () => { if (S.regions.redriver.owner === "han") { spawnPolity({ id: "trung", name: "สองพี่น้องตรึง", type: "kingdom", milMult: 1.2, aggr: 0.1, regions: ["redriver"] }); log("สองพี่น้องตรึงลุกฮือขับไล่ฮั่นออกจากลุ่มแม่น้ำแดง", "world"); } } },
  { y: 43, id: "h_trung_end", run: () => { if (aud1_live("trung") && aud1_live("han")) { spawnPolity({ id: "han", name: "ราชวงศ์ฮั่น", regions: ["redriver"] }); if (S.regions.redriver.owner === "han") log("หม่าหยวนนำทัพฮั่นปราบกบฏสองพี่น้องตรึง", "world"); } } },
  { y: 50, id: "h_funan", run: () => {
      const regs = ["delta", "dongnai"].filter((r) => S.regions[r].owner !== "P");
      if (regs.length) { spawnPolity({ id: "funan", name: "ฟูนาน", type: "kingdom", milMult: 1.5, aggr: 0.5, faith: "brahman", regions: regs, targets: ["kampong", "tonle", "kauthara"] }); aud1_settle("funan"); }
      if (aud1_live("funan")) log("ตำนานเล่าว่าพราหมณ์โกณฑัญญะแต่งงานกับนางโสมา ก่อตั้งฟูนานที่ปากแม่น้ำโขง", "world");
      else addDivergence(`ฟูนานไม่ได้เกิดขึ้น เพราะปากแม่น้ำโขง${regs.length ? "อยู่ใต้อำนาจของ" : "เป็นของ"}${S.nation}`);
      queueEvent("kaundinya", {});
    } },
  { y: 100, id: "h_langkasuka", run: () => { if (renameLocal("pattani", "langkasuka", "ลังกาสุกะ", { type: "kingdom", milMult: 1.2, aggr: 0.2, faith: "brahman" }).length) log("เมืองท่าลังกาสุกะปรากฏในบันทึกจีน", "world"); } },
  { y: 150, id: "h_funan_grow", run: () => { if (aud1_live("funan")) { const n0 = aud1_n("funan"); spawnPolity({ id: "funan", name: "ฟูนาน", regions: ["kampong", "tonle"].filter((r) => S.regions[r].owner !== "P" && S.polities[S.regions[r].owner]?.tributeTo !== "P") }); if (aud1_n("funan") > n0) log("ฟูนานแผ่อำนาจขึ้นไปตามลำน้ำโขง", "world"); } } },
  { y: 192, id: "h_champa", run: () => { const own = S.regions.champa.owner; if (own !== "P") { spawnPolity({ id: "linyi", name: "หลินอี้ (จามปา)", type: "kingdom", milMult: 1.35, aggr: 0.4, faith: "brahman", regions: ["champa"], targets: ["kauthara", "highland"] }); aud1_settle("linyi"); if (aud1_live("linyi")) log("ชาวจามลุกฮือตั้งอาณาจักรหลินอี้ (ต้นจามปา)", "world"); } } },
  { y: 220, id: "h_three", run: () => { renamePolityOwning("han", "wu", "ง่อ (ยุคสามก๊ก)", { type: "empire", milMult: 1.6, aggr: 0.5, tag: "china" }); aud1_settle("wu"); if (aud1_live("wu")) log("ราชวงศ์ฮั่นล่มสลาย จีนแตกเป็นสามก๊ก ดินแดนใต้อยู่กับง่อ", "world"); } },
  { y: 225, id: "h_fanshiman", run: () => {
      if (aud1_live("funan") && S.polities.funan.tributeTo === "P") { log(`ฟูนาน เมืองขึ้นของ${S.nation} ต่อเรือใหญ่แต่ไม่กล้ายกทัพโดยพลการ (ในประวัติศาสตร์จริงฟ่านซื่อหมานตีเมืองต่างๆ บนคาบสมุทร)`, "world"); return; }
      if (aud1_live("funan")) {
        Object.assign(S.polities.funan, { aggr: 2.2, milMult: 1.7, targets: ["chong", "coast", "central", "phet", "chaiya", "tambra", "west", "tenas", "kedah", "mun", "korat"] });
        log("ฟ่านซื่อหมานแห่งฟูนานต่อเรือใหญ่ ยกทัพตีเมืองต่างๆ บนคาบสมุทร", "world");
        queueEvent("funan_rise", {}, true);
      }
    } },
  { y: 245, id: "h_kangtai", run: () => queueEvent("wu_envoys", {}) },
  { y: 280, id: "h_jin", run: () => { const had = aud1_live("wu"); renamePolityOwning("wu", "jin", "ราชวงศ์จิ้น", { milMult: 1.6, aggr: 0.4 }); aud1_settle("jin"); if (had && aud1_live("jin")) log("ราชวงศ์จิ้นรวมจีนได้อีกครั้ง", "world"); } },
  { y: 300, id: "h_pyu_bud", run: () => { if (aud1_live("pyu")) { S.polities.pyu.faith = "buddhism"; log("พุทธศาสนาเจริญในนครรัฐปยู", "world"); } } },
  { y: 320, id: "h_funan_calm", run: () => { if (S.polities.funan) S.polities.funan.aggr = 0.6; } },
  { y: 400, id: "h_pallava", run: () => {
      queueEvent("pallava_script", {});
      const got = [];
      ["kutai", "westjava"].forEach((r) => { const own = S.regions[r].owner; if (own !== "P") { if (renameLocal(r, r === "kutai" ? "kutai" : "taruma", r === "kutai" ? "กูไต" : "ตารุมานคร", { type: "kingdom", milMult: 1.2, faith: "brahman" }).length) got.push(r === "kutai" ? "กูไต" : "ตารุมานคร"); } });
      log(`อักษรปัลลวะและจารึกสันสกฤตแพร่ไปทั่วหมู่เกาะ${got.length ? ` (${got.join(" ")})` : " (ในประวัติศาสตร์จริงมีจารึกที่กูไตและตารุมานคร)"}`, "world");
    } },
  { y: 420, id: "h_song", run: () => { renamePolityOwning("jin", "song", "ราชวงศ์ใต้ (หลิวซ่ง)", { milMult: 1.5 }); aud1_settle("song"); } },
  { y: 536, id: "h_dust", run: () => queueEvent("dust_veil", {}) },
  { y: 550, id: "h_chenla", run: () => {
      if (renameLocal("champasak", "chenla", "เจนละ", { type: "kingdom", milMult: 1.6, aggr: 0.9, faith: "brahman", targets: ["tonle", "kampong", "delta", "dongnai", "mun"] }).length) log("เจนละผงาดขึ้นที่จำปาศักดิ์", "world");
      else aud1_hist("เจนละผงาดขึ้นที่จำปาศักดิ์", S.regions.champasak.owner === "P" ? `จำปาศักดิ์เป็นของ${S.nation}` : `จำปาศักดิ์เป็นเมืองขึ้นของ${S.nation}`);
    } },
  { y: 560, id: "h_funan_fall", run: () => {
      if (aud1_live("funan") && aud1_live("chenla")) {
        const was = S.player.tributeTo === "funan";
        spawnPolity({ id: "chenla", name: "เจนละ", regions: polityRegions("funan").map((r) => r.id) });
        if (!aud1_live("funan")) { if (was) S.player.tributeTo = "chenla"; log("เจนละพิชิตฟูนาน", "world"); }
      }
    } },
  { y: 570, id: "h_dvaravati", run: () => {
      if (S.regions.central.owner === "P") { addDivergence(`ไม่มีทวารวดี ที่ราบเจ้าพระยาเป็นของ${S.nation}`); return; }
      const regs = ["central", "west", "coast", "yom"].filter((r) => S.regions[r].owner !== "P" && S.polities[S.regions[r].owner]?.type === "tribe" && S.polities[S.regions[r].owner].tributeTo !== "P");
      if (regs.length) { spawnPolity({ id: "dvaravati", name: "ทวารวดี", type: "kingdom", milMult: 1.35, aggr: 0.4, faith: "buddhism", regions: regs }); log("เมืองมอญในที่ราบเจ้าพระยารวมตัวเป็นวัฒนธรรมทวารวดี นับถือพุทธ", "world"); }
    } },
  { y: 589, id: "h_sui", run: () => { const had = aud1_live("song"); renamePolityOwning("song", "sui", "ราชวงศ์สุย", { milMult: 1.9, aggr: 0.8 }); aud1_settle("sui"); if (had && aud1_live("sui")) log("ราชวงศ์สุยรวมจีนเป็นหนึ่ง", "world"); } },
];

function historicalEvents(prevYear) {
  TIMELINE.forEach((h) => {
    if (S.fired[h.id]) return;
    if (S.year >= h.y) { S.fired[h.id] = true; try { h.run(); } catch (e) { console.error(h.id, e); } }
  });
  // contact with China by land border
  if (!S.player.contacts.china && playerRegions().some((r) => [...MAP.adj[r.id]].some((o) => isChinese(S.regions[o].owner)))) {
    S.player.contacts.china = true; log("ติดต่อกับแผ่นดินจีนได้แล้ว", "world");
  }
}

/* ---------- Decision events ---------- */
const famine = () => computeMods().famine * (typeof hzdMult === "function" ? hzdMult("drought") : 1);
const epi = () => computeMods().epidemic * (typeof hzdMult === "function" ? hzdMult("epidemic") : 1);
const regName = (id) => REG[id].name;
/* v1.10: let scripted events name places the player actually holds */
function pCoastRegs() { return playerRegions().filter((r) => MAP.coastal[r.id]); }
function pPort() { // the realm's main port: the coastal region nearest the capital (by land steps), then the most populous
  const cs = pCoastRegs(); if (!cs.length) return null;
  const d = au21_steps(S.player.capital);
  const hill = (r) => (["mountain", "plateau", "highland"].includes(REG[r.id].terrain) ? 1 : 0); // a highland region that only touches the sea is a poor harbour
  const c = cs.sort((a, b) => hill(a) - hill(b) || (d[a.id] ?? 999) - (d[b.id] ?? 999) || b.pop - a.pop)[0];
  return REG[c.id].name;
}
/* land steps from one region to every other (breadth-first over the map) */
function au21_steps(from) { const d = {}; if (!MAP.adj[from]) return d; d[from] = 0; const q = [from]; for (let i = 0; i < q.length; i++) MAP.adj[q[i]].forEach((n) => { if (d[n] === undefined) { d[n] = d[q[i]] + 1; q.push(n); } }); return d; }
function pCapName() { return REG[S.player.capital] ? REG[S.player.capital].name : S.nation; }
function pOwns(...ids) { return ids.some((id) => S.regions[id] && S.regions[id].owner === "P"); }
const polName = (id) => (S.polities[id] ? S.polities[id].name : "ศัตรู");
const fx = (o) => { applyFx(o); return fxText(o); };
/* add a time-limited institution (mercenaries, foreign advisers…) */
function addLasting(name, mods, years, desc, fac) { const P = S.player; P.lasting = P.lasting.filter((l) => l.name !== name); P.lasting.push({ name, mods, desc: desc || "", until: years ? S.year + years : null, fac }); log(`ตั้ง${name}`, "gov"); return `ตั้ง${name}${years ? ` (${years} ปี)` : ""}`; }

function defendBonus(polId) {
  const P = S.player; let b = 1;
  if (P.flags.warnQin && isChinese(polId)) b *= 1.6;
  if (P.flags.warnFunan && polId === "funan") b *= 1.6;
  if (typeof dipAllyDefense === "function" && P.dip) b *= dipAllyDefense(polId);
  return b;
}
function fightInvader(polId, regionId, mult = 1) {
  const P = S.player, nm = au21_pname(polId); // name before any land changes hands
  const att = polityPower(polId) * 0.8, def = regionDefense(regionId) * defendBonus(polId) * mult;
  const p = battleOdds(def, att), win = rng() < p; // p = our chance to hold
  if (win) { P.legit = clamp(P.legit + 5, 0, 100); P.weariness = clamp(P.weariness + 12, 0, 100); S.polities[polId].rel -= 10; S.cooldown["inv_" + polId] = S.year + 60;
    if (S.polities[polId].type === "empire") addDivergence(`${S.nation} ต้านทัพ${nm}ได้ที่${regName(regionId)}`);
    return `ทัพของเรารักษา${regName(regionId)}ไว้ได้ (โอกาส ${pct(p)}%)`; }
  P.weariness = clamp(P.weariness + 20, 0, 100); P.legit = clamp(P.legit - 8, 0, 100);
  if (playerRegions().length === 1 && S.regions[regionId].owner === "P") { // already a tributary elsewhere: the court changes lords
    if (!polityRegions(polId).length) { // a power with no land in the region cannot hold a tributary: it takes an indemnity and sails home
      P.treasury *= 0.7; P.legit = clamp(P.legit - 6, 0, 100); S.regions[regionId].pop *= 0.9;
      log(`${S.nation} แพ้ศึกที่${regName(regionId)} ต้องจ่ายค่าปฏิกรรมให้${nm}`, "bad");
      return `แพ้ศึก ต้องจ่ายค่าปฏิกรรม ทรัพย์ −30% (โอกาส ${pct(p)}%)`;
    }
    // the last town: the court submits rather than being wiped out by one battle
    P.tributeTo = polId; P.legit = clamp(P.legit - 6, 0, 100); S.regions[regionId].pop *= 0.9;
    log(`${S.nation} แพ้ศึกที่${regName(regionId)} ยอมส่งบรรณาการแก่${nm}เพื่อรักษาบ้านเมือง`, "bad");
    return `แพ้ศึก ต้องยอมเป็นเมืองขึ้นของ${nm} (โอกาส ${pct(p)}%)`;
  }
  transferRegion(regionId, polId, 30);
  return `${regName(regionId)} ตกเป็นของ${nm} (โอกาส ${pct(p)}%)`;
}

const EV = {
  farmers_arrive: {
    title: () => "ผู้คนปลูกข้าวจากทางเหนือ",
    body: () => "ครอบครัวชาวนากลุ่มใหม่เดินลงมาตามลำน้ำโขง พวกเขารู้จักเพาะข้าวและเลี้ยงหมู นักโบราณคดีเชื่อว่าการทำนาแพร่จากลุ่มแยงซีลงมาในช่วงนี้",
    choices: () => [
      { label: "ต้อนรับให้อยู่ร่วมกัน", hint: "ประชากร +10% ความรู้ +30 กลมเกลียว −4", act: () => fx({ popPct: 10, knowledge: 30, cohesion: -4 }) },
      { label: "ให้ตั้งบ้านที่ชายขอบ", hint: "ประชากร +4%", act: () => fx({ popPct: 4 }) },
      { label: "ไล่ไปที่อื่น", hint: "เสถียรภาพ +2", act: () => fx({ stab: 2, fac: { elders: 4 } }) },
    ],
  },
  bronze_news: {
    title: () => "ข่าวการหล่อสำริด",
    body: () => "พ่อค้าเกลือเล่าว่าทางเหนือมีช่างที่หลอมหินเขียวให้กลายเป็นขวานสีทอง ถ้าส่งคนไปเรียน ความรู้นี้อาจมาถึงเราเร็วขึ้น",
    choices: () => [
      { label: "ส่งคนหนุ่มไปเรียน", hint: "ทรัพย์ −20 วิจัยสำริดคืบหน้า +60", disabled: S.player.treasury < 20, act: () => { S.player.treasury -= 20; S.player.progress.bronze = (S.player.progress.bronze || 0) + 60; if (!S.player.research) S.player.research = "bronze"; return "เริ่มวิจัยสำริดพร้อมความรู้ที่ได้มา"; } },
      { label: "รอให้ความรู้มาถึงเอง", hint: "ไม่มีผล", act: () => "รอต่อไป" },
    ],
  },
  iron_news: {
    title: () => "เหล็กมาถึงอุษาคเนย์",
    body: () => "เพื่อนบ้านเริ่มใช้จอบและหอกเหล็ก ซึ่งแข็งกว่าสำริดและหาแร่ได้ง่ายกว่า",
    choices: () => [
      { label: "แลกช่างเหล็กด้วยเกลือ", hint: "ทรัพย์ −25 วิจัยเหล็กคืบหน้า +80", disabled: S.player.treasury < 25 || !hasTech("bronze"), act: () => { S.player.treasury -= 25; S.player.progress.iron = (S.player.progress.iron || 0) + 80; if (!S.player.research) S.player.research = "iron"; return "ช่างเหล็กมาถึงแล้ว"; } },
      { label: "ไม่สนใจ", hint: "ไม่มีผล", act: () => "ยังใช้สำริดต่อไป" },
    ],
  },
  drum_trade: {
    title: () => "กลองมโหระทึกจากดองซอน",
    body: () => `${pOwns("redriver") ? `ช่างหล่อใน${regName("redriver")}ของเราหล่อกลองสำริดลวดลายกบและนกได้งดงาม ผู้นำหัวเมืองอยากได้ไว้สักใบ` : "พ่อค้าจากลุ่มแม่น้ำแดงนำกลองสำริดลวดลายกบและนกมาเสนอ"} กลองแบบนี้พบกระจายทั่วอุษาคเนย์ ใช้ในพิธีขอฝนและเป็นเครื่องหมายของผู้นำ`,
    choices: () => [
      { label: pOwns("redriver") ? "สั่งหล่อกลองประจำเมือง" : "แลกด้วยเกลือและผ้า", hint: "ทรัพย์ −25 ชอบธรรม +6 กลมเกลียว +3", disabled: S.player.treasury < 25, act: () => fx({ treasury: -25, legit: 6, cohesion: 3, fac: { mediums: 5 } }) },
      { label: "ปฏิเสธ", hint: "ไม่มีผล", act: () => pOwns("redriver") ? "ไม่สั่งหล่อกลอง" : "ส่งพ่อค้ากลับไป" },
    ],
  },
  india_beads: {
    title: () => "ลูกปัดจากชมพูทวีป",
    body: () => `${pPort() ? `เรือพ่อค้ามาเทียบท่าที่${pPort()} นำ` : "พ่อค้าเดินทางบกจากเมืองท่าชายฝั่ง นำ"}ลูกปัดคาร์เนเลียนและอาเกตจากอินเดียมาแลกดีบุกและทองคำ แหล่งบ้านดอนตาเพชร (กาญจนบุรี) พบลูกปัดแบบนี้อายุราว 400 ปีก่อน ค.ศ.`,
    choices: () => [
      { label: "เปิดรับพ่อค้าอินเดีย", hint: "ติดต่ออินเดีย การค้า +6 ตกใจล้ำยุค +2", act: () => fx({ contact: "india", trade: 6, shock: 2, fac: { traders: 8 } }) },
      { label: "ค้าผ่านคนกลาง", hint: "การค้า +3", act: () => fx({ trade: 3 }) },
      { label: "ไม่รับคนแปลกหน้า", hint: "หมอผีพอใจ", act: () => fx({ fac: { mediums: 6 } }) },
    ],
  },
  ashoka_mission: {
    title: () => "พระธรรมทูตสู่สุวรรณภูมิ",
    body: () => "ตามคัมภีร์มหาวงศ์ พระเจ้าอโศกส่งพระโสณะและพระอุตตระมาเผยแผ่ธรรมที่สุวรรณภูมิ นักวิชาการยังเถียงกันว่าสุวรรณภูมิคือที่ใด และหลักฐานโบราณคดีของพุทธในไทยชัดเจนช่วงหลังกว่านี้มาก",
    choices: () => [
      { label: "อาราธนาให้สอนธรรม", hint: "ติดต่ออินเดีย ปัญญา +3 การรับพุทธง่ายขึ้น", act: () => fx({ contact: "india", wisdom: 3, flag: "buddhistMission" }) },
      { label: "ให้พักแล้วเดินทางต่อ", hint: "ติดต่ออินเดีย", act: () => fx({ contact: "india" }) },
      { label: "ไม่ต้อนรับ", hint: "หมอผีพอใจ +8", act: () => fx({ fac: { mediums: 8 } }) },
    ],
  },
  empire_demand: {
    title: (p) => `${polName(p.polity)} มาถึงพรมแดน`,
    body: (p) => `ทัพของ${polName(p.polity)} ต้องการ${p.regions.map(regName).join(" และ ")} ทหารของพวกเขาฝึกมาดีและมีจำนวนมาก ${isChinese(p.polity) || ["xiongnu", "mongol", "yuan", "tibet", "nanzhao"].includes(p.polity) ? "แต่ป่าเขาและไข้ป่าทางใต้ก็เคยทำให้ทัพจากทางเหนือเสียหายหนัก" : "แต่การรบในถิ่นของเราเอง เราย่อมรู้ทางดีกว่า"}`,
    choices: (p) => {
      const mine = p.regions.filter((r) => S.regions[r] && S.regions[r].owner === "P");
      if (!mine.length) return [{ label: "เรื่องนี้จบไปแล้ว", hint: "พื้นที่ที่เขาต้องการไม่ได้อยู่ในมือเราแล้ว", act: () => "ไม่มีอะไรต้องตัดสินใจ" }];
      if (!S.polities[p.polity] || !S.polities[p.polity].alive) return [{ label: "ภัยผ่านพ้นไป", hint: `${polName(p.polity)} ล่มสลายไปแล้ว`, act: () => "ข้อเรียกร้องหมดความหมาย" }];
      if (S.polities[p.polity].tributeTo === "P") return [{ label: "ปฏิเสธ", hint: `${polName(p.polity)} เป็นเมืองขึ้นของเรา`, act: () => "เมืองขึ้นไม่กล้าเรียกร้องต่อ" }];
      return [
      { label: "สู้ทุกเมือง", hint: `โอกาสต่อเมืองราว ${pct(battleOdds(regionDefense(mine[0]) * defendBonus(p.polity), polityPower(p.polity) * 0.8))}%`, act: () => p.regions.filter((r) => S.regions[r].owner === "P").map((r) => fightInvader(p.polity, r)).join(" · ") },
      { label: S.player.tributeTo === p.polity ? "ยืนยันความภักดี รักษาบ้านเมืองไว้" : "ยอมเป็นเมืองขึ้น รักษาบ้านเมืองไว้", hint: S.player.tributeTo === p.polity ? "ชอบธรรม −10" : "เสียเอกราช ชอบธรรม −10 ต้องส่งบรรณาการ", act: () => { S.player.tributeTo = p.polity; return fx({ legit: -10, fac: { warriors: -10 } }) + ` · เป็นเมืองขึ้นของ${polName(p.polity)}`; } },
      { label: "ยกเมืองที่เขาต้องการให้", hint: "เสียดินแดน ชอบธรรม −6", act: () => { p.regions.forEach((r) => { if (S.regions[r].owner === "P") transferRegion(r, p.polity, 40); }); return fx({ legit: -6 }); } },
      ];
    },
  },
  invasion: {
    title: (p) => `${au21_pname(p.polity)} ${au21_route(p.polity, p.region) === "sea" ? "ยกพลขึ้นบกที่" : "ยกทัพมาตี"}${regName(p.region)}`,
    body: (p) => {
      const nm = au21_pname(p.polity), reg = regName(p.region), ter = DATA.TERRAIN[REG[p.region].terrain].name, route = au21_route(p.polity, p.region);
      if (route === "land") return `กองทัพของ${nm} ข้ามพรมแดนมาที่${reg} (${ter})`;
      const far = !polityRegions(p.polity).length ? ` ${nm}ไม่เหลือดินแดนในภูมิภาคนี้ ทัพนี้มาจากแดนไกล` : "";
      return route === "sea" ? `กองเรือของ${nm} ยกพลขึ้นบกที่${reg} (${ter})${far}` : `กองทัพของ${nm} เดินทัพผ่านแดนอื่นมาถึง${reg} (${ter})${far}`;
    },
    choices: (p) => {
      if (S.regions[p.region].owner !== "P") return [{ label: "ศึกนี้จบไปแล้ว", hint: `${regName(p.region)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "ศึกจบไปแล้ว" }];
      if (!S.polities[p.polity] || !S.polities[p.polity].alive) return [{ label: "ทัพศัตรูถอยไปเอง", hint: "", act: () => "ศัตรูถอยทัพ" }];
      const terr = REG[p.region].terrain;
      const out = [
        { label: "ออกรบ", hint: `โอกาสชนะ ${pct(battleOdds(regionDefense(p.region) * defendBonus(p.polity), polityPower(p.polity) * 0.8))}%`, act: () => S.regions[p.region].owner === "P" ? fightInvader(p.polity, p.region) : "ศึกจบไปแล้ว" },
      ];
      if (["mountain", "jungle", "plateau"].includes(terr)) out.push({ label: "ถอยเข้าป่าเขา รบแบบกองโจร", hint: `กำลังป้องกัน ×1.5 ประชากร −6% โอกาส ${pct(battleOdds(regionDefense(p.region) * defendBonus(p.polity) * 1.5, polityPower(p.polity) * 0.8))}%`, act: () => { applyFx({ popPct: -6 }); return S.regions[p.region].owner === "P" ? fightInvader(p.polity, p.region, 1.5) : ""; } });
      if (!polityRegions(p.polity).length) { // a power with no land here cannot keep a tributary (it would lapse at once): buy the landing force off instead
        const cost = Math.max(20, Math.round(S.player.treasury * 0.15)), nm = au21_pname(p.polity);
        out.push({ label: `จ่ายค่าไถ่ให้ทัพ${nm}ถอยกลับ`, hint: `ทรัพย์ −${cost} ชอบธรรม −8`, disabled: S.player.treasury < cost, act: () => { S.player.treasury -= cost; S.cooldown["inv_" + p.polity] = S.year + 20; return fx({ legit: -8 }) + ` · ทัพ${nm}ถอยกลับ`; } });
      } else
      out.push({ label: "ส่งบรรณาการขอสงบศึก", hint: "เป็นเมืองขึ้น ชอบธรรม −8", act: () => { S.player.tributeTo = p.polity; return fx({ legit: -8 }) + ` · ส่งบรรณาการให้${polName(p.polity)}`; } });
      if (playerRegions().length > 1) out.push({ label: `ยก${regName(p.region)}ให้`, hint: "ชอบธรรม −6", act: () => { transferRegion(p.region, p.polity, 40); return fx({ legit: -6 }); } }); // never hand over the last town
      return out;
    },
  },
  rebellion: {
    title: (p) => `${regName(p.region)} แข็งเมือง`,
    body: (p) => `ผู้คนใน${regName(p.region)} ไม่ยอมรับอำนาจของเราอีกต่อไป ความภักดีเหลือ ${Math.round(S.regions[p.region].loyalty)}`,
    choices: (p) => {
      const r = S.regions[p.region];
      if (r.owner !== "P") return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(p.region)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "ไม่ต้องปราบแล้ว" }];
      const rebels = (r.pop / 1000) * 0.25 * DATA.TERRAIN[REG[p.region].terrain].def;
      const odds = battleOdds(armyPower(), rebels);
      return [
        { label: "ยกทัพปราบ", hint: `โอกาส ${pct(odds)}%`, act: () => { if (rng() < odds) { r.loyalty = 35; r.pop *= 0.93; return fx({ weariness: 8, stab: -2 }) + " · ปราบกบฏสำเร็จ"; } becomeFree(p.region, false); return fx({ legit: -6, weariness: 12 }) + " · แพ้ เมืองแยกตัว"; } },
        { label: "ให้ปกครองตนเองแต่ส่งบรรณาการ", hint: "กลายเป็นเมืองบริวาร", act: () => { becomeFree(p.region, true); return "กลายเป็นเมืองบริวาร"; } },
        { label: "ใช้อิทธิพลขวัญเรียกใจคืน", hint: "อิทธิพล −15 ภักดี +30", disabled: S.player.influence < 15, act: () => { S.player.influence -= 15; r.loyalty = clamp(r.loyalty + 30, 0, 100); return "ผู้คนกลับมาภักดี"; } },
        { label: "ปล่อยให้เป็นอิสระ", hint: "เสียเมือง", act: () => { becomeFree(p.region, false); return fx({ legit: -3 }); } },
      ];
    },
  },
  coup: {
    title: (p) => `${DATA.FACTIONS[p.faction].name}คิดก่อการ`,
    body: (p) => `ฝ่าย${DATA.FACTIONS[p.faction].short}ไม่พอใจหนัก (ความพอใจ ${Math.round(S.player.factions[p.faction].s)}) และกำลังจะยึดอำนาจจาก${rulerName(S.player.ruler)} ปัญญาของผู้คนที่สูงขึ้นช่วยลดโอกาสเกิดเหตุแบบนี้`,
    choices: (p) => {
      const cost = Math.round(15 + S.player.factions[p.faction].p / 2);
      return [
        { label: "ใช้อิทธิพลขวัญสยบ", hint: `อิทธิพล −${cost}`, disabled: S.player.influence < cost, act: () => { S.player.influence -= cost; S.player.factions[p.faction].s += 8; return "ขวัญแผ่นดินดลใจให้ผู้ก่อการวางอาวุธ"; } },
        { label: "เจรจา ให้ตำแหน่งและทรัพย์", hint: "ทรัพย์ −30 พอใจ +20 รวมศูนย์ −5", disabled: S.player.treasury < 30, act: () => fx({ treasury: -30, central: -5, fac: { [p.faction]: 20 } }) },
        { label: "ปล่อยให้เกิด", hint: "ผู้ปกครองเปลี่ยน เสถียรภาพ −15 ชอบธรรม −10", act: () => coupHappens(p.faction) },
      ];
    },
  },
  succession_crisis: {
    title: () => "ศึกชิงอำนาจ",
    body: (p) => `ผู้นำคนเก่าสิ้นชีวิต ${rulerName(p.heir)} (${p.heir.traits.map((t) => DATA.TRAITS[t].name).join("/")}, ความสามารถ ${p.heir.ability}) เป็นผู้สืบทอดตามธรรมเนียม แต่ ${rulerName(p.rival)} (${p.rival.traits.map((t) => DATA.TRAITS[t].name).join("/")}, ความสามารถ ${p.rival.ability}) มีผู้สนับสนุนไม่น้อย`,
    choices: (p) => [
      { label: `หนุน${rulerName(p.heir)}`, hint: `โอกาสชนะ ${pct(clamp(0.55 + S.player.legit / 300, 0, 0.95))}%`, act: () => { const win = rng() < 0.55 + S.player.legit / 300; setRuler(win ? p.heir : p.rival); S.player.lastCoup = S.year; return fx({ stab: win ? -5 : -12 }) + ` · ${rulerName(S.player.ruler)} ได้ครองอำนาจ`; } },
      { label: `หนุน${rulerName(p.rival)}`, hint: "ชอบธรรม −6", act: () => { setRuler(p.rival); S.player.lastCoup = S.year; return fx({ legit: -6, stab: -6 }); } },
      { label: "ใช้อิทธิพลขวัญยุติศึก", hint: "อิทธิพล −18 ผู้สืบทอดได้ครองโดยสงบ", disabled: S.player.influence < 18, act: () => { S.player.influence -= 18; setRuler(p.heir); return "การสืบทอดเป็นไปอย่างสงบ"; } },
    ],
  },
  new_ruler: {
    title: () => "ผู้นำคนใหม่",
    body: (p) => `${rulerName(p.heir)} อายุ ${p.heir.age} ปี นิสัย ${p.heir.traits.map((t) => DATA.TRAITS[t].name).join(" และ ")} ความสามารถ ${p.heir.ability}/10 ขึ้นเป็นผู้นำ${p.heir.famId != null ? ` (${{ child: "ลูกของผู้นำคนก่อน", sibling: "พี่น้องของผู้นำคนก่อน", nephew: "หลานของผู้นำคนก่อน" }[p.heir.rel] || "เครือญาติ"})` : typeof dynastic === "function" && dynastic() ? " (ไม่มีทายาทในวงศ์ จึงตั้งวงศ์ใหม่)" : ""}`,
    choices: () => [
      { label: "ยอมรับ", hint: "", act: () => `${rulerName(S.player.ruler)} เริ่มปกครอง` },
      { label: "เข้าฝันวางแนวทาง", hint: "อิทธิพล −8 เชื่อฟัง +20", disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; S.player.ruler.obedience = clamp(S.player.ruler.obedience + 20, 5, 95); return "ผู้นำใหม่ฝันเห็นขวัญแผ่นดิน"; } },
    ],
  },
  whim_war: {
    title: () => "ผู้นำอยากออกศึก",
    body: (p) => { const own = S.regions[p.region].owner; if (own === "P") return `${rulerName(S.player.ruler)} เคยคิดจะยกทัพไปตี${regName(p.region)} แต่ตอนนี้เมืองนั้นเป็นของเราแล้ว`; return `${rulerName(S.player.ruler)} ประกาศว่าจะยกทัพไปตี${regName(p.region)} ของ${polName(own)}${S.polities[own] && S.polities[own].tributeTo === "P" ? " (ซึ่งเป็นเมืองขึ้นของเราเอง)" : ""} โอกาสชนะราว ${pct(battleOdds(armyPower(), regionDefense(p.region)))}%`; },
    choices: (p) => [
      { label: "ปล่อยให้ยกทัพ", hint: "เกิดศึก (รัฐใหญ่: เป็นสงครามยืดเยื้อ)", act: () => {
        const own = S.regions[p.region].owner, o = S.polities[own];
        if (own === "P") return "เมืองนั้นเป็นของเราแล้ว";
        if (o && o.tributeTo === "P") return "ผู้นำได้ข่าวว่าเมืองนั้นเป็นบริวารของเราเอง จึงล้มเลิก";
        if (o && (o.type === "kingdom" || o.type === "empire") && typeof declareWar === "function") { const w = warWith(own) || declareWar(own, "P"); if (w && siegeTargets(w).includes(p.region)) startSiege(w, p.region); return `ผู้นำประกาศสงครามกับ${o.name}`; }
        const r = forceAttack(p.region); return r.msg; } },
      { label: "เข้าฝันห้าม", hint: "อิทธิพล −8", disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; return "ผู้นำล้มเลิกความคิด"; } },
    ],
  },
  whim_shrine: {
    title: () => (S.player.religion && S.player.religion.base !== "phi" ? "ผู้นำจะสร้างศาสนสถานใหญ่" : "ผู้นำจะสร้างหอผีใหญ่"),
    body: () => `${rulerName(S.player.ruler)} อยากสร้าง${S.player.religion && S.player.religion.base !== "phi" ? "ศาสนสถานหลวง" : "หอผีเมือง"}ที่ยิ่งใหญ่ที่สุดในแผ่นดิน`,
    choices: () => [
      { label: "ปล่อยให้สร้าง", hint: "ทรัพย์ −20 ชอบธรรม +5", act: () => fx({ treasury: -Math.min(20, S.player.treasury), legit: 5, fac: { mediums: 8 } }) },
      { label: "เข้าฝันห้าม", hint: "อิทธิพล −6", disabled: S.player.influence < 6, act: () => { S.player.influence -= 6; return fx({ obedience: -5 }); } },
    ],
  },
  whim_purge: {
    title: () => "ผู้นำระแวงขุนนาง",
    body: () => `${rulerName(S.player.ruler)} สงสัยว่าผู้อาวุโสบางคนคิดคด จึงอยากกวาดล้าง`,
    choices: () => [
      { label: "ปล่อยให้กวาดล้าง", hint: "ผู้อาวุโสไม่พอใจหนัก เสถียรภาพ −5 แต่ไม่มีรัฐประหาร 30 ปี", act: () => { S.cooldown.coup = S.year + 30; return fx({ stab: -5, fac: { elders: -20 } }); } },
      { label: "เข้าฝันห้าม", hint: "อิทธิพล −8", disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; return "ผู้นำใจเย็นลง"; } },
    ],
  },
  whim_feast: {
    title: () => "งานฉลองใหญ่",
    body: () => `${rulerName(S.player.ruler)} อยากจัดงานเลี้ยงเจ็ดวันเจ็ดคืน`,
    choices: () => [
      { label: "ปล่อยให้จัด", hint: "ทรัพย์ −25 ชอบธรรม +4 เสถียรภาพ +3", act: () => fx({ treasury: -Math.min(25, S.player.treasury), legit: 4, stab: 3 }) },
      { label: "เข้าฝันห้าม", hint: "อิทธิพล −5", disabled: S.player.influence < 5, act: () => { S.player.influence -= 5; return "งานเลี้ยงเล็กลง"; } },
    ],
  },
  drought: {
    title: () => "ฝนแล้ง",
    body: () => (au21_era() >= 3 ? "ฝนทิ้งช่วงนาน เขื่อนและอ่างเก็บน้ำแห้งขอด นาข้าวและพืชไร่เสียหาย" : "ฝนไม่ตกตามฤดู นาข้าวแห้งแตกระแหง"),
    choices: () => {
      const f = famine(), modern = au21_era() >= 3;
      const out = [];
      if (hasTech("granary")) out.push({ label: modern ? "ระบายข้าวจากคลังสำรอง" : "เปิดยุ้งฉางแจกข้าว", hint: "ทรัพย์ −10 ประชากร −1%", act: () => fx({ treasury: -Math.min(10, S.player.treasury), popPct: -1 }) });
      out.push({ label: modern ? "ทำฝนเทียมและพิธีขอฝน" : "ทำพิธีขอฝน", hint: `อิทธิพล −8 ประชากร −${Math.round(4 * f)}% ชอบธรรม +3`, disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; return fx({ popPct: -4 * f, legit: 3, fac: { mediums: 5 } }); } });
      out.push({ label: modern ? "ปล่อยให้แต่ละท้องถิ่นรับมือเอง" : "ปล่อยตามบุญกรรม", hint: `ประชากร −${Math.round(7 * f)}% เสถียรภาพ −6`, act: () => fx({ popPct: -7 * f, stab: -6 }) });
      return out;
    },
  },
  epidemic: {
    title: () => "โรคระบาด",
    body: () => (au21_era() >= 2 ? "โรคติดต่อแพร่จากเมืองหนึ่งไปอีกเมืองหนึ่ง โรงพยาบาลและหมอรับคนไข้ไม่ไหว" : "ไข้ร้ายแพร่จากหมู่บ้านหนึ่งไปอีกหมู่บ้านหนึ่ง"),
    choices: () => {
      const e = epi(), w = S.player.wisdom, modern = au21_era() >= 2;
      return [
        { label: modern ? "ส่งแพทย์และยาไปทุกเขต" : "ให้หมอยาดูแล", hint: `ทรัพย์ −15 ประชากร −${Math.round(3 * e)}%`, disabled: S.player.treasury < 15, act: () => fx({ treasury: -15, popPct: -3 * e }) },
        { label: modern ? "กักโรคในเขตที่ป่วย" : "แยกหมู่บ้านที่ป่วย", hint: `ประชากร −${Math.round((w >= 30 ? 2 : 5) * e)}% เสถียรภาพ −4 (ได้ผลดีขึ้นเมื่อผู้คนมีปัญญา)`, act: () => fx({ popPct: -(w >= 30 ? 2 : 5) * e, stab: -4 }) },
        { label: modern ? "จัดพิธีสวดขับไล่โรค" : "ทำพิธีไล่ผีร้าย", hint: `อิทธิพล −6 ประชากร −${Math.round(6 * e)}% ชอบธรรม +2`, disabled: S.player.influence < 6, act: () => { S.player.influence -= 6; return fx({ popPct: -6 * e, legit: 2 }); } },
      ];
    },
  },
  harvest: {
    title: () => "ข้าวเต็มยุ้ง",
    body: () => (au21_era() >= 3 ? "ฝนดีตลอดฤดู ข้าวและพืชไร่ได้ผลดีทั่วแผ่นดิน ส่งออกได้มาก" : "ฝนดีตลอดฤดู ข้าวออกรวงหนัก"),
    choices: () => [{ label: au21_era() >= 3 ? "จัดงานฉลองผลผลิต" : "ฉลองขวัญข้าว", hint: "ทรัพย์ +20 ประชากร +2%", act: () => fx({ treasury: 20, popPct: 2, fac: { farmers: 5 } }) }],
  },
  genius: {
    title: () => "ผู้มีปัญญาถือกำเนิด",
    body: (p) => "มีคนหนุ่มสาวคนหนึ่งเก่งเกินใคร ทั้งช่างคิด ช่างสังเกต และพูดจาจูงใจ",
    choices: (p) => {
      const kind = p.kind || "sage";
      const names = { inventor: "นักประดิษฐ์", sage: "ผู้รู้ทางธรรม", general: "แม่ทัพ", merchant: "นายวาณิช" };
      const eff = { inventor: { knowledge: 70 }, sage: { wisdom: 4, legit: 3 }, general: { lasting: { name: "สำนักทัพ", mods: { mil: 0.06 } } }, merchant: { trade: 8 } }[kind];
      const run = (full) => {
        if (eff.lasting) { if (full) S.player.lasting.push({ ...eff.lasting, name: `${eff.lasting.name}ของ${pick(DATA.NAME_SYL)}${pick(DATA.NAME_SYL)}` }); return full ? "ตั้งสำนักฝึกทัพ กำลังรบ +6% ถาวร" : "แม่ทัพหนุ่มออกเดินทางไปที่อื่น"; }
        const o = {}; for (const k in eff) o[k] = full ? eff[k] : eff[k] / 2; return fx(o);
      };
      return [
        { label: `อุปถัมภ์${names[kind]}`, hint: "ทรัพย์ −15 ได้ผลเต็มที่", disabled: S.player.treasury < 15, act: () => { S.player.treasury -= 15; return run(true); } },
        { label: "ปล่อยให้เติบโตเอง", hint: "ได้ผลครึ่งเดียว", act: () => run(false) },
      ];
    },
  },
  omen: {
    title: () => "ดาวหางปรากฏ",
    body: () => "ดาวหางหางยาวพาดฟ้านานหลายคืน ผู้คนหวาดหวั่นว่าจะเกิดเหตุร้าย",
    choices: () => [
      { label: "ให้หมอผีประกาศว่าเป็นลางดี", hint: "อิทธิพล −5 ชอบธรรม +4", disabled: S.player.influence < 5, act: () => { S.player.influence -= 5; return fx({ legit: 4, fac: { mediums: 4 } }); } },
      { label: "อธิบายว่าเป็นเรื่องธรรมชาติ", hint: "ต้องมีปัญญา 30+ ปัญญา +2 หมอผีไม่พอใจ", disabled: S.player.wisdom < 30, act: () => fx({ wisdom: 2, fac: { mediums: -6, scholars: 5 } }) },
      { label: "ปล่อยให้ลือกันไป", hint: "เสถียรภาพ −4", act: () => fx({ stab: -4 }) },
    ],
  },
  hill_raid: {
    title: () => (au21_era() >= 2 ? "ชุมโจรปล้นหมู่บ้าน" : "โจรป่าปล้นหมู่บ้าน"),
    body: () => (au21_era() >= 3 ? "กองกำลังติดอาวุธและแก๊งค้าของเถื่อนตามแนวป่าเขาบุกปล้นหมู่บ้านและเรียกค่าคุ้มครอง" : au21_era() === 2 ? "ชุมโจรติดปืนจากป่าเขาลงมาปล้นหมู่บ้าน ต้อนวัวควายและจับคนเรียกค่าไถ่" : "คนจากป่าเขาลงมาปล้นยุ้งข้าวและจับคนไปเป็นแรงงาน"),
    choices: () => [
      { label: au21_era() >= 2 ? "ส่งทหารและตำรวจไล่ปราบ" : "ไล่ตาม", hint: "โอกาส 75% เหนื่อยล้า +5", act: () => { if (rng() < 0.75) return fx({ weariness: 5, legit: 2 }) + " · ไล่โจรได้"; return fx({ weariness: 5, popPct: -1, stab: -3 }) + " · โจรหนีไปได้"; } },
      { label: au21_era() >= 2 ? "ยอมจ่ายค่าไถ่ให้จบเรื่อง" : "จ่ายข้าวให้แล้วจบ", hint: "ทรัพย์ −12", disabled: S.player.treasury < 12, act: () => fx({ treasury: -12 }) },
    ],
  },
  shock: {
    title: () => "ผู้คนหวาดกลัวของแปลก",
    body: () => "สิ่งที่ขวัญแผ่นดินนำมาจากอนาคตแปลกเกินกว่าที่ผู้คนจะเข้าใจ บางคนว่าเป็นคุณไสย บางคนว่าเป็นลางร้าย",
    choices: () => [
      { label: "อธิบายผ่านพิธีผี", hint: "อิทธิพล −8 ตกใจล้ำยุค −10", disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; return fx({ shock: -10 }); } },
      { label: "ปล่อยไว้", hint: "เสถียรภาพ −8 หมอผีไม่พอใจ", act: () => fx({ stab: -8, fac: { mediums: -8 } }) },
    ],
  },
  foreign_traders: {
    // era-aware: glass and tall tales before 1500; mixed Asian and European traders; steam-age trading houses; then foreign investors
    title: () => { const e = au21_era(), port = pPort(); if (e >= 3) return port ? `บริษัทต่างชาติขอมาลงทุนที่${port}` : "บริษัทต่างชาติขอเข้ามาลงทุน"; if (e === 2) return port ? `เรือกลไฟต่างชาติมาเทียบท่าที่${port}` : "ห้างต่างชาติขอเปิดสาขา"; return port ? `เรือต่างแดนมาเทียบท่าที่${port}` : "กองคาราวานต่างแดนมาถึง"; },
    body: () => {
      const e = au21_era(), sea = !!pPort();
      if (e >= 3) return `บริษัทข้ามชาติขอตั้งโรงงานและสำนักงาน${sea ? "ใกล้ท่าเรือ" : "ในเมือง"} นำเงินทุน เครื่องจักร และวิธีทำงานแบบใหม่เข้ามา`;
      if (e === 2) return `ห้างการค้าต่างชาติ${sea ? "" : "ส่งตัวแทนขึ้นมาจากเมืองท่า "}นำผ้าโรงงาน น้ำมันก๊าด และเครื่องจักรมาขาย ขอซื้อข้าว ไม้ และแร่กลับไป`;
      if (e === 1) return `พ่อค้าต่างชาติทั้งจีน อินเดีย อาหรับ และฝรั่ง${sea ? "" : "เดินทางบกจากเมืองท่า "}นำผ้า เครื่องถ้วย ปืนไฟ และเงินแท่งมาแลกของป่าและข้าว`;
      return `พ่อค้าแปลกหน้า${sea ? "" : "เดินทางบกจากเมืองท่าไกล "}นำเครื่องแก้ว ผ้า และเรื่องเล่าจากดินแดนไกลมาแลกเปลี่ยน`;
    },
    choices: () => { const sea = !!pPort(), e = au21_era(), via = e >= 2 ? "ผู้คนต่างถิ่น" : sea ? "เรือ" : "คาราวาน", india = S.player.contacts.india ? "" : " ติดต่ออินเดีย"; return [
      { label: e >= 3 ? "เปิดรับการลงทุนเต็มที่" : sea ? "เปิดท่ารับเต็มที่" : "เปิดตลาดรับเต็มที่", hint: `การค้า +6${india} เสี่ยงโรคมากับ${via}`, act: () => { const t = fx({ trade: 6, contact: "india", fac: { traders: 6 } }); if (rng() < 0.15 * epi()) { queueEvent("epidemic", {}); return t + ` · โรคมากับ${via}`; } return t; } },
      { label: e >= 3 ? "ให้ลงทุนเฉพาะบางเขต" : "ค้าขายแต่จำกัดพื้นที่", hint: "การค้า +3", act: () => fx({ trade: 3 }) },
      { label: e >= 2 ? "ไม่อนุญาต ปกป้องพ่อค้าในประเทศ" : sea ? "ปิดท่า" : "ไม่ให้เข้าเมือง", hint: "เสถียรภาพ +2", act: () => fx({ stab: 2 }) },
    ]; },
  },
  faction_demand: {
    title: (p) => `${DATA.FACTIONS[p.faction].name}ยื่นข้อเรียกร้อง`,
    body: (p) => ({ elders: "ผู้อาวุโสขอที่นั่งในการตัดสินใจเรื่องใหญ่", mediums: "หมอผีขอให้จัดพิธีเลี้ยงผีเมืองครั้งใหญ่", warriors: "นักรบขอเสบียงและอาวุธเพิ่ม", farmers: "ชาวบ้านขอลดส่วยและแรงงานเกณฑ์", traders: pPort() ? "พ่อค้าขอสร้างตลาดและท่าเรือ" : "พ่อค้าขอสร้างตลาดและท่าน้ำ", clergy: "นักบวชขอที่ดินสร้างศาสนสถาน", scholars: "ผู้รู้ขอสร้างที่สอนหนังสือ" }[p.faction]),
    choices: (p) => {
      const cost = { elders: { central: -4 }, mediums: { treasury: -15 }, warriors: { treasury: -15 }, farmers: { treasury: -10 }, traders: { treasury: -20, trade: 5 }, clergy: { treasury: -15 }, scholars: { treasury: -20, wisdom: 3 } }[p.faction];
      const need = -(cost.treasury || 0);
      return [
        { label: "ยอมตาม", hint: fxText(cost) + ` · ${DATA.FACTIONS[p.faction].short} พอใจ +15`, disabled: S.player.treasury < need, act: () => fx({ ...cost, fac: { [p.faction]: 15 } }) },
        { label: "ปฏิเสธ", hint: `${DATA.FACTIONS[p.faction].short} พอใจ −10`, act: () => fx({ fac: { [p.faction]: -10 } }) },
      ];
    },
  },
  kaundinya: {
    title: () => "พราหมณ์จากแดนไกล",
    body: () => "พราหมณ์ผู้หนึ่งมาถึงพร้อมคัมภีร์สันสกฤตและพิธีราชาภิเษก เขาบอกว่าผู้ปกครองที่ยิ่งใหญ่คือภาคหนึ่งของเทพ (ตำนานโกณฑัญญะกับนางโสมาเป็นตำนานกำเนิดฟูนาน)",
    choices: () => [
      { label: "รับเป็นปุโรหิตราชสำนัก", hint: "ติดต่ออินเดีย ชอบธรรม +4 หมอผีไม่พอใจ ระบบเทวราชาไม่นับเป็นของล้ำยุค", act: () => { if (!S.player.ideas.includes("devaraja")) S.player.ideas.push("devaraja"); return fx({ contact: "india", legit: 4, fac: { mediums: -5 } }); } },
      { label: "ฟังแล้วส่งกลับ", hint: "ติดต่ออินเดีย", act: () => fx({ contact: "india" }) },
    ],
  },
  funan_rise: {
    title: () => "ฟูนานแผ่อำนาจ",
    body: () => { const n = typeof polityRegions === "function" && S.polities.funan ? polityRegions("funan").length : 0; return n >= 4 ? `บันทึกจีนเล่าว่าฟ่านซื่อหมานแห่งฟูนานต่อเรือใหญ่และตีเมืองต่างๆ ได้หลายเมือง ตอนนี้ฟูนานครอง ${n} พื้นที่ เมืองชายฝั่งและคาบสมุทรตกอยู่ในอันตราย` : `บันทึกจีนเล่าว่าฟูนานต่อเรือใหญ่หวังแผ่อำนาจ แต่ในแผ่นดินนี้ฟูนานเหลือเพียง ${n} พื้นที่ ภัยจึงยังไม่ใหญ่เท่าในประวัติศาสตร์จริง`; },
    choices: () => [{ label: "เตรียมรับมือ", hint: "", act: () => "รับทราบ" }],
  },
  wu_envoys: {
    title: () => "ทูตจากแผ่นดินจีน",
    body: () => `${aud1_live("wu") ? "คังไถ่และจูอิ้ง ทูตของง่อ" : "ทูตจากราชสำนักจีน (ในประวัติศาสตร์จริงคือคังไถ่และจูอิ้งแห่งง่อ)"} ล่องเรือมาสำรวจดินแดนทางใต้ ${aud1_live("funan") ? "บันทึกของพวกเขาเป็นหลักฐานสำคัญเรื่องฟูนาน" : "ในประวัติศาสตร์จริง บันทึกของพวกเขาเป็นหลักฐานสำคัญเรื่องฟูนาน"}${pPort() ? ` เรือของพวกเขาแวะที่${pPort()}` : ` ${S.nation}ไม่มีเมืองท่า จึงได้ยินเพียงข่าวจากพ่อค้า`}`,
    choices: () => {
      const coastal = playerRegions().some((r) => MAP.coastal[r.id]);
      return [
        { label: "ต้อนรับและเล่าเรื่องบ้านเมือง", hint: coastal ? "ติดต่อจีน การค้า +5" : "ต้องมีเมืองติดทะเล", disabled: !coastal, act: () => { addDivergence(`บันทึกจีนกล่าวถึง${S.nation}`); return fx({ contact: "china", trade: 5 }); } },
        { label: "ไม่พบ", hint: "", act: () => "ทูตจีนเดินทางผ่านไป" },
      ];
    },
  },
  pallava_script: {
    title: () => "อักษรจากอินเดียใต้",
    body: () => "อักษรปัลลวะใช้จารึกภาษาสันสกฤตและบาลีแพร่ไปตามเมืองท่า เป็นต้นแบบของอักษรมอญ เขมร และไทยในเวลาต่อมา",
    choices: () => {
      if (hasTech("script")) return [{ label: "เรามีอักษรของเราอยู่แล้ว", hint: "ปัญญา +2", act: () => fx({ wisdom: 2 }) }];
      return [
        { label: "ส่งคนไปเรียนอักษร", hint: "ทรัพย์ −30 วิจัยอักษรคืบหน้า +120", disabled: S.player.treasury < 30, act: () => { S.player.treasury -= 30; S.player.progress.script = (S.player.progress.script || 0) + 120; if (!S.player.research) S.player.research = "script"; return "เริ่มเรียนอักษรปัลลวะ"; } },
        { label: "คิดอักษรของเราเอง", hint: "แต้มกาลเวลา −2 ได้อักษรทันที", disabled: S.player.tp < 2, act: () => { S.player.tp -= 2; grantTech("script"); addDivergence("ใช้อักษรพื้นเมืองที่คิดขึ้นเอง ไม่ได้มาจากปัลลวะ"); return "ประดิษฐ์อักษรของ" + S.nation; } },
        { label: "ไม่สนใจ", hint: "", act: () => "ยังจำด้วยปากต่อปาก" },
      ];
    },
  },
  dust_veil: {
    title: () => "ฟ้ามืด ค.ศ. 536",
    body: () => "ภูเขาไฟระเบิดครั้งใหญ่ทำให้ฟ้าหม่น ดวงอาทิตย์ซีดนานกว่าปี โลกเย็นลงและพืชผลเสียหายทั่วซีกโลกเหนือ (ผลต่ออุษาคเนย์ยังศึกษากันอยู่)",
    choices: () => {
      const f = famine();
      if (S.player.flags.warn536) return [{ label: "เปิดคลังเสบียงที่สะสมไว้", hint: "ประชากร −1%", act: () => fx({ popPct: -1 }) + " · คำเตือนจากอนาคตช่วยไว้" }];
      const out = [];
      if (hasTech("granary")) out.push({ label: "แจกข้าวจากยุ้งฉาง", hint: `ทรัพย์ −20 ประชากร −${Math.round(5 * f)}%`, act: () => fx({ treasury: -Math.min(20, S.player.treasury), popPct: -5 * f }) });
      out.push({ label: "ทำพิธีบวงสรวงใหญ่", hint: `อิทธิพล −10 ประชากร −${Math.round(10 * f)}% ชอบธรรม +3`, disabled: S.player.influence < 10, act: () => { S.player.influence -= 10; return fx({ popPct: -10 * f, legit: 3 }); } });
      out.push({ label: "ปล่อยให้ผู้คนดิ้นรนเอง", hint: `ประชากร −${Math.round(15 * f)}% เสถียรภาพ −10`, act: () => fx({ popPct: -15 * f, stab: -10 }) });
      return out;
    },
  },
  yue_refugees: {
    title: () => "ชาวไป่เยว่หนีทัพฮั่น",
    body: () => `${aud1_live("han") ? "หลังทัพฮั่นบุกลงใต้" : "ศึกในแดนจีนตอนใต้ทำให้"} ชาวไป่เยว่บางกลุ่มหนีลงใต้ พวกเขาพูดภาษาตระกูลไท-กะได (ในประวัติศาสตร์จริง ฮั่นพิชิตหนานเยว่ 111 ปีก่อน ค.ศ. และคนไทอพยพเข้ามาในแผ่นดินนี้ราว 900 ปีหลังจากนี้)`,
    choices: () => [
      { label: "รับเข้ามาอยู่ในเมืองหลวง", hint: "ประชากรไท-กะไดเพิ่ม กลมเกลียว −5 การค้า +3", act: () => { const cap = S.regions[S.player.capital]; const n = derived().pop * 0.08; mixEth(cap, { tk: 1 }, n); cap.pop += n; addDivergence("คนไท-กะไดเข้ามาตั้งถิ่นฐานเร็วกว่าประวัติศาสตร์ราว 900 ปี"); return fx({ cohesion: -5, trade: 3 }); } },
      { label: "ให้ตั้งถิ่นในหัวเมืองชายขอบ", hint: "ประชากรเพิ่มเล็กน้อยในหัวเมือง", act: () => { const regs = playerRegions().filter((r) => r.id !== S.player.capital); if (!regs.length) return "ไม่มีหัวเมืองให้ตั้งถิ่น"; regs.forEach((r) => { const n = r.pop * 0.05; mixEth(r, { tk: 1 }, n); r.pop += n; }); addDivergence("ชุมชนไท-กะไดเกิดขึ้นในหัวเมืองชายขอบเร็วกว่าประวัติศาสตร์"); return "ชาวไป่เยว่ตั้งหมู่บ้านในหัวเมือง"; } },
      { label: "ปฏิเสธ", hint: "", act: () => "ผู้ลี้ภัยเดินทางต่อไป" },
    ],
  },
  ending: {
    title: () => `ค.ศ. ${DATA.END_YEAR}: จบบทที่หนึ่ง`,
    body: () => `${S.nation} เดินทางมาถึงปลายยุคฟูนาน บทต่อไป (ทวารวดี พระนคร และการมาถึงของคนไท) จะมาใน v0.2 ดูรายงานเทียบกับประวัติศาสตร์จริง หรือเล่นต่อแบบไม่มีเหตุการณ์ประวัติศาสตร์`,
    choices: () => [
      { label: "ดูรายงานปี ค.ศ. 600", hint: "", act: () => { UI_HOOKS.openReport && UI_HOOKS.openReport(); return "เปิดรายงาน"; } },
      { label: "เล่นต่อถึงปี 2100 (sandbox)", hint: "พัฒนาบ้านเมืองถึงยุคจรวด ยังไม่มีเหตุการณ์ประวัติศาสตร์หลังปี 600 เพื่อนบ้านแข็งแรงขึ้นตามยุค", act: () => { S.sandbox = true; return "เล่นต่อ"; } },
    ],
  },
  final_end: {
    title: () => `ค.ศ. ${DATA.END_FINAL}`,
    body: () => {
      const lead = DATA.DOMAINS.filter((d) => domainStatus(d.id).ahead > 0).map((d) => d.short);
      const behind = DATA.DOMAINS.filter((d) => domainStatus(d.id).behind > 0).map((d) => d.short);
      return `${S.nation} เดินทางจาก${S.player.birth && REG[S.player.birth] ? REG[S.player.birth].name : "บ้านเชียง"}มาถึงปี ${DATA.END_FINAL} ประชากร ${fmtPop(derived().pop)} คน มีวิทยาการ ${S.player.techs.length} อย่าง${lead.length ? ` ล้ำหน้าโลกด้าน${lead.join(" ")}` : ""}${behind.length ? ` ยังตามหลังด้าน${behind.join(" ")}` : ""}`;
    },
    choices: () => [
      { label: "ดูรายงาน", hint: "", act: () => { UI_HOOKS.openReport && UI_HOOKS.openReport(); return "เปิดรายงาน"; } },
      { label: "เล่นต่อไปไม่มีที่สิ้นสุด", hint: "", act: () => { S.sandbox = true; return "เล่นต่อ"; } },
    ],
  },
  gameover: {
    title: () => "สิ้นแผ่นดิน",
    body: (p) => `${S.nation} ${p.reason} ในปี ${fmtYear(S.year)}`,
    choices: (p) => [...(typeof modList === "function" ? modList("gameoverChoices", p) : []), { label: "ดูรายงาน", hint: "", act: () => { UI_HOOKS.openReport && UI_HOOKS.openReport(); return ""; } }],
  },
  claude: {
    title: (p) => p.title,
    body: (p) => p.body,
    choices: (p) => p.choices.map((c) => ({ label: c.label, hint: fxText(c.effects) || c.hint || "", act: () => { const t = fx(c.effects); if (c.chronicle) log(c.chronicle, "claude"); return t; } })),
  },
};
const UI_HOOKS = {};

function setRuler(r) { const old = S.player.ruler; r.since = S.year; S.player.ruler = r; if (typeof dynOnNewRuler === "function") dynOnNewRuler(r, old); log(`${rulerName(r)} ขึ้นเป็นผู้นำ`, "ruler"); }
function becomeFree(regionId, asVassal) {
  const nid = "t_" + regionId;
  spawnPolity({ id: nid, name: REG[regionId].tribe, type: "tribe", regions: [], aggr: 0.1, milMult: 1 });
  if (S.regions[regionId].owner === "P") transferRegion(regionId, nid, 50); // spawnPolity never takes player land by itself
  const p = S.polities[nid]; p.home = regionId; p.tributeTo = asVassal ? "P" : null; p.rel = asVassal ? 35 : -10;
}
function coupHappens(faction) {
  const P = S.player;
  P.lastCoup = S.year; P.coups++;
  const trait = faction === "warriors" ? "brave" : faction === "mediums" ? "pious" : faction === "traders" ? "merchant" : faction === "scholars" ? "scholar" : "ambitious";
  if (faction === "warriors" && rng() < 0.5) { P.gov.source = "junta"; P.govSince.source = S.year; }
  const r = makeRuler(null, trait); setRuler(r);
  P.factions[faction].s = clamp(P.factions[faction].s + 30, 0, 100);
  return fx({ stab: -15, legit: -10 }) + ` · ${rulerName(r)} ยึดอำนาจ`;
}
function forceAttack(regionId) {
  const P = S.player, r = S.regions[regionId], pol = S.polities[r.owner];
  const p = battleOdds(armyPower(), regionDefense(regionId)), win = rng() < p;
  P.weariness = clamp(P.weariness + (win ? 10 : 18), 0, 100);
  if (win) { pol.rel -= 30; annexRegion(regionId, 25); log(`ทัพ${S.nation}ยึด${REG[regionId].name}`, "war"); return { msg: `ยึด${REG[regionId].name}ได้ (โอกาส ${pct(p)}%)` }; }
  P.legit = clamp(P.legit - 6, 0, 100); pol.rel -= 15; log(`ทัพ${S.nation}แพ้ที่${REG[regionId].name}`, "war");
  return { msg: `แพ้ศึกที่${REG[regionId].name} (โอกาส ${pct(p)}%)` };
}

/* audit-2 (au21_) English for new or changed strings in events.js, wars.js, economy.js, diplomacy.js */
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "${…} ยกพลขึ้นบกที่${…}": "{1} lands troops at {2}",
  "${…} ยกทัพมาตี${…}": "{1} marches on {2}",
  "กองทัพของ${…} ข้ามพรมแดนมาที่${…} (${…})": "The army of {1} crosses the border into {2} ({3})",
  "กองเรือของ${…} ยกพลขึ้นบกที่${…} (${…})": "The fleet of {1} lands troops at {2} ({3})",
  "กองเรือของ${…} ยกพลขึ้นบกที่${…} (${…}) ${…}ไม่เหลือดินแดนในภูมิภาคนี้ ทัพนี้มาจากแดนไกล": "The fleet of {1} lands troops at {2} ({3}). {4} holds no land left in this region; this force comes from far away",
  "กองทัพของ${…} เดินทัพผ่านแดนอื่นมาถึง${…} (${…})": "The army of {1} marches through other lands to reach {2} ({3})",
  "กองทัพของ${…} เดินทัพผ่านแดนอื่นมาถึง${…} (${…}) ${…}ไม่เหลือดินแดนในภูมิภาคนี้ ทัพนี้มาจากแดนไกล": "The army of {1} marches through other lands to reach {2} ({3}). {4} holds no land left in this region; this force comes from far away",
  "จ่ายค่าไถ่ให้ทัพ${…}ถอยกลับ": "Pay {1}'s force to withdraw",
  "ทรัพย์ −${…} ชอบธรรม −8": "Treasury −{1}, legitimacy −8",
  "ทัพ${…}ถอยกลับ": "{1}'s force withdraws",
  "${…} แพ้ศึกที่${…} ต้องจ่ายค่าปฏิกรรมให้${…}": "{1} loses the battle at {2} and must pay an indemnity to {3}",
  "แพ้ศึก ต้องจ่ายค่าปฏิกรรม ทรัพย์ −30% (โอกาส ${…}%)": "Defeated: we pay an indemnity, treasury −30% (chance {1}%)",
  "ฝนทิ้งช่วงนาน เขื่อนและอ่างเก็บน้ำแห้งขอด นาข้าวและพืชไร่เสียหาย": "The rains fail for months; dams and reservoirs run dry and rice and field crops wither",
  "ฝนไม่ตกตามฤดู นาข้าวแห้งแตกระแหง": "The rains do not come; the rice fields crack and dry",
  "ระบายข้าวจากคลังสำรอง": "Release rice from the national reserve",
  "ทำฝนเทียมและพิธีขอฝน": "Cloud seeding and rain ceremonies",
  "ปล่อยให้แต่ละท้องถิ่นรับมือเอง": "Let each locality cope on its own",
  "โรคติดต่อแพร่จากเมืองหนึ่งไปอีกเมืองหนึ่ง โรงพยาบาลและหมอรับคนไข้ไม่ไหว": "A contagious disease spreads from town to town; hospitals and doctors are overwhelmed",
  "ไข้ร้ายแพร่จากหมู่บ้านหนึ่งไปอีกหมู่บ้านหนึ่ง": "A deadly fever spreads from village to village",
  "ส่งแพทย์และยาไปทุกเขต": "Send doctors and medicine to every district",
  "กักโรคในเขตที่ป่วย": "Quarantine the affected districts",
  "จัดพิธีสวดขับไล่โรค": "Hold prayer ceremonies against the disease",
  "ฝนดีตลอดฤดู ข้าวและพืชไร่ได้ผลดีทั่วแผ่นดิน ส่งออกได้มาก": "Good rains all season; rice and field crops do well across the land and exports boom",
  "ฝนดีตลอดฤดู ข้าวออกรวงหนัก": "Good rains all season; the rice ears hang heavy",
  "จัดงานฉลองผลผลิต": "Hold a harvest festival",
  "ชุมโจรปล้นหมู่บ้าน": "Bandit gangs raid villages",
  "กองกำลังติดอาวุธและแก๊งค้าของเถื่อนตามแนวป่าเขาบุกปล้นหมู่บ้านและเรียกค่าคุ้มครอง": "Armed groups and smuggling gangs in the hills raid villages and demand protection money",
  "ชุมโจรติดปืนจากป่าเขาลงมาปล้นหมู่บ้าน ต้อนวัวควายและจับคนเรียกค่าไถ่": "Armed bandits come down from the hills, rustle cattle and take people for ransom",
  "ส่งทหารและตำรวจไล่ปราบ": "Send soldiers and police after them",
  "ยอมจ่ายค่าไถ่ให้จบเรื่อง": "Pay the ransom and be done with it",
  "บริษัทต่างชาติขอมาลงทุนที่${…}": "Foreign companies ask to invest in {1}",
  "บริษัทต่างชาติขอเข้ามาลงทุน": "Foreign companies ask to invest",
  "เรือกลไฟต่างชาติมาเทียบท่าที่${…}": "Foreign steamers call at {1}",
  "ห้างต่างชาติขอเปิดสาขา": "A foreign trading house asks to open a branch",
  "เรือต่างแดนมาเทียบท่าที่${…}": "Foreign ships call at {1}",
  "กองคาราวานต่างแดนมาถึง": "A foreign caravan arrives",
  "บริษัทข้ามชาติขอตั้งโรงงานและสำนักงานใกล้ท่าเรือ นำเงินทุน เครื่องจักร และวิธีทำงานแบบใหม่เข้ามา": "Multinational companies ask to build factories and offices near the port, bringing capital, machines and new ways of working",
  "บริษัทข้ามชาติขอตั้งโรงงานและสำนักงานในเมือง นำเงินทุน เครื่องจักร และวิธีทำงานแบบใหม่เข้ามา": "Multinational companies ask to build factories and offices in our towns, bringing capital, machines and new ways of working",
  "ห้างการค้าต่างชาตินำผ้าโรงงาน น้ำมันก๊าด และเครื่องจักรมาขาย ขอซื้อข้าว ไม้ และแร่กลับไป": "Foreign trading houses bring factory cloth, kerosene and machines to sell and want rice, timber and ore in return",
  "ห้างการค้าต่างชาติส่งตัวแทนขึ้นมาจากเมืองท่า นำผ้าโรงงาน น้ำมันก๊าด และเครื่องจักรมาขาย ขอซื้อข้าว ไม้ และแร่กลับไป": "Foreign trading houses send agents up from the ports with factory cloth, kerosene and machines, wanting rice, timber and ore in return",
  "พ่อค้าต่างชาติทั้งจีน อินเดีย อาหรับ และฝรั่งนำผ้า เครื่องถ้วย ปืนไฟ และเงินแท่งมาแลกของป่าและข้าว": "Chinese, Indian, Arab and European merchants bring cloth, porcelain, firearms and silver to trade for forest goods and rice",
  "พ่อค้าต่างชาติทั้งจีน อินเดีย อาหรับ และฝรั่งเดินทางบกจากเมืองท่า นำผ้า เครื่องถ้วย ปืนไฟ และเงินแท่งมาแลกของป่าและข้าว": "Chinese, Indian, Arab and European merchants travel overland from the ports with cloth, porcelain, firearms and silver to trade for forest goods and rice",
  "พ่อค้าแปลกหน้านำเครื่องแก้ว ผ้า และเรื่องเล่าจากดินแดนไกลมาแลกเปลี่ยน": "Strange merchants bring glass, cloth and tales from distant lands to trade",
  "พ่อค้าแปลกหน้าเดินทางบกจากเมืองท่าไกล นำเครื่องแก้ว ผ้า และเรื่องเล่าจากดินแดนไกลมาแลกเปลี่ยน": "Strange merchants travel overland from distant ports with glass, cloth and tales from far lands to trade",
  "เปิดรับการลงทุนเต็มที่": "Welcome the investment fully",
  "เปิดท่ารับเต็มที่": "Open the port fully",
  "เปิดตลาดรับเต็มที่": "Open the market fully",
  "ให้ลงทุนเฉพาะบางเขต": "Allow investment in some zones only",
  "ค้าขายแต่จำกัดพื้นที่": "Trade, but in a limited area",
  "ไม่อนุญาต ปกป้องพ่อค้าในประเทศ": "Refuse, to protect our own merchants",
  "ปิดท่า": "Close the port",
  "ไม่ให้เข้าเมือง": "Keep them out of town",
  "การค้า +6 ติดต่ออินเดีย เสี่ยงโรคมากับ${…}": "Trade +6, contact with India, risk of disease brought by {1}",
  "การค้า +6 เสี่ยงโรคมากับ${…}": "Trade +6, risk of disease brought by {1}",
  "โรคมากับ${…}": "Disease arrives with {1}",
  "ผู้คนต่างถิ่น": "foreign travellers", "เรือ": "the ships", "คาราวาน": "the caravan",
  "ทัพฮั่นพิชิตดินแดนไป่เยว่ ชาวเยว่จำนวนมากหนีลงใต้": "the Han conquered the Baiyue lands and many Yue fled south",
  "ดินแดนไป่เยว่อยู่กับ${…} จึงไม่มีใครต้องหนี": "the Baiyue lands belong to {1}, so nobody had to flee",
  "ไม่มีทัพจีนบุกดินแดนไป่เยว่": "no Chinese army invaded the Baiyue lands",
  "อักษรปัลลวะและจารึกสันสกฤตแพร่ไปทั่วหมู่เกาะ (${…})": "Pallava script and Sanskrit inscriptions spread across the islands ({1})",
  "อักษรปัลลวะและจารึกสันสกฤตแพร่ไปทั่วหมู่เกาะ (ในประวัติศาสตร์จริงมีจารึกที่กูไตและตารุมานคร)": "Pallava script and Sanskrit inscriptions spread across the islands (in real history, inscriptions were made at Kutai and Tarumanagara)",
  "ฟูนาน เมืองขึ้นของ${…} ต่อเรือใหญ่แต่ไม่กล้ายกทัพโดยพลการ (ในประวัติศาสตร์จริงฟ่านซื่อหมานตีเมืองต่างๆ บนคาบสมุทร)": "Funan, a vassal of {1}, builds great ships but dares not march without leave (in real history Fan Shiman conquered towns along the peninsula)",
  /* wars.js */
  "${…} มีกำลังรบราว ${…}% ของมหาอำนาจยุโรปที่แข็งที่สุดในภูมิภาค ครองดินแดน ${…} พื้นที่ ทั้งสองฝ่ายในยุโรปอยากได้เราเป็นพันธมิตร ส่วนอาณานิคมของ${…}ในเอเชียแทบไม่มีทหารเหลือ เพราะทุกคนถูกเรียกกลับไปรบที่ยุโรป เยอรมนียังมีอาณานิคมที่${…}": "{1} has about {2}% of the strongest European power's military in the region and holds {3} regions. Both sides in Europe want us as an ally, and the colonies of {4} in Asia have almost no troops left, all called home to fight in Europe. Germany still holds colonies at {5}",
  "${…} มีกำลังรบราว ${…}% ของมหาอำนาจยุโรปที่แข็งที่สุดในภูมิภาค ครองดินแดน ${…} พื้นที่ ทั้งสองฝ่ายในยุโรปอยากได้เราเป็นพันธมิตร ส่วนอาณานิคมของ${…}ในเอเชียแทบไม่มีทหารเหลือ เพราะทุกคนถูกเรียกกลับไปรบที่ยุโรป (ในประวัติศาสตร์จริงเยอรมนีมีอาณานิคมที่นิวกินี แต่ในโลกนี้ไม่เหลือแล้ว)": "{1} has about {2}% of the strongest European power's military in the region and holds {3} regions. Both sides in Europe want us as an ally, and the colonies of {4} in Asia have almost no troops left, all called home to fight in Europe (in real history Germany held New Guinea, but here it has no colony left)",
  "${…} มีกำลังรบราว ${…}% ของมหาอำนาจยุโรปที่แข็งที่สุดในภูมิภาค ครองดินแดน ${…} พื้นที่ ทั้งสองฝ่ายในยุโรปอยากได้เราเป็นพันธมิตร อังกฤษและฝรั่งเศสไม่เหลืออาณานิคมในเอเชียแล้ว ถ้ารบกัน ศึกจะเป็นการยกพลขึ้นบกจากทะเล เยอรมนียังมีอาณานิคมที่${…}": "{1} has about {2}% of the strongest European power's military in the region and holds {3} regions. Both sides in Europe want us as an ally. Britain and France have no colonies left in Asia, so any war with them means landings from the sea. Germany still holds colonies at {4}",
  "${…} มีกำลังรบราว ${…}% ของมหาอำนาจยุโรปที่แข็งที่สุดในภูมิภาค ครองดินแดน ${…} พื้นที่ ทั้งสองฝ่ายในยุโรปอยากได้เราเป็นพันธมิตร อังกฤษและฝรั่งเศสไม่เหลืออาณานิคมในเอเชียแล้ว ถ้ารบกัน ศึกจะเป็นการยกพลขึ้นบกจากทะเล (ในประวัติศาสตร์จริงเยอรมนีมีอาณานิคมที่นิวกินี แต่ในโลกนี้ไม่เหลือแล้ว)": "{1} has about {2}% of the strongest European power's military in the region and holds {3} regions. Both sides in Europe want us as an ally. Britain and France have no colonies left in Asia, so any war with them means landings from the sea (in real history Germany held New Guinea, but here it has no colony left)",
  "ยึดอาณานิคมเยอรมันที่${…}ได้ ได้ที่นั่งในการประชุมสันติภาพ สงครามจบ ค.ศ. 1918": "We can take the German colonies at {1}. A seat at the peace conference. The war ends in 1918 CE",
  "ศัตรูอยู่ไกล ไม่มีดินแดนให้ยึด ได้ที่นั่งในการประชุมสันติภาพ สงครามจบ ค.ศ. 1918": "The enemy is far away with no land here to take. A seat at the peace conference. The war ends in 1918 CE",
  "ยึดอาณานิคมของอังกฤษและฝรั่งเศส (${…} พื้นที่) ได้ถ้าชนะ อังกฤษและฝรั่งเศสจะยกพลขึ้นบกตอบโต้ สงครามจบ ค.ศ. 1918": "Take the British and French colonies ({1} regions) if we win. Britain and France will land troops in reply. The war ends in 1918 CE",
  "ไม่มีอาณานิคมให้ยึด อังกฤษและฝรั่งเศสจะยกพลขึ้นบกตอบโต้ สงครามจบ ค.ศ. 1918": "No colonies to take. Britain and France will land troops in reply. The war ends in 1918 CE",
  "ชอบธรรม +12 มหาอำนาจที่แพ้อ่อนแอลง": "Legitimacy +12. The defeated power is weakened",
  "ทรัพย์ −40% ถูกจำกัดกองทัพ 20 ปี": "Treasury −40%. Military limited for 20 years",
  "สงบศึก ต่างฝ่ายต่างถอยทัพ": "Make peace; both sides pull back",
  "ไม่มีดินแดนที่ต้องคืน ชอบธรรม −2": "No territory to return. Legitimacy −2",
  /* economy.js, diplomacy.js */
  " เจ้าหนี้ต่างชาติขู่ยึดสินค้าและเลิกค้าขายด้วย": " Foreign creditors threaten to seize goods and stop trading with us",
  "${…} ค้างดอกเบี้ยมาหลายปี เจ้าหนี้ ${…} ทวงถาม เจ้าหนี้ต่างชาติขู่ยึดสินค้าและเลิกค้าขายด้วย": "{1} has been behind on interest for years. Creditors ({2}) demand payment. Foreign creditors threaten to seize goods and stop trading with us",
  "${…} ค้างดอกเบี้ยมาหลายปี เจ้าหนี้ ${…} ทวงถาม เจ้าหนี้ต่างชาติขู่ยึดสินค้าและเลิกค้าขายด้วย (ในประวัติศาสตร์จริงเจ้าหนี้ยุโรปส่งเรือรบมาคุมด่านภาษีที่อียิปต์และจีน แต่ในแผ่นดินนี้ไม่มีกองเรือตะวันตกอยู่ใกล้)": "{1} has been behind on interest for years. Creditors ({2}) demand payment. Foreign creditors threaten to seize goods and stop trading with us (in real history European creditors sent warships to run the customs of Egypt and China, but no Western fleet is near this land)",
  "คณะทูตของ${…}มาเยือนเมืองหลวง ${…}${…}": "The envoys of {1} visit the capital. {2}{3}",
  "${…} ยกทัพมาตี${…}ของ${…} พันธมิตรของเรา ทูตมาขอให้ส่งทัพไปช่วยตามสัญญา (ผู้รุกรานคือเมืองขึ้นของเราเอง)": "{1} marches on {2} of {3}, our ally. Envoys ask us to send troops as promised (the attacker is our own vassal)",
  "สั่ง${…}ถอยทัพ": "Order {1} to pull back",
  "${…} เป็นเมืองขึ้นของเรา ไมตรีกับเขา −10 กับพันธมิตร +6": "{1} is our vassal. Its relations −10, our ally's +6",
  "${…} ถอยทัพกลับ": "{1} pulls its army back",
  "ปล่อยให้เมืองขึ้นกับพันธมิตรรบกันเอง": "Let our vassal and our ally fight it out",
  "พันธมิตรไม่พอใจ ไมตรี −20": "Our ally is displeased. Relations −20",
});
