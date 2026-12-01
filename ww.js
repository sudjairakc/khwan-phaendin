/* ขวัญแผ่นดิน — v0.6, chapters five and six (1914–1991): world wars, Japanese occupation,
 * decolonization, the Cold War, communist insurgency. Loaded after colonial.js.
 * Rulers stay fictional; real events are described in neutral, textbook terms. */
"use strict";

/* ---------- Helpers ---------- */
function setGovSource(id, why) {
  const P = S.player, o = govOpt("source", id); if (!o || P.gov.source === id) return "";
  const old = govOpt("source", P.gov.source).name;
  P.gov.source = id; P.govSince.source = S.year; P.govChanges++;
  P.ruler.title = P.ruler.gender === "f" ? o.title[1] : o.title[0];
  log(`${S.nation} เปลี่ยนจาก${old}เป็น${o.name}${why ? ` (${why})` : ""}`, "gov");
  return `เปลี่ยนเป็น${o.name}`;
}
function ww() { if (!S.player.ww) S.player.ww = { bloc: null, axis: false, freeThai: false, occupied: false, ally1: false, regained: [], insurgency: 0, amnesty: false }; return S.player.ww; }
/* Japan takes regions; remembers who held them so 1945 can give them back.
 * Returns the listed regions Japan now holds. `quiet`: the player already has a Japan event queued, so no extra invasion. */
function jpTake(regs, quiet) {
  if (!alive("japan")) return [];
  if (!S.ww2prev) S.ww2prev = {};
  const W = ww(), P = S.player;
  const friendly = W.axis || P.tributeTo === "japan" || W.repelled || (S.polities.japan.rel > 25) || (P.gwar && (P.gwar.allies || []).includes("japan")) || P.gpSkipJapan; // a great power settles 1941 through its own war choice
  const hit = regs.find((r) => S.regions[r] && S.regions[r].owner === "P");
  if (hit && !friendly && !quiet) { delete S.cooldown.inv_japan; queueEvent("invasion", { polity: "japan", region: hit }); }
  regs.forEach((rid) => {
    const r = S.regions[rid]; if (!r || r.owner === "P" || r.owner === "japan") return;
    const o = S.polities[r.owner]; if (o && o.tributeTo === "P") return;
    if (S.ww2prev[rid] === undefined) S.ww2prev[rid] = r.owner;
    transferRegion(rid, "japan", 25);
  });
  return regs.filter((r) => S.regions[r] && S.regions[r].owner === "japan");
}
/* v1.10 audit: world news that only claims what happened on this map */
function aud6_list(a) { a = a.filter(Boolean); return a.length <= 1 ? (a[0] || "") : a.length === 2 ? `${a[0]}และ${a[1]}` : `${a.slice(0, -1).join(" ")} และ${a[a.length - 1]}`; }
function aud6_news(ok, text, real) { log(ok ? text : `ในประวัติศาสตร์จริงปีนี้ ${real || text}`, "world"); }
/* rename a modern state, but never the player's vassal (it keeps the identity it has under the player) */
function aud6_rename(id, name, extra) { if (!alive(id) || playerVassal(id)) return false; rename(id, name, extra); return true; }
const aud6_has = (id, regs) => regs.some((r) => S.regions[r] && S.regions[r].owner === id);
const aud6_wasBrit = (r) => S.regions[r] && (S.regions[r].owner === "britain" || (S.ww2prev && S.ww2prev[r] === "britain"));
function aud6_korea() { return alive("nkorea") && alive("skorea"); }
/* regions the player took back in 1940–41 and still holds */
function aud6_gained() { return (ww().regained || []).filter((r) => S.regions[r] && S.regions[r].owner === "P"); }
/* the regional states that could found ASEAN with the player */
function aud6_aseanMembers() { return ["rattanakosin", "malaya", "indonesia", "ph"].filter((id) => alive(id)).map(polName); }
/* does polity a hold a region next to polity b? */
function aud6_touch(a, b) { return alive(a) && alive(b) && polityRegions(a).some((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === b)); }
/* ---------- v2 audit (agent 4): every 1900–1990 event reads the world as it is ---------- */
let au24_seaSet = null;
function au24_sea() { return au24_seaSet || (au24_seaSet = new Set(DATA.REGIONS.filter((r) => r.lat <= 23.5 && r.lon >= 92 && r.lon <= 141).map((r) => r.id))); }
/* independent states left in Southeast Asia: not us, not our vassals, not colonies, China or Japan, not tribes */
function au24_seaStates() {
  const sea = au24_sea(), out = [];
  Object.values(S.regions).forEach((r) => {
    if (!sea.has(r.id) || r.owner === "P" || out.includes(r.owner)) return;
    const p = S.polities[r.owner];
    if (!p || !p.alive || p.tributeTo === "P" || ["west", "china"].includes(p.tag) || p.id === "japan" || ["tribe", "chiefdom"].includes(p.type)) return;
    out.push(p.id);
  });
  const first = ["rattanakosin", "malaya", "indonesia", "ph"], rank = (id) => (first.includes(id) ? first.indexOf(id) : 9);
  return out.sort((a, b) => rank(a) - rank(b));
}
function au24_seaVassals() { const sea = au24_sea(); return vassals().filter((v) => polityRegions(v.id).some((r) => sea.has(r.id))).map((v) => v.id); }
function au24_names(ids) { const n = ids.map(polName); return n.length > 5 ? `${n.slice(0, 5).join(" ")} และอีก ${n.length - 5} รัฐ` : aud6_list(n); }
/* 1967: join ASEAN with real neighbours, or (no one left) found our own bloc through the diplomacy tab's organisation system */
function au24_aseanPlan() {
  const mates = au24_seaStates().filter((id) => id !== "nvietnam"), vas = au24_seaVassals();
  if (mates.length) return { mode: "join", mates, vas };
  const org = typeof dplOrg === "function" ? dplOrg() : null;
  if (org) return { mode: "org", mates, vas, org };
  const info = typeof dplFoundInfo === "function" ? dplFoundInfo() : null;
  if (info && info.founders.length >= 2 && typeof dplFound === "function") return { mode: "own", mates, vas, info };
  return { mode: "none", mates, vas };
}
function au24_orgName() { const n = typeof dplNames === "function" ? dplNames() : []; return n.find((x) => x.includes("อุษาคเนย์")) || n[0] || "ประชาคมอุษาคเนย์"; }
/* a great power fighting its own 1941–45 war (wars.js): gw_end settles it, not ww2_end / free_thai */
function au24_gpWar() { const g = S.player.gwar; return !!((g && g.start >= 1939) || ww().au24gp); }
function au24_markGp() { const g = S.player.gwar; if (g && g.start >= 1939) ww().au24gp = true; }
/* can Japan's army actually reach us in 1941? (by sea, or from Japanese-held / French Indochina next door) */
function au24_jpReach() { return pCoastRegs().length > 0 || playerRegions().some((r) => [...MAP.adj[r.id]].some((n) => ["japan", "france"].includes(S.regions[n].owner))); }
/* lands taken back in 1940–41 that France is still around in the region to claim */
function au24_claim() { return alive("france") ? aud6_gained() : []; }
/* A new nation takes over these regions (unless the player holds them) */
function nation(id, name, regs, extra) {
  const free = regs.filter((r) => S.regions[r] && S.regions[r].owner !== "P" && !((S.polities[S.regions[r].owner] || {}).tributeTo === "P"));
  if (!free.length) return [];
  spawnPolity(Object.assign({ id, name, type: "kingdom", milMult: 2.0, aggr: 0.15, faith: "buddhism", regions: free, tag: null }, extra || {}));
  const p = S.polities[id]; p.tag = (extra && extra.tag) || null; p.basePower = (extra && extra.basePower) || 0; p.tributeTo = null;
  return free;
}
function westRegs(ids, regs) { return regs.filter((r) => S.regions[r] && ids.includes(S.regions[r].owner)); }

