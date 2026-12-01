/* ขวัญแผ่นดิน — great-power wars: if the player's realm is strong enough in 1914 or 1941,
 * it can go to war with Europe or the United States itself, and a test scenario can start there.
 * Loaded after future.js. */
"use strict";

/* ---------- Great-power status ---------- */
function gpRef() { const ids = S.year < 1930 ? ["britain", "france"] : ["usa", "britain", "japan"]; return ids.map((id) => S.polities[id]).filter((p) => p && p.alive); }
function greatPowerRatio(d) {
  d = d || derived();
  const refs = gpRef(); if (!refs.length) return 0;
  const best = Math.max(...refs.map((p) => polityPower(p.id)));
  return armyPower(d) / Math.max(1, best);
}
function isGreatPower() { const d = derived(); return !S.player.tributeTo && d.nReg >= 12 && greatPowerRatio(d) >= 0.6; }

/* who is actually there in 1941 (Japan may never have risen, or been conquered) */
function gwJapan() { return alive("japan") && polityRegions("japan").length > 0; }
function gwWestFoes() { return ["usa", "britain", "voc"].filter((id) => id === "usa" || (S.polities[id] && S.polities[id].alive)); }
function gwName(id) { return { usa: "สหรัฐฯ", britain: "อังกฤษ", voc: "ดัตช์" }[id] || polName(id).replace(/\s*\(.*\)$/, ""); }
function gwList(ids) { const n = ids.map(gwName); return n.length > 1 ? n.slice(0, -1).join(" ") + " และ" + n[n.length - 1] : n.join(""); }
function gwJp() { return gwName("japan"); }
/* audit-2 (au21_): regions the given powers still hold on the map */
function au21_colonies(ids) { return ids.flatMap((id) => (S.polities[id] && S.polities[id].alive ? polityRegions(id).map((r) => r.id) : [])); }
function gwConquests() { return playerRegions().filter((r) => !DATA.THAI_LAND.includes(r.id) && r.id !== S.player.capital); }
/* ---------- War state ---------- */
function gw() { return S.player.gwar || null; }
function startWar(name, enemies, until, opts) {
  opts = opts || {};
  const P = S.player;
  enemies.forEach((id) => {
    if (!S.polities[id]) spawnPolity({ id, name: { usa: "สหรัฐอเมริกา", britain: "อังกฤษ", france: "ฝรั่งเศส", germany: "เยอรมนี", japan: "ญี่ปุ่น", voc: "เนเธอร์แลนด์" }[id] || id, type: "empire", tag: id === "japan" ? "modern" : "west", basePower: { usa: 70, britain: 70, france: 60, germany: 60, voc: 40 }[id] || 0, regions: [] });
    const p = S.polities[id]; p.alive = true; p.rel = -100; p.warBoost = opts.boost || 2; // mobilization; in WW1 most of Europe's army stays in Europe
    if (id === "usa" && S.year >= 1930) p.basePower = Math.max(p.basePower || 0, 150);
    if (!polityRegions(id).length && !p.home) p.home = P.capital;
  });
  const owners = {}; for (const id in S.regions) owners[id] = S.regions[id].owner;
  P.gwar = { name, enemies, allies: opts.allies || [], start: S.year, until, owners, mine: playerRegions().map((r) => r.id), battles: 0 };
  log(`${S.nation} เข้าสู่${name} รบกับ${gwList(enemies)}`, "war");
  addDivergence(`${S.nation} ทำ${name}กับ${gwList(enemies)}`);
}
function warTick(dt) {
  const W = gw(); if (!W) return;
  if (S.year >= W.until) { queueEvent("gw_end", {}); W.until = 99999; return; }
  if (S.cooldown.gw || !chance(W.allies.length ? 0.55 : 0.9, dt)) return; // allies draw enemy forces away
  S.cooldown.gw = S.year + 1;
  const P = S.player;
  const enemy = pick(W.enemies.filter((id) => S.polities[id] && S.polities[id].alive) || []);
  if (!enemy) return;
  if (S.queue.some((e) => e.def === "invasion" && e.params.polity === enemy)) return; // one landing at a time per enemy
  const mine = playerRegions(); if (!mine.length) return;
  const border = mine.filter((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === enemy));
  const coast = mine.filter((r) => MAP.coastal[r.id] && r.id !== P.capital);
  const coastAll = coast.length ? coast : mine.filter((r) => MAP.coastal[r.id]);
  // no shared border: they must land from the sea; a realm with no coast cannot be reached at all
  if (!border.length && !coastAll.length) return;
  const target = (border.length ? pick(border) : pick(coastAll)).id;
  W.battles++;
  delete S.cooldown["inv_" + enemy];
  queueEvent("invasion", { polity: enemy, region: target });
}
function warOutcome() {
  const W = gw(), P = S.player;
  const gained = playerRegions().filter((r) => W.enemies.includes(W.owners[r.id])).map((r) => r.id);
  const lost = W.mine.filter((id) => W.enemies.includes(S.regions[id].owner));
  const enemyPow = W.enemies.reduce((a, id) => a + (S.polities[id] && S.polities[id].alive ? polityPower(id) : 0), 0);
  const allyPow = (W.allies || []).reduce((a, id) => a + (S.polities[id] && S.polities[id].alive ? polityPower(id) * 0.5 : 0), 0);
  const ratio = (armyPower() + allyPow) / Math.max(1, enemyPow);
  const score = gained.length - lost.length + (ratio >= 1.2 ? 2 : ratio >= 0.8 ? 1 : ratio < 0.4 ? -2 : 0);
  const result = score >= 2 ? "victory" : score <= -2 ? "defeat" : "stalemate";
  return { result, gained, lost, ratio };
}

