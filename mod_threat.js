/* ขวัญแผ่นดิน — v1.28 threats from neighbours (mod_threat)
 * Neighbours now scheme against the realm, more so when it is rich, weak, unruly or disliked, and more on harder
 * difficulty. First a warning comes (scouts, merchants or spies), a few years later the blow falls:
 *   - a strong state declares war (the full war system) or invades a border town;
 *   - a weaker one, or hill tribes, raid the border for loot and captives.
 * Between warning and attack the player can muster troops, send envoys, or pay them off.
 * State: S.player.threat = { pend: [{ id, region, kind, at, seen }], last, n }. Uses rng() only. */

const THR_DIFF = { easy: 0.55, normal: 1, hard: 1.7 };
function thr() { const P = S.player; if (!P.threat) P.threat = { pend: [], last: -99999, n: 0, paid: 0 }; return P.threat; }
function thrNeighbours() {
  const set = new Set();
  playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { const ow = S.regions[o].owner; if (ow && ow !== "P" && S.polities[ow] && S.polities[ow].alive) set.add(ow); }));
  return [...set];
}
/* our weakest town on their border */
function thrBorder(id) {
  const c = playerRegions().filter((r) => [...MAP.adj[r.id]].some((o) => S.regions[o].owner === id));
  if (!c.length) return null;
  c.sort((a, b) => regionDefense(a.id) - regionDefense(b.id) || (a.id < b.id ? -1 : 1));
  return c[0].id;
}
function thrAllowed(id) {
  const P = S.player, pol = S.polities[id];
  if (!pol || !pol.alive || id === "P") return false;
  if (P.tributeTo === id || pol.tributeTo === "P") return false;
  if (pol.tag === "west" && S.year >= 1800) return false; // colonial powers use ultimatums instead
  if (typeof dipNoWar === "function" && P.dip && dipNoWar(id)) return false;
  if (typeof atWarWith === "function" && P.cwars && atWarWith(id)) return false;
  if (S.cooldown["inv_" + id] && S.cooldown["inv_" + id] > S.year) return false;
  return !thr().pend.some((x) => x.id === id);
}
/* how tempting we look to them */
function thrTemptation(id, d) {
  const P = S.player, pol = S.polities[id];
  const ratio = polityPower(id) / Math.max(0.5, armyPower(d));
  const gross = P.eco && P.eco.last ? P.eco.last.gross : 5;
  const rich = Math.min(1.5, P.treasury / Math.max(40, gross * 10));
  const rel = pol.rel < -20 ? 1.6 : pol.rel < 10 ? 1 : pol.rel < 30 ? 0.5 : 0.15;
  const unrest = (P.stab < 35 ? 1.4 : 1) * (P.legit < 30 ? 1.2 : 1);
  return (pol.aggr || 1) * rel * unrest * (0.35 + Math.min(2, ratio)) * (0.7 + rich * 0.3) * (1 + Math.min(0.6, thr().paid * 0.15));
}
function thrStrong(id, d) { const pol = S.polities[id]; return pol.type !== "tribe" && polityPower(id) >= armyPower(d) * 0.6; }