/* ---------- Timeline 1914–1991 ---------- */
const TL_ADD4 = [
  H(1914, "h6_ww1", () => {
    const png = alive("germany") ? nation("aus_png", "ออสเตรเลีย (นิวกินี)", westRegs(["germany"], ["png"]), { tag: "west", basePower: 30, faith: "christian" }) : [];
    log(`สงครามโลกครั้งที่ 1 เริ่มในยุโรป${png.length ? " ออสเตรเลียยึดนิวกินีของเยอรมนี" : ""}${alive("japan") && notPlayer("shandong") ? " ญี่ปุ่นยึดชิงเต่าของเยอรมนี" : ""}`, "world");
  }),
  H(1917, "h6_ww1_join", () => { const g = S.player.gwar; if (!S.player.tributeTo && !ww().ally1 && !(g && g.start < 1919)) queueEvent("ww1_join", {}); }), // already fighting its own WW1 (wars.js): no second offer
  H(1918, "h6_flu", () => queueEvent("flu1918", {})),
  H(1919, "h6_versailles", () => { if (ww().ally1) queueEvent("versailles", {}); log("สนธิสัญญาแวร์ซาย ตั้งสันนิบาตชาติ", "world"); }),
  H(1922, "h6_ussr", () => { renamePolityOwning("russia", "ussr", "สหภาพโซเวียต", { basePower: 80, tag: "west", faith: "phi" }); if (S.polities.ussr) S.polities.ussr.basePower = 80; log("ตั้งสหภาพโซเวียต", "world"); }),
  H(1924, "h6_mpr", () => aud6_rename("mongolia", "สาธารณรัฐประชาชนมองโกเลีย", { faith: "phi" })),
  H(1929, "h6_depression", () => queueEvent("depression", {})),
  H(1931, "h6_manchuria", () => { const got = jpTake(["manchu", "liaoxi"]); aud6_news(got.length, "ญี่ปุ่นยึดแมนจูเรีย ตั้งรัฐหุ่นเชิดแมนจูกัว"); }),
  H(1932, "h6_revolution", () => {
    const src = S.player.gov.source; if (!["athens", "rome", "liberal", "party"].includes(src) && S.player.wisdom >= 25) queueEvent("revolution1932", {});
    if (alive("rattanakosin")) log(`การปฏิวัติ 24 มิถุนายน 1932 (พ.ศ. 2475) ใน${polName("rattanakosin")} คณะราษฎรเปลี่ยนเป็นระบอบรัฐธรรมนูญ`, "world");
    else log("ในประวัติศาสตร์จริงปีนี้ คณะราษฎรเปลี่ยนการปกครองสยามเป็นระบอบรัฐธรรมนูญ (24 มิถุนายน 1932, พ.ศ. 2475)", "world");
  }),
  H(1937, "h6_china_war", () => {
    const got = jpTake(["hebei", "shanxi", "shandong", "henan", "jiangnan", "zhejiang", "anhui"]);
    const cities = [got.includes("hebei") && "ปักกิ่ง", got.includes("jiangnan") && "เซี่ยงไฮ้และหนานจิง"].filter(Boolean);
    const retreat = alive("roc") && S.regions.sichuan && S.regions.sichuan.owner === "roc" ? " รัฐบาลจีนถอยไปฉงชิ่ง" : "";
    aud6_news(got.length, `สงครามจีน-ญี่ปุ่น ญี่ปุ่นยึด${cities.length ? cities.join(" ") : "ภาคเหนือและภาคตะวันออกของจีน"}${retreat}`, "สงครามจีน-ญี่ปุ่น ญี่ปุ่นยึดปักกิ่ง เซี่ยงไฮ้ และหนานจิง รัฐบาลจีนถอยไปฉงชิ่ง");
  }),
  H(1938, "h6_canton", () => { jpTake(["guangdong", "hubei"]); }),
  H(1939, "h6_thailand", () => aud6_rename("rattanakosin", "ประเทศไทย")),
  H(1950, "h6_consolidate", () => consolidate(1800)),
  H(1939, "h6_ww2", () => log(alive("rattanakosin") && polName("rattanakosin") === "ประเทศไทย" ? "สงครามโลกครั้งที่ 2 เริ่มในยุโรป สยามเปลี่ยนชื่อเป็นประเทศไทย" : "สงครามโลกครั้งที่ 2 เริ่มในยุโรป (ในประวัติศาสตร์จริง สยามเปลี่ยนชื่อเป็นประเทศไทยในปีเดียวกัน)", "world")),
  H(1940, "h6_france_falls", () => {
    if (S.polities.france) S.polities.france.basePower = 18;
    if (S.polities.voc) S.polities.voc.basePower = 15;
    log(`ฝรั่งเศสและเนเธอร์แลนด์แพ้เยอรมนี${alive("japan") && aud6_has("france", ["redriver", "thanh"]) ? " ญี่ปุ่นเข้าอินโดจีนตอนเหนือ" : ""}`, "world");
    const C = S.player.colonial; if (C && C.lost.some((x) => S.regions[x.r].owner === "france") && !S.player.tributeTo) queueEvent("franco_thai", {});
  }),
  H(1941, "h6_pacific", () => {
    const P = S.player;
    const ask = alive("japan") && !P.tributeTo && !P.gpSkipJapan && playerRegions().some((r) => DATA.THAI_LAND.includes(r.id) || MAP.coastal[r.id]) && au24_jpReach(); // an inland realm Japan cannot reach is not asked for passage
    if (ask) queueEvent("japan1941", {}); // the event itself is the player's encounter with Japan, so no second invasion event
    const got = jpTake(["redriver", "thanh", "kelantan", "kedah", "luzon"], ask);
    const siamCoast = alive("rattanakosin") && polityRegions("rattanakosin").some((r) => MAP.coastal[r.id]);
    const where = [(got.includes("kelantan") || got.includes("kedah")) && "มลายู", got.includes("luzon") && "ฟิลิปปินส์", ask && pCoastRegs().length ? `ชายฝั่งของ${S.nation}` : siamCoast && `ชายฝั่ง${polName("rattanakosin")}`];
    aud6_news(alive("japan"), `8 ธันวาคม 1941 ญี่ปุ่นโจมตีเพิร์ลฮาร์เบอร์${aud6_list(where) ? ` ยกพลขึ้นบกที่${aud6_list(where)}` : ""}`, "8 ธันวาคม 1941 ญี่ปุ่นโจมตีเพิร์ลฮาร์เบอร์ ยกพลขึ้นบกที่มลายู ฟิลิปปินส์ และชายฝั่งไทย");
  }),
  H(1942, "h6_south", () => {
    const burma = ["pegu", "mon", "tenas", "pyu", "shan", "kachin"], indo = ["westjava", "eastjava", "palembang", "minang", "aceh", "kalsel", "kutai", "sulawesi", "nusa", "moluccas"];
    const got = jpTake(["johor", "visayas", "mindanao", ...indo, "sarawak", "sabah", ...burma, "champa", "kauthara", "highland", "delta", "dongnai", "papua_w"]);
    const where = [got.includes("johor") && "สิงคโปร์", indo.some((r) => got.includes(r)) && "หมู่เกาะอินโดนีเซีย", burma.some((r) => got.includes(r)) && "พม่า"];
    const britOut = burma.some((r) => got.includes(r) && S.ww2prev[r] === "britain") ? " อังกฤษถอยไปอินเดีย" : "";
    aud6_news(aud6_list(where), `ญี่ปุ่นยึด${aud6_list(where)}${britOut}`, "ญี่ปุ่นยึดสิงคโปร์ หมู่เกาะอินโดนีเซีย และพม่า อังกฤษถอยไปอินเดีย");
    au24_markGp();
    if (ww().axis && !ww().freeThai && alive("japan") && !au24_gpWar()) queueEvent("free_thai", {});
  }),
  H(1944, "h6_turn", () => {
    if (alive("japan")) S.polities.japan.milMult = 2.2;
    au24_markGp();
    const burma = aud6_has("japan", ["pyu", "pegu", "mon", "tenas", "shan", "kachin", "arakan"]);
    aud6_news(alive("japan"), burma ? "ญี่ปุ่นแพ้ที่อิมผาลและทะเลฟิลิปปิน" : "ญี่ปุ่นแพ้ที่ทะเลฟิลิปปิน (ในประวัติศาสตร์จริงแพ้ที่อิมผาลชายแดนพม่าด้วย)", "ญี่ปุ่นแพ้ที่อิมผาลและทะเลฟิลิปปิน");
  }),
  H(1945, "h6_ww2_end", () => {
    const prev = S.ww2prev || {};
    const jp = alive("japan");
    Object.keys(prev).forEach((rid) => {
      const r = S.regions[rid]; if (!r || r.owner !== "japan") return;
      const back = prev[rid];
      if (back === "P") { transferRegion(rid, "P", 40); return; }
      if (S.polities[back]) { S.polities[back].alive = true; transferRegion(rid, back, 30); } else dissolvePolityRegion(rid);
    });
    if (alive("japan")) {
      ["goguryeo"].forEach((r) => { if (S.regions[r].owner === "japan") nation("nkorea", "เกาหลีเหนือ", [r], { faith: "phi", milMult: 2.4 }); });
      ["hangang", "baekje", "silla"].filter((r) => S.regions[r].owner === "japan").forEach((r) => nation("skorea", "เกาหลีใต้", [r], { faith: "phi" }));
      ["taiwan", "liaodong", "manchu", "liaoxi"].filter((r) => S.regions[r].owner === "japan").forEach((r) => { if (alive("roc")) spawnPolity({ id: "roc", name: S.polities.roc.name, regions: [r] }); });
      if (S.regions.primorye.owner !== "P" && alive("ussr")) spawnPolity({ id: "ussr", name: "สหภาพโซเวียต", regions: ["primorye"] });
      Object.assign(S.polities.japan, { name: "ญี่ปุ่น (หลังสงคราม)", milMult: 1.0, aggr: 0, tag: null });
    }
    if (S.player.tributeTo === "japan") S.player.tributeTo = null;
    if (au24_gpWar()) { const W = ww(); W.bloc = null; W.occupied = false; } // gw_end already settles a great power's own war
    else queueEvent("ww2_end", {});
    const home = ["kyushu", "kinai"].some((r) => S.regions[r] && S.regions[r].owner === "japan");
    log(`${jp ? (home ? "ญี่ปุ่นยอมแพ้หลังระเบิดปรมาณูที่ฮิโรชิมาและนางาซากิ " : "ญี่ปุ่นยอมแพ้ (ในประวัติศาสตร์จริงหลังระเบิดปรมาณูที่ฮิโรชิมาและนางาซากิ) ") : ""}สงครามโลกครั้งที่ 2 จบ${aud6_korea() ? " เกาหลีถูกแบ่งที่เส้นขนานที่ 38" : ""}`, "world");
  }),
  H(1946, "h6_philippines", () => { const ph = nation("ph", "ฟิลิปปินส์", westRegs(["usa"], ["luzon", "visayas", "mindanao"]), { faith: "christian" }); aud6_news(ph.length, "ฟิลิปปินส์ได้เอกราชจากสหรัฐฯ"); }),
  H(1946, "h6_indochina_war", () => aud6_news(aud6_has("france", ["redriver", "thanh", "champa", "kauthara", "highland", "dongnai", "delta"]), "สงครามอินโดจีนครั้งที่ 1 เวียดมินห์รบกับฝรั่งเศส (ค.ศ. 1946–1954)")),
  H(1947, "h6_india", () => { nation("india", "อินเดีย", westRegs(["britain"], ["manipur"]), { faith: "brahman", milMult: 2.2 }); nation("pakistan", "ปากีสถาน (ตะวันออก)", westRegs(["britain"], ["bengal"]).concat(["bengal"].filter((r) => (S.polities[S.regions[r].owner] || {}).type === "tribe")), { faith: "islam" }); log("อินเดียและปากีสถานได้เอกราช", "world"); }),
  H(1948, "h6_burma", () => { const b = nation("burma", "สหภาพพม่า", westRegs(["britain"], ["pyu", "pegu", "mon", "tenas", "shan", "kachin", "arakan"]), { milMult: 2.2 }); aud6_news(b.length, "พม่าได้เอกราชจากอังกฤษ ชนกลุ่มน้อยหลายกลุ่มเริ่มจับอาวุธ"); }),
  H(1949, "h6_prc", () => {
    const tw = S.regions.taiwan.owner === "roc", had = alive("roc");
    if (had) renamePolityOwning("roc", "prc", "สาธารณรัฐประชาชนจีน", { type: "empire", milMult: 2.8, aggr: 0.3, tag: "china", faith: "phi" });
    if (tw && alive("prc")) nation("roc", "สาธารณรัฐจีน (ไต้หวัน)", ["taiwan"], { tag: "china", milMult: 2.2 });
    aud6_news(had && alive("prc"), `พรรคคอมมิวนิสต์จีนชนะสงครามกลางเมือง เหมา เจ๋อตงประกาศตั้งสาธารณรัฐประชาชนจีน${alive("roc") ? " รัฐบาลก๊กมินตั๋งถอยไปไต้หวัน" : ""}`, "พรรคคอมมิวนิสต์จีนชนะสงครามกลางเมือง เหมา เจ๋อตงประกาศตั้งสาธารณรัฐประชาชนจีน รัฐบาลก๊กมินตั๋งถอยไปไต้หวัน");
  }),
  H(1949, "h6_indonesia", () => { const id = nation("indonesia", "อินโดนีเซีย", westRegs(["voc"], ["westjava", "eastjava", "palembang", "minang", "aceh", "kalsel", "kutai", "sulawesi", "nusa", "moluccas"]), { faith: "islam", milMult: 2.2 }); aud6_news(id.length, "อินโดนีเซียได้เอกราชหลังสงครามกับเนเธอร์แลนด์"); }),
  H(1950, "h6_korea_war", () => {
    if (!S.player.tributeTo) queueEvent("cold_war_bloc", {});
    if (alive("prc") && S.regions.tibet.owner !== "P") spawnPolity({ id: "prc", name: S.polities.prc.name, regions: ["tibet", "kham", "qinghai"].filter((r) => notPlayer(r)) });
    log(`${aud6_korea() ? "สงครามเกาหลี (ค.ศ. 1950–1953)" : "ในประวัติศาสตร์จริงปีนี้สงครามเกาหลีระเบิด (ค.ศ. 1950–1953)"}${alive("prc") && S.regions.tibet.owner === "prc" ? " จีนส่งทหารเข้าทิเบต" : ""}`, "world");
  }),
  H(1953, "h6_laos_cambodia", () => {
    const la = nation("laos", "ราชอาณาจักรลาว", westRegs(["france"], ["lpb", "xieng", "vte", "champasak"]));
    let kh = false;
    if (alive("angkor") && S.polities.angkor.tributeTo === "france") { Object.assign(S.polities.angkor, { tributeTo: null, name: "ราชอาณาจักรกัมพูชา" }); kh = true; }
    if (nation("cambodia", "ราชอาณาจักรกัมพูชา", westRegs(["france"], ["tonle", "kampong"])).length) kh = true;
    const nm = [la.length && "ลาว", kh && "กัมพูชา"].filter(Boolean);
    aud6_news(nm.length, `${nm.join("และ")}ได้เอกราชจากฝรั่งเศส`, "ลาวและกัมพูชาได้เอกราชจากฝรั่งเศส");
  }),
  H(1954, "h6_dienbienphu", () => {
    const north = ["redriver", "thanh"], south = ["champa", "kauthara", "highland", "dongnai", "delta"];
    const fr = aud6_has("france", north.concat(south));
    const nv = nation("nvietnam", "เวียดนามเหนือ", westRegs(["france", "nguyen"], north), { milMult: 2.6, faith: "phi" });
    const sv = nation("svietnam", "เวียดนามใต้", westRegs(["france", "nguyen"], south), { milMult: 1.8 });
    const split = nv.length && sv.length ? "เวียดนามถูกแบ่งที่เส้นขนานที่ 17" : nv.length ? "ตั้งเวียดนามเหนือ" : "ตั้งเวียดนามใต้";
    aud6_news(nv.length || sv.length, `${fr ? "ฝรั่งเศสแพ้ที่เดียนเบียนฟู " : ""}${split} ตั้งองค์การสนธิสัญญาป้องกันเอเชียตะวันออกเฉียงใต้ (SEATO)`, "ฝรั่งเศสแพ้ที่เดียนเบียนฟู เวียดนามถูกแบ่งที่เส้นขนานที่ 17 ตั้งองค์การสนธิสัญญาป้องกันเอเชียตะวันออกเฉียงใต้ (SEATO)");
  }),
  H(1955, "h6_bandung", () => aud6_news(alive("indonesia") && S.regions.westjava && S.regions.westjava.owner === "indonesia", "การประชุมบันดุง ประเทศเอเชีย-แอฟริกาตั้งแนวทางไม่ฝักใฝ่ฝ่ายใด", "การประชุมบันดุงในอินโดนีเซีย ประเทศเอเชีย-แอฟริกาตั้งแนวทางไม่ฝักใฝ่ฝ่ายใด")),
  H(1957, "h6_malaya", () => { const m = nation("malaya", "สหพันธรัฐมาลายา", westRegs(["britain"], ["johor", "kedah", "kelantan"]), { faith: "islam" }); aud6_news(m.length, "มาลายาได้เอกราชจากอังกฤษ"); }),
  H(1962, "h6_newin", () => { aud6_rename("burma", "พม่า (รัฐบาลทหารเนวิน)"); }),
  H(1963, "h6_malaysia", () => { const ok = alive("malaya"); if (ok) { spawnPolity({ id: "malaya", name: "มาเลเซีย", regions: westRegs(["britain"], ["sabah", "sarawak"]) }); S.polities.malaya.name = "มาเลเซีย"; } aud6_news(ok, "ตั้งมาเลเซีย (ในประวัติศาสตร์จริงสิงคโปร์แยกตัวออกไป ค.ศ. 1965)", "ตั้งมาเลเซีย สิงคโปร์แยกตัว ค.ศ. 1965"); }),
  H(1965, "h6_vietnam_war", () => { const war = alive("nvietnam") && !playerVassal("nvietnam"); if (war && ww().bloc === "west" && !S.player.tributeTo) queueEvent("us_bases", {}); aud6_news(war, "สหรัฐฯ ส่งทหารรบในเวียดนาม"); }),
  H(1967, "h6_asean", () => {
    const K = au24_aseanPlan(), free = !S.player.tributeTo && ww().bloc !== "east";
    if (K.mode === "join") {
      if (free) queueEvent("asean", {});
      if (K.mates.length < 2 && !free) { log("ในประวัติศาสตร์จริงปีนี้ ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน", "world"); return; }
      const here = K.mates.length >= 2 ? `${au24_names(K.mates)}ร่วมกันตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้ (อาเซียน)` : `${polName(K.mates[0])}เสนอตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้ (อาเซียน)`;
      log(free ? `${here} และเชิญ${S.nation}ร่วมก่อตั้ง (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)` : `${here} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)`, "world");
      return;
    }
    // no independent neighbour is left in Southeast Asia: no ASEAN to join (the "own" case offers our own bloc instead)
    if (K.mode === "own" && free) queueEvent("asean", {});
    const who = K.vas.length ? `${S.nation}และเมืองบริวาร` : S.nation, org = K.mode === "org" ? ` ${K.org.name}ของ${S.nation}เป็นเวทีของภูมิภาคแทน` : "";
    log(`ทั่วอุษาคเนย์ไม่เหลือรัฐเอกราชอื่นนอกจาก${who} จึงไม่มีการตั้งอาเซียน${org} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)`, "world");
  }),
  H(1969, "h6_papua", () => { nation("indonesia", "อินโดนีเซีย", westRegs(["voc"], ["papua_w", "papua"]), { faith: "islam" }); }),
  H(1972, "h6_okinawa", () => { if (alive("japan") && notPlayer("ryukyu")) spawnPolity({ id: "japan", name: S.polities.japan.name, regions: ["ryukyu"] }); }),
  H(1973, "h6_oil", () => { queueEvent("oil_shock", {}); if (["junta"].includes(S.player.gov.source) && S.player.wisdom >= 45) queueEvent("student_uprising", {}); }),
  H(1970, "h6_decolonize", () => decolonizeRest()),
  H(1985, "h6_decolonize2", () => decolonizeRest()),
  H(1975, "h6_domino", () => {
    const unify = alive("nvietnam");
    if (unify) { spawnPolity({ id: "nvietnam", name: "สาธารณรัฐสังคมนิยมเวียดนาม", regions: regsOf(["svietnam", "nguyen", "daiviet"]) }); S.polities.nvietnam.name = "สาธารณรัฐสังคมนิยมเวียดนาม"; S.polities.nvietnam.aggr = 0.3; }
    const saigon = unify && S.regions.dongnai.owner === "nvietnam";
    const laRed = aud6_rename("laos", "สาธารณรัฐประชาธิปไตยประชาชนลาว");
    const khRed = alive("cambodia") ? aud6_rename("cambodia", "กัมพูชาประชาธิปไตย (เขมรแดง)") : aud6_rename("angkor", "กัมพูชาประชาธิปไตย (เขมรแดง)");
    nation("png_state", "ปาปัวนิวกินี", westRegs(["aus_png"], ["png"]), { faith: "christian" });
    const src = [laRed && "ลาว", khRed && "กัมพูชา", unify && !playerVassal("nvietnam") && "เวียดนาม"].filter(Boolean);
    const near = ["nvietnam", "laos", "cambodia", "angkor"].some((id) => alive(id) && playerBorders(id)) || pCoastRegs().length > 0;
    if (!S.player.tributeTo && src.length && near) queueEvent("refugees", { src });
    const parts = [saigon ? "ไซ่ง่อนแตก เวียดนามรวมเป็นสังคมนิยม" : unify ? "เวียดนามเหนือรวมเวียดนามเป็นสังคมนิยม" : null, laRed || khRed ? `${aud6_list([laRed && "ลาว", khRed && "กัมพูชา"])}เปลี่ยนเป็นคอมมิวนิสต์` : null, khRed ? "เขมรแดงทำให้คนตายราว 1.5–2 ล้านคน" : null].filter(Boolean);
    aud6_news(parts.length, parts.join(" "), "ไซ่ง่อนแตก เวียดนามรวมเป็นสังคมนิยม ลาวและกัมพูชาเปลี่ยนเป็นคอมมิวนิสต์ เขมรแดงทำให้คนตายราว 1.5–2 ล้านคน");
  }),
  H(1979, "h6_cambodia_viet", () => {
    const kr = alive("nvietnam") ? ["cambodia", "angkor"].filter((id) => alive(id) && /เขมรแดง/.test(S.polities[id].name) && aud6_rename(id, "สาธารณรัฐประชาชนกัมพูชา (เวียดนามหนุน)")) : [];
    aud6_news(kr.length, `เวียดนามบุกกัมพูชาล้มเขมรแดง${aud6_touch("prc", "nvietnam") && S.polities.prc.tributeTo !== "P" ? " จีนตีเวียดนามตอนเหนือเพื่อสั่งสอน" : ""}`, "เวียดนามบุกกัมพูชาล้มเขมรแดง จีนตีเวียดนามตอนเหนือเพื่อสั่งสอน");
  }),
  H(1980, "h6_amnesty", () => { if (ww().insurgency > 0 && !ww().amnesty) queueEvent("amnesty", {}); }),
  H(1985, "h6_plaza", () => { if (!S.player.tributeTo && ww().bloc !== "east") queueEvent("fdi_boom", {}); aud6_news(alive("japan"), "ข้อตกลงพลาซา เงินเยนแข็ง ทุนญี่ปุ่นไหลเข้าอุษาคเนย์ (เสือเศรษฐกิจเอเชีย)"); }),
  H(1986, "h6_edsa", () => {
    aud6_rename("prc", "สาธารณรัฐประชาชนจีน (ปฏิรูปเปิดประเทศ)");
    const parts = [alive("ph") && "การปฏิวัติพลังประชาชนในฟิลิปปินส์", alive("prc") && (S.polities.prc.tributeTo === "P" ? `จีนซึ่งเป็นเมืองขึ้นของ${S.nation}เปิดประเทศ` : "จีนเปิดประเทศตามแนวเติ้ง เสี่ยวผิง"), alive("nvietnam") && "เวียดนามเริ่มโด๋ยเม้ย"].filter(Boolean);
    aud6_news(parts.length, parts.join(" "), "การปฏิวัติพลังประชาชนในฟิลิปปินส์ จีนเปิดประเทศตามแนวเติ้ง เสี่ยวผิง เวียดนามเริ่มโด๋ยเม้ย");
  }),
  H(1988, "h6_8888", () => { const ok = aud6_rename("burma", "พม่า (สภาฟื้นฟูกฎหมายและระเบียบแห่งรัฐ)"); aud6_news(ok, "การลุกฮือ 8888 ในพม่าถูกปราบ"); }),
  H(1991, "h6_ussr_end", () => { renamePolityOwning("ussr", "russia2", "รัสเซีย", { basePower: 50 }); if (S.polities.russia2) S.polities.russia2.basePower = 50; aud6_rename("mongolia", "มองโกเลีย (ประชาธิปไตย)"); log("สหภาพโซเวียตล่มสลาย สงครามเย็นจบ", "world"); }),
];
/* Whatever colonies are left go to the independent neighbour, or become a new state */
function decolonizeRest() {
  const colonial = (id) => { const p = S.polities[id]; return p && p.tag === "west" && !["ussr", "russia2", "russia"].includes(id); };
  let moved = 0;
  for (let pass = 0; pass < 3; pass++) {
    Object.values(S.regions).forEach((r) => {
      if (!colonial(r.owner)) return;
      const cnt = {};
      MAP.adj[r.id].forEach((n) => { const o = S.regions[n].owner; if (o !== "P" && !colonial(o) && S.polities[o] && S.polities[o].alive) cnt[o] = (cnt[o] || 0) + 1; });
      const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      if (best) { transferRegion(r.id, best, 45); moved++; } else if (pass === 2) { dissolvePolityRegion(r.id); moved++; }
    });
  }
  if (moved) log("อาณานิคมที่เหลือได้เอกราชหรือรวมกับเพื่อนบ้าน", "world");
}
/* Old kingdoms that history left behind fold into the modern state next door */
const KEEP_OLD = new Set(["japan", "angkor", "joseon", "mongolia", "tibet13", "rattanakosin", "thonburi", "lanxang", "lpb_k", "cps_k", "ryukyu_k"]);
function consolidate(cutYear) {
  const legacy = (id) => { const p = S.polities[id]; return p && id !== "P" && !p.tag && !KEEP_OLD.has(id) && !(p.born >= cutYear); };
  for (let pass = 0; pass < 3; pass++) {
    Object.values(S.polities).forEach((p) => {
      if (!p.alive || !legacy(p.id) || p.tributeTo === "P") return;
      polityRegions(p.id).forEach((r) => {
        const cnt = {};
        MAP.adj[r.id].forEach((n) => { const o = S.regions[n].owner; if (o !== "P" && !legacy(o) && S.polities[o] && S.polities[o].alive) cnt[o] = (cnt[o] || 0) + 1; });
        const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
        if (best) transferRegion(r.id, best, 45);
      });
    });
  }
}
function dissolvePolityRegion(rid) { const nid = "t_" + rid; spawnPolity({ id: nid, name: REG[rid].tribe, type: "chiefdom", regions: [rid], aggr: 0.1, milMult: 1.5 }); S.polities[nid].home = rid; }