/* ---------- Events ---------- */
Object.assign(EV, {
  gw_ww1: {
    title: () => "มหาอำนาจแห่งเอเชียกับสงครามโลกครั้งที่ 1",
    body: () => {
      const bf = au21_colonies(["britain", "france"]), de = au21_colonies(["germany"]);
      return `${S.nation} มีกำลังรบราว ${pct(greatPowerRatio())}% ของมหาอำนาจยุโรปที่แข็งที่สุดในภูมิภาค ครองดินแดน ${playerRegions().length} พื้นที่ ทั้งสองฝ่ายในยุโรปอยากได้เราเป็นพันธมิตร `
        + (bf.length ? `ส่วนอาณานิคมของ${gwList(["britain", "france"].filter((id) => polityRegions(id).length))}ในเอเชียแทบไม่มีทหารเหลือ เพราะทุกคนถูกเรียกกลับไปรบที่ยุโรป` : "อังกฤษและฝรั่งเศสไม่เหลืออาณานิคมในเอเชียแล้ว ถ้ารบกัน ศึกจะเป็นการยกพลขึ้นบกจากทะเล")
        + (de.length ? ` เยอรมนียังมีอาณานิคมที่${de.map(regName).join(" ")}` : " (ในประวัติศาสตร์จริงเยอรมนีมีอาณานิคมที่นิวกินี แต่ในโลกนี้ไม่เหลือแล้ว)");
    },
    choices: () => [
      { label: "ร่วมฝ่ายอังกฤษ-ฝรั่งเศส รบกับเยอรมนี", hint: `${au21_colonies(["germany"]).length ? `ยึดอาณานิคมเยอรมันที่${au21_colonies(["germany"]).map(regName).join(" ")}ได้` : "ศัตรูอยู่ไกล ไม่มีดินแดนให้ยึด"} ได้ที่นั่งในการประชุมสันติภาพ สงครามจบ ค.ศ. 1918`, act: () => { ww().ally1 = true; ww().bloc = "allies"; startWar("สงครามโลกครั้งที่ 1", ["germany"], 1918, { boost: 1.4 }); return fx({ legit: 4 }); } },
      { label: "ร่วมฝ่ายเยอรมนี รบกับอังกฤษและฝรั่งเศส", hint: `${au21_colonies(["britain", "france"]).length ? `ยึดอาณานิคมของอังกฤษและฝรั่งเศส (${au21_colonies(["britain", "france"]).length} พื้นที่) ได้ถ้าชนะ` : "ไม่มีอาณานิคมให้ยึด"} อังกฤษและฝรั่งเศสจะยกพลขึ้นบกตอบโต้ สงครามจบ ค.ศ. 1918`, act: () => { ww().bloc = "central"; startWar("สงครามโลกครั้งที่ 1", ["britain", "france"].filter((id) => S.polities[id]), 1918, { boost: 1.4 }); return fx({ fac: { warriors: 10 } }); } },
      { label: "เป็นกลางและค้าขายกับทุกฝ่าย", hint: "การค้า +8 ทรัพย์ +40", act: () => fx({ trade: 8, treasury: 40 }) },
    ],
  },
  gw_ww2: {
    title: () => "สหรัฐฯ ยื่นคำขาดถึงมหาอำนาจแห่งเอเชีย",
    body: () => {
      const jp = gwJapan(), foes = gwList(gwWestFoes());
      const conquests = gwConquests().length;
      const demand = conquests ? `เรียกร้องให้คืนดินแดน ${conquests} พื้นที่ที่ยึดมานอกแผ่นดินไทย` : "เรียกร้องให้ลดกองทัพและเปิดตลาดให้สินค้าตะวันตก";
      return `ค.ศ. 1941 ${S.nation} เป็นมหาอำนาจ กำลังรบราว ${pct(greatPowerRatio())}% ของมหาอำนาจที่แข็งที่สุดในเอเชีย ${foes} งดส่งน้ำมันและเหล็ก ${demand}`
        + (jp ? ` ${gwJp()} ชวนให้ร่วมรบ` : " (ในประวัติศาสตร์จริง ญี่ปุ่นโดนคว่ำบาตรแบบนี้ แต่ในโลกนี้ไม่มีญี่ปุ่นแล้ว ตะวันตกจึงหันมาที่เรา)");
    },
    choices: () => {
      const jp = gwJapan(), west = gwWestFoes(), wn = gwList(west);
      const conquests = gwConquests();
      const out = [];
      if (jp) out.push({ label: `ร่วมกับ${gwJp()} รบกับ${wn}`, hint: "ได้น้ำมันจากหมู่เกาะ ถ้าชนะ สหรัฐฯ จะบุกทางทะเล สงครามจบ ค.ศ. 1945", act: () => { const W = ww(); W.axis = true; W.bloc = "axis"; S.polities.japan.rel = 70; startWar("สงครามมหาเอเชียบูรพา", gwWestFoes(), 1945, { boost: 2.5, allies: ["japan"].filter((id) => alive(id)) }); return fx({ fac: { warriors: 10 } }); } });
      out.push({ label: jp ? `รบกับ${wn} โดยไม่พึ่ง${gwJp()}` : `ปฏิเสธคำขาด รบกับ${wn}`, hint: jp ? "ศัตรูมากขึ้น แต่ไม่ต้องแบ่งดินแดนให้ใคร" : "รบกับตะวันตกตามลำพัง สงครามจบ ค.ศ. 1945", act: () => { const W = ww(); W.bloc = "axis"; startWar("สงครามแปซิฟิก", gwWestFoes().concat(gwJapan() ? ["japan"] : []), 1945, { boost: 2.5 }); return fx({ legit: 4, fac: { warriors: 12 } }); } });
      if (jp) out.push({ label: `ร่วมกับสหรัฐฯ รบกับ${gwJp()}`, hint: "ได้น้ำมันและอาวุธจากสหรัฐฯ สงครามจบ ค.ศ. 1945", act: () => { const W = ww(); W.bloc = "allies"; startWar("สงครามมหาเอเชียบูรพา", ["japan"], 1945, { boost: 2, allies: ["usa", "britain"].filter((id) => alive(id)) }); return addLasting("อาวุธและน้ำมันจากสหรัฐฯ", { mil: 0.25 }, 5, "ความช่วยเหลือระหว่างสงคราม"); } });
      if (conquests.length) out.push({ label: `ยอมคืนดินแดน (${conquests.length} พื้นที่นอกแผ่นดินไทย)`, hint: "เสียดินแดนที่ยึดมา ชอบธรรม −10 สหรัฐฯ ยกเลิกการคว่ำบาตร", act: () => { gwConquests().forEach((r) => dissolvePolityRegion(r.id)); return fx({ legit: -10 }); } });
      else out.push({ label: "ยอมลดกองทัพและเปิดตลาด", hint: "งบทัพลดลง กำลังรบ −20% 10 ปี ชอบธรรม −6 การค้า +6 สหรัฐฯ ยกเลิกการคว่ำบาตร", act: () => { addLasting("ลดกองทัพตามคำขาดสหรัฐฯ", { mil: -0.2 }, 10, "ยอมตามคำขาด"); return fx({ legit: -6, trade: 6 }); } });
      return out;
    },
  },
  gw_end: {
    title: () => `${(gw() || {}).name || "สงคราม"} จบลง`,
    body: () => {
      const o = warOutcome();
      return `ศึก ${gw().battles} ครั้ง ยึดดินแดนศัตรูได้ ${o.gained.length} พื้นที่${o.gained.length ? ` (${o.gained.map(regName).join(", ")})` : ""} เสียดินแดนเดิม ${o.lost.length} พื้นที่ กำลังรบตอนจบเทียบกับศัตรูรวม ${pct(Math.min(o.ratio, 9.99))}% · ผล: ${({ victory: "ชนะ", defeat: "แพ้", stalemate: "เสมอ" })[o.result]}`;
    },
    choices: () => {
      const o = warOutcome(), W = gw(), P = S.player;
      const finish = (txt) => { W.enemies.forEach((id) => { if (S.polities[id]) delete S.polities[id].warBoost; }); (P.cwars || []).filter((cwz) => W.enemies.includes(cwz.enemy) || cwz.co.some((x) => W.enemies.includes(x))).forEach((cwz) => endWar(cwz, `สงครามกับ${polName(cwz.enemy)}จบลงพร้อม${W.name || "สงครามโลก"}`, "info")); P.gwar = null; delete S.cooldown.gw; return txt; };
      if (o.result === "victory") return [{ label: "ลงนามสันติภาพในฐานะผู้ชนะ", hint: `${o.gained.length ? "เก็บดินแดนที่ยึดได้ " : ""}ชอบธรรม +12 มหาอำนาจที่แพ้อ่อนแอลง`, act: () => { if (typeof noteWin === "function") W.enemies.forEach((id) => { if (S.polities[id] && S.polities[id].tag === "west") noteWin(id); }); W.enemies.forEach((id) => { if (S.polities[id]) S.polities[id].basePower = Math.round((S.polities[id].basePower || 0) * 0.6); }); addDivergence(`${S.nation} ชนะ${W.name} เหนือ${W.enemies.map(polName).join(" ")}`); return finish(fx({ legit: 12, trade: 6 })); } }];
      if (o.result === "defeat") return [{ label: "ยอมรับเงื่อนไขของผู้ชนะ", hint: `${o.gained.length ? "คืนดินแดนที่ยึดมา " : ""}ทรัพย์ −40% ถูกจำกัดกองทัพ 20 ปี`, act: () => { o.gained.forEach((rid) => transferRegion(rid, W.owners[rid], 35)); P.treasury *= 0.6; addLasting("ข้อจำกัดกองทัพหลังแพ้สงคราม", { mil: -0.4 }, 20, "ห้ามมีกองทัพใหญ่ ต่างชาติตั้งฐานทัพ"); return finish(fx({ legit: -12 })); } }];
      if (!o.gained.length) return [{ label: "สงบศึก ต่างฝ่ายต่างถอยทัพ", hint: "ไม่มีดินแดนที่ต้องคืน ชอบธรรม −2", act: () => finish(fx({ legit: -2 })) }]; // nothing was taken: "keep or return land" would be empty words
      return [
        { label: "สงบศึก คืนดินแดนกันตามเดิม", hint: "ชอบธรรม −2", act: () => { o.gained.forEach((rid) => transferRegion(rid, W.owners[rid], 35)); return finish(fx({ legit: -2 })); } },
        { label: "สงบศึก แต่ไม่คืนดินแดน", hint: "เก็บดินแดน แรงกดดันจากชาติตะวันตก +50", act: () => { const C = colState(); W.enemies.forEach((id) => { C.pressure[id] = Math.min(100, (C.pressure[id] || 0) + 50); }); return finish(fx({ legit: 3 })); } },
      ];
    },
  },
});