function thrTick(dt, d) {
  if (S.year < -1600 || !playerRegions().length) return;
  const T = thr();
  // the blows that were warned of
  const due = T.pend.filter((x) => x.at <= S.year);
  if (due.length) T.pend = T.pend.filter((x) => x.at > S.year);
  for (const x of due) {
    if (!S.polities[x.id] || !S.polities[x.id].alive || S.player.tributeTo === x.id) continue;
    if (typeof dipNoWar === "function" && S.player.dip && dipNoWar(x.id)) continue;
    if (typeof atWarWith === "function" && S.player.cwars && atWarWith(x.id)) continue;
    const region = S.regions[x.region] && S.regions[x.region].owner === "P" && [...MAP.adj[x.region]].some((o) => S.regions[o].owner === x.id) ? x.region : thrBorder(x.id);
    if (!region) continue;
    S.cooldown["inv_" + x.id] = S.year + 25;
    if (x.kind === "war") {
      const pol = S.polities[x.id];
      if (pol.type !== "tribe" && pol.type !== "chiefdom" && S.year >= -200 && typeof cw === "function" && cw().length < 3) queueEvent("cw_declared", { polity: x.id, region });
      else queueEvent("invasion", { polity: x.id, region });
    } else queueEvent("thr_raid", { polity: x.id, region });
  }
  // new schemes
  if (T.pend.length >= 2) return;
  const gap = S.year - T.last; if (gap < 6) return;
  const mult = THR_DIFF[S.difficulty] || 1;
  const ns = thrNeighbours();
  for (const id of ns) {
    if (!thrAllowed(id)) continue;
    const p = 0.016 * thrTemptation(id, d) * mult * Math.min(1, gap / 25);
    if (!chance(p, dt)) continue;
    const region = thrBorder(id); if (!region) continue;
    const kind = thrStrong(id, d) ? "war" : "raid";
    const at = S.year + 3 + Math.floor(rng() * 6);
    T.pend.push({ id, region, kind, at, seen: S.year });
    T.last = S.year; T.n++;
    queueEvent("thr_warn", { polity: id, region, kind, at });
    break;
  }
}
function thrCancel(id) { const T = thr(); T.pend = T.pend.filter((x) => x.id !== id); }
function thrPend(id) { return thr().pend.find((x) => x.id === id); }
function thrEra() { return S.year < 1500 ? 0 : S.year < 1850 ? 1 : 2; }
function thrMusterCost() { const gross = S.player.eco && S.player.eco.last ? S.player.eco.last.gross : 5; return Math.max(8, Math.round(gross * 1.5)); }
function thrGiftCost() { return Math.max(10, Math.round(S.player.treasury * 0.15)); }