/* ---------- Cold War insurgency (ticked by the engine) ---------- */
function coldWarTick(dt) {
  if (S.year < 1960 || S.year > 1990) return;
  const P = S.player, W = ww();
  if (P.tributeTo || W.amnesty || S.cooldown.insurgency) return;
  const regs = playerRegions().filter((r) => r.id !== P.capital);
  if (!regs.length) return;
  let p = 0.05 * (1 - P.wisdom / 160) * (P.factions.farmers.s < 45 ? 1.6 : 0.7) * (W.bloc === "east" ? 0.15 : 1) * (P.gov.source === "party" ? 0.3 : 1);
  if (chance(p, dt)) { S.cooldown.insurgency = S.year + 7; W.insurgency++; queueEvent("communist_insurgency", { region: regs.sort((a, b) => a.loyalty - b.loyalty)[0].id }); }
  if (W.bloc === "east" && !S.cooldown.cia && chance(0.02, dt)) { S.cooldown.cia = S.year + 15; S.cooldown.coup = 0; queueEvent("coup", { faction: "warriors" }); log("นายทหารที่ได้รับการหนุนจากต่างชาติพยายามยึดอำนาจ", "bad"); }
}

/* ---------- Events ---------- */
Object.assign(EV, {
  ww1_join: {
    title: () => "สงครามโลกครั้งที่ 1",
    body: () => "สหรัฐฯ เพิ่งประกาศสงครามกับเยอรมนี ในประวัติศาสตร์จริงสยามประกาศเข้าร่วมฝ่ายสัมพันธมิตรใน ค.ศ. 1917 ส่งทหารอาสาไปฝรั่งเศส แล้วใช้ที่นั่งในที่ประชุมสันติภาพแก้สนธิสัญญาไม่เป็นธรรม",
    choices: () => [
      { label: "เข้าร่วมฝ่ายสัมพันธมิตร ส่งทหารอาสาไปยุโรป", hint: "ชอบธรรม +6 ประชากร −0.2% ได้ที่นั่งในการประชุมสันติภาพ", act: () => { ww().ally1 = true; ww().bloc = "allies"; return fx({ legit: 6, popPct: -0.2, contact: "west" }); } },
      { label: "เป็นกลาง ค้าขายกับทุกฝ่าย", hint: "การค้า +5 ทรัพย์ +20", act: () => fx({ trade: 5, treasury: 20 }) },
    ],
  },
  flu1918: {
    title: () => "ไข้หวัดใหญ่สเปน",
    body: () => `ไข้หวัดใหญ่ระบาดทั่วโลก คนตายราว 50 ล้านคน โรคมาถึง${pCapName()}ตามเส้นทางการค้าและทางรถไฟ (ในประวัติศาสตร์จริง สยามมีผู้ป่วยกว่า 2 ล้านและตายราว 80,000 คน)`,
    choices: () => [
      { label: "ปิดโรงเรียน ห้ามชุมนุม ตั้งสุขศาลา", hint: `การค้า −4 ประชากร −${(1.5 * epi()).toFixed(1)}%`, act: () => fx({ trade: -4, popPct: -1.5 * epi() }) },
      { label: "ปล่อยให้ผ่านไป", hint: `ประชากร −${(3 * epi()).toFixed(1)}%`, act: () => fx({ popPct: -3 * epi() }) },
    ],
  },
  versailles: {
    title: () => "ที่ประชุมสันติภาพแวร์ซาย",
    body: () => (colState().treaties > 0 ? "ในฐานะชาติผู้ชนะ ผู้แทนของเราขอให้มหาอำนาจยกเลิกสิทธิสภาพนอกอาณาเขตและภาษีขาเข้าต่ำ (ในประวัติศาสตร์จริง สหรัฐฯ ยอมก่อนใครใน ค.ศ. 1920)" : "ในฐานะชาติผู้ชนะ ผู้แทนของเราได้ที่นั่งในที่ประชุมสันติภาพ เราไม่มีสนธิสัญญาไม่เป็นธรรมให้ต้องแก้ จึงเลือกได้ว่าจะเข้าร่วมองค์การใหม่ของโลกหรือไม่"),
    choices: () => [
      { label: "เจรจาแก้สนธิสัญญา", hint: colState().treaties > 0 ? `อิทธิพล −8 โอกาส ${pct(clamp(renegotiateOdds() + 0.3, 0, 0.95))}%` : "ไม่มีสนธิสัญญาไม่เป็นธรรม", disabled: S.player.influence < 8 || !(colState().treaties > 0), act: () => { S.player.influence -= 8; if (rng() < clamp(renegotiateOdds() + 0.3, 0, 0.95)) { S.player.lasting = S.player.lasting.filter((l) => l.name !== "สนธิสัญญาไม่เป็นธรรม"); if (S.player.colonial) S.player.colonial.treaties = 0; return fx({ legit: 8 }) + " · ยกเลิกสนธิสัญญาไม่เป็นธรรมได้"; } return "มหาอำนาจยังไม่ยอม ต้องเจรจาทีละประเทศต่อไป"; } },
      { label: "เข้าเป็นสมาชิกสันนิบาตชาติ", hint: "ชอบธรรม +4 ปัญญา +2", act: () => fx({ legit: 4, wisdom: 2 }) },
    ],
  },
  depression: {
    title: () => "เศรษฐกิจตกต่ำครั้งใหญ่",
    body: () => "ราคาข้าวและดีบุกในตลาดโลกดิ่งลง รัฐเก็บภาษีได้น้อยลง ข้าราชการถูกปลด ความไม่พอใจเพิ่มขึ้นทั่วทุกหัวระแหง",
    choices: () => [
      { label: "รัดเข็มขัด ปลดข้าราชการ", hint: "ทรัพย์ +15% เสถียรภาพ −8 ผู้อาวุโสและนักรบไม่พอใจ", act: () => { S.player.treasury *= 1.15; return fx({ stab: -8, fac: { elders: -6, warriors: -6 } }); } },
      { label: "ใช้เงินสร้างงาน ถนน และชลประทาน", hint: "ทรัพย์ −30% เสถียรภาพ +3 ชาวนาพอใจ", act: () => { S.player.treasury *= 0.7; return fx({ stab: 3, fac: { farmers: 8 } }); } },
      { label: "ออกเงินกระดาษเพิ่ม", hint: "ทรัพย์ +10% ชอบธรรม −5 การค้า −5", act: () => { S.player.treasury *= 1.1; return fx({ legit: -5, trade: -5 }); } },
    ],
  },
  revolution1932: {
    title: () => "ข้าราชการหนุ่มยื่นคำขาด",
    body: () => `กลุ่มข้าราชการพลเรือนและทหารหนุ่มที่เรียนจากยุโรปยึดจุดสำคัญในเมืองหลวง เรียกร้องให้ผู้ปกครองอยู่ใต้รัฐธรรมนูญ (ในประวัติศาสตร์จริง คือการเปลี่ยนแปลงการปกครอง 24 มิถุนายน 1932) ตอนนี้${S.nation}ปกครองแบบ${govOpt("source", S.player.gov.source).name}`,
    choices: () => [
      { label: "ยอมรับรัฐธรรมนูญ", hint: "เปลี่ยนเป็นประชาธิปไตยเสรีนิยม ปัญญา +3 นักวิชาการพอใจ ผู้อาวุโสไม่พอใจ", act: () => { const t = setGovSource("liberal", "รัฐธรรมนูญ"); fx({ wisdom: 3, fac: { scholars: 10, elders: -10 } }); addLasting("รัฐธรรมนูญฉบับแรก", { stabT: 2, coup: 1.15 }, null, "ระบอบใหม่ยังเปราะบาง ทหารมีบทบาทสูง"); return t; } },
      { label: "ประนีประนอม ให้มีสภาที่ปรึกษา", hint: "อิทธิพล −12 เสถียรภาพ +2 กลุ่มหนุ่มยังไม่พอใจ", disabled: S.player.influence < 12, act: () => { S.player.influence -= 12; return addLasting("สภาที่ปรึกษาแผ่นดิน", { stabT: 3, legitT: 2 }, null, "ประนีประนอมระหว่างแบบเก่าและแบบใหม่", { scholars: -4 }); } },
      { label: "ปราบ", hint: "อาจเกิดรัฐประหารทันที", act: () => { S.cooldown.coup = 0; queueEvent("coup", { faction: "scholars" }); return fx({ legit: -6, stab: -8 }); } },
    ],
  },
  franco_thai: {
    title: () => "โอกาสเรียกดินแดนคืน",
    body: () => "ฝรั่งเศสแพ้เยอรมนีในยุโรป กองทัพในอินโดจีนอ่อนแอ ในประวัติศาสตร์จริงไทยรบกับฝรั่งเศส (ค.ศ. 1940–1941) แล้วญี่ปุ่นไกล่เกลี่ยให้ได้ดินแดนคืนบางส่วน แต่ต้องคืนหลังสงคราม ค.ศ. 1946",
    choices: () => {
      const lost = (S.player.colonial.lost || []).filter((x) => S.regions[x.r].owner === "france").map((x) => x.r);
      const tgt = lost.find((r) => [...MAP.adj[r]].some((n) => S.regions[n].owner === "P")) || lost[0];
      const odds = tgt ? battleOdds(armyPower(), regionDefense(tgt)) : 0;
      return [
        { label: `ยกทัพไป${tgt ? regName(tgt) : ""}`, hint: `โอกาส ${pct(odds)}% · ชนะ: ได้คืน แต่อาจต้องคืนหลังสงคราม`, disabled: !tgt, act: () => { if (rng() < odds) { transferRegion(tgt, "P", 45); ww().regained.push(tgt); addDivergence(`${S.nation} ได้${regName(tgt)}คืนจากฝรั่งเศส`); return fx({ legit: 8, weariness: 10 }) + ` · ได้${regName(tgt)}คืน`; } return fx({ legit: -5, weariness: 15 }) + " · รบไม่สำเร็จ"; } },
        { label: "ขอให้ญี่ปุ่นไกล่เกลี่ย", hint: "ได้ดินแดนคืน 1 แห่ง แต่ต้องเป็นมิตรกับญี่ปุ่น", disabled: !tgt || !alive("japan"), act: () => { transferRegion(tgt, "P", 40); ww().regained.push(tgt); ww().axis = true; S.polities.japan.rel = 40; return `ญี่ปุ่นไกล่เกลี่ย ได้${regName(tgt)}คืน`; } },
        { label: "ไม่ฉวยโอกาส", hint: "ชอบธรรม −2", act: () => fx({ legit: -2 }) },
      ];
    },
  },
  japan1941: {
    title: () => "ญี่ปุ่นยกพลขึ้นบก",
    body: () => {
      if (!alive("japan")) return "ข่าวสงครามแปซิฟิกมาถึง แต่ทัพญี่ปุ่นไม่ได้มาถึงแดนของเรา";
      const brit = [["pyu", "pegu", "mon", "tenas", "shan"].some(aud6_wasBrit) && "พม่า", ["johor", "kedah", "kelantan"].some(aud6_wasBrit) && "มลายู"];
      const goal = aud6_list(brit) ? `ไปตี${aud6_list(brit)}ของอังกฤษ` : westPowers().length ? "ไปตีอาณานิคมของชาติตะวันตก" : "และเรียกร้องให้เราเข้าร่วมวงศ์ไพบูลย์ร่วมกันแห่งมหาเอเชียบูรพาของญี่ปุ่น";
      if (pCoastRegs().length) return `เช้ามืด 8 ธันวาคม 1941 ทหารญี่ปุ่นขึ้นบกที่${pPort()}และชายฝั่งของเรา ขอผ่านทาง${goal} ทหาร ตำรวจ และอาสาสมัครบางแห่งสู้อยู่หลายชั่วโมง`;
      const nb = playerRegions().flatMap((r) => [...MAP.adj[r.id]]).find((n) => S.regions[n].owner === "japan" || S.regions[n].owner === "france");
      return `ธันวาคม 1941 ทัพญี่ปุ่นข้ามชายแดน${nb ? `จาก${regName(nb)}` : ""} ขอผ่านทาง${goal} ทหารและตำรวจตามด่านชายแดนบางแห่งสู้อยู่หลายชั่วโมง`;
    },
    choices: () => {
      if (!alive("japan")) return [{ label: "ข่าวสงครามผ่านไป", hint: "", act: () => "ญี่ปุ่นไม่ได้มาถึง" }];
      const front = (playerRegions().find((r) => MAP.coastal[r.id]) || playerRegions()[0]).id;
      const odds = battleOdds(regionDefense(front), polityPower("japan") * 0.8);
      return [
        { label: "สู้จนถึงที่สุด", hint: `โอกาส ${pct(odds)}% · แพ้: ถูกยึดครองจนจบสงคราม`, act: () => { const W = ww(); if (rng() < odds) { W.bloc = "allies"; W.repelled = true; addDivergence(`${S.nation} ต้านทัพญี่ปุ่นได้ ค.ศ. 1941`); return fx({ legit: 10, weariness: 20 }) + " · ญี่ปุ่นถอยไป"; } W.occupied = true; S.player.tributeTo = "japan"; return fx({ legit: -6, weariness: 20, popPct: -2 }) + " · ถูกญี่ปุ่นยึดครอง"; } },
        { label: "ยอมให้ผ่านทาง เป็นพันธมิตรกับญี่ปุ่น", hint: "ชอบธรรม −5 ได้เป็นฝ่ายอักษะ อาจเสียหายหลังสงคราม", act: () => { const W = ww(); W.axis = true; W.bloc = "axis"; S.polities.japan.rel = 60; return fx({ legit: -5, fac: { warriors: 4 } }); } },
        { label: "ยอมให้ผ่านทาง แต่ตั้งขบวนการใต้ดิน", hint: "อิทธิพล −15 เป็นพันธมิตรญี่ปุ่นภายนอก แต่ติดต่อสัมพันธมิตรลับๆ (แบบเสรีไทย)", disabled: S.player.influence < 15, act: () => { const W = ww(); S.player.influence -= 15; W.axis = true; W.freeThai = true; W.bloc = "axis"; S.polities.japan.rel = 40; return fx({ stab: -3 }) + " · ตั้งขบวนการใต้ดิน"; } },
      ];
    },
  },
  free_thai: {
    title: () => "ขบวนการใต้ดิน",
    body: () => `นักเรียนของ${S.nation}ในอเมริกาและอังกฤษตั้งขบวนการใต้ดิน ติดต่อสัมพันธมิตรเพื่อช่วยรบกับญี่ปุ่น ถ้าเราร่วมมือ หลังสงครามสัมพันธมิตรอาจไม่ถือว่าเราเป็นผู้แพ้ (ในประวัติศาสตร์จริงคือขบวนการเสรีไทย)`,
    choices: () => [
      { label: "สนับสนุนลับๆ", hint: "อิทธิพล −10 ทรัพย์ −20", disabled: S.player.influence < 10, act: () => { S.player.influence -= 10; S.player.treasury = Math.max(0, S.player.treasury - 20); ww().freeThai = true; return "ขบวนการใต้ดินได้รับการสนับสนุน"; } },
      { label: "อยู่กับญี่ปุ่นต่อไป", hint: "", act: () => "อยู่ฝ่ายญี่ปุ่นต่อ" },
    ],
  },
  ww2_end: {
    title: () => "สงครามโลกครั้งที่ 2 จบ",
    body: () => {
      const W = ww(), claim = au24_claim();
      const brit = alive("britain") ? "อังกฤษ" : "ฝ่ายสัมพันธมิตร";
      const back = claim.length ? ` ฝรั่งเศสต้องการ${claim.map(regName).join(" ")}คืน` : ""; // nobody else claims land France is no longer here to hold
      if (W.freeThai) return `สัมพันธมิตรยอมรับว่าเราร่วมต่อต้านญี่ปุ่น สหรัฐฯ ไม่ถือว่าเราเป็นศัตรู แต่${brit}ยังเรียกค่าเสียหาย${back}`;
      if (W.axis) return `เราอยู่ฝ่ายแพ้ ${brit}เรียกค่าเสียหายเป็นข้าว${back}`;
      if (W.occupied) return "ญี่ปุ่นถอนทหารออกไป เราได้เอกราชคืน";
      if (W.repelled) return "เราต้านทัพญี่ปุ่นได้ตั้งแต่ ค.ศ. 1941 และอยู่ฝ่ายผู้ชนะ";
      return "เรารอดพ้นสงครามมาได้";
    },
    choices: () => {
      const W = ww(), P = S.player;
      const gained = au24_claim();
      const give = () => { gained.forEach((r) => { if (S.regions[r].owner === "P") transferRegion(r, "france", 30); }); W.regained = []; };
      if (W.freeThai) return gained.length
        ? [{ label: `คืน${gained.map(regName).join(" ")} ที่ได้มาช่วงสงคราม รักษาเอกราชไว้`, hint: "ทรัพย์ −15% ได้เป็นสมาชิกสหประชาชาติ", act: () => { give(); P.treasury *= 0.85; W.bloc = null; return fx({ legit: 4 }); } }]
        : [{ label: "รักษาเอกราชไว้ เข้าเป็นสมาชิกสหประชาชาติ", hint: "ชอบธรรม +4 ทรัพย์ −5% (ค่าเสียหายให้อังกฤษ)", act: () => { P.treasury *= 0.95; W.bloc = null; return fx({ legit: 4 }); } }];
      if (W.axis) return [
        { label: "ยอมรับเงื่อนไขของผู้ชนะ", hint: `${gained.length ? "คืนดินแดน" : "จ่ายค่าเสียหาย"} ทรัพย์ −40% ชอบธรรม −10`, act: () => { give(); P.treasury *= 0.6; W.bloc = null; return fx({ legit: -10 }); } },
        { label: gained.length ? "ไม่ยอมคืน" : "ไม่ยอมจ่ายค่าเสียหาย", hint: westPowers().length ? "แรงกดดันจากชาติตะวันตก +60 ชอบธรรม +3" : "ไม่มีชาติตะวันตกเหลือในภูมิภาคที่จะกดดัน ชอบธรรม +3", act: () => { const C = colState(); westPowers().forEach((w) => { C.pressure[w.id] = Math.min(100, (C.pressure[w.id] || 0) + 60); }); W.bloc = null; return fx({ legit: 3 }); } },
      ];
      return [{ label: "ฟื้นฟูบ้านเมือง", hint: "เสถียรภาพ +4", act: () => { W.bloc = null; W.occupied = false; return fx({ stab: 4 }); } }];
    },
  },
  cold_war_bloc: {
    title: () => "สงครามเย็นมาถึง",
    body: () => {
      const reds = alive("prc") && !playerVassal("prc") ? "โซเวียตและจีน" : "โซเวียต";
      const fresh = ["india", "burma", "indonesia", "ph", "pakistan"].some((id) => alive(id) && !playerVassal(id));
      return `${aud6_korea() ? "สงครามเกาหลีระเบิด" : "สงครามเย็นแผ่มาถึงเอเชีย (ในประวัติศาสตร์จริงสงครามเกาหลีระเบิดปีนี้)"} สหรัฐฯ ต้องการพันธมิตรต้านคอมมิวนิสต์ในเอเชีย ${reds}หนุนขบวนการปฏิวัติ ${fresh ? "ประเทศเอกราชใหม่บางประเทศเลือกไม่ฝักใฝ่ฝ่ายใด" : "(ในประวัติศาสตร์จริง ประเทศเอกราชใหม่อย่างอินเดียและอินโดนีเซียเลือกไม่ฝักใฝ่ฝ่ายใด)"}`;
    },
    choices: () => [
      { label: "เข้าค่ายสหรัฐฯ (SEATO)", hint: "กำลังรบ +30% ทรัพย์ +15% ผลผลิต +10% นาน 25 ปี เสี่ยงกบฏคอมมิวนิสต์", act: () => { ww().bloc = "west"; fx({ contact: "west" }); return addLasting("ความช่วยเหลือจากสหรัฐฯ", { mil: 0.3, treasury: 0.15, output: 0.1 }, 25, "เงินกู้ ทหาร ถนนมิตรภาพ ฐานทัพ", { warriors: 6 }); } },
      { label: "ไม่ฝักใฝ่ฝ่ายใด", hint: "ชอบธรรม +5 ไม่มีความช่วยเหลือ", act: () => { ww().bloc = "nonaligned"; return fx({ legit: 5, cohesion: 2 }); } },
      { label: "เข้าค่ายสังคมนิยม", hint: "รวมศูนย์ +5/ปี กำลังรบ +25% นาน 25 ปี ชาวนาพอใจ ผู้อาวุโสและพ่อค้าไม่พอใจ ระวังรัฐประหารที่ต่างชาติหนุน", act: () => { ww().bloc = "east"; fx({ fac: { farmers: 8, elders: -10, traders: -10 } }); return addLasting("ความช่วยเหลือจากโซเวียต-จีน", { mil: 0.25, centralT: 5 }, 25, "ที่ปรึกษาและอาวุธจากค่ายสังคมนิยม"); } },
    ],
  },
  communist_insurgency: {
    title: (p) => `ป่าแตกที่${regName(p.region)}`,
    body: (p) => `กองกำลังติดอาวุธในป่าเขา${regName(p.region)}ยิงปะทะกับทหารรัฐบาล ชาวบ้านจำนวนมากยากจนและไม่เคยเห็นเจ้าหน้าที่รัฐ (ในประวัติศาสตร์จริง พรรคคอมมิวนิสต์แห่งประเทศไทยเริ่มต่อสู้ด้วยอาวุธ ค.ศ. 1965)`,
    choices: (p) => [
      { label: "ปราบด้วยกำลังทหาร", hint: "เหนื่อยล้าจากศึก +10 ภักดีในพื้นที่ −8 นักรบพอใจ", act: () => { S.regions[p.region].loyalty = clamp(S.regions[p.region].loyalty - 8, 0, 100); return fx({ weariness: 10, fac: { warriors: 5 } }); } },
      { label: "พัฒนาชนบท สร้างถนน โรงเรียน", hint: "ทรัพย์ −40 ภักดีในพื้นที่ +12 ชาวนาพอใจ", disabled: S.player.treasury < 40, act: () => { S.player.treasury -= 40; S.regions[p.region].loyalty = clamp(S.regions[p.region].loyalty + 12, 0, 100); return fx({ fac: { farmers: 8 } }); } },
      { label: "ปล่อยไว้", hint: "ภักดีในพื้นที่ −15", act: () => { S.regions[p.region].loyalty = clamp(S.regions[p.region].loyalty - 15, 0, 100); return "การสู้รบยืดเยื้อ"; } },
    ],
  },
  us_bases: {
    title: () => "สหรัฐฯ ขอตั้งฐานทัพ",
    body: () => { const t = aud6_list([alive("nvietnam") && !playerVassal("nvietnam") && "เวียดนามเหนือ", alive("laos") && !playerVassal("laos") && "ลาว", ["cambodia", "angkor"].some((id) => alive(id) && !playerVassal(id)) && "กัมพูชา"]); return `สหรัฐฯ ต้องการสนามบินใน${S.nation}ให้เครื่องบิน B-52 ไปทิ้งระเบิด${t ? `ใน${t}` : "ในอินโดจีน"} แลกกับเงินช่วยเหลือ ถนน และการจ้างงาน`; },
    choices: () => [
      { label: "อนุญาต", hint: "ทรัพย์ +60 การค้า +8 ชอบธรรม −4 นักศึกษาไม่พอใจ", act: () => fx({ treasury: 60, trade: 8, legit: -4, fac: { scholars: -6 } }) },
      { label: "ปฏิเสธ", hint: "ชอบธรรม +3 ความช่วยเหลือลดลง", act: () => { S.player.lasting = S.player.lasting.filter((l) => l.name !== "ความช่วยเหลือจากสหรัฐฯ"); return fx({ legit: 3 }); } },
    ],
  },
  asean: {
    title: () => (au24_aseanPlan().mode === "join" ? "ตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้" : "ตั้งองค์การภูมิภาคของเราเอง"),
    body: () => {
      const K = au24_aseanPlan();
      if (K.mode === "join") {
        const coast = S.regions.coast && S.regions.coast.owner;
        const venue = coast === "P" ? `แหลมแท่น บางแสน ใน${regName("coast")}ของเรา` : K.mates.includes(coast) ? `แหลมแท่น บางแสน ใน${polName(coast)}` : pCapName();
        const vas = K.vas.length ? ` เมืองบริวารของเรา (${au24_names(K.vas)}) เข้าร่วมด้วยในฐานะเมืองบริวาร` : "";
        return `รัฐมนตรีต่างประเทศจาก${au24_names(K.mates)}มาประชุมกับผู้แทนของ${S.nation}ที่${venue} หารือตั้งอาเซียนเพื่อลดความขัดแย้งในภูมิภาค${vas} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน ค.ศ. 1967)`;
      }
      const who = K.vas.length ? `${S.nation}และเมืองบริวารของเรา (${au24_names(K.vas)})` : S.nation;
      const next = K.mode === "own" ? ` ขุนนางเสนอให้${S.nation}ตั้งองค์การของเราเองร่วมกับ${au24_names(K.info.founders)}` : K.mode === "org" ? ` ${K.org.name}ของ${S.nation}ทำหน้าที่เป็นเวทีของภูมิภาคอยู่แล้ว` : "";
      return `ทั่วอุษาคเนย์ไม่เหลือรัฐเอกราชอื่นนอกจาก${who} จึงไม่มีใครมาตั้งอาเซียนกับเรา${next} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน ค.ศ. 1967)`;
    },
    choices: () => {
      const K = au24_aseanPlan();
      if (K.mode === "join") return [
        { label: "ร่วมก่อตั้ง", hint: "การค้า +6 ชอบธรรม +3 ไมตรีกับเพื่อนบ้าน +20", act: () => { K.mates.concat(K.vas).forEach((id) => { if (S.polities[id]) S.polities[id].rel = clamp(S.polities[id].rel + 20, -100, 100); }); return fx({ trade: 6, legit: 3 }); } },
        { label: "ไม่เข้าร่วม", hint: "", act: () => "ไม่เข้าร่วมอาเซียน" },
      ];
      if (K.mode === "own") {
        const name = au24_orgName(), I = K.info;
        return [
          { label: `ก่อตั้ง${name}`, hint: I.ok ? `ทรัพย์ −${I.cost} อิทธิพล −20 ชอบธรรม +3 ดูแลต่อในแท็บการทูต` : I.why, disabled: !I.ok, act: () => dplFound(name).msg },
          { label: "ยังไม่ตั้ง (ตั้งเองภายหลังได้ในแท็บการทูต)", hint: "", act: () => "ยังไม่ตั้งองค์การ" },
        ];
      }
      return [{ label: "รับทราบ", hint: "", act: () => "ไม่มีรัฐอื่นให้ร่วมตั้งอาเซียน" }];
    },
  },
  oil_shock: {
    title: () => "วิกฤตน้ำมัน",
    body: () => "ประเทศผู้ผลิตน้ำมันอาหรับคว่ำบาตร ราคาน้ำมันเพิ่มสี่เท่า ค่าครองชีพพุ่ง",
    choices: () => [
      { label: "อุดหนุนราคาน้ำมัน", hint: "ทรัพย์ −25% เสถียรภาพ +2", act: () => { S.player.treasury *= 0.75; return fx({ stab: 2 }); } },
      { label: "ปล่อยตามราคาตลาด", hint: "เสถียรภาพ −6 ชาวนาไม่พอใจ", act: () => fx({ stab: -6, fac: { farmers: -6 } }) },
    ],
  },
  student_uprising: {
    title: () => "นักศึกษาประชาชนนับแสนชุมนุม",
    body: () => "นักศึกษาและประชาชนเรียกร้องรัฐธรรมนูญ ในประวัติศาสตร์จริงคือเหตุการณ์ 14 ตุลาคม 1973 ที่จบลงด้วยผู้นำทหารเดินทางออกนอกประเทศ",
    choices: () => [
      { label: "คืนอำนาจ เปิดให้มีการเลือกตั้ง", hint: "เปลี่ยนเป็นประชาธิปไตยเสรีนิยม ปัญญา +3 นักรบไม่พอใจ", act: () => { const t = setGovSource("liberal", "การลุกฮือของนักศึกษา"); fx({ wisdom: 3, fac: { scholars: 10, warriors: -10 } }); return t; } },
      { label: "สลายการชุมนุม", hint: "ชอบธรรม −12 เสถียรภาพ −10", act: () => fx({ legit: -12, stab: -10, fac: { scholars: -15 } }) },
    ],
  },
  refugees: {
    title: () => "ผู้ลี้ภัยจากอินโดจีน",
    body: (p) => `หลังสงครามเวียดนาม ผู้คนหลายแสนหนีจาก${aud6_list((p && p.src) || ["ลาว", "กัมพูชา", "เวียดนาม"])}ข้ามพรมแดน${pCoastRegs().length ? "และทะเล" : ""}มายัง${S.nation} สหประชาชาติขอให้ตั้งค่ายผู้ลี้ภัย`,
    choices: () => [
      { label: "ตั้งค่ายและรับไว้", hint: "ประชากร +1% ชอบธรรม +4 ทรัพย์ −20 กลมเกลียว −2", act: () => { S.player.treasury = Math.max(0, S.player.treasury - 20); return fx({ popPct: 1, legit: 4, cohesion: -2 }); } },
      { label: "ผลักดันกลับ", hint: "ชอบธรรม −5", act: () => fx({ legit: -5 }) },
    ],
  },
  amnesty: {
    title: () => "นโยบายการเมืองนำการทหาร",
    body: () => "ฝ่ายความมั่นคงเสนอให้ออกคำสั่งนิรโทษกรรมผู้ที่เข้าป่าออกมาร่วมพัฒนาชาติ (ในประวัติศาสตร์จริงคือคำสั่งสำนักนายกรัฐมนตรีที่ 66/2523 ทำให้การต่อสู้ด้วยอาวุธยุติลงภายในไม่กี่ปี)",
    choices: () => [
      { label: "ออกคำสั่งนิรโทษกรรม", hint: "กบฏคอมมิวนิสต์จบ ภักดีทุกพื้นที่ +6 กลมเกลียว +4", act: () => { ww().amnesty = true; return fx({ loyalty: 6, cohesion: 4 }); } },
      { label: "ปราบต่อ", hint: "นักรบพอใจ", act: () => fx({ fac: { warriors: 4 } }) },
    ],
  },
  fdi_boom: {
    title: () => "ทุนต่างชาติไหลเข้า",
    body: () => {
      const src = aud6_list([alive("japan") && "ญี่ปุ่น", alive("roc") && "ไต้หวัน", alive("skorea") && "เกาหลีใต้"]);
      if (src) return `${alive("japan") ? "เงินเยนแข็งค่า " : ""}บริษัทจาก${src}ย้ายโรงงานมาอุษาคเนย์ เศรษฐกิจโตปีละ 8–10% (ยุคเสือเศรษฐกิจ ค.ศ. 1985–1996)`;
      return "บริษัทจากสหรัฐฯ และยุโรปมองหาแหล่งผลิตค่าแรงถูกในอุษาคเนย์ เศรษฐกิจโตปีละ 8–10% (ในประวัติศาสตร์จริงเงินเยนแข็งค่า บริษัทญี่ปุ่น ไต้หวัน และเกาหลีย้ายโรงงานมาอุษาคเนย์ ยุคเสือเศรษฐกิจ ค.ศ. 1985–1996)";
    },
    choices: () => [
      { label: "เปิดรับเต็มที่ ตั้งนิคมอุตสาหกรรม", hint: "ผลผลิต +20% การค้า +0.15 นาน 20 ปี ความเหลื่อมล้ำทำให้ชาวนาไม่พอใจ", act: () => { fx({ contact: "japan" }); return addLasting("ทุนต่างชาติและนิคมอุตสาหกรรม", { output: 0.2, trade: 0.15 }, 20, "โรงงานประกอบรถยนต์และอิเล็กทรอนิกส์", { traders: 8, farmers: -6 }); } },
      { label: "รับแบบมีเงื่อนไข ให้ถ่ายทอดเทคโนโลยี", hint: "ผลผลิต +10% ความรู้ +10% นาน 20 ปี", act: () => addLasting("ทุนต่างชาติแบบถ่ายทอดเทคโนโลยี", { output: 0.1, know: 0.1 }, 20, "บังคับให้ใช้ชิ้นส่วนและวิศวกรในประเทศ") },
      { label: "ปกป้องอุตสาหกรรมในประเทศ", hint: "กลมเกลียว +2", act: () => fx({ cohesion: 2 }) },
    ],
  },
});