/* ---------- Branch the 1914 and 1941 timeline entries for a great power ---------- */
TIMELINE.forEach((h) => {
  if (h.id === "h6_ww1_join") { const orig = h.run; h.run = () => { if (isGreatPower()) { S.fired.gw1 = true; return; } orig(); }; }
  if (h.id === "h6_ww1") { const orig = h.run; h.run = () => { orig(); if (isGreatPower()) queueEvent("gw_ww1", {}); }; }
  if (h.id === "h6_pacific") { const orig = h.run; h.run = () => { if (isGreatPower()) { S.player.gpSkipJapan = true; queueEvent("gw_ww2", {}); } orig(); }; }
});

/* ---------- Test scenario: start as a great power just before a world war ---------- */
async function startGreatPowerScenario(year, onProgress) {
  newGame({ seed: Math.floor(Math.random() * 1e6), nation: "สยามมหาอำนาจ" });
  setAlloc("learn", 30);
  const bot = (e) => { if (e.def === "ending") { advanceChapter(e.params.ch); return; } const d = EV[e.def]; const ch = d.choices(e.params).filter((c) => !c.disabled); const safe = ch.find((c) => !/ยอมส่งบรรณาการ|ยอมเป็นเมืองขึ้น|ยก.*ให้/.test(c.label)) || ch[0]; if (safe) safe.act(e.params); };
  let n = 0;
  while (S.year < year - 1) {
    for (let i = 0; i < 40 && S.year < year - 1; i++) {
      n++; tick();
      if (n % 5 === 0) { const t = [...new Set(playerRegions().flatMap((r) => [...MAP.adj[r.id]]))].filter((id) => S.regions[id].owner !== "P"); for (const id of t) { const a = actionInfo(id); const u = a.find((x) => x.id === "unite" && x.ok); if (u) { doAction(id, "unite"); break; } const g = a.find((x) => x.id === "gift" && x.ok); if (g) { doAction(id, "gift"); break; } } }
      while (S.queue.length) { const e = S.queue.shift(); if (e.def === "gameover") { S.ended = false; S.gameOver = null; continue; } try { bot(e); } catch (err) { /* keep going */ } }
      if (S.player.tributeTo) S.player.tributeTo = null;
    }
    if (onProgress) onProgress(S.year);
    await new Promise((r) => setTimeout(r, 0));
  }
  // make the realm a great power of its era
  const P = S.player, core = DATA.THAI_LAND.concat(["lpb", "vte", "xieng", "champasak", "tonle", "kampong", "shan", "mon", "tenas", "xsbn", "kelantan"]);
  core.forEach((rid) => { if (S.regions[rid] && S.regions[rid].owner !== "P") annexRegion(rid, 70); });
  if (!playerRegions().some((r) => r.id === P.capital)) P.capital = "central";
  // near-historical tech: drop what the bot raced ahead to, grant what the era already had
  const histOk = (id) => DATA.TECHS[id] && DATA.TECHS[id].real <= year;
  P.techs = P.techs.filter(histOk);
  for (const id in P.techYear) if (!histOk(id)) delete P.techYear[id];
  Object.values(DATA.TECHS).filter((t) => histOk(t.id)).forEach((t) => { if (!hasTech(t.id)) { P.techs.push(t.id); P.techYear[t.id] = S.year; } });
  P.progress = {}; P.research = null; if (P.rqueue) P.rqueue = []; P.frontier = null; P.solar = 0; P.knowledge = 0;
  P.histPace = true; // research beyond the real calendar gets steep (can be switched off in the research tab)
  const tierCap = (tiers, u) => { if (!u) return; let t = 0; tiers.forEach((x, i) => { if ((!x.tech || hasTech(x.tech)) && (!x.need2 || hasTech(x.need2))) t = i; }); u.tier = Math.min(u.tier, t); };
  if (typeof SHIP_TIERS !== "undefined") tierCap(SHIP_TIERS, P.fleet);
  if (typeof AIR_TIERS !== "undefined") { if (P.air && !hasTech("balloon")) P.air.n = 0; tierCap(AIR_TIERS, P.air); }
  const histForces = () => { // a great power of its era has a navy and (from WW1) an air arm at the era's best tier
    if (typeof fleet !== "function") return;
    const f = fleet(); const mature = (id) => !id || (hasTech(id) && DATA.TECHS[id].real <= year - 5);
    f.tier = SHIP_TIERS.reduce((t, x, i) => (mature(x.tech) ? i : t), 0); f.n = Math.max(f.n, Math.min(fleetCap(), 16));
    if (hasTech("airplane")) { const a = airforce(); a.tier = AIR_TIERS.reduce((t, x, i) => (mature(x.tech) && mature(x.need2) ? i : t), 0); a.n = Math.max(a.n, Math.min(airCap(), year >= 1930 ? 12 : 4)); }
  };
  if (P.links && typeof LINKS !== "undefined") P.links = P.links.filter((l) => LINKS[l.type] && hasTech(LINKS[l.type].tech));
  playerRegions().forEach((r) => { for (const line in DATA.BUILD) { const B = DATA.BUILD[line]; if (B.coastal && !MAP.coastal[r.id]) continue; let lv = 0; while (lv < B.lv.length && (!B.lv[lv][1] || hasTech(B.lv[lv][1]))) lv++; r.bld[line] = lv; } r.projs = []; r.pop *= 2; r.loyalty = 75; });
  histForces();
  Object.assign(P, { wisdom: 75, central: 70, legit: 80, stab: 80, cohesion: 75, treasury: 3000, influence: 100, tp: 20, shock: 0, weariness: 0, tributeTo: null });
  setAlloc("army", 25);
  P.lasting = P.lasting.filter((l) => l.name !== "สนธิสัญญาไม่เป็นธรรม");
  if (P.colonial) { P.colonial.pressure = {}; P.colonial.treaties = 0; }
  if (P.eco) P.eco.last = null; // the budget is recomputed on the first real year
  S.queue = [];
  log(`(ฉากทดสอบ) ${S.nation} เป็นมหาอำนาจแห่งเอเชีย ค.ศ. ${S.year}`, "diverge");
  return S;
}

