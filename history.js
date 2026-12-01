/* ขวัญแผ่นดิน — v0.3 history: northern China, steppe, Korea, Japan before 600,
 * and chapter two (600–1351): Tang, Tibet, Srivijaya, Angkor, Nanzhao, Pagan, Liao/Jin, Tai migration, Mongols.
 * Loaded after events.js. Dates follow mainstream scholarship; disputed ones say so in the log text. */
"use strict";

/* ---------- Helpers ---------- */
const CHINA_CORE = ["shaanxi", "henan", "shanxi", "shandong", "hebei", "anhui", "hubei", "hunan", "jiangnan", "zhejiang", "jiangxi", "sichuan"];
const CHINA_NORTH = ["shaanxi", "henan", "shanxi", "shandong", "hebei", "anhui", "gansu"];
function notPlayer(rid) { const r = S.regions[rid]; if (!r || r.owner === "P") return false; const o = S.polities[r.owner]; return !(o && o.tributeTo === "P"); }
function regsOf(ids) { const set = new Set([].concat(ids)); return Object.values(S.regions).filter((r) => set.has(r.owner)).map((r) => r.id); }
function chineseRegs(list) { return list.filter((rid) => S.regions[rid] && (isChinese(S.regions[rid].owner) || (S.polities[S.regions[rid].owner] || {}).type === "tribe")); }
function alive(id) { return S.polities[id] && S.polities[id].alive && polityRegions(id).length > 0; }
function playerVassal(id) { return S.polities[id] && S.polities[id].tributeTo === "P"; }
/* set a historical overlord unless the polity already serves the player */
function setLord(id, lord) { const p = S.polities[id]; if (!p || !p.alive || p.tributeTo === "P") return false; p.tributeTo = lord; return true; }
function dissolvePolity(id) {
  if (!S.polities[id]) return false;
  if (S.polities[id].tributeTo === "P") return false; // the player's vassal only falls through an event the player sees
  polityRegions(id).forEach((r) => { const nid = "t_" + r.id; spawnPolity({ id: nid, name: REG[r.id].tribe, type: "chiefdom", regions: [r.id], aggr: 0.15, milMult: 1.2 }); S.polities[nid].home = r.id; });
  S.polities[id].alive = false;
  return true;
}
/* spawn and turn player-held regions into a demand event */
function spawnOrDemand(o) { const blocked = spawnPolity(o); aud1_settle(o.id); aud1_demand(o.id, blocked); return blocked; }
function shiftEth(rid, eth, amount) {
  const r = S.regions[rid]; if (!r) return;
  for (const e in r.eth) r.eth[e] *= 1 - amount;
  r.eth[eth] = (r.eth[eth] || 0) + amount;
  r.pop *= 1 + amount * 0.4;
}
function playerBorders(polId) { return playerRegions().some((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === polId)); }
function H(y, id, run) { return { y, id, run }; }
/* angkor_envoy only makes sense for an independent neighbour that does not already serve or rule Angkor */
function hist1_envoyOk() { return alive("angkor") && S.player.tributeTo !== "angkor" && S.polities.angkor.tributeTo !== "P"; }
/* audit 2: world-state checks so the logs fit any map */
const AU22_STRAIT = ["kedah", "johor", "aceh", "minang", "palembang"];
const AU22_WARRING = ["zhou", "qin_s", "jin_s", "qi", "yan", "chu", "wu_s", "yue_s"];
/* does the player (or a vassal) hold at least half of these regions? */
function au22_heldBy(list) { const l = list.filter((r) => S.regions[r]); return l.length > 0 && l.filter((r) => !notPlayer(r)).length * 2 >= l.length; }
/* does polity a touch polity b anywhere? */
function au22_border(a, b) { return polityRegions(a).some((r) => [...MAP.adj[r.id]].some((n) => S.regions[n] && S.regions[n].owner === b)); }
/* how many of the list does polity id hold? */
function au22_count(id, list) { return list.filter((r) => S.regions[r] && S.regions[r].owner === id).length; }
/* the player's strait ports by name, or "" */
function au22_straitPorts() { return AU22_STRAIT.filter((r) => S.regions[r] && S.regions[r].owner === "P").map(regName).join(" "); }
/* the Tai homeland (Guangxi-Yunnan) lies inside the player's realm */
function au22_taiHome() { return ["guangxi", "dali", "dian"].every((r) => S.regions[r] && S.regions[r].owner === "P"); }
/* the player has no foreign neighbour at all */
function au22_noForeignNb() { return !playerRegions().some((r) => [...MAP.adj[r.id]].some((n) => S.regions[n] && S.regions[n].owner !== "P")); }
/* who holds the Chinese heartland, for "sent envoys to China" lines */
function au22_china(dyn, dynName) { return alive(dyn) ? dynName : au22_heldBy(CHINA_CORE) ? S.nation : "แผ่นดินจีน"; }
function au22_cnHere() { return au22_heldBy(CHINA_NORTH) ? `ที่ราบฮวงโหเป็นของ${S.nation}` : ""; }

/* ---------- Replace v0.1 entries whose geography changed ---------- */
const TL_REPLACE = {
  h_chu: () => { spawnPolity({ id: "chu", name: "รัฐฉู่", type: "kingdom", milMult: 1.5, aggr: 0.4, tag: "china", regions: ["hubei", "hunan"].filter(notPlayer), targets: ["jiangxi", "guizhou", "anhui", "jiangnan"] }); aud1_settle("chu"); if (alive("chu")) log("รัฐฉู่ขยายอำนาจในลุ่มแยงซีตอนกลาง", "world"); else aud1_hist("รัฐฉู่ขยายอำนาจในลุ่มแยงซีตอนกลาง"); },
  h_yue: () => {
    if (!alive("chu")) return;
    const hadYue = alive("yue_s"), n0 = polityRegions("chu").length;
    spawnPolity({ id: "chu", name: "รัฐฉู่", regions: ["jiangxi", ...regsOf(["yue_s", "wu_s"])].filter(notPlayer) });
    if (hadYue && !alive("yue_s")) log("รัฐฉู่ตีแคว้นเยว่แตก ชาวเยว่จำนวนมากหนีลงใต้", "world");
    else if (polityRegions("chu").length > n0) log("รัฐฉู่แผ่อำนาจลงใต้ ชาวเยว่จำนวนมากหนีลงใต้", "world");
  },
  h_qin: () => {
    spawnOrDemand({ id: "qin", name: "ราชวงศ์ฉิน", type: "empire", milMult: 1.9, aggr: 1.1, tag: "china", regions: chineseRegs(CHINA_CORE).concat(regsOf(["qin_s", "shu"])), targets: ["guangdong", "guangxi", "fujian", "ordos"] });
    if (alive("qin")) log("ฉินซีฮ่องเต้รวมแผ่นดินจีน ใช้อักษร มาตราชั่งตวงวัด และกฎหมายเดียวกันทั้งแผ่นดิน", "world");
    else aud1_hist("ฉินซีฮ่องเต้รวมแผ่นดินจีน");
  },
  h_three: () => {
    const hadHan = alive("han");
    const north = CHINA_NORTH.concat(["liaodong", "goguryeo"]).filter((r) => S.regions[r].owner === "han");
    if (north.length) spawnPolity({ id: "wei", name: "วุยก๊ก (โจโฉ)", type: "empire", milMult: 1.8, aggr: 0.6, tag: "china", regions: north, targets: ["sichuan", "hubei", "anhui"] });
    if (S.regions.sichuan.owner === "han") spawnPolity({ id: "shuhan", name: "จ๊กก๊ก (เล่าปี่)", type: "kingdom", milMult: 1.5, aggr: 0.4, tag: "china", regions: ["sichuan"] });
    renamePolityOwning("han", "wu", "ง่อก๊ก (ซุนกวน)", { type: "empire", milMult: 1.6, aggr: 0.5, tag: "china" });
    aud1_settle("wei", "shuhan", "wu");
    if (hadHan) log(`ราชวงศ์ฮั่นล่มสลาย จีนแตกเป็น${["wei", "shuhan", "wu"].filter(alive).length >= 2 ? "สามก๊ก" : "หลายฝ่าย"}${alive("wei") ? " วุยทางเหนือ" : ""}${alive("shuhan") ? " จ๊กในเสฉวน" : ""}${alive("wu") ? " ง่อทางใต้" : ""}`, "world");
    else aud1_hist("ราชวงศ์ฮั่นล่มสลาย จีนแตกเป็นสามก๊ก");
  },
};