/* ---------- Chapters ---------- */
DATA.CHAPTERS[3].next = "บทที่ห้าต่อทันที: สงครามโลกครั้งที่ 1 การปฏิวัติ 2475 สงครามโลกครั้งที่ 2 ถึง ค.ศ. 1945";
DATA.CHAPTERS[3].nextShort = "บทที่ห้าถึง ค.ศ. 1945";
DATA.CHAPTERS.push({ end: 1945, title: "จบบทที่ห้า", era: "จุดจบสงครามโลกครั้งที่ 2", next: "บทที่หกต่อทันที: เอกราชของเพื่อนบ้าน สงครามเย็น สงครามเวียดนาม ถึง ค.ศ. 1991", nextShort: "บทที่หกถึง ค.ศ. 1991", reportYear: 1945 });
DATA.CHAPTERS.push({ end: 1991, title: "จบบทที่หก", era: "จุดจบสงครามเย็น", next: "หลังจากนี้เล่นต่อถึง ค.ศ. 2100: ยุคปัจจุบันและอนาคตสมมติ ซึ่งจะเป็นไปตามโลกที่คุณสร้างไว้", nextShort: "sandbox ถึง ค.ศ. 2100", reportYear: 1991 });

TIMELINE.push(...TL_ADD4);
TIMELINE.sort((a, b) => a.y - b.y);