EV.thr_warn = {
  title: (p) => p.kind === "war" ? [`ข่าวศึก: ${polName(p.polity)}เตรียมทัพ`, `สายลับรายงาน: ${polName(p.polity)}เตรียมทัพ`, `${polName(p.polity)}ระดมพลใกล้ชายแดน`][thrEra()]
    : [`พวก${polName(p.polity)}ซุ่มดูหมู่บ้านชายแดน`, `ข่าวโจรชายแดนจาก${polName(p.polity)}`, `กองกำลังจาก${polName(p.polity)}เคลื่อนไหวที่ชายแดน`][thrEra()],
  body: (p) => {
    const reg = regName(p.region), yrs = Math.max(1, p.at - S.year), ours = Math.round(armyPower()), theirs = Math.round(polityPower(p.polity));
    const src = ["พรานป่าที่กลับจากชายแดน", "พ่อค้าที่เดินทางผ่านเมืองของเขา", "สายลับของเรา"][thrEra()];
    return p.kind === "war"
      ? `${src}เล่าว่า${polName(p.polity)}กำลังรวมไพร่พล ตีอาวุธ และสะสมเสบียง หมายจะยกมาตี${reg} คาดว่าอีกราว ${yrs} ปี · ทัพเขาราว ${theirs} ทัพเรา ${ours}`
      : `${src}เห็นคนแปลกหน้าจาก${polName(p.polity)}ด้อมมองยุ้งข้าวและคอกควายแถว${reg} คงจะมาปล้นในอีกไม่กี่ปี`;
  },
  choices: (p) => {
    const P = S.player, mc = thrMusterCost(), gc = thrGiftCost();
    const pol = S.polities[p.polity];
    const talk = clamp(0.35 + ((pol ? pol.rel : 0) + 20) / 150 + (P.legit - 50) / 250 + (p.kind === "raid" ? 0.1 : 0), 0.1, 0.85);
    return [
      { label: "ระดมพลเตรียมรับศึก", hint: `ทรัพย์ −${mc} · ป้องกัน +30% กำลังรบ +10% จนศึกผ่านไป · เสถียรภาพ −2`, disabled: P.treasury < mc,
        act: () => { P.treasury -= mc; P.lasting.push({ name: "ระดมพลรับศึก", mods: { defense: 0.3, mil: 0.1 }, desc: `เตรียมรับ${polName(p.polity)}`, until: p.at + 3 }); return fx({ stab: -2 }); } },
      { label: "ส่งทูตไปเจรจา", hint: `อิทธิพล −6 · โอกาสเขาล้มเลิก ${pct(talk)}%`, disabled: P.influence < 6,
        act: () => { P.influence -= 6; if (rng() < talk) { thrCancel(p.polity); if (pol) pol.rel = clamp(pol.rel + 10, -100, 100); return `${polName(p.polity)}ยอมล้มเลิก ไมตรี +10`; } return "เจรจาไม่สำเร็จ เขายังเตรียมทัพต่อ"; } },
      { label: "ส่งของกำนัลให้เลิกคิด", hint: `ทรัพย์ −${gc} · ได้ผลแน่ แต่คราวหน้าเพื่อนบ้านจะหวังของอีก`, disabled: P.treasury < gc,
        act: () => { P.treasury -= gc; thrCancel(p.polity); thr().paid++; if (pol) pol.rel = clamp(pol.rel + 5, -100, 100); return `${polName(p.polity)}รับของแล้วถอยไป`; } },
      { label: "เฝ้าดูไปก่อน", hint: "ไม่เสียอะไรตอนนี้", act: () => "" },
    ];
  },
};
EV.thr_raid = {
  title: (p) => [`พวก${polName(p.polity)}บุกปล้น${regName(p.region)}`, `โจรจาก${polName(p.polity)}ปล้นชายแดนที่${regName(p.region)}`, `กองกำลังจาก${polName(p.polity)}โจมตี${regName(p.region)}`][thrEra()],
  body: (p) => {
    const r = S.regions[p.region];
    return `${["คนจาก", "กองโจรจาก", "กองกำลังติดอาวุธจาก"][thrEra()]}${polName(p.polity)}ข้ามแดนมาตอนรุ่งสาง เผายุ้งข้าว ต้อนควาย และจับคนไปเป็นทาส ชาวบ้านที่${regName(p.region)} (${fmtPop(r ? r.pop : 0)} คน) หนีเข้าป่าและรอคำสั่ง`;
  },
  choices: (p) => {
    const P = S.player, r = S.regions[p.region];
    if (!r || r.owner !== "P") return [{ label: "เรื่องจบไปแล้ว", hint: "", act: () => "" }];
    if (!S.polities[p.polity] || !S.polities[p.polity].alive) return [{ label: "พวกเขาถอยไปเอง", hint: "", act: () => "" }];
    const odds = battleOdds(regionDefense(p.region) * 1.1, polityPower(p.polity) * 0.55), ransom = Math.max(8, Math.round(P.treasury * 0.1));
    return [
      { label: "ไล่ตีกลับ", hint: `โอกาสชนะ ${pct(odds)}% · ชนะ: ชอบธรรม +3 ยึดของคืน · แพ้: คนหาย ภักดีลด`,
        act: () => { const pol = S.polities[p.polity]; if (pol) pol.rel = clamp(pol.rel - 5, -100, 100);
          if (rng() < odds) { P.treasury += 6; return fx({ legit: 3, weariness: 2 }) + " · ไล่ตีกลับได้"; }
          r.pop *= 0.94; r.loyalty = clamp(r.loyalty - 8, 0, 100); P.treasury = Math.max(0, P.treasury - 8); return fx({ legit: -2, weariness: 3 }) + ` · แพ้ ${regName(p.region)}เสียคนและข้าว`; } },
      { label: "พาคนหลบเข้าเมือง ทิ้งไร่นา", hint: "ไม่ต้องรบ · คนในพื้นที่ −3% ภักดี −4", act: () => { r.pop *= 0.97; r.loyalty = clamp(r.loyalty - 4, 0, 100); return `ทิ้งไร่นาที่${regName(p.region)}`; } },
      { label: "จ่ายค่าไถ่คนที่ถูกจับ", hint: `ทรัพย์ −${ransom} · ภักดี +3`, disabled: P.treasury < ransom, act: () => { P.treasury -= ransom; r.loyalty = clamp(r.loyalty + 3, 0, 100); thr().paid++; return "ไถ่คนกลับมาได้"; } },
    ];
  },
};

function thrPane(tab) {
  if (tab !== "dip" && tab !== "top") return []; // "top": drawn by the overview right under the title
  const T = S.player.threat; if (!T || !T.pend.length) return [];
  return [el("div", { class: "card", style: "margin-top:8px;border-color:var(--vermilion)" },
    el("b", { text: "⚠️ ภัยที่กำลังมา" }),
    T.pend.map((x) => el("div", { class: "small", style: "margin-top:4px", text: `${x.kind === "war" ? "⚔️ " : "🏴 "}${polName(x.id)} ${x.kind === "war" ? "เตรียมยกทัพมาตี" : "จะมาปล้น"}${regName(x.region)} ราว ${fmtYear(x.at)}` })))];
}