/* ---------- New dated entries ---------- */
const TL_ADD = [
  // ---- before 600 ----
  H(-1900, "h_erlitou", () => { renamePolityOwning("t_henan", "erlitou", "เอ้อหลี่โถว", { type: "chiefdom", milMult: 1.4, aggr: 0.3, tag: "china" }); aud1_settle("erlitou"); if (alive("erlitou")) log("เอ้อหลี่โถวสร้างวังและโรงหล่อสำริดริมแม่น้ำลั่ว (บางคนเชื่อว่าคือราชวงศ์เซี่ย ยังไม่มีหลักฐานลายลักษณ์)", "world"); else aud1_hist("เอ้อหลี่โถวสร้างวังและโรงหล่อสำริดริมแม่น้ำลั่ว"); }),
  H(-1600, "h_shang", () => { spawnPolity({ id: "shang", name: "ราชวงศ์ซาง", type: "kingdom", milMult: 1.7, aggr: 0.5, tag: "china", regions: ["henan", "hebei"].filter(notPlayer), targets: ["shandong", "shanxi", "anhui", "shaanxi"] }); aud1_settle("shang"); if (alive("shang")) log("ราชวงศ์ซางครองที่ราบฮวงโห รถศึกและสำริดพิธีกรรมเป็นเครื่องแสดงอำนาจ", "world"); else aud1_hist("ราชวงศ์ซางครองที่ราบฮวงโห"); }),
  H(-1250, "h_oracle", () => { if (alive("shang")) log("อักษรบนกระดูกเสี่ยงทายที่อันหยาง (ซาง) เป็นอักษรจีนรุ่นเก่าที่สุดที่พบ", "world"); }),
  H(-1200, "h_sanxingdui", () => { renamePolityOwning("t_sichuan", "shu", "อาณาจักรสู่ (ซานซิงตุย)", { type: "chiefdom", milMult: 1.3, aggr: 0.2 }); aud1_settle("shu"); if (alive("shu")) log("ซานซิงตุยในแอ่งเสฉวนหล่อหน้ากากสำริดตาโปนขนาดใหญ่", "world"); }),
  H(-1046, "h_zhou", () => { const hadShang = alive("shang"); spawnPolity({ id: "zhou", name: "ราชวงศ์โจว", type: "kingdom", milMult: 1.8, aggr: 0.6, tag: "china", regions: ["shaanxi", ...regsOf(["shang"])].filter(notPlayer), targets: ["shandong", "shanxi", "anhui", "hebei"] }); aud1_settle("zhou"); if (alive("zhou")) log(hadShang && !alive("shang") ? "โจวตีซางที่มู่เหย่ อ้างอาณัติแห่งสวรรค์" : "ราชวงศ์โจวตั้งตัวที่ลุ่มน้ำเว่ย อ้างอาณัติแห่งสวรรค์", "world"); else aud1_hist("โจวตีซางที่มู่เหย่"); }),
  H(-900, "h_rice_jp", () => { if (S.regions.kyushu.owner !== "P") { shiftEth("kyushu", "jp", 0.15); log("นาข้าวจากคาบสมุทรเกาหลีเริ่มปรากฏทางเหนือของคิวชู", "world"); } }),
  H(-771, "h_eastzhou", () => {
    const split = [["qin_s", "แคว้นฉิน", "shaanxi"], ["jin_s", "แคว้นจิ้น", "shanxi"], ["qi", "แคว้นฉี", "shandong"], ["yan", "แคว้นเยียน", "hebei"]];
    let made = 0;
    split.forEach(([id, name, rid]) => { const own = S.regions[rid].owner; if (own === "zhou" || (S.polities[own] || {}).type === "tribe") { spawnPolity({ id, name, type: "kingdom", milMult: 1.5, aggr: 0.45, tag: "china", regions: [rid] }); if (alive(id)) made++; } });
    if (alive("zhou")) { S.polities.zhou.name = "โจวตะวันออก"; log(made ? "ราชสำนักโจวย้ายไปลั่วหยาง อำนาจเสื่อม แคว้นต่างๆ แยกตัว (ยุควสันตสารท)" : "ราชสำนักโจวย้ายไปลั่วหยาง อำนาจเสื่อมลง (ในประวัติศาสตร์จริง แคว้นต่างๆ แยกตัวในยุควสันตสารท)", "world"); }
    else if (made) log("แผ่นดินจีนแตกเป็นแคว้นต่างๆ (ยุควสันตสารท)", "world");
    else aud1_hist("แผ่นดินจีนแตกเป็นแคว้นต่างๆ (ยุควสันตสารท)", au22_cnHere());
  }),
  H(-585, "h_wu_s", () => { if (notPlayer("jiangnan")) { renameLocal("jiangnan", "wu_s", "แคว้นอู๋", { type: "kingdom", milMult: 1.4, aggr: 0.5, tag: "china", targets: ["zhejiang", "anhui"] }); } }),
  H(-496, "h_yue_s", () => { if (notPlayer("zhejiang") && renameLocal("zhejiang", "yue_s", "แคว้นเยว่ (โกวเจี้ยน)", { type: "kingdom", milMult: 1.4, aggr: 0.5, tag: "china", targets: ["jiangnan"] }).length) { log("แคว้นเยว่ของชาวเยว่ริมทะเลรุ่งเรือง ช่างดาบเยว่มีชื่อเสียง", "world"); } }),
  H(-473, "h_yue_wu", () => { if (alive("yue_s") && alive("wu_s")) { spawnPolity({ id: "yue_s", name: "แคว้นเยว่ (โกวเจี้ยน)", regions: regsOf(["wu_s"]) }); if (!alive("wu_s")) log("เยว่โกวเจี้ยนตีแคว้นอู๋แตก", "world"); } }),
  H(-403, "h_warring", () => { if (AU22_WARRING.filter(alive).length >= 2) log(`${alive("jin_s") ? "แคว้นจิ้นแตกเป็นสาม " : ""}จีนเข้าสู่ยุครณรัฐ สงครามใช้ทหารราบนับแสนและหน้าไม้`, "world"); else aud1_hist("จีนเข้าสู่ยุครณรัฐ สงครามใช้ทหารราบนับแสนและหน้าไม้", au22_cnHere()); }),
  H(-400, "h_gojoseon", () => { renameLocal("liaodong", "gojoseon", "โกโจซอน", { type: "chiefdom", milMult: 1.3, aggr: 0.3, targets: ["goguryeo"] }); if (notPlayer("goguryeo")) spawnPolity({ id: "gojoseon", name: "โกโจซอน", regions: ["goguryeo"] }); }),
  H(-400, "h_yuezhi", () => { renameLocal("gansu", "yuezhi", "เยว่จือ", { type: "chiefdom", milMult: 1.5, aggr: 0.4 }); if (notPlayer("hami")) spawnPolity({ id: "yuezhi", name: "เยว่จือ", regions: ["hami"] }); }),
  H(-400, "h_yayoi", () => { const regs = ["kyushu", "kinai"].filter((r) => S.regions[r].owner !== "P"); regs.forEach((r) => { shiftEth(r, "jp", 0.45); S.regions[r].pop *= 1.6; }); if (regs.length) log("ชาวยาโยอิจากเกาหลีนำนาข้าวและเหล็กมาสู่ญี่ปุ่น ผู้คนเพิ่มขึ้นมาก", "world"); }),
  H(-316, "h_qin_shu", () => { if (alive("qin_s")) { spawnPolity({ id: "qin_s", name: "แคว้นฉิน", regions: ["sichuan"].filter(notPlayer) }); if (S.regions.sichuan.owner === "qin_s") log("แคว้นฉินพิชิตปาและสู่ ลี่ปิงสร้างระบบชลประทานตูเจียงเยี่ยนในเวลาต่อมา", "world"); } }),
  H(-209, "h_xiongnu", () => { spawnPolity({ id: "xiongnu", name: "ซยงหนู (โม่ตู)", type: "empire", milMult: 2.3, aggr: 1.0, regions: ["mongol_c", "mongol_e", "ordos", "mongol_w"].filter(notPlayer), targets: ["shanxi", "hebei", "shaanxi", "gansu", "hami", "liaoxi"] }); aud1_settle("xiongnu"); if (alive("xiongnu")) log("โม่ตูรวมชนเผ่าเร่ร่อนเป็นจักรวรรดิซยงหนู", "world"); else aud1_hist("โม่ตูรวมชนเผ่าเร่ร่อนเป็นจักรวรรดิซยงหนู"); }),
  H(-176, "h_yuezhi_out", () => { if (alive("xiongnu") && alive("yuezhi")) { spawnPolity({ id: "xiongnu", name: "ซยงหนู (โม่ตู)", regions: regsOf(["yuezhi"]) }); if (!alive("yuezhi")) log("ซยงหนูขับเยว่จือไปตะวันตก (ต่อมาตั้งจักรวรรดิกุษาณะในอินเดีย)", "world"); } }),
  H(-121, "h_hexi", () => { if (alive("han")) { const n0 = polityRegions("han").length; spawnPolity({ id: "han", name: "ราชวงศ์ฮั่น", regions: ["gansu", "hami"].filter(notPlayer) }); if (polityRegions("han").length > n0) log("ฮั่นยึดระเบียงเหอซี เปิดเส้นทางสายไหมสู่เอเชียกลาง", "world"); } }),
  H(-108, "h_lelang", () => { if (alive("han")) { const had = alive("gojoseon"), n0 = polityRegions("han").length; spawnPolity({ id: "han", name: "ราชวงศ์ฮั่น", regions: ["liaodong", "goguryeo"].filter(notPlayer) }); if (polityRegions("han").length > n0) log(had && !alive("gojoseon") ? "ฮั่นอู่ตี้พิชิตโกโจซอน ตั้งเขตเล่อหลาง" : "ฮั่นแผ่อำนาจถึงคาบสมุทรเกาหลี ตั้งเขตเล่อหลาง", "world"); } }),
  H(-57, "h_silla", () => { renameLocal("silla", "silla_k", "ชิลลา", { type: "chiefdom", milMult: 1.3, aggr: 0.3, targets: ["baekje", "hangang"] }); }),
  H(-37, "h_goguryeo", () => { if (renameLocal("manchu", "goguryeo_k", "โคกูรยอ", { type: "kingdom", milMult: 1.6, aggr: 0.6, targets: ["goguryeo", "liaodong", "hangang"] }).length) log("จูมงตั้งโคกูรยอในแมนจูเรียตอนใต้ (ตามตำนาน)", "world"); }),
  H(-18, "h_baekje", () => { renameLocal("hangang", "baekje_k", "แพ็กเจ", { type: "kingdom", milMult: 1.4, aggr: 0.4, targets: ["baekje", "silla"] }); }),
  H(57, "h_wa", () => { if (!pOwns("kyushu", "kinai")) log(`แคว้นนะแห่งวะ (ญี่ปุ่น) ส่งทูตไป${au22_china("han", "ฮั่น")} ได้ตราประทับทองคำ`, "world"); }),
  H(150, "h_xianbei", () => { const had = alive("xiongnu"); renamePolityOwning("xiongnu", "xianbei", "เซียนเปย", { aggr: 0.9 }); aud1_settle("xianbei"); if (had && alive("xianbei")) log("เซียนเปยเข้าแทนซยงหนูบนทุ่งหญ้า", "world"); }),
  H(239, "h_himiko", () => { if (!pOwns("kyushu", "kinai")) log(`ราชินีฮิมิโกะแห่งยามาไตส่งทูตไป${au22_china("wei", "วุยก๊ก")}`, "world"); }),
  H(263, "h_wei_shu", () => { if (alive("wei")) spawnPolity({ id: "wei", name: "วุยก๊ก (โจโฉ)", regions: regsOf(["shuhan"]) }); }),
  H(265, "h_jin265", () => { renamePolityOwning("wei", "jin", "ราชวงศ์จิ้น", { type: "empire", milMult: 1.8, aggr: 0.4, tag: "china" }); aud1_settle("jin"); }),
  H(300, "h_yamato", () => { if (renameLocal("kinai", "yamato", "ยามาโตะ", { type: "kingdom", milMult: 1.4, aggr: 0.45, targets: ["kyushu", "kanto"] }).length) log("ราชวงศ์ยามาโตะสร้างสุสานโคฟุนรูปรูกุญแจในคินาอิ", "world"); }),
  H(313, "h_lelang_fall", () => { if (alive("goguryeo_k")) { const before = S.regions.goguryeo.owner; spawnPolity({ id: "goguryeo_k", name: "โคกูรยอ", regions: ["goguryeo"].filter(notPlayer) }); if (S.regions.goguryeo.owner === "goguryeo_k" && before !== "goguryeo_k") log(isChinese(before) ? "โคกูรยอยึดเล่อหลาง ขับจีนออกจากคาบสมุทรเกาหลี" : "โคกูรยอแผ่อำนาจลงคาบสมุทรเกาหลี", "world"); } }),
  H(317, "h_sixteen", () => {
    const north = CHINA_NORTH.concat(["liaodong"]).filter((r) => S.regions[r].owner === "jin");
    if (north.length) spawnPolity({ id: "sixteen", name: "สิบหกแคว้น (ชนเผ่าทางเหนือ)", type: "kingdom", milMult: 1.7, aggr: 0.8, tag: "china", regions: north, targets: ["anhui", "hubei", "sichuan"] });
    aud1_settle("sixteen");
    if (alive("jin")) S.polities.jin.name = "จิ้นตะวันออก";
    if (alive("sixteen")) log(`ชนเผ่าทางเหนือยึดลั่วหยางและฉางอาน${alive("jin") ? " ราชสำนักจิ้นหนีลงใต้" : ""} ผู้คนจำนวนมากอพยพข้ามแยงซี`, "world");
  }),
  H(330, "h_rouran", () => { renamePolityOwning("xianbei", "rouran", "โหรวหราน", {}); aud1_settle("rouran"); }),
  H(400, "h_gwanggaeto", () => { if (alive("goguryeo_k")) { spawnPolity({ id: "goguryeo_k", name: "โคกูรยอ", regions: ["liaodong"].filter(notPlayer) }); if (S.regions.liaodong.owner === "goguryeo_k") log("กวังแกโทมหาราชแผ่อำนาจโคกูรยอถึงเหลียวตง", "world"); } }),
  H(439, "h_nwei", () => { renamePolityOwning("sixteen", "nwei", "เว่ยเหนือ (ทั่วป๋าเซียนเปย)", { milMult: 1.9, aggr: 0.6 }); aud1_settle("nwei"); if (alive("nwei")) log("เว่ยเหนือของชาวเซียนเปยรวมจีนภาคเหนือ อุปถัมภ์พุทธศาสนา สร้างถ้ำหยุนกัง", "world"); }),
  H(538, "h_jp_buddha", () => { if (alive("yamato")) { S.polities.yamato.faith = "buddhism"; log(`${alive("baekje_k") ? "แพ็กเจ" : pOwns("baekje", "hangang") ? `พระสงฆ์จาก${regName(pOwns("baekje") ? "baekje" : "hangang")}ของ${S.nation}` : "ชาวเกาหลี"}ส่งพระพุทธรูปและคัมภีร์ไปยามาโตะ`, "world"); } }),
  H(552, "h_turk", () => { const had = alive("rouran"); renamePolityOwning("rouran", "turk", "เติร์ก (โกกเติร์ก)", { milMult: 2.4, aggr: 1.0 }); aud1_settle("turk"); if (had && alive("turk")) log("ชาวเติร์กล้มโหรวหราน ตั้งจักรวรรดิทุ่งหญ้าจากมองโกเลียถึงทะเลดำ", "world"); }),
  H(581, "h_sui_north", () => { renamePolityOwning("nwei", "sui", "ราชวงศ์สุย", { type: "empire", milMult: 1.9, aggr: 0.8, tag: "china" }); aud1_settle("sui"); }),

  // ---- chapter two: 600–1351 ----
  H(618, "h_tang", () => { renamePolityOwning("sui", "tang", "ราชวงศ์ถัง", { type: "empire", milMult: 2.3, aggr: 0.9, tag: "china", targets: ["goguryeo", "liaodong", "hami", "gansu", "ordos", "mongol_c", "redriver", "dali"] }); aud1_settle("tang"); if (alive("tang")) log("ราชวงศ์ถังขึ้นครองจีน ฉางอานเป็นนครใหญ่ที่สุดในโลก", "world"); else aud1_hist("ราชวงศ์ถังขึ้นครองจีน"); }),
  H(620, "h_tibet", () => { spawnPolity({ id: "tibet", name: "จักรวรรดิทิเบต", type: "empire", milMult: 2.1, aggr: 1.0, regions: ["tibet", "kham", "qinghai"].filter(notPlayer), targets: ["gansu", "hami", "sichuan", "dali", "kachin"] }); aud1_settle("tibet"); if (alive("tibet")) log("ซงจ๊าน กัมโปรวมทิเบตเป็นจักรวรรดิ", "world"); else aud1_hist("ซงจ๊าน กัมโปรวมทิเบตเป็นจักรวรรดิ"); }),
  H(630, "h_tang_turk", () => { if (alive("tang")) { const n0 = polityRegions("tang").length; spawnPolity({ id: "tang", name: "ราชวงศ์ถัง", regions: ["ordos", "mongol_e"].filter((r) => notPlayer(r)) }); if (polityRegions("tang").length > n0) log("ถังพิชิตเติร์กตะวันออก จักรพรรดิถังได้ชื่อข่านแห่งฟ้า", "world"); } }),
  H(641, "h_tibet_bud", () => { if (alive("tibet")) { S.polities.tibet.faith = "buddhism"; log(`${alive("tang") ? "เจ้าหญิงเหวินเฉิงจากถังเสด็จไปทิเบต " : ""}พุทธศาสนาเริ่มเข้าสู่ทิเบต`, "world"); } }),
  H(660, "h_baekje_fall", () => { if (alive("silla_k")) { const had = alive("baekje_k"), n0 = polityRegions("silla_k").length; spawnPolity({ id: "silla_k", name: "ชิลลา", regions: regsOf(["baekje_k"]).concat(["baekje", "hangang"]).filter(notPlayer) }); if (had && !alive("baekje_k")) log(`${alive("tang") ? "ถังและชิลลาร่วมกัน" : "ชิลลา"}พิชิตแพ็กเจ`, "world"); else if (polityRegions("silla_k").length > n0) log("ชิลลาแผ่อำนาจทั่วคาบสมุทรเกาหลีตอนใต้", "world"); } }),
  H(663, "h_haripunchai", () => { if (notPlayer("lanna")) spawnPolity({ id: "haripunchai", name: "หริภุญชัย", type: "kingdom", milMult: 1.3, aggr: 0.3, faith: "buddhism", regions: ["lanna"] }); queueEvent("chamadevi", {}); }),
  H(668, "h_goguryeo_fall", () => { if (alive("tang") && alive("goguryeo_k")) { spawnPolity({ id: "tang", name: "ราชวงศ์ถัง", regions: regsOf(["goguryeo_k"]).filter(notPlayer) }); if (!alive("goguryeo_k")) log("ถังและชิลลาพิชิตโคกูรยอ", "world"); } }),
  H(671, "h_srivijaya", () => {
    const regs = ["palembang", "minang"].filter(notPlayer);
    if (regs.length) { spawnPolity({ id: "srivijaya", name: "ศรีวิชัย", type: "kingdom", milMult: 1.6, aggr: 0.9, faith: "buddhism", regions: regs, targets: ["johor", "kedah", "westjava", "kalsel", "chaiya", "tambra", "pattani"] }); aud1_settle("srivijaya"); }
    if (alive("srivijaya")) log(`ศรีวิชัยผงาดที่${S.regions.palembang.owner === "srivijaya" ? "ปาเล็มบัง" : regName(polityRegions("srivijaya")[0].id)} ภิกษุอี้จิงแวะเรียนภาษาสันสกฤตที่นี่ ค.ศ. 671`, "world");
    else aud1_hist("ศรีวิชัยผงาดที่ปาเล็มบัง ค.ศ. 671", pOwns("palembang") ? `ปาเล็มบังเป็นของ${S.nation}` : "");
  }),
  H(676, "h_silla_unify", () => { if (alive("silla_k")) { spawnPolity({ id: "silla_k", name: "ชิลลารวม", regions: ["goguryeo"].filter((r) => notPlayer(r) && S.regions[r].owner === "tang") }); if (S.regions.goguryeo.owner === "silla_k") log("ชิลลาขับทัพถังออกไป รวมคาบสมุทรเกาหลีส่วนใหญ่", "world"); } }),
  H(686, "h_srivijaya_exp", () => { if (alive("srivijaya")) { const n0 = polityRegions("srivijaya").length; spawnOrDemand({ id: "srivijaya", name: "ศรีวิชัย", regions: ["johor", "westjava"].filter((r) => S.regions[r].owner !== "P") }); if (polityRegions("srivijaya").length > n0) log("ศรีวิชัยคุมช่องแคบมะละกาและซุนดา (จารึกโกตากาปูร์ ค.ศ. 686)", "world"); } }),
  H(698, "h_balhae", () => { spawnPolity({ id: "balhae", name: "ป๋อไห่ (พัลแฮ)", type: "kingdom", milMult: 1.6, aggr: 0.5, regions: ["manchu", "primorye"].filter(notPlayer), targets: ["liaodong", "goguryeo"] }); aud1_settle("balhae"); if (alive("balhae")) log("ชาวโคกูรยอและโม่เหอตั้งอาณาจักรพัลแฮในแมนจูเรีย", "world"); }),
  H(700, "h_tai1", () => taiWave(1, ["xsbn", "kok", "lpb", "shan"], 0.18)),
  H(710, "h_japan", () => { renamePolityOwning("yamato", "japan", "ญี่ปุ่น (ราชสำนักนาระ)", { type: "kingdom", milMult: 1.6, aggr: 0.4, faith: "buddhism", targets: ["tohoku", "kyushu", "kanto"] }); aud1_settle("japan"); if (alive("japan")) { spawnPolity({ id: "japan", name: "ญี่ปุ่น (ราชสำนักนาระ)", regions: ["kyushu", "kanto"].filter(notPlayer) }); log("ญี่ปุ่นตั้งนครนาระตามแบบฉางอาน", "world"); } }),
  H(732, "h_mataram", () => { if (renameLocal("eastjava", "mataram", "มะตะราม-ไศเลนทร", { type: "kingdom", milMult: 1.5, aggr: 0.4, faith: "buddhism", targets: ["westjava", "nusa"] }).length) log("ราชวงศ์ไศเลนทรในชวากลาง ต่อมาสร้างบุโรพุทโธ (ราว ค.ศ. 800)", "world"); }),
  H(738, "h_nanzhao", () => { spawnPolity({ id: "nanzhao", name: "น่านเจ้า", type: "kingdom", milMult: 1.8, aggr: 0.9, faith: "buddhism", regions: ["dali", "dian"].filter(notPlayer), targets: ["pyu", "kachin", "xsbn", "guizhou", "sichuan", "shan"] }); aud1_settle("nanzhao"); if (alive("nanzhao")) log("ผีหลอเก๋อรวมหกเจ้าแห่งเอ่อไห่เป็นอาณาจักรน่านเจ้า (ไม่ใช่อาณาจักรของคนไทอย่างที่เคยเชื่อกัน)", "world"); else aud1_hist("ผีหลอเก๋อรวมหกเจ้าแห่งเอ่อไห่เป็นอาณาจักรน่านเจ้า", pOwns("dali", "dian") ? `ยูนนานเป็นของ${S.nation}` : ""); }),
  H(744, "h_uyghur", () => { renamePolityOwning("turk", "uyghur", "อุยกูร์", {}); aud1_settle("uyghur"); }),
  H(751, "h_talas", () => { if (!alive("tang")) return; S.polities.tang.aggr = 0.5; log(`ถังแพ้อาหรับที่แม่น้ำตาลาส${alive("nanzhao") ? " และแพ้น่านเจ้าในปีเดียวกัน" : ""} ช่างกระดาษจีนถูกจับไปซามาร์คันด์`, "world"); }),
  H(755, "h_anlushan", () => { if (alive("tang")) { Object.assign(S.polities.tang, { milMult: 1.6, aggr: 0.3 }); log("กบฏอันลู่ซาน ถังอ่อนแอลงมาก ประชากรที่ลงทะเบียนหายไปกว่าครึ่ง", "world"); } }),
  H(763, "h_tibet_gansu", () => { if (alive("tibet")) { const n0 = polityRegions("tibet").length; spawnPolity({ id: "tibet", name: "จักรวรรดิทิเบต", regions: ["gansu", "hami"].filter(notPlayer) }); if (polityRegions("tibet").length > n0) log(`ทิเบตยึดเหอซี${alive("tang") ? "และเข้าปล้นฉางอานชั่วคราว" : ""}`, "world"); } }),
  H(775, "h_ligor", () => { if (alive("srivijaya")) { const blocked = spawnOrDemand({ id: "srivijaya", name: "ศรีวิชัย", regions: ["chaiya", "tambra"] }); if (S.regions.tambra.owner === "srivijaya" || S.regions.chaiya.owner === "srivijaya") log("จารึกวัดเสมาเมือง (นครศรีธรรมราช) ค.ศ. 775 กล่าวถึงกษัตริย์ศรีวิชัยบนคาบสมุทร", "world"); else if (blocked.some((r) => S.regions[r].owner === "P")) log(`ศรีวิชัยหมายครองคาบสมุทรซึ่งเป็นของ${S.nation} (ในประวัติศาสตร์จริง จารึกวัดเสมาเมือง ค.ศ. 775 กล่าวถึงกษัตริย์ศรีวิชัยที่นครศรีธรรมราช)`, "world"); } }),
  H(802, "h_angkor", () => {
    const own = S.regions.tonle.owner;
    if (own === "P") { addDivergence(`ไม่มีพระนคร เพราะโตนเลสาบเป็นของ${S.nation}`); return; }
    if (alive("chenla") && playerVassal("chenla")) { addDivergence(`ไม่มีพระนคร เพราะเจนละเป็นเมืองขึ้นของ${S.nation}`); return; }
    if (alive("chenla")) renamePolityOwning("chenla", "angkor", "อาณาจักรพระนคร (เขมร)", { type: "empire", milMult: 1.9, aggr: 1.0, faith: "brahman", targets: ["mun", "korat", "champasak", "chong", "coast", "central", "vte", "delta", "dongnai"] });
    else spawnPolity({ id: "angkor", name: "อาณาจักรพระนคร (เขมร)", type: "empire", milMult: 1.9, aggr: 1.0, faith: "brahman", regions: ["tonle", "kampong"].filter(notPlayer), targets: ["mun", "korat", "champasak", "chong", "central"] });
    aud1_settle("angkor");
    if (!alive("angkor")) { aud1_hist("พระเจ้าชัยวรมันที่ 2 ประกาศตนเป็นจักรพรรดิราช (เทวราชา) ตั้งอาณาจักรพระนคร"); return; }
    log("พระเจ้าชัยวรมันที่ 2 ประกาศตนเป็นจักรพรรดิราช (เทวราชา) บนเขาพนมกุเลน", "world");
    if (playerBorders("angkor") && hist1_envoyOk()) queueEvent("angkor_envoy", { ruler: "ชัยวรมันที่ 2" });
  }),
  H(832, "h_pyu_fall", () => { if (alive("pyu") && alive("nanzhao") && !playerVassal("pyu")) { S.regions.pyu.pop *= 0.75; dissolvePolity("pyu"); log("น่านเจ้าปล้นนครฮาลินของปยู กวาดต้อนผู้คนไปนับพัน", "world"); } else aud1_hist("น่านเจ้าปล้นนครฮาลินของปยู ค.ศ. 832"); }),
  H(840, "h_uyghur_fall", () => { if (alive("uyghur") && dissolvePolity("uyghur")) log("ชาวคีร์กีซตีอุยกูร์แตก ทุ่งหญ้าไร้เจ้าเหนือหัว", "world"); }),
  H(842, "h_tibet_fall", () => { if (alive("tibet") && dissolvePolity("tibet")) log("จักรวรรดิทิเบตล่มสลายหลังกษัตริย์ลังดาร์มาถูกปลงพระชนม์", "world"); }),
  H(849, "h_pagan", () => { const own = S.regions.pyu.owner; if (own !== "P") { shiftEth("pyu", "tb", 0.3); if (renameLocal("pyu", "pagan", "พุกาม", { type: "kingdom", milMult: 1.5, aggr: 0.5, faith: "buddhism", targets: ["pegu", "mon", "kachin", "shan", "arakan"] }).length) log("ชาวพม่าที่ลงมาจากทางเหนือตั้งเมืองพุกามริมอิระวดี", "world"); } }),
  H(850, "h_tai2", () => taiWave(2, ["xsbn", "kok", "lpb", "shan", "lanna", "nan", "xieng", "vte"], 0.18)),
  H(900, "h_lavo", () => { renamePolityOwning("dvaravati", "lavo", "ละโว้", {}); aud1_settle("lavo"); }),
  H(907, "h_tang_fall", () => {
    if (!alive("tang") || playerVassal("tang")) return;
    const parts = [["fivedyn", "ห้าราชวงศ์ (จีนภาคเหนือ)", CHINA_NORTH.concat(["ordos", "mongol_e", "liaodong"])], ["wuyue", "อู๋เยว่", ["zhejiang"]], ["min", "หมิ่น", ["fujian"]], ["nhan", "ฮั่นใต้", ["guangdong", "guangxi", "redriver", "thanh", "hainan"]], ["qshu", "สู่ยุคแรก", ["sichuan"]], ["chu10", "ฉู่ (สิบอาณาจักร)", ["hunan", "hubei"]], ["stang", "ถังใต้", ["jiangnan", "jiangxi"]]];
    let made = 0;
    parts.forEach(([id, name, list]) => { const regs = list.filter((r) => S.regions[r].owner === "tang"); if (regs.length) { spawnPolity({ id, name, type: "kingdom", milMult: 1.5, aggr: 0.5, tag: "china", regions: regs }); if (alive(id)) made++; } });
    if (polityRegions("tang").length) dissolvePolity("tang"); else S.polities.tang.alive = false;
    log(made >= 2 ? "ราชวงศ์ถังล่มสลาย จีนแตกเป็นห้าราชวงศ์สิบอาณาจักร" : "ราชวงศ์ถังล่มสลาย (ในประวัติศาสตร์จริง จีนแตกเป็นห้าราชวงศ์สิบอาณาจักร)", "world");
  }),
  H(916, "h_liao", () => { spawnPolity({ id: "liao", name: "เหลียว (คีตัน)", type: "empire", milMult: 2.2, aggr: 0.9, regions: ["liaoxi", "mongol_e", "mongol_c", "liaodong"].filter(notPlayer), targets: ["manchu", "primorye", "hebei", "shanxi", "goguryeo"] }); aud1_settle("liao"); if (alive("liao")) log("อาเป่าจีรวมชาวคีตันตั้งราชวงศ์เหลียว", "world"); }),
  H(926, "h_balhae_fall", () => { if (alive("liao") && alive("balhae")) { spawnPolity({ id: "liao", name: "เหลียว (คีตัน)", regions: regsOf(["balhae"]) }); if (!alive("balhae")) log("เหลียวพิชิตพัลแฮ", "world"); } }),
  H(935, "h_goryeo", () => { const had = alive("silla_k"); renamePolityOwning("silla_k", "goryeo", "โครยอ", { milMult: 2.0, aggr: 0.3 }); aud1_settle("goryeo"); if (had && alive("goryeo")) log("หวังกอนรวมเกาหลีเป็นโครยอ (ที่มาของชื่อ Korea)", "world"); }),
  H(936, "h_liao16", () => { if (alive("liao")) { spawnPolity({ id: "liao", name: "เหลียว (คีตัน)", regions: ["hebei"].filter((r) => notPlayer(r)) }); if (S.regions.hebei.owner === "liao") log("เหลียวได้สิบหกจังหวัดทางเหนือ (ปักกิ่งในปัจจุบัน)", "world"); } }),
  H(939, "h_daiviet", () => {
    const regs = ["redriver", "thanh"].filter((r) => notPlayer(r) && isChinese(S.regions[r].owner));
    if (regs.length) { const from = S.regions[regs[0]].owner, fromName = from === "nhan" ? "ฮั่นใต้" : polName(from); spawnPolity({ id: "daiviet", name: "ไดเวียด", type: "kingdom", milMult: 1.7, aggr: 0.5, faith: "buddhism", regions: regs, targets: ["champa", "highland"] }); if (alive("daiviet")) log(`โง เกวี๋ยนชนะทัพ${fromName}ที่แม่น้ำบักดั่ง เวียดนามเป็นอิสระจากจีนหลังพันปี`, "world"); }
  }),
  H(960, "h_song960", () => { renamePolityOwning("fivedyn", "song2", "ราชวงศ์ซ่ง", { type: "empire", milMult: 1.9, aggr: 0.6, tag: "china" }); aud1_settle("song2"); if (alive("song2")) log("จ้าวควงอิ้นตั้งราชวงศ์ซ่ง", "world"); }),
  H(979, "h_song_south", () => {
    if (!alive("song2")) return;
    const n0 = polityRegions("song2").length;
    spawnPolity({ id: "song2", name: "ราชวงศ์ซ่ง", regions: regsOf(["wuyue", "min", "nhan", "qshu", "chu10", "stang"]).filter(notPlayer) });
    if (polityRegions("song2").length > n0) log("ซ่งรวมแผ่นดินจีนทางใต้ ยกเว้นเวียดนาม การค้าทางทะเลรุ่งเรือง ใช้ธนบัตรและเข็มทิศ", "world");
  }),
  H(1000, "h_tai3", () => taiWave(3, ["lanna", "nan", "yom", "kok", "vte", "sakon", "xieng", "lpb", "shan", "kachin"], 0.18)),
  H(1002, "h_angkor_lavo", () => { if (alive("angkor")) { const before = S.regions.central.owner; spawnOrDemand({ id: "angkor", name: "อาณาจักรพระนคร (เขมร)", regions: ["central"].filter((r) => S.regions[r].owner !== "angkor") }); if (S.regions.central.owner === "angkor" && before !== "angkor") log(`พระเจ้าสุริยวรมันที่ 1 แผ่อำนาจพระนครถึง${before === "lavo" ? "ละโว้" : regName("central")}`, "world"); else if (before === "P") log(`พระนครหมายแผ่อำนาจถึง${regName("central")}ของ${S.nation} (ในประวัติศาสตร์จริง พระเจ้าสุริยวรมันที่ 1 ได้ละโว้)`, "world"); } }),
  H(1009, "h_ly", () => { if (alive("daiviet")) { S.polities.daiviet.name = "ไดเวียด (ราชวงศ์ลี้)"; S.polities.daiviet.aggr = 0.7; log("ราชวงศ์ลี้ย้ายเมืองหลวงไปทังลอง (ฮานอย)", "world"); } }),
  H(1025, "h_chola", () => {
    if (alive("srivijaya")) { Object.assign(S.polities.srivijaya, { milMult: 1.1, aggr: 0.25 }); }
    const mine = au22_straitPorts();
    if (alive("srivijaya")) log("ราเชนทรโจฬะจากอินเดียใต้ยกทัพเรือตีเมืองท่าของศรีวิชัยทั่วช่องแคบ ศรีวิชัยอ่อนแอลง", "world");
    else if (mine) aud1_hist("ราเชนทรโจฬะจากอินเดียใต้ยกทัพเรือตีเมืองท่าของศรีวิชัยทั่วช่องแคบมะละกา", `ไม่มีศรีวิชัย และ${mine}เป็นของ${S.nation}`);
    else log("ราเชนทรโจฬะจากอินเดียใต้ยกทัพเรือปล้นเมืองท่าทั่วช่องแคบมะละกา", "world");
    if (alive("srivijaya") && playerBorders("srivijaya")) queueEvent("chola_raid", {});
  }),
  H(1030, "h_tambralinga", () => { const regs = ["tambra", "chaiya"].filter((r) => notPlayer(r) && ["srivijaya"].concat(["t_tambra", "t_chaiya"]).includes(S.regions[r].owner)); if (regs.length) { spawnPolity({ id: "tambralinga", name: "ตามพรลิงค์", type: "kingdom", milMult: 1.4, aggr: 0.5, faith: "buddhism", regions: regs, targets: ["pattani", "kedah", "phet"] }); log("ตามพรลิงค์ (นครศรีธรรมราช) แยกตัวจากศรีวิชัยและรุ่งเรืองขึ้น", "world"); } }),
  H(1038, "h_xixia", () => { spawnPolity({ id: "xixia", name: "ซีเซี่ย (ตังกุต)", type: "kingdom", milMult: 1.8, aggr: 0.6, faith: "buddhism", regions: ["gansu", "ordos"].filter(notPlayer), targets: ["shaanxi", "hami"] }); aud1_settle("xixia"); if (alive("xixia")) log("ชาวตังกุตตั้งอาณาจักรซีเซี่ย ประดิษฐ์อักษรของตนเอง", "world"); }),
  H(1044, "h_anawrahta", () => { renamePolityOwning("pagan", "pagan", "พุกาม (อโนรธา)", { type: "empire", milMult: 1.9, aggr: 0.9, faith: "buddhism", targets: ["pegu", "mon", "tenas", "shan", "arakan", "kachin"] }); if (alive("pagan")) log("พระเจ้าอโนรธารวมพม่าเป็นจักรวรรดิพุกาม", "world"); }),
  H(1057, "h_thaton", () => { if (alive("pagan")) { const n0 = polityRegions("pagan").length; spawnOrDemand({ id: "pagan", name: "พุกาม (อโนรธา)", regions: ["mon", "pegu"].filter((r) => S.regions[r].owner !== "pagan") }); if (polityRegions("pagan").length > n0) log("พุกามตีสะเทิม นำพระไตรปิฎกและพระสงฆ์มอญมาพุกาม พุทธเถรวาทแพร่ทั่วพม่า", "world"); } }),
  H(1113, "h_suryavarman2", () => {
    if (!alive("angkor")) return;
    Object.assign(S.polities.angkor, { aggr: 1.3, milMult: 2.1 });
    const blocked = spawnOrDemand({ id: "angkor", name: "อาณาจักรพระนคร (เขมร)", regions: ["korat", "mun", "champasak"].filter((r) => S.regions[r].owner !== "angkor") });
    const demanded = blocked.some((r) => S.regions[r].owner === "P");
    if (S.regions.korat.owner === "angkor") log("พระเจ้าสุริยวรมันที่ 2 สร้างนครวัด อาณาจักรพระนครแผ่ถึงที่ราบสูงโคราช (ปราสาทหินพิมายอยู่ปลายถนนหลวง)", "world");
    else if (pOwns("korat")) log(`พระเจ้าสุริยวรมันที่ 2 สร้างนครวัด และหมายแผ่อำนาจขึ้นที่ราบสูงโคราชซึ่งเป็นของ${S.nation} (ในประวัติศาสตร์จริง พระนครครองถึงพิมาย)`, "world");
    else log("พระเจ้าสุริยวรมันที่ 2 สร้างนครวัด (ในประวัติศาสตร์จริง อาณาจักรพระนครแผ่ถึงที่ราบสูงโคราช)", "world");
    if (!demanded && playerBorders("angkor") && hist1_envoyOk()) queueEvent("angkor_envoy", { ruler: "สุริยวรมันที่ 2" });
  }),
  H(1115, "h_jurchen", () => { spawnPolity({ id: "jurchen", name: "จิน (จูร์เชน)", type: "empire", milMult: 2.3, aggr: 1.0, regions: ["manchu", "primorye"].filter(notPlayer), targets: ["liaodong", "liaoxi", "hebei", "shanxi", "shandong", "henan"] }); aud1_settle("jurchen"); if (alive("jurchen")) log("อากู่ต่ารวมชาวจูร์เชนตั้งราชวงศ์จิน", "world"); }),
  H(1125, "h_liao_fall", () => { if (alive("jurchen") && alive("liao")) { spawnPolity({ id: "jurchen", name: "จิน (จูร์เชน)", regions: regsOf(["liao"]) }); if (!alive("liao")) log("จินพิชิตเหลียว ชาวคีตันส่วนหนึ่งหนีไปตั้งคาราคิไตในเอเชียกลาง", "world"); } }),
  H(1127, "h_jingkang", () => { if (alive("jurchen")) { const n0 = polityRegions("jurchen").length, kf = S.regions.henan.owner; spawnPolity({ id: "jurchen", name: "จิน (จูร์เชน)", regions: CHINA_NORTH.filter((r) => notPlayer(r) && S.regions[r].owner === "song2") }); if (polityRegions("jurchen").length > n0) { if (alive("song2")) S.polities.song2.name = "ซ่งใต้"; const south = !alive("song2") ? "" : S.regions.zhejiang.owner === "song2" ? " ซ่งย้ายไปหางโจว" : " ราชสำนักซ่งหนีลงใต้"; log(kf === "song2" && S.regions.henan.owner === "jurchen" ? `จินยึดไคเฟิง จับจักรพรรดิซ่งสองพระองค์${south}` : `จินยึดดินแดนซ่งทางเหนือ${south}`, "world"); } } }),
  H(1150, "h_tai4", () => taiWave(4, ["yom", "central", "west", "korat", "sakon", "vte", "nan", "lanna", "manipur"], 0.16)),
  H(1177, "h_cham_sack", () => { if (alive("angkor") && alive("linyi") && S.regions.tonle.owner === "angkor") { S.polities.angkor.milMult = 1.4; log("ทัพเรือจามปาบุกปล้นเมืองพระนคร", "world"); } }),
  H(1181, "h_jayavarman7", () => {
    if (!alive("angkor")) return;
    Object.assign(S.polities.angkor, { milMult: 2.1, aggr: 1.1, faith: "buddhism" });
    const hadCham = alive("linyi");
    spawnOrDemand({ id: "angkor", name: "อาณาจักรพระนคร (เขมร)", regions: ["champa", "kauthara"].filter((r) => S.regions[r].owner !== "angkor") });
    if (S.regions.tonle.owner === "angkor") log(`พระเจ้าชัยวรมันที่ 7 ${hadCham ? "ขับจาม " : ""}สร้างนครธม บายน อโรคยศาลา 102 แห่ง และที่พักคนเดินทางตามถนนหลวง นับถือพุทธมหายาน`, "world");
    else log(`พระเจ้าชัยวรมันที่ 7 ฟื้นอำนาจเขมร นับถือพุทธมหายาน (ในประวัติศาสตร์จริง ทรงสร้างนครธมและบายนที่${regName("tonle") + (pOwns("tonle") ? ` ซึ่งในแผ่นดินนี้เป็นของ${S.nation}` : "")})`, "world");
  }),
  H(1190, "h_lankawong", () => queueEvent("lankawong", {})),
  H(1206, "h_mongol", () => { spawnPolity({ id: "mongol", name: "จักรวรรดิมองโกล", type: "empire", milMult: 3.2, aggr: 1.6, regions: ["mongol_c", "mongol_w", "mongol_e", "hami"].filter(notPlayer), targets: ["ordos", "gansu", "liaoxi", "manchu", "hebei", "shanxi", "liaodong"] }); aud1_settle("mongol"); if (alive("mongol")) log("เตมูจินได้รับการยกย่องเป็นเจงกีสข่าน รวมชนเผ่ามองโกล", "world"); else aud1_hist("เตมูจินรวมชนเผ่ามองโกลเป็นจักรวรรดิ"); }),
  H(1220, "h_angkor_decline", () => { if (alive("angkor")) Object.assign(S.polities.angkor, { aggr: 0.3, milMult: 1.5 }); }),
  H(1227, "h_xixia_fall", () => { if (alive("mongol") && alive("xixia")) { spawnPolity({ id: "mongol", name: "จักรวรรดิมองโกล", regions: regsOf(["xixia"]) }); if (!alive("xixia")) log("มองโกลทำลายซีเซี่ย เจงกีสข่านสิ้นพระชนม์ปีเดียวกัน", "world"); } }),
  H(1234, "h_jin_fall", () => { if (alive("mongol") && alive("jurchen")) { spawnPolity({ id: "mongol", name: "จักรวรรดิมองโกล", regions: regsOf(["jurchen"]) }); if (!alive("jurchen")) log(au22_count("mongol", CHINA_NORTH) === CHINA_NORTH.length ? "มองโกลพิชิตราชวงศ์จิน ได้จีนภาคเหนือทั้งหมด" : "มองโกลพิชิตราชวงศ์จิน", "world"); } }),
  H(1238, "h_sukhothai", () => {
    const yo = S.regions.yom.owner;
    if (yo === "P") { queueEvent("tai_lords", { region: "yom", name: "สุโขทัย" }); return; }
    if (playerVassal(yo)) { addDivergence(`ไม่มีสุโขทัย เพราะลุ่มน้ำยมเป็นเมืองขึ้นของ${S.nation}`); return; }
    spawnPolity({ id: "sukhothai", name: "สุโขทัย", type: "kingdom", milMult: 1.5, aggr: 0.6, faith: "buddhism", regions: ["yom"], targets: ["central", "nan", "phet", "west"] });
    log(yo === "angkor" ? "พ่อขุนบางกลางหาวและพ่อขุนผาเมืองขับข้าหลวงเขมร ตั้งสุโขทัย (ตามจารึก)" : `เจ้านายไทที่ลุ่มน้ำยมแยกตัวจาก${polName(yo)} ตั้งสุโขทัย (ในประวัติศาสตร์จริง พ่อขุนบางกลางหาวและพ่อขุนผาเมืองขับข้าหลวงเขมร)`, "world");
  }),
  H(1247, "h_tibet_mongol", () => { if (alive("mongol")) { const n0 = polityRegions("mongol").length; spawnPolity({ id: "mongol", name: "จักรวรรดิมองโกล", regions: ["tibet", "kham", "qinghai"].filter(notPlayer) }); if (polityRegions("mongol").length > n0) log("ทิเบตยอมสวามิภักดิ์ต่อมองโกล นิกายสาเกียได้อำนาจปกครอง", "world"); } }),
  H(1253, "h_dali_fall", () => {
    if (!alive("mongol")) return;
    const gotDali = !pOwns("dali") && notPlayer("dali");
    spawnPolity({ id: "mongol", name: "จักรวรรดิมองโกล", regions: ["dali", "dian", "sichuan"].filter(notPlayer) });
    S.polities.mongol.targets = ["xsbn", "kachin", "shan", "redriver", "guizhou", "kok", "lanna", "lpb"];
    if (gotDali) log("กุบไลข่านพิชิตอาณาจักรต้าหลี่ (น่านเจ้าเดิม) มองโกลมาถึงพรมแดนอุษาคเนย์", "world");
    else log(`${au22_border("mongol", "P") ? `ทัพมองโกลมาประชิดพรมแดน${S.nation}` : "มองโกลแผ่อำนาจลงทางใต้"} (ในประวัติศาสตร์จริง กุบไลข่านพิชิตอาณาจักรต้าหลี่${pOwns("dali") ? ` ซึ่งในแผ่นดินนี้เป็นของ${S.nation}` : ""})`, "world");
    if (!S.player.tributeTo && S.polities.mongol.tributeTo !== "P") queueEvent("mongol_envoy", {});
  }),
  H(1259, "h_goryeo_mongol", () => { if (alive("goryeo") && alive("mongol") && setLord("goryeo", "mongol")) log("โครยอยอมเป็นประเทศราชของมองโกลหลังรบกันเกือบสามสิบปี", "world"); }),
  H(1262, "h_lanna", () => {
    if (S.regions.kok.owner === "P") { queueEvent("tai_lords", { region: "kok", name: "เงินยาง-เชียงราย" }); return; }
    if (playerVassal(S.regions.kok.owner)) { addDivergence(`พญามังรายไม่ได้ตั้งล้านนา เพราะเงินยางเป็นเมืองขึ้นของ${S.nation}`); return; }
    spawnPolity({ id: "lanna_k", name: "ล้านนา (พญามังราย)", type: "kingdom", milMult: 1.5, aggr: 0.7, faith: "buddhism", regions: ["kok"], targets: ["lanna", "nan", "lpb"] });
    log("พญามังรายสร้างเมืองเชียงราย", "world");
  }),
  H(1271, "h_yuan", () => { renamePolityOwning("mongol", "yuan", "ราชวงศ์หยวน (มองโกล)", { tag: "china" }); aud1_settle("yuan"); if (alive("yuan")) log(au22_count("yuan", CHINA_CORE) ? "กุบไลข่านตั้งราชวงศ์หยวน" : `กุบไลข่านประกาศตั้งราชวงศ์หยวนแม้ยังไม่ได้ครองแผ่นดินจีน (ในประวัติศาสตร์จริง หยวนครองจีนทั้งแผ่นดิน${au22_heldBy(CHINA_CORE) ? ` ซึ่งในแผ่นดินนี้เป็นของ${S.nation}` : ""})`, "world"); }),
  H(1274, "h_jp_mongol", () => { if ((alive("yuan") || alive("mongol")) && !pOwns("kyushu")) log("มองโกลบุกญี่ปุ่นครั้งแรกที่อ่าวฮากาตะ ถอยกลับหลังพายุ (บุกอีกครั้ง ค.ศ. 1281 แล้วพ่ายพายุใหญ่ 'คามิกาเซ')", "world"); }),
  H(1279, "h_song_fall", () => { if (alive("yuan") && alive("song2")) { spawnPolity({ id: "yuan", name: "ราชวงศ์หยวน (มองโกล)", regions: regsOf(["song2"]) }); if (!alive("song2")) log(au22_count("yuan", CHINA_CORE) === CHINA_CORE.length ? "หยวนพิชิตซ่งใต้ที่ยาซาน ทั้งแผ่นดินจีนอยู่ใต้มองโกล" : `หยวนพิชิตซ่งใต้ที่ยาซาน${au22_heldBy(CHINA_CORE) ? ` แต่แผ่นดินจีนส่วนใหญ่ยังเป็นของ${S.nation}` : ""}`, "world"); } }),
  H(1279, "h_ramkhamhaeng", () => { if (alive("sukhothai") && !playerVassal("sukhothai")) { Object.assign(S.polities.sukhothai, { name: "สุโขทัย (พ่อขุนรามคำแหง)", aggr: 1.0, targets: ["central", "phet", "chaiya", "tambra", "vte", "lpb", "nan", "mon"] }); log("พ่อขุนรามคำแหงขยายอำนาจสุโขทัย รับพุทธเถรวาทลังกาวงศ์จากนครศรีธรรมราช", "world"); } }),
  H(1283, "h_thai_script", () => queueEvent("thai_script", {})),
  H(1285, "h_mongol_viet", () => { const m = alive("yuan") ? "yuan" : "mongol"; if (!alive("daiviet") || !alive(m)) return; if (au22_border("daiviet", m)) { S.polities.daiviet.milMult = 2.0; log("ไดเวียดภายใต้เจิ่น หึง เดา ต้านมองโกลได้ทั้งสามครั้ง (ชนะเด็ดขาดที่แม่น้ำบักดั่ง ค.ศ. 1288)", "world"); } else aud1_hist("ไดเวียดต้านทัพมองโกลได้ทั้งสามครั้ง (ค.ศ. 1258–1288)", "มองโกลไม่มีพรมแดนติดไดเวียด"); }),
  H(1287, "h_pagan_fall", () => {
    const mongols = alive("yuan") || alive("mongol");
    if (alive("pagan") && mongols && !playerVassal("pagan")) {
      const mon = ["mon", "pegu", "tenas"].filter((r) => S.regions[r].owner === "pagan");
      if (mon.length) spawnPolity({ id: "hanthawaddy", name: "หงสาวดี (มอญ)", type: "kingdom", milMult: 1.4, aggr: 0.4, faith: "buddhism", regions: mon });
      dissolvePolity("pagan");
      log(`มองโกลบุกพุกาม จักรวรรดิพุกามล่มสลาย${mon.length ? " มะกะโทตั้งอาณาจักรมอญ" : ""} ฝ่ายไทใหญ่ (ฉาน) มีอำนาจในพม่าตอนบน`, "world");
    } else aud1_hist("มองโกลบุกพุกาม ค.ศ. 1287 จักรวรรดิพุกามล่มสลาย");
    if (alive("yuan") && !S.player.tributeTo && !S.player.flags.yuanTribute) queueEvent("mongol_envoy", {});
  }),
  H(1292, "h_haripunchai_fall", () => { if (alive("lanna_k")) { const before = S.regions.lanna.owner; spawnPolity({ id: "lanna_k", name: "ล้านนา (พญามังราย)", regions: ["lanna"].filter(notPlayer) }); if (S.regions.lanna.owner === "lanna_k" && before !== "lanna_k") log(before === "haripunchai" ? "พญามังรายตีหริภุญชัย ค.ศ. 1296 สร้างเชียงใหม่" : "ล้านนาได้ลุ่มน้ำปิง สร้างเชียงใหม่ ค.ศ. 1296", "world"); } }),
  H(1293, "h_majapahit", () => { if (renameLocal("eastjava", "majapahit", "มัชปาหิต", { type: "empire", milMult: 1.8, aggr: 0.7, faith: "brahman", targets: ["westjava", "nusa", "kalsel", "palembang", "johor", "moluccas"] }).length) log(`วิชัย${alive("yuan") ? "ใช้ทัพมองโกลกำจัดคู่แข่ง แล้วขับมองโกลออกไป " : ""}ตั้งมัชปาหิตในชวาตะวันออก`, "world"); }),
  H(1297, "h_pasai", () => { if (renameLocal("aceh", "pasai", "สมุทรปาไซ", { type: "kingdom", milMult: 1.3, aggr: 0.3, faith: "islam" }).length) log("สุลต่านมาลิกุส ซาเลห์แห่งสมุทรปาไซ รัฐมุสลิมแห่งแรกในอุษาคเนย์", "world"); else log(`พ่อค้ามุสลิมตั้งชุมชนตามเมืองท่าช่องแคบมะละกา${au22_straitPorts() ? ` รวมทั้ง${au22_straitPorts()}ของ${S.nation}` : ""} (ในประวัติศาสตร์จริง สมุทรปาไซเป็นรัฐมุสลิมแห่งแรกในอุษาคเนย์)`, "world"); queueEvent("islam_traders", {}); }),
  H(794, "h_heian", () => { if (alive("japan")) { S.polities.japan.name = "ญี่ปุ่น (เฮอัน)"; log("ญี่ปุ่นย้ายเมืองหลวงไปเฮอันเกียว (เกียวโต)", "world"); } }),
  H(1185, "h_kamakura", () => { if (alive("japan")) { Object.assign(S.polities.japan, { name: "ญี่ปุ่น (โชกุนคามากุระ)", milMult: 2.0 }); log("ซามูไรตระกูลมินาโมโตะตั้งรัฐบาลโชกุนที่คามากุระ", "world"); } }),
  H(1275, "h_pamalayu", () => { if (alive("srivijaya") && dissolvePolity("srivijaya")) log(notPlayer("eastjava") ? "สิงหัสส่าหรีจากชวายกทัพมาลายู ศรีวิชัยเสื่อมสลาย เหลือเพียงเมืองท่าที่แยกกัน" : "ศรีวิชัยเสื่อมสลาย เหลือเพียงเมืองท่าที่แยกกัน (ในประวัติศาสตร์จริง สิงหัสส่าหรีจากชวายกทัพมาลายู)", "world"); }),
  H(1330, "h_ming_unrest", () => { if (alive("yuan")) { Object.assign(S.polities.yuan, { milMult: 2.2, aggr: 0.3 }); log(au22_count("yuan", ["henan", "shandong", "anhui"]) ? "หยวนเสื่อม น้ำท่วมฮวงโหและโรคระบาด ทำให้เกิดกบฏโพกผ้าแดงตามมา" : "หยวนเสื่อม โรคระบาดและการแย่งชิงบัลลังก์บั่นทอนอำนาจ (ในประวัติศาสตร์จริง น้ำท่วมฮวงโหนำไปสู่กบฏโพกผ้าแดง)", "world"); } }),
  H(1351, "h_ayutthaya", () => {
    const regs = ["central", "west", "phet"].filter(notPlayer);
    if (!regs.includes("central")) { addDivergence(`ไม่มีอยุธยา เพราะที่ราบเจ้าพระยา${pOwns("central") ? "เป็นของ" : "เป็นเมืองขึ้นของ"}${S.nation}`); return; }
    spawnPolity({ id: "ayutthaya", name: "อยุธยา", type: "kingdom", milMult: 1.7, aggr: 1.0, faith: "buddhism", regions: regs, targets: ["yom", "tonle", "lanna", "chong", "coast", "tambra"] });
    log("พระเจ้าอู่ทองสถาปนากรุงศรีอยุธยา ค.ศ. 1351", "world");
  }),
];