/* ---------- English for the v2-audit (agent 4) strings ---------- */
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "ในประวัติศาสตร์จริงปีนี้ ${…}": "In real history this year, {1}",
  " ญี่ปุ่นยึดชิงเต่าของเยอรมนี": "; Japan takes German Qingdao",
  "ญี่ปุ่นแพ้ที่อิมผาลและทะเลฟิลิปปิน": "Japan is defeated at Imphal and in the Philippine Sea",
  "ญี่ปุ่นแพ้ที่ทะเลฟิลิปปิน (ในประวัติศาสตร์จริงแพ้ที่อิมผาลชายแดนพม่าด้วย)": "Japan is defeated in the Philippine Sea (in real history also at Imphal on the Burmese border)",
  "${…}สงครามโลกครั้งที่ 2 จบ${…}": "{1}World War II ends{2}",
  "ญี่ปุ่นยอมแพ้หลังระเบิดปรมาณูที่ฮิโรชิมาและนางาซากิ ": "Japan surrenders after the atomic bombings of Hiroshima and Nagasaki; ",
  "ญี่ปุ่นยอมแพ้ (ในประวัติศาสตร์จริงหลังระเบิดปรมาณูที่ฮิโรชิมาและนางาซากิ) ": "Japan surrenders (in real history after the atomic bombings of Hiroshima and Nagasaki); ",
  " เกาหลีถูกแบ่งที่เส้นขนานที่ 38": "; Korea is divided at the 38th parallel",
  "การประชุมบันดุง ประเทศเอเชีย-แอฟริกาตั้งแนวทางไม่ฝักใฝ่ฝ่ายใด": "The Bandung Conference: Asian and African countries set out the non-aligned path",
  "การประชุมบันดุงในอินโดนีเซีย ประเทศเอเชีย-แอฟริกาตั้งแนวทางไม่ฝักใฝ่ฝ่ายใด": "the Bandung Conference in Indonesia, where Asian and African countries set out the non-aligned path",
  "ข้อตกลงพลาซา เงินเยนแข็ง ทุนญี่ปุ่นไหลเข้าอุษาคเนย์ (เสือเศรษฐกิจเอเชีย)": "The Plaza Accord: the yen rises and Japanese capital pours into Southeast Asia (the Asian tiger economies)",
  // 1941
  "และเรียกร้องให้เราเข้าร่วมวงศ์ไพบูลย์ร่วมกันแห่งมหาเอเชียบูรพาของญี่ปุ่น": " and demand that we join Japan's Greater East Asia Co-Prosperity Sphere",
  "ไปตีอาณานิคมของชาติตะวันตก": " to attack the Western colonies",
  "ไปตี${…}ของอังกฤษ": " to attack British {1}",
  "เช้ามืด 8 ธันวาคม 1941 ทหารญี่ปุ่นขึ้นบกที่${…}และชายฝั่งของเรา ขอผ่านทาง${…} ทหาร ตำรวจ และอาสาสมัครบางแห่งสู้อยู่หลายชั่วโมง": "Before dawn on 8 December 1941 Japanese troops land at {1} and along our coast, asking for passage{2}. Soldiers, police and volunteers fight for hours in places",
  "ธันวาคม 1941 ทัพญี่ปุ่นข้ามชายแดน${…} ขอผ่านทาง${…} ทหารและตำรวจตามด่านชายแดนบางแห่งสู้อยู่หลายชั่วโมง": "December 1941: the Japanese army crosses the border{1}, asking for passage{2}. Soldiers and police at some border posts fight for hours",
  // 1945
  " ฝรั่งเศสต้องการ${…}คืน": "; France wants {1} back",
  "ไม่มีชาติตะวันตกเหลือในภูมิภาคที่จะกดดัน ชอบธรรม +3": "No Western power is left in the region to press us · Legitimacy +3",
  // 1950
  "${…} สหรัฐฯ ต้องการพันธมิตรต้านคอมมิวนิสต์ในเอเชีย ${…}หนุนขบวนการปฏิวัติ ${…}": "{1} The United States wants anti-communist allies in Asia; {2} back revolutionary movements. {3}",
  "สงครามเกาหลีระเบิด": "The Korean War breaks out.",
  "สงครามเย็นแผ่มาถึงเอเชีย (ในประวัติศาสตร์จริงสงครามเกาหลีระเบิดปีนี้)": "The Cold War reaches Asia (in real history the Korean War broke out this year).",
  "โซเวียตและจีน": "the Soviet Union and China",
  "โซเวียต": "the Soviet Union",
  "ประเทศเอกราชใหม่บางประเทศเลือกไม่ฝักใฝ่ฝ่ายใด": "Some newly independent countries choose non-alignment",
  "(ในประวัติศาสตร์จริง ประเทศเอกราชใหม่อย่างอินเดียและอินโดนีเซียเลือกไม่ฝักใฝ่ฝ่ายใด)": "(in real history newly independent countries such as India and Indonesia chose non-alignment)",
  // 1967 ASEAN
  "ในประวัติศาสตร์จริงปีนี้ ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน": "In real history this year Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen",
  "${…}ร่วมกันตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้ (อาเซียน)": "{1} found the Association of Southeast Asian Nations (ASEAN)",
  "${…}เสนอตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้ (อาเซียน)": "{1} proposes an Association of Southeast Asian Nations (ASEAN)",
  "${…} และเชิญ${…}ร่วมก่อตั้ง (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)": "{1} and invites {2} to be a founder (in real history Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen)",
  "${…} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)": "{1} (in real history Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen)",
  "ทั่วอุษาคเนย์ไม่เหลือรัฐเอกราชอื่นนอกจาก${…} จึงไม่มีการตั้งอาเซียน${…} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน)": "No independent state is left in Southeast Asia except {1}, so ASEAN is not founded{2} (in real history Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen)",
  "${…}และเมืองบริวาร": "{1} and its vassals",
  " ${…}ของ${…}เป็นเวทีของภูมิภาคแทน": "; {2}'s {1} serves as the regional forum instead",
  "ตั้งสมาคมประชาชาติเอเชียตะวันออกเฉียงใต้": "Founding ASEAN",
  "ตั้งองค์การภูมิภาคของเราเอง": "Founding our own regional organisation",
  "แหลมแท่น บางแสน ใน${…}ของเรา": "Laem Taen, Bang Saen, in our {1}",
  "แหลมแท่น บางแสน ใน${…}": "Laem Taen, Bang Saen, in {1}",
  " เมืองบริวารของเรา (${…}) เข้าร่วมด้วยในฐานะเมืองบริวาร": ". Our vassals ({1}) take part as our vassals",
  "รัฐมนตรีต่างประเทศจาก${…}มาประชุมกับผู้แทนของ${…}ที่${…} หารือตั้งอาเซียนเพื่อลดความขัดแย้งในภูมิภาค${…} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน ค.ศ. 1967)": "Foreign ministers from {1} meet the envoys of {2} at {3} to found ASEAN and ease conflict in the region{4} (in real history Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen in 1967)",
  "${…}และเมืองบริวารของเรา (${…})": "{1} and our vassals ({2})",
  " ขุนนางเสนอให้${…}ตั้งองค์การของเราเองร่วมกับ${…}": ". Our officials propose that {1} found its own organisation with {2}",
  " ${…}ของ${…}ทำหน้าที่เป็นเวทีของภูมิภาคอยู่แล้ว": ". {2}'s {1} already serves as the regional forum",
  "ทั่วอุษาคเนย์ไม่เหลือรัฐเอกราชอื่นนอกจาก${…} จึงไม่มีใครมาตั้งอาเซียนกับเรา${…} (ในประวัติศาสตร์จริง ไทย มาเลเซีย สิงคโปร์ อินโดนีเซีย และฟิลิปปินส์ตั้งอาเซียนที่บางแสน ค.ศ. 1967)": "No independent state is left in Southeast Asia except {1}, so there is no one to found ASEAN with{2} (in real history Thailand, Malaysia, Singapore, Indonesia and the Philippines founded ASEAN at Bang Saen in 1967)",
  "ร่วมก่อตั้ง": "Become a founder",
  "การค้า +6 ชอบธรรม +3 ไมตรีกับเพื่อนบ้าน +20": "Trade +6 · Legitimacy +3 · Relations with neighbours +20",
  "ไม่เข้าร่วม": "Stay out",
  "ไม่เข้าร่วมอาเซียน": "We stay out of ASEAN",
  "ก่อตั้ง${…}": "Found the {1}",
  "ทรัพย์ −${…} อิทธิพล −20 ชอบธรรม +3 ดูแลต่อในแท็บการทูต": "Treasury −{1} · Influence −20 · Legitimacy +3 · manage it in the Diplomacy tab",
  "ยังไม่ตั้ง (ตั้งเองภายหลังได้ในแท็บการทูต)": "Not yet (it can be founded later in the Diplomacy tab)",
  "ยังไม่ตั้งองค์การ": "No organisation founded yet",
  "รับทราบ": "Noted",
  "ไม่มีรัฐอื่นให้ร่วมตั้งอาเซียน": "There is no other state to found ASEAN with",
  // 1985
  "เงินเยนแข็งค่า ": "The yen rises; ",
  "${…}บริษัทจาก${…}ย้ายโรงงานมาอุษาคเนย์ เศรษฐกิจโตปีละ 8–10% (ยุคเสือเศรษฐกิจ ค.ศ. 1985–1996)": "{1}companies from {2} move factories to Southeast Asia; the economy grows 8–10% a year (the tiger-economy era, 1985–1996)",
  "บริษัทจากสหรัฐฯ และยุโรปมองหาแหล่งผลิตค่าแรงถูกในอุษาคเนย์ เศรษฐกิจโตปีละ 8–10% (ในประวัติศาสตร์จริงเงินเยนแข็งค่า บริษัทญี่ปุ่น ไต้หวัน และเกาหลีย้ายโรงงานมาอุษาคเนย์ ยุคเสือเศรษฐกิจ ค.ศ. 1985–1996)": "American and European companies look for low-wage production in Southeast Asia; the economy grows 8–10% a year (in real history the yen rose and Japanese, Taiwanese and Korean companies moved factories to Southeast Asia, the tiger-economy era of 1985–1996)",
});