MODS.push({
  id: "threat",
  tick(dt, d) { thrTick(dt, d); },
  pane(tab) { return thrPane(tab); },
  fuzz(r) { if (r() < 0.05) { const ns = thrNeighbours().filter(thrAllowed); if (ns.length) { const id = ns[Math.floor(r() * ns.length)], region = thrBorder(id); if (region) { thr().pend.push({ id, region, kind: r() < 0.5 ? "war" : "raid", at: S.year + 2, seen: S.year }); } } } },
});

GUIDE_MOD.push({ id: "threats", title: "ภัยจากเพื่อนบ้าน", body: [
  "เพื่อนบ้านจะคิดมาตีหรือปล้นเรา ยิ่งเรารวย ทัพอ่อน บ้านเมืองวุ่นวาย หรือไมตรีไม่ดี ยิ่งเสี่ยง ระดับยากยิ่งมาบ่อย",
  "ก่อนถูกตีมักมีข่าวเตือนล่วงหน้า 3–8 ปี เลือกได้ว่าจะระดมพล (ป้องกัน +30% จนศึกผ่านไป) ส่งทูตเจรจา หรือส่งของกำนัล (คราวหน้าเพื่อนบ้านจะหวังของอีก)",
  "รัฐที่แข็งพอจะประกาศสงคราม ส่วนชนเผ่าหรือรัฐเล็กจะมาปล้นชายแดน ไล่ตีกลับหรือพาคนหลบก็ได้",
  "ดูภัยที่กำลังมาได้ที่หน้าภาพรวมและหน้าการทูต"] });