/* ---------- Tai migration waves ---------- */
function taiWave(n, list, amount) {
  const mine = list.filter((r) => S.regions[r].owner === "P");
  list.filter((r) => S.regions[r].owner !== "P").forEach((r) => shiftEth(r, "tk", amount));
  if (n >= 3 && S.regions.kok.owner !== "P" && (S.polities[S.regions.kok.owner] || {}).type === "tribe") renameLocal("kok", "ngoenyang", "เงินยาง (ชาวไทยวน)", { type: "chiefdom", milMult: 1.3, aggr: 0.4, targets: ["lanna", "nan"] });
  if (n >= 3 && S.regions.lpb.owner !== "P" && (S.polities[S.regions.lpb.owner] || {}).type === "tribe") renameLocal("lpb", "muangsua", "เมืองซวา (ชาวไทลาว)", { type: "chiefdom", milMult: 1.2, aggr: 0.3 });
  if (au22_taiHome()) log(`ชาวไทระลอกที่ ${n} ใน${S.nation}อพยพจากกวางสี-ยูนนานลงใต้ตามลุ่มน้ำ ตั้งเมืองในหุบเขา ทำนาดำและใช้ระบบเหมืองฝาย`, "world");
  else log(`ชาวไทระลอกที่ ${n} อพยพจากกวางสี-ยูนนานลงตามลุ่มน้ำ ตั้งเมืองในหุบเขา ทำนาดำและใช้ระบบเหมืองฝาย`, "world");
  if (mine.length) queueEvent("tai_wave", { n, regions: mine, amount });
}