/* ---------- v1.7: drop ruler names and dynasty labels from state names once that era is over ---------- */
const NAME_FIX = [
  [800, "หลินอี้ (จามปา)", "จามปา"], [940, "น่านเจ้า", "อาณาจักรต้าหลี่"], [1226, "(ราชวงศ์ลี้)", "(ราชวงศ์ตรัน)"],
  [1300, "(พ่อขุนรามคำแหง)", ""], [1300, "มะตะราม-ไศเลนทร", "มัชปาหิต"], [1320, "(พญามังราย)", ""], [1335, "(โชกุนคามากุระ)", "(รัฐบาลมุโรมาจิ)"],
  [1375, "(เจ้าฟ้างุ้ม)", ""], [1400, "(ราชวงศ์ตรัน)", "(ราชวงศ์โห)"], [1585, "(บุเรงนอง)", ""], [1590, "มัชปาหิต", "มะตะราม"],
  [1762, "(อลองพญา)", ""], [1858, "(EIC)", ""], [1912, "(เมจิ)", "(ไทโช)"], [1926, "(ไทโช)", "(โชวะ)"],
];
function fixPolityNames(a, b) {
  for (const id in S.polities) {
    const p = S.polities[id]; if (id === "P" || !p.name || !p.name.includes(a)) continue;
    p.name = p.name.replace(a, b).replace(/\s{2,}/g, " ").trim();
  }
}
TIMELINE.push(...NAME_FIX.map(([y, a, b], i) => H(y, "nf_" + i, () => fixPolityNames(a, b))));
TIMELINE.sort((a, b) => a.y - b.y);