if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "ข่าวศึก: ${…}เตรียมทัพ": "War news: {1} is gathering an army", "สายลับรายงาน: ${…}เตรียมทัพ": "Spies report: {1} is gathering an army", "${…}ระดมพลใกล้ชายแดน": "{1} is mustering near the border",
  "พวก${…}ซุ่มดูหมู่บ้านชายแดน": "{1} men are watching our border villages", "ข่าวโจรชายแดนจาก${…}": "Word of raiders from {1}", "กองกำลังจาก${…}เคลื่อนไหวที่ชายแดน": "Armed bands from {1} are moving on the border",
  "${…}เล่าว่า${…}กำลังรวมไพร่พล ตีอาวุธ และสะสมเสบียง หมายจะยกมาตี${…} คาดว่าอีกราว ${…} ปี · ทัพเขาราว ${…} ทัพเรา ${…}": "{1} say {2} is gathering men, forging weapons and storing food to attack {3}, in about {4} years · their army about {5}, ours {6}",
  "${…}เห็นคนแปลกหน้าจาก${…}ด้อมมองยุ้งข้าวและคอกควายแถว${…} คงจะมาปล้นในอีกไม่กี่ปี": "{1} saw strangers from {2} eyeing the granaries and buffalo pens around {3}; a raid will come within a few years",
  "พรานป่าที่กลับจากชายแดน": "Hunters back from the border", "พ่อค้าที่เดินทางผ่านเมืองของเขา": "Merchants who passed through their towns", "สายลับของเรา": "Our spies",
  "ระดมพลเตรียมรับศึก": "Muster the troops", "ทรัพย์ −${…} · ป้องกัน +30% กำลังรบ +10% จนศึกผ่านไป · เสถียรภาพ −2": "Treasury −{1} · Defence +30% Military +10% until it passes · Stability −2",
  "ส่งทูตไปเจรจา": "Send envoys", "อิทธิพล −6 · โอกาสเขาล้มเลิก ${…}%": "Influence −6 · {1}% chance they give up",
  "${…}ยอมล้มเลิก ไมตรี +10": "{1} gives up; relations +10", "เจรจาไม่สำเร็จ เขายังเตรียมทัพต่อ": "Talks failed; they keep preparing",
  "ส่งของกำนัลให้เลิกคิด": "Send gifts to buy them off", "ทรัพย์ −${…} · ได้ผลแน่ แต่คราวหน้าเพื่อนบ้านจะหวังของอีก": "Treasury −{1} · Sure to work, but neighbours will expect gifts next time",
  "${…}รับของแล้วถอยไป": "{1} took the gifts and backed off", "เฝ้าดูไปก่อน": "Wait and watch", "ไม่เสียอะไรตอนนี้": "Costs nothing now", "ระดมพลรับศึก": "Mustered for war", "เตรียมรับ${…}": "Ready for {1}",
  "พวก${…}บุกปล้น${…}": "{1} raid {2}", "โจรจาก${…}ปล้นชายแดนที่${…}": "Raiders from {1} loot the border at {2}", "กองกำลังจาก${…}โจมตี${…}": "Armed bands from {1} strike {2}",
  "${…}${…}ข้ามแดนมาตอนรุ่งสาง เผายุ้งข้าว ต้อนควาย และจับคนไปเป็นทาส ชาวบ้านที่${…} (${…} คน) หนีเข้าป่าและรอคำสั่ง": "{1}{2} crossed at dawn, burned granaries, drove off buffalo and took captives. The people of {3} ({4}) fled to the forest and wait for orders",
  "คนจาก": "Men from ", "กองโจรจาก": "Raiders from ", "กองกำลังติดอาวุธจาก": "Armed bands from ",
  "เรื่องจบไปแล้ว": "It is over", "พวกเขาถอยไปเอง": "They withdrew", "ไล่ตีกลับ": "Drive them back",
  "โอกาสชนะ ${…}% · ชนะ: ชอบธรรม +3 ยึดของคืน · แพ้: คนหาย ภักดีลด": "{1}% to win · Win: legitimacy +3, loot back · Lose: people lost, loyalty down",
  "ไล่ตีกลับได้": "Drove them back", "แพ้ ${…}เสียคนและข้าว": "Lost; {1} loses people and rice",
  "พาคนหลบเข้าเมือง ทิ้งไร่นา": "Pull people into the town, leave the fields", "ไม่ต้องรบ · คนในพื้นที่ −3% ภักดี −4": "No fight · local people −3% loyalty −4", "ทิ้งไร่นาที่${…}": "Abandoned the fields at {1}",
  "จ่ายค่าไถ่คนที่ถูกจับ": "Ransom the captives", "ทรัพย์ −${…} · ภักดี +3": "Treasury −{1} · Loyalty +3", "ไถ่คนกลับมาได้": "Ransomed them back",
  "⚠️ ภัยที่กำลังมา": "⚠️ Threats coming", "${…}${…} ${…}${…} ราว ${…}": "{1}{2} {3}{4} around {5}", "เตรียมยกทัพมาตี": " is preparing to attack ", "จะมาปล้น": " will raid ",
  "ภัยจากเพื่อนบ้าน": "Threats from neighbours",
  "เพื่อนบ้านจะคิดมาตีหรือปล้นเรา ยิ่งเรารวย ทัพอ่อน บ้านเมืองวุ่นวาย หรือไมตรีไม่ดี ยิ่งเสี่ยง ระดับยากยิ่งมาบ่อย": "Neighbours plan attacks and raids; being rich, weak, unruly or disliked raises the risk, and harder difficulty brings more",
  "ก่อนถูกตีมักมีข่าวเตือนล่วงหน้า 3–8 ปี เลือกได้ว่าจะระดมพล (ป้องกัน +30% จนศึกผ่านไป) ส่งทูตเจรจา หรือส่งของกำนัล (คราวหน้าเพื่อนบ้านจะหวังของอีก)": "A warning usually comes 3–8 years ahead: muster troops (defence +30% until it passes), send envoys, or send gifts (neighbours will expect more next time)",
  "รัฐที่แข็งพอจะประกาศสงคราม ส่วนชนเผ่าหรือรัฐเล็กจะมาปล้นชายแดน ไล่ตีกลับหรือพาคนหลบก็ได้": "Strong states declare war; tribes and small states raid the border, where you can fight or pull people back",
  "ดูภัยที่กำลังมาได้ที่หน้าภาพรวมและหน้าการทูต": "See coming threats on the Overview and Diplomacy pages",
});