/* ---------- Decision events ---------- */
Object.assign(EV, {
  tai_wave: {
    title: (p) => `ชาวไทระลอกที่ ${p.n} มาถึง`,
    body: (p) => `ครอบครัวชาวไทหลายพันเดินทางลงมาถึง${p.regions.map(regName).join(" ") + (au22_taiHome() ? " จากกวางสี-ยูนนานซึ่งเป็นแผ่นดินของเราเอง" : "")} พวกเขาพูดภาษาตระกูลไท-กะได นับถือผีแถน มีระบบเหมืองฝายและการปกครองแบบเมือง นักภาษาศาสตร์เชื่อว่าชาวไทย้ายลงใต้ราวศตวรรษที่ 8–13 (ช่วงเวลาที่แน่นอนยังถกเถียง)`,
    choices: (p) => [
      { label: "ต้อนรับให้ตั้งรกรากทุกที่", hint: "ประชากรเพิ่ม ชาวไทในพื้นที่เพิ่ม กลมเกลียว −4 การค้า +3", act: () => { p.regions.filter((r) => S.regions[r].owner === "P").forEach((r) => shiftEth(r, "tk", p.amount)); if (!hasTech("irrigation")) S.player.progress.irrigation = (S.player.progress.irrigation || 0) + 80; return fx({ cohesion: -4, trade: 3, fac: { farmers: 5 } }) + " · ชาวไทนำความรู้เหมืองฝายมาด้วย"; } },
      { label: "ให้ตั้งเมืองเฉพาะชายแดน", hint: "ได้คนครึ่งหนึ่ง ภักดีในพื้นที่ชายแดน −5", act: () => { p.regions.filter((r) => r !== S.player.capital && S.regions[r].owner === "P").forEach((r) => { shiftEth(r, "tk", p.amount / 2); S.regions[r].loyalty = clamp(S.regions[r].loyalty - 5, 0, 100); }); return "ชาวไทตั้งเมืองตามชายแดน"; } },
      au22_taiHome() || au22_noForeignNb()
        ? { label: "ห้ามโยกย้ายถิ่น", hint: "ชอบธรรม +2 ชาวไทต้องอยู่ถิ่นเดิมในแผ่นดินของเรา", act: () => fx({ legit: 2 }) }
        : { label: "ปิดพรมแดน", hint: "ชอบธรรม +2 พวกเขาจะไปตั้งเมืองในดินแดนข้างเคียงแทน", act: () => { playerRegions().forEach((r) => MAP.adj[r.id].forEach((n) => { if (S.regions[n].owner !== "P") shiftEth(n, "tk", p.amount / 3); })); return fx({ legit: 2 }); } },
    ],
  },
  tai_lords: {
    title: (p) => `เจ้านายไทที่${regName(p.region)}ตั้งตัว`,
    body: (p) => `ในประวัติศาสตร์จริง ที่นี่คือจุดกำเนิด${p.name} ตอนนี้เป็นดินแดนของ${S.nation} แต่ขุนนางไทในพื้นที่มีกำลังมากขึ้นและอยากปกครองตนเอง`,
    choices: (p) => S.regions[p.region].owner !== "P" ? [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(p.region)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "ไม่มีอะไรต้องตัดสินใจ" }] : [
      { label: "ให้ปกครองตนเองเป็นรัฐ", hint: "ภักดีในพื้นที่ +20 รวมศูนย์ −3", act: () => { ensureProvinces(); detachRegion(p.region); newProvince([p.region], "rat", p.name); ensureProvinces(); S.regions[p.region].loyalty = clamp(S.regions[p.region].loyalty + 20, 0, 100); addDivergence(`${p.name}เกิดขึ้นเป็นรัฐปกครองตนเองภายใน${S.nation}`); return fx({ central: -3 }); } },
      { label: "แต่งตั้งเป็นขุนนางในราชสำนัก", hint: "อิทธิพล −8 กลมเกลียว +4 นักรบพอใจ", disabled: S.player.influence < 8, act: () => { S.player.influence -= 8; return fx({ cohesion: 4, fac: { warriors: 6, elders: -3 } }); } },
      { label: "ปราบให้ราบ", hint: "ภักดีในพื้นที่ −15 เหนื่อยล้าจากศึก +8 ชอบธรรม +2", act: () => { S.regions[p.region].loyalty = clamp(S.regions[p.region].loyalty - 15, 0, 100); return fx({ weariness: 8, legit: 2 }); } },
    ],
  },
  chamadevi: {
    title: () => "พระนางจามเทวีจากละโว้",
    body: () => {
      const legend = "ตำนานเล่าว่าราว ค.ศ. 663 พระนางจามเทวีเสด็จจากละโว้ขึ้นมาครองหริภุญชัย (ลำพูน) พร้อมพระสงฆ์ ช่าง และหมอ (นักประวัติศาสตร์บางส่วนเห็นว่าเป็นตำนานที่แต่งภายหลัง)";
      if (S.regions.lanna.owner === "P") return `${legend} ในแผ่นดินนี้ลุ่มปิงเป็นของ${S.nation} เจ้านายจาก${pOwns("central") ? "หัวเมืองทางใต้ของเราเอง" : "ที่ราบเจ้าพระยา"}ขึ้นมาขอตั้งวัดและชุมชนพุทธที่${regName("lanna")}`;
      if (alive("haripunchai")) return pOwns("central") ? `${legend} ในแผ่นดินนี้ละโว้เป็นของ${S.nation} เจ้านายที่ขึ้นไปครองหริภุญชัยจึงเป็นคนจากบ้านเมืองของเราเอง` : legend;
      return `ในประวัติศาสตร์จริง ${legend} แต่ในแผ่นดินนี้ลุ่มปิงอยู่ในมือของ${polName(S.regions.lanna.owner)} หริภุญชัยจึงไม่ได้เกิดขึ้น`;
    },
    choices: () => {
      if (S.regions.lanna.owner === "P") return [
        { label: "ต้อนรับให้ตั้งวัดและชุมชน", hint: "ปัญญา +3 ชอบธรรม +3 พุทธศาสนาเข้ามาในลุ่มปิง", act: () => { const r = S.regions.lanna; r.rels.buddhism = (r.rels.buddhism || 0) + 0.2; normRels(r); return fx({ wisdom: 3, legit: 3 }); } },
        { label: "ปฏิเสธ", hint: "หมอผีพอใจ", act: () => fx({ fac: { mediums: 5 } }) },
      ];
      if (!alive("haripunchai")) return [{ label: "รับทราบ", hint: "", act: () => "ลุ่มปิงยังไม่มีหริภุญชัย" }];
      return [
        { label: "ส่งทูตไปผูกไมตรี", hint: "ทรัพย์ −10 ไมตรีกับหริภุญชัย", disabled: S.player.treasury < 10, act: () => { S.player.treasury -= 10; if (S.polities.haripunchai) S.polities.haripunchai.rel += 25; return "หริภุญชัยตอบรับไมตรี"; } },
        { label: "เฝ้าดูไปก่อน", hint: "", act: () => "หริภุญชัยตั้งมั่นในลุ่มปิง" },
      ];
    },
  },
  angkor_envoy: {
    title: () => "ทูตจากเมืองพระนคร",
    body: (p) => `ราชทูตของพระเจ้า${p.ruler} มาถึงพร้อมช้างและเครื่องราชบรรณาการ เขมรอ้างว่ากษัตริย์คือเทวราชาผู้เป็นใหญ่เหนือทุกเมือง ต้องการให้${S.nation}ส่งต้นไม้เงินต้นไม้ทองและไพร่พลไปช่วยสร้างศาสนสถาน`,
    choices: () => !hist1_envoyOk() ? [{ label: "รับทราบ", hint: alive("angkor") ? "สถานะระหว่างเรากับพระนครเปลี่ยนไปแล้ว" : "พระนครล่มสลายไปแล้ว", act: () => "ทูตพระนครเดินทางกลับ" }] : [
      { label: "ยอมส่งบรรณาการ", hint: "เป็นเมืองขึ้น ชอบธรรม −8 ได้ช่างและความรู้การสร้างปราสาท", act: () => { S.player.tributeTo = "angkor"; S.polities.angkor.rel = 40; return fx({ legit: -8, knowledge: 60, trade: 4 }) + " · ส่งบรรณาการให้พระนคร"; } },
      { label: "ส่งเจ้านายไปอภิเษกเป็นพันธมิตร", hint: "ทรัพย์ −30 อิทธิพล −8 ไมตรีกับพระนคร +30", disabled: S.player.treasury < 30 || S.player.influence < 8, act: () => { S.player.treasury -= 30; S.player.influence -= 8; S.polities.angkor.rel = clamp(S.polities.angkor.rel + 30, -100, 100); return "เป็นพันธมิตรกับพระนคร"; } },
      { label: "ปฏิเสธอย่างไว้เชิง", hint: "ไมตรี −25 พระนครอาจยกทัพมา", act: () => { S.polities.angkor.rel = clamp(S.polities.angkor.rel - 25, -100, 100); delete S.cooldown.inv_angkor; return fx({ legit: 3 }); } },
    ],
  },
  chola_raid: {
    title: () => "โจฬะตีศรีวิชัย",
    body: () => "กองเรือของราเชนทรโจฬะจากอินเดียใต้ปล้นเมืองท่าของศรีวิชัยหลายสิบแห่ง จับกษัตริย์ศรีวิชัยไป เมืองท่าบนคาบสมุทรขาดเจ้านาย",
    choices: () => {
      const tgt = playerRegions().flatMap((r) => [...MAP.adj[r.id]]).find((n) => S.regions[n].owner === "srivijaya");
      const out = [];
      if (tgt) out.push({ label: `ยกทัพยึด${regName(tgt)}`, hint: `โอกาส ${pct(battleOdds(armyPower(), regionDefense(tgt)))}%`, act: () => forceAttack(tgt).msg });
      out.push({ label: "ส่งทูตไปค้าขายกับโจฬะ", hint: pPort() ? "การค้า +6 ติดต่ออินเดีย" : "ต้องมีเมืองติดทะเล", disabled: !pPort(), act: () => fx({ trade: 6, contact: "india" }) });
      out.push({ label: "อยู่เฉย", hint: "", act: () => "ปล่อยให้ศรีวิชัยฟื้นตัวเอง" });
      return out;
    },
  },
  lankawong: {
    title: () => "พระสงฆ์ลังกาวงศ์",
    body: () => `พระเจ้าปรากรมพาหุที่ 1 แห่งลังกาชำระสงฆ์ใหม่ (ค.ศ. 1165) พระสงฆ์ลังกาวงศ์เดินทางมาตามเมืองท่า${pPort() ? `จนถึง${pPort()}` : ` แล้วเดินทางบกขึ้นมาถึง${pCapName()}`} (ในประวัติศาสตร์จริง ต่อมาพุทธเถรวาทแบบนี้แพร่ไปพุกาม นครศรีธรรมราช และสุโขทัย)`,
    choices: () => [
      { label: "นิมนต์มาเผยแผ่", hint: "ปัญญา +3 การรับพุทธศาสนาง่ายขึ้น 15% นักบวชพอใจ", act: () => { S.player.flags.lanka = true; const cap = S.regions[S.player.capital]; cap.rels.buddhism = (cap.rels.buddhism || 0) + 0.1; normRels(cap); return fx({ wisdom: 3, fac: { clergy: 8 }, contact: "india" }); } },
      { label: "ไม่รับ", hint: "หมอผีพอใจ", act: () => fx({ fac: { mediums: 4 } }) },
    ],
  },
  mongol_envoy: {
    title: () => "ทูตมองโกลมาถึง",
    body: () => `ราชทูตของข่านมองโกลเรียกให้${S.nation}ส่งเจ้านายไปเฝ้าและส่งบรรณาการ มองโกลเพิ่งพิชิตอาณาจักรใหญ่หลายแห่ง แต่ทัพม้าของพวกเขาไม่คุ้นกับป่าร้อนชื้น (ในประวัติศาสตร์จริง ทัพมองโกลลำบากในเวียดนามและชวา และสุโขทัยส่งทูตไปหยวนหลายครั้ง)`,
    choices: () => {
      const m = alive("yuan") ? "yuan" : "mongol";
      if (!alive(m)) return [{ label: "รับทราบ", hint: "อำนาจมองโกลล่มสลายไปแล้ว", act: () => "ไม่มีทูตมาอีก" }];
      if (S.player.tributeTo === m || S.player.flags.yuanTribute) return [{ label: "ต้อนรับตามธรรมเนียม", hint: "เราส่งบรรณาการให้มองโกลอยู่แล้ว", act: () => "ทูตมองโกลรับเครื่องบรรณาการแล้วกลับไป" }];
      return [
        { label: "ส่งคณะทูตและบรรณาการ", hint: "ชอบธรรม −3 การค้า +5 มองโกลจะไม่บุก", act: () => { S.player.flags.yuanTribute = true; if (S.polities[m]) S.polities[m].rel = 60; return fx({ legit: -3, trade: 5, contact: "china" }); } },
        { label: "ตอบอย่างสุภาพแต่ไม่ไป", hint: "ไมตรี −30", act: () => { if (S.polities[m]) S.polities[m].rel = clamp(S.polities[m].rel - 30, -100, 100); return "ทูตมองโกลกลับไปมือเปล่า"; } },
        { label: "ประหารทูต", hint: "ชอบธรรม +6 นักรบพอใจ มองโกลจะยกทัพมาแก้แค้น", act: () => { if (S.polities[m]) { S.polities[m].rel = -100; delete S.cooldown["inv_" + m]; } const border = playerRegions().filter((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === m)); if (border.length) queueEvent("invasion", { polity: m, region: border[0].id }); return fx({ legit: 6, fac: { warriors: 8 } }); } },
      ];
    },
  },
  thai_script: {
    title: () => "ลายสือไท",
    body: () => alive("sukhothai") && !playerVassal("sukhothai")
      ? "จารึกพ่อขุนรามคำแหงบอกว่า ค.ศ. 1283 ทรงคิดลายสือไทจากอักษรเขมรโบราณ เขียนสระและวรรณยุกต์บนบรรทัดเดียวกัน (นักวิชาการบางส่วนสงสัยว่าจารึกทำขึ้นภายหลัง)"
      : `อาลักษณ์ชาวไทใน${S.nation}ลองดัดแปลงอักษรเขมรโบราณ เขียนสระและวรรณยุกต์บนบรรทัดเดียวกัน (ในประวัติศาสตร์จริง จารึกพ่อขุนรามคำแหงบอกว่าสุโขทัยคิดลายสือไทขึ้น ค.ศ. 1283)`,
    choices: () => hasTech("script")
      ? [{ label: "ปรับอักษรของเราให้เขียนเสียงวรรณยุกต์ได้", hint: "ปัญญา +4 กลมเกลียว +3", act: () => fx({ wisdom: 4, cohesion: 3 }) }, { label: "ใช้อักษรเดิม", hint: "", act: () => "ใช้อักษรเดิมต่อไป" }]
      : [{ label: alive("sukhothai") && !playerVassal("sukhothai") ? "รับลายสือไทมาใช้" : "ใช้อักษรไทที่ดัดแปลงขึ้น", hint: "ได้ตัวอักษรทันที ปัญญา +3", act: () => { grantTech("script"); return fx({ wisdom: 3 }); } }, { label: "ยังไม่ต้องการ", hint: "", act: () => "ยังไม่มีตัวอักษร" }],
  },
  islam_traders: {
    title: () => (alive("pasai") ? "พ่อค้ามุสลิมจากปาไซ" : "พ่อค้ามุสลิมมาถึง"),
    body: () => `พ่อค้าชาวอาหรับ เปอร์เซีย และคุชราตตั้งชุมชนตามเมืองท่า${alive("pasai") ? " สมุทรปาไซรับอิสลามเป็นรัฐแรกในภูมิภาค (ศิลาหลุมศพสุลต่าน ค.ศ. 1297)" : " (ในประวัติศาสตร์จริง สมุทรปาไซรับอิสลามเป็นรัฐแรกในภูมิภาค ค.ศ. 1297)"}${pPort() ? ` บางคนมาถึง${pPort()}` : ` บางคนเดินทางบกมาถึง${pCapName()}`}`,
    choices: () => [
      { label: pPort() ? "เปิดเมืองท่าให้ตั้งสุเหร่า" : "ให้ตั้งชุมชนและสุเหร่าในเมือง", hint: "การค้า +6 ติดต่อโลกอิสลาม (รับอิสลามได้)", act: () => fx({ trade: 6, contact: "arab" }) },
      { label: "ค้าขายได้แต่ห้ามเผยแผ่", hint: "การค้า +2 หมอผีพอใจ", act: () => fx({ trade: 2, fac: { mediums: 3 } }) },
    ],
  },
});
EV.ending = {
  title: (p) => `ค.ศ. ${DATA.CHAPTERS[p.ch].end}: ${DATA.CHAPTERS[p.ch].title}`,
  body: (p) => `${S.nation} เดินทางมาถึง${DATA.CHAPTERS[p.ch].era} ${DATA.CHAPTERS[p.ch].next}`,
  choices: (p) => [
    { label: "ดูรายงานเทียบประวัติศาสตร์จริง แล้วเล่นต่อ", hint: "", act: () => { advanceChapter(p.ch); UI_HOOKS.openReport && UI_HOOKS.openReport(); return "เปิดรายงาน"; } },
    { label: "เล่นต่อเลย", hint: DATA.CHAPTERS[p.ch].nextShort, act: () => { advanceChapter(p.ch); return "เล่นต่อ"; } },
  ],
};
function advanceChapter(ch) {
  if (typeof UI_HOOKS !== "undefined" && UI_HOOKS.snapshotReport && !(S.reports || []).some((r) => r.ch === ch)) UI_HOOKS.snapshotReport(ch);
  S.chapter = Math.max(S.chapter || 0, ch + 1); if (S.chapter >= DATA.CHAPTERS.length) S.sandbox = true; }

DATA.CHAPTERS = [
  { end: 600, title: "จบบทที่หนึ่ง", era: "ปลายยุคฟูนาน", next: "บทที่สองต่อทันที: ทวารวดี ศรีวิชัย เมืองพระนคร ชาวไทอพยพ และมองโกล ถึง ค.ศ. 1351", nextShort: "บทที่สองถึง ค.ศ. 1351", reportYear: 600 },
  { end: 1351, title: "จบบทที่สอง", era: "ยุคกำเนิดอยุธยา", next: "หลังจากนี้เล่นต่อแบบ sandbox ถึง ค.ศ. 2100 (เหตุการณ์ยุคอยุธยาและอาณานิคมจะมาใน v0.4–v0.5)", nextShort: "sandbox ถึง ค.ศ. 2100", reportYear: 1350 },
];

/* ---------- Merge into the timeline ---------- */
TIMELINE.forEach((h) => { if (TL_REPLACE[h.id]) h.run = TL_REPLACE[h.id]; });
TIMELINE.push(...TL_ADD);
TIMELINE.sort((a, b) => a.y - b.y);

/* ---------- Old saves: add new regions, skip history that is already past ---------- */
function migrateV3() {
  DATA.REGIONS.forEach((g, i) => {
    if (S.regions[g.id]) return;
    S.regions[g.id] = { id: g.id, pop: g.pop * 1000 * (S.year > 0 ? 3 : 1.5), eth: { ...g.eth }, rels: { phi: 1 }, owner: "t_" + g.id, loyalty: 60, bld: {}, custom: [], projs: [] };
    S.polities["t_" + g.id] = { id: "t_" + g.id, name: g.tribe, type: "tribe", color: polityColor(i), aggr: 0.1, rel: 0, tributeTo: null, alive: true, milMult: 1, faith: "phi", home: g.id };
  });
  TIMELINE.forEach((h) => { if (h.y < S.year && !S.fired[h.id]) S.fired[h.id] = true; });
  if (S.chapter === undefined) S.chapter = S.year >= 1351 ? 2 : S.year >= 600 ? 1 : 0;
  while (DATA.CHAPTERS[S.chapter] && S.year > DATA.CHAPTERS[S.chapter].end + 5) { S.fired["chap_" + S.chapter] = true; S.chapter++; }
}

/* ---------- audit 2: English for the new world-state-aware lines ---------- */
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "ไม่เป็นเช่นนั้น": "it did not happen",
  "ที่ราบฮวงโหเป็นของ${…}": "the Yellow River plain belongs to {1}",
  "ราชสำนักโจวย้ายไปลั่วหยาง อำนาจเสื่อมลง (ในประวัติศาสตร์จริง แคว้นต่างๆ แยกตัวในยุควสันตสารท)": "The Zhou court moves to Luoyang and its power fades (in real history the feudal states broke away in the Spring and Autumn period)",
  "ในประวัติศาสตร์จริง แผ่นดินจีนแตกเป็นแคว้นต่างๆ (ยุควสันตสารท) (ในแผ่นดินนี้${…})": "In real history China split into rival states (the Spring and Autumn period) (in this world {1})",
  "ในประวัติศาสตร์จริง จีนเข้าสู่ยุครณรัฐ สงครามใช้ทหารราบนับแสนและหน้าไม้ (ในแผ่นดินนี้${…})": "In real history China entered the Warring States period, with wars of hundreds of thousands of infantry and crossbows (in this world {1})",
  "แคว้นนะแห่งวะ (ญี่ปุ่น) ส่งทูตไป${…} ได้ตราประทับทองคำ": "The land of Na in Wa (Japan) sends envoys to {1} and receives a gold seal",
  "ราชินีฮิมิโกะแห่งยามาไตส่งทูตไป${…}": "Queen Himiko of Yamatai sends envoys to {1}",
  "ฮั่น": "the Han", "วุยก๊ก": "Cao Wei", "แผ่นดินจีน": "China", "แพ็กเจ": "Baekje", "ชาวเกาหลี": "Koreans", "ฮั่นใต้": "Southern Han",
  "${…}ส่งพระพุทธรูปและคัมภีร์ไปยามาโตะ": "{1} send Buddha images and scriptures to Yamato",
  "พระสงฆ์จาก${…}ของ${…}": "Monks from {1} in {2}",
  "โง เกวี๋ยนชนะทัพ${…}ที่แม่น้ำบักดั่ง เวียดนามเป็นอิสระจากจีนหลังพันปี": "Ngo Quyen defeats the {1} fleet on the Bach Dang River; Vietnam is free of China after a thousand years",
  "ราชวงศ์ถังล่มสลาย (ในประวัติศาสตร์จริง จีนแตกเป็นห้าราชวงศ์สิบอาณาจักร)": "The Tang dynasty falls (in real history China split into the Five Dynasties and Ten Kingdoms)",
  "จินยึดไคเฟิง จับจักรพรรดิซ่งสองพระองค์${…}": "The Jin take Kaifeng and capture two Song emperors{1}",
  "จินยึดดินแดนซ่งทางเหนือ${…}": "The Jin seize the Song's northern lands{1}",
  " ซ่งย้ายไปหางโจว": "; the Song move to Hangzhou", " ราชสำนักซ่งหนีลงใต้": "; the Song court flees south",
  "มองโกลพิชิตราชวงศ์จิน": "The Mongols conquer the Jin dynasty",
  "หยวนพิชิตซ่งใต้ที่ยาซาน": "The Yuan conquer the Southern Song at Yamen",
  "หยวนพิชิตซ่งใต้ที่ยาซาน${…}": "The Yuan conquer the Southern Song at Yamen{1}",
  " แต่แผ่นดินจีนส่วนใหญ่ยังเป็นของ${…}": ", but most of China still belongs to {1}",
  "กุบไลข่านประกาศตั้งราชวงศ์หยวนแม้ยังไม่ได้ครองแผ่นดินจีน (ในประวัติศาสตร์จริง หยวนครองจีนทั้งแผ่นดิน${…})": "Kublai Khan proclaims the Yuan dynasty without holding China (in real history the Yuan ruled all of China{1})",
  " ซึ่งในแผ่นดินนี้เป็นของ${…}": ", which in this world belongs to {1}",
  "หยวนเสื่อม โรคระบาดและการแย่งชิงบัลลังก์บั่นทอนอำนาจ (ในประวัติศาสตร์จริง น้ำท่วมฮวงโหนำไปสู่กบฏโพกผ้าแดง)": "The Yuan decline as plague and succession struggles sap their power (in real history Yellow River floods led to the Red Turban Rebellion)",
  "ในประวัติศาสตร์จริง ไดเวียดต้านทัพมองโกลได้ทั้งสามครั้ง (ค.ศ. 1258–1288) (ในแผ่นดินนี้มองโกลไม่มีพรมแดนติดไดเวียด)": "In real history Dai Viet threw back all three Mongol invasions (1258–1288) (in this world the Mongols do not border Dai Viet)",
  "พระเจ้าชัยวรมันที่ 7 ${…}สร้างนครธม บายน อโรคยศาลา 102 แห่ง และที่พักคนเดินทางตามถนนหลวง นับถือพุทธมหายาน": "Jayavarman VII {1}builds Angkor Thom, the Bayon, 102 hospitals and rest houses along the royal roads, and follows Mahayana Buddhism",
  "ขับจาม ": "drives out the Cham, ",
  "พระเจ้าชัยวรมันที่ 7 ฟื้นอำนาจเขมร นับถือพุทธมหายาน (ในประวัติศาสตร์จริง ทรงสร้างนครธมและบายนที่${…})": "Jayavarman VII restores Khmer power and follows Mahayana Buddhism (in real history he built Angkor Thom and the Bayon at {1})",
  "ในประวัติศาสตร์จริง ราเชนทรโจฬะจากอินเดียใต้ยกทัพเรือตีเมืองท่าของศรีวิชัยทั่วช่องแคบมะละกา (ในแผ่นดินนี้ไม่มีศรีวิชัย และ${…}เป็นของ${…})": "In real history Rajendra Chola of South India raided Srivijaya's ports across the Strait of Malacca (in this world there is no Srivijaya, and {1} belong to {2})",
  "ศรีวิชัยเสื่อมสลาย เหลือเพียงเมืองท่าที่แยกกัน (ในประวัติศาสตร์จริง สิงหัสส่าหรีจากชวายกทัพมาลายู)": "Srivijaya breaks up into separate ports (in real history Singhasari of Java sent the Pamalayu expedition)",
  "พ่อค้ามุสลิมตั้งชุมชนตามเมืองท่าช่องแคบมะละกา${…} (ในประวัติศาสตร์จริง สมุทรปาไซเป็นรัฐมุสลิมแห่งแรกในอุษาคเนย์)": "Muslim merchants settle in the ports of the Strait of Malacca{1} (in real history Samudera Pasai was the first Muslim state in Southeast Asia)",
  " รวมทั้ง${…}ของ${…}": ", including {1} of {2}",
  "${…} (ในประวัติศาสตร์จริง กุบไลข่านพิชิตอาณาจักรต้าหลี่${…})": "{1} (in real history Kublai Khan conquered the Dali kingdom{2})",
  "ทัพมองโกลมาประชิดพรมแดน${…}": "Mongol armies reach the border of {1}",
  "มองโกลแผ่อำนาจลงทางใต้": "The Mongols push south",
  "ชาวไทระลอกที่ ${…} ใน${…}อพยพจากกวางสี-ยูนนานลงใต้ตามลุ่มน้ำ ตั้งเมืองในหุบเขา ทำนาดำและใช้ระบบเหมืองฝาย": "Tai migration wave {1} within {2} moves south from Guangxi-Yunnan along the rivers, founding valley towns with transplanted rice and weir irrigation",
  " จากกวางสี-ยูนนานซึ่งเป็นแผ่นดินของเราเอง": " from Guangxi-Yunnan, which is our own land",
  "ห้ามโยกย้ายถิ่น": "Forbid the migration",
  "ชอบธรรม +2 ชาวไทต้องอยู่ถิ่นเดิมในแผ่นดินของเรา": "Legitimacy +2; the Tai must stay where they are in our land",
  "พระเจ้าปรากรมพาหุที่ 1 แห่งลังกาชำระสงฆ์ใหม่ (ค.ศ. 1165) พระสงฆ์ลังกาวงศ์เดินทางมาตามเมืองท่า${…} (ในประวัติศาสตร์จริง ต่อมาพุทธเถรวาทแบบนี้แพร่ไปพุกาม นครศรีธรรมราช และสุโขทัย)": "King Parakramabahu I of Lanka reforms the sangha (1165). Sinhalese monks travel along the ports{1} (in real history this Theravada later spread to Pagan, Nakhon Si Thammarat and Sukhothai)",
  "จนถึง${…}": " as far as {1}",
  " แล้วเดินทางบกขึ้นมาถึง${…}": " and then overland to {1}",
  "ราชทูตของข่านมองโกลเรียกให้${…}ส่งเจ้านายไปเฝ้าและส่งบรรณาการ มองโกลเพิ่งพิชิตอาณาจักรใหญ่หลายแห่ง แต่ทัพม้าของพวกเขาไม่คุ้นกับป่าร้อนชื้น (ในประวัติศาสตร์จริง ทัพมองโกลลำบากในเวียดนามและชวา และสุโขทัยส่งทูตไปหยวนหลายครั้ง)": "The Mongol khan's envoy demands that {1} send a prince to court and pay tribute. The Mongols have just conquered many great kingdoms, but their cavalry is unused to the humid jungle (in real history Mongol armies struggled in Vietnam and Java, and Sukhothai sent several missions to the Yuan)",
  "พ่อค้ามุสลิมมาถึง": "Muslim merchants arrive", "พ่อค้ามุสลิมจากปาไซ": "Muslim merchants from Pasai",
});
