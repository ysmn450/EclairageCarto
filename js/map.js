// ==LOGIC==
const T = DATA.types, ZN = DATA.zones, PR = DATA.parents, DP = DATA.deps, CITIES = DATA.cities, FM = DATA.fm, DM = DATA.dm;

// Injection non-intrusive des ajouts CSV et modifications locales (démo)
(function applyLocalDemoChanges() {
  const added = JSON.parse(localStorage.getItem('ec_added') || '[]');
  added.forEach(item => {
    let c = CITIES.find(x => x.name.toLowerCase().includes((item.ville || '').toLowerCase())) || CITIES[0];
    let ti = T.indexOf(item.type);
    if (ti < 0) { T.push(item.type); ti = T.length - 1; }
    let zi = ZN.indexOf(item.rue);
    if (zi < 0) { ZN.push(item.rue); zi = ZN.length - 1; }
    c.new.push([item.num, item.id, zi, item.lat, item.lon, ti, 0, 0, item.watts ?? null]);
    if (c.dmn) c.dmn.push(0);
    c.newType = true;
  });

  const edits = JSON.parse(localStorage.getItem('ec_edits') || '{}');
  Object.entries(edits).forEach(([key, val]) => {
    const [ciStr, b, iStr] = key.split('|');
    const c = CITIES[+ciStr];
    if (!c) return;
    const r = (b === 'o' ? c.old : c.new)[+iStr];
    if (!r) return;
    if (val.typeIdx != null) r[5] = val.typeIdx;
    r[8] = val.watts;
    if (val.zoneName) {
      let zi = ZN.indexOf(val.zoneName);
      if (zi < 0) { ZN.push(val.zoneName); zi = ZN.length - 1; }
      r[2] = zi;
    }
  });
})();

const UNK = new Set(['INCONNU', '(vide)', 'NR', 'MANQUANT', 'ABSENT']), TRAVAUX = new Set(), CH = {};
const DIS = new Set(['SHP', 'IM', 'CDMT', 'SBP', 'BF', 'CW', 'FLUO']);
const COLT = {'LED':'#16a34a','SHP':'#f59e0b','IM':'#2563eb','CDMT':'#7c3aed','CW':'#06b6d4','SBP':'#eab308','BF':'#92400e','FLUO':'#ec4899','MIXTE':'#a16207','HALOGENE':'#fb7185','NON LED':'#be185d','INCONNU':'#6b7280','MANQUANT':'#dc2626','(vide)':'#d1d5db','NR':'#d1d5db'};
const colorOfT = i => COLT[T[i]] || '#111827';
const tlab = i => T[i] === 'NR' ? 'Non renseigné' : T[i];
const LAT0 = 48.935, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540, MAXR = 50, MAXEDGE = 100;
function wpx(lat, lon) { const s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256]; }
CITIES.forEach(c => [c.old, c.new].forEach(a => a.forEach(r => { const p = wpx(r[3], r[4]); r[9] = p[0]; r[10] = p[1]; r[11] = (r[4] - 2.32) * KX; r[12] = (r[3] - LAT0) * KY; })));
DATA.arm.forEach(a => { const p = wpx(a[2], a[3]); a[6] = p[0]; a[7] = p[1]; });
const DEPC = {BLEU:'#3b82f6',MAGENTA:'#d946ef',MARRON:'#a16207',NOIR:'#374151',OCRE:'#ca8a04',ORANGE:'#f97316',VERT:'#22c55e',ROUGE:'#ef4444'};
const PAL = ['#06b6d4','#a855f7','#f43f5e','#14b8a6','#eab308','#8b5cf6','#84cc16','#0ea5e9','#fb7185','#10b981'];
const depCache = new Map();
function depColor(name) {
  if (depCache.has(name)) return depCache.get(name);
  const up = name.toUpperCase(); let c = null;
  for (const k in DEPC) if (new RegExp('(^|[-_ ])' + k + '($|[-_ ])').test(up)) { c = DEPC[k]; break; }
  if (!c) { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; c = PAL[h % PAL.length]; }
  depCache.set(name, c); return c;
}

const PAIRC = {}, MC = new Map();
function getPairs(ci) {
  if (PAIRC[ci]) return PAIRC[ci];
  const c = CITIES[ci], cell = 60, g = new Map(), P = [];
  c.new.forEach((n, j) => { const k = Math.floor(n[11] / cell) + ',' + Math.floor(n[12] / cell); if (!g.has(k)) g.set(k, []); g.get(k).push(j); });
  c.old.forEach((o, i) => {
    const cx = Math.floor(o[11] / cell), cy = Math.floor(o[12] / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = g.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const j of L) { const n = c.new[j], d = Math.hypot(o[11] - n[11], o[12] - n[12]); if (d <= MAXR) P.push({i, j, d, r: Math.round(d * 10) / 10, mis: o[5] === n[5] ? 0 : 1}); }
    }
  });
  P.sort((p, q) => p.r - q.r || p.mis - q.mis || p.d - q.d);
  return PAIRC[ci] = P;
}
function getMatch(ci, tol) {
  const key = ci + '|' + tol; if (MC.has(key)) return MC.get(key);
  if (MC.size > 40) MC.clear();
  const c = CITIES[ci], o2n = new Int32Array(c.old.length).fill(-1), n2o = new Int32Array(c.new.length).fill(-1), pairs = [];
  for (const p of getPairs(ci)) { if (p.r > tol + 0.1) break; if (p.d > tol || o2n[p.i] >= 0 || n2o[p.j] >= 0) continue; o2n[p.i] = p.j; n2o[p.j] = p.i; pairs.push(p); }
  const m = {o2n, n2o, pairs}; MC.set(key, m); return m;
}
const isDisT = ti => DIS.has(T[ti]);
function pairKind(c, i, j) {
  if (!c.newType) return 'nt';
  const a = c.old[i][5], b = c.new[j][5];
  return a === b ? 'same' : 'chg';
}
const isDL = (c, i, j) => c.newType && isDisT(c.old[i][5]) && T[c.new[j][5]] === 'LED';
function statOld(c, m, i) { const j = m.o2n[i]; return j < 0 ? 'old' : pairKind(c, i, j); }
function statNew(c, m, j) { const i = m.n2o[j]; return i < 0 ? 'new' : pairKind(c, i, j); }

const DEPE = new Map();
function depEdges(ci, base) {
  const key = ci + base; if (DEPE.has(key)) return DEPE.get(key);
  const rows = base === 'o' ? CITIES[ci].old : CITIES[ci].new, groups = new Map(), E = [];
  rows.forEach((r, i) => { if (DP[r[7]]) { if (!groups.has(r[7])) groups.set(r[7], []); groups.get(r[7]).push(i); } });
  groups.forEach((ids, dep) => {
    const n = ids.length; if (n < 2) return;
    const inT = new Uint8Array(n), best = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1); best[0] = 0;
    for (let it = 0; it < n; it++) {
      let u = -1, bv = Infinity; for (let k = 0; k < n; k++) if (!inT[k] && best[k] < bv) { bv = best[k]; u = k; }
      if (u < 0) break; inT[u] = 1;
      if (from[u] >= 0 && bv <= MAXEDGE) E.push([ids[from[u]], ids[u], dep]);
      const ru = rows[ids[u]];
      for (let k = 0; k < n; k++) if (!inT[k]) { const rk = rows[ids[k]], d = Math.hypot(ru[11] - rk[11], ru[12] - rk[12]); if (d < best[k]) { best[k] = d; from[k] = u; } }
    }
  });
  DEPE.set(key, E); return E;
}

if (typeof L === 'undefined') { document.getElementById('err').style.display = 'block'; throw new Error('Leaflet indisponible'); }
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STAT_LAB = {same:'Apparié, même type de lampe', chg:'Apparié, type de lampe modifié', nt:'Apparié (type de la nouvelle base non fourni)', old:'Ancienne base seule (sans correspondance)', new:'Nouvelle base seule (sans correspondance)'};
const STAT_COL = {same:'#4b5563', chg:'#ea580c', nt:'#6b7280', old:'#dc2626', new:'#2563eb'};
const badge = ti => `<span class="b" style="background:${colorOfT(ti)};${T[ti] === '(vide)' || T[ti] === 'NR' ? 'color:#111' : ''}">${esc(tlab(ti))}</span>`;

const TILES = {
  sat: () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Imagery &copy; Esri'}),
  plan: () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Map &copy; Esri'})
};
const mopt = {zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, zoomSnap: 0.5};
const maps = ['m1', 'm2', 'm3'].map(id => L.map(id, mopt).setView([48.935, 2.35], 13));
let tiles = [];
function setBase() { tiles.forEach((t, k) => maps[k].removeLayer(t)); tiles = maps.map(m => TILES[$('fb').value]().addTo(m)); }
let syncing = false;
maps.forEach(m => m.on('moveend', () => {
  if (!$('sync').checked || syncing) return;
  syncing = true; const c = m.getCenter(), z = m.getZoom();
  maps.forEach(o => { if (o !== m && (o.getZoom() !== z || o.getCenter().distanceTo(c) > 0.5)) o.setView(c, z, {animate: false}); });
  syncing = false;
}));

let ST = null;
const radiusAt = z => Math.max(2.5, Math.min(8, (z - 11) * 1.1));
function drawLines(ctx, geo, segs) {
  segs.forEach((arr, color) => {
    [[3.2, .22, '#ffffff'], [1.5, .75, color]].forEach(([w, al, col]) => {
      ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) {
        const x1 = arr[k] * geo.sc - geo.px, y1 = arr[k + 1] * geo.sc - geo.py, x2 = arr[k + 2] * geo.sc - geo.px, y2 = arr[k + 3] * geo.sc - geo.py;
        if ((x1 < -20 && x2 < -20) || (y1 < -20 && y2 < -20) || (x1 > geo.w + 20 && x2 > geo.w + 20) || (y1 > geo.h + 20 && y2 > geo.h + 20)) continue;
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      }
      ctx.stroke();
    });
  });
  ctx.globalAlpha = 1;
}
function drawLinks(ctx, geo, links) {
  links.forEach(l => {
    ctx.strokeStyle = l.col; ctx.lineWidth = l.w; ctx.globalAlpha = .9; ctx.beginPath();
    ctx.moveTo(l.a[0] * geo.sc - geo.px, l.a[1] * geo.sc - geo.py); ctx.lineTo(l.b[0] * geo.sc - geo.px, l.b[1] * geo.sc - geo.py); ctx.stroke();
  });
  ctx.globalAlpha = 1;
}
function drawSet(ctx, geo, s, shape, r) {
  const n = s.x.length;
  for (let k = 0; k < n; k++) {
    const x = s.x[k] * geo.sc - geo.px, y = s.y[k] * geo.sc - geo.py;
    if (x < -12 || y < -12 || x > geo.w + 12 || y > geo.h + 12) continue;
    ctx.globalAlpha = s.a[k]; ctx.fillStyle = s.c[k];
    if (shape === 'c') { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke(); }
    else { ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeRect(x - r, y - r, 2 * r, 2 * r); }
    if (s.ring[k]) { ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = '#facc15'; ctx.beginPath(); ctx.arc(x, y, r + 3.5, 0, 6.2832); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}
let SEL_ARM = null;
function drawArm(ctx, geo, list, r) {
  ctx.globalAlpha = 1;
  list.forEach(a => {
    const x = a[6] * geo.sc - geo.px, y = a[7] * geo.sc - geo.py, d = r * 1.9;
    if (x < -15 || y < -15 || x > geo.w + 15 || y > geo.h + 15) return;
    ctx.fillStyle = '#1F2A44'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (SEL_ARM && a[0] === SEL_ARM.num && a[4] === SEL_ARM.ci) {
      const d2 = d + 4;
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(x, y - d2); ctx.lineTo(x + d2, y); ctx.lineTo(x, y + d2); ctx.lineTo(x - d2, y); ctx.closePath(); ctx.stroke();
    }
  });
}
const PL = L.Layer.extend({
  initialize: function (kind) { this.kind = kind; },
  onAdd: function (map) {
    this._map = map; this._c = document.createElement('canvas'); this._c.style.position = 'absolute'; this._c.style.pointerEvents = 'none';
    map.getPanes().overlayPane.appendChild(this._c); map.on('moveend zoomend resize viewreset', this.redraw, this); this.redraw();
  },
  onRemove: function (map) { map.off('moveend zoomend resize viewreset', this.redraw, this); this._c.remove(); },
  redraw: function () {
    const m = this._map; if (!m || !ST) return;
    const sz = m.getSize(), pad = 0.4, w = Math.ceil(sz.x * (1 + 2 * pad)), h = Math.ceil(sz.y * (1 + 2 * pad)), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const c = this._c; c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px';
    const ox = -sz.x * pad, oy = -sz.y * pad; L.DomUtil.setPosition(c, m.containerPointToLayerPoint([ox, oy]).round());
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pb = m.getPixelBounds().min, geo = {sc: Math.pow(2, m.getZoom()), px: pb.x + ox, py: pb.y + oy, w, h}, r = radiusAt(m.getZoom());
const k = this.kind, onlyArm = $('arm').checked;
    if (k === 0) drawLines(ctx, geo, ST.dep.o); else if (k === 1) drawLines(ctx, geo, ST.dep.n); else { drawLines(ctx, geo, ST.dep.o); drawLines(ctx, geo, ST.dep.n); if (!onlyArm) drawLinks(ctx, geo, ST.links); }
    if (onlyArm) drawArm(ctx, geo, k === 0 ? ST.arm.A : k === 1 ? ST.arm.N : ST.arm.A.concat(ST.arm.N), r);
    if (!onlyArm) {
      if (k === 0) drawSet(ctx, geo, ST.o, 'c', r); else if (k === 1) drawSet(ctx, geo, ST.n, 's', r); else { drawSet(ctx, geo, ST.o, 'c', r); drawSet(ctx, geo, ST.n, 's', r); }
    }
  },
  hit: function (cp) {
    const m = this._map; if (!ST) return null;
    const sc = Math.pow(2, m.getZoom()), pb = m.getPixelBounds().min, r = radiusAt(m.getZoom()) + 4, k = this.kind, r2 = r * r;
    if (!$('arm').checked) {
      const sets = k === 0 ? [[ST.o, 'o']] : k === 1 ? [[ST.n, 'n']] : [[ST.o, 'o'], [ST.n, 'n']];
      for (let q = sets.length - 1; q >= 0; q--) {
        const s = sets[q][0], b = sets[q][1];
        for (let i = s.x.length - 1; i >= 0; i--) { if (s.a[i] < .5 && $('hl').checked) continue; const dx = s.x[i] * sc - pb.x - cp.x, dy = s.y[i] * sc - pb.y - cp.y; if (dx * dx + dy * dy <= r2) return {b, ci: s.ci[i], i: s.i[i]}; }
      }
    }
    if ($('arm').checked) { const list = k === 0 ? ST.arm.A : k === 1 ? ST.arm.N : ST.arm.A.concat(ST.arm.N); for (const a of list) { const dx = a[6] * sc - pb.x - cp.x, dy = a[7] * sc - pb.y - cp.y; if (dx * dx + dy * dy <= r2 * 1.8) return {b: 'a', a}; } }
    return null;
  }
});
const layers = maps.map((m, k) => new PL(k).addTo(m));

const selCities = () => { const v = $('fc').value; return v === '' ? CITIES.map((_, i) => i) : [+v]; };
function typeOk(ti) {
  const v = $('ft').value; if (!v) return true; const code = T[ti];
  if (v === 'g:LED') return code === 'LED'; if (v === 'g:DIS') return DIS.has(code); if (v === 'g:UNK') return UNK.has(code); if (v === 'g:OTH') return code !== 'LED' && !DIS.has(code);
  return code === v.slice(2);
}
function fillSelect(el, items, keep) { const cur = el.value; el.innerHTML = items.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); if (keep && items.some(x => x[0] === cur)) el.value = cur; }
function refreshDependent() {
  const sel = selCities(), single = sel.length === 1, c = single ? CITIES[sel[0]] : null;
  if (single) { const zs = new Set(); c.old.concat(c.new).forEach(r => zs.add(r[2])); fillSelect($('fz'), [['', 'Toutes les zones']].concat(Array.from(zs).filter(i => ZN[i]).sort((a, b) => ZN[a].localeCompare(ZN[b], 'fr')).map(i => [ZN[i], ZN[i]])), true); $('fz').disabled = false; }
  else { fillSelect($('fz'), [['', 'Toutes les zones']], false); $('fz').disabled = true; }
  if (single) {
    const cnt = {o: new Map(), n: new Map()}, f = c.ht ? 7 : 6;
    c.old.forEach(r => { if ((c.ht ? DP : PR)[r[f]]) cnt.o.set(r[f], (cnt.o.get(r[f]) || 0) + 1); });
    c.new.forEach(r => { if ((c.ht ? DP : PR)[r[f]]) cnt.n.set(r[f], (cnt.n.get(r[f]) || 0) + 1); });
    const ids = new Set([...cnt.o.keys(), ...cnt.n.keys()]), arr = c.ht ? DP : PR;
    const items = Array.from(ids).sort((a, b) => arr[a].localeCompare(arr[b], 'fr', {numeric: true})).map(i => [arr[i], `${arr[i]}  (anc. ${cnt.o.get(i) || 0} · nouv. ${cnt.n.get(i) || 0})`]);
    $('fpl').textContent = c.ht ? 'Départ HT' : 'Parent (armoire BT)';
    fillSelect($('fp'), [['', c.ht ? 'Tous les départs' : 'Tous les parents']].concat(items), true); $('fp').disabled = false;
  } else { $('fpl').textContent = 'Parent / départ'; fillSelect($('fp'), [['', 'Choisir une ville pour filtrer']], false); $('fp').disabled = true; }
  const co = new Map(), cn = new Map();
  sel.forEach(ci => { CITIES[ci].old.forEach(r => co.set(r[5], (co.get(r[5]) || 0) + 1)); CITIES[ci].new.forEach(r => cn.set(r[5], (cn.get(r[5]) || 0) + 1)); });
  const ts = Array.from(new Set([...co.keys(), ...cn.keys()])).sort((a, b) => T[a] === 'LED' ? -1 : T[b] === 'LED' ? 1 : T[a].localeCompare(T[b]));
  fillSelect($('ft'), [['', 'Tous les types'], ['g:LED', 'LED'], ['g:DIS', 'Lampes à décharge (SHP, IM, CDMT, SBP, BF, CW, FLUO)'], ['g:UNK', 'Inconnu / non renseigné (INCONNU, vide, NR, MANQUANT, ABSENT)'], ['g:OTH', 'Autres / non déterminé']]
    .concat(ts.map(i => ['t:' + T[i], `${tlab(i)}  (anc. ${co.get(i) || 0} · nouv. ${cn.get(i) || 0})`])), true);
  const fc = new Map(); sel.forEach(ci => CITIES[ci].fmo.forEach(k => { if (k >= 0) fc.set(k, (fc.get(k) || 0) + 1); }));
  fillSelect($('fm'), [['', 'Tous les modèles']].concat(Array.from(fc.keys()).sort((a, b) => FM[a].localeCompare(FM[b], 'fr')).map(k => [String(k), `${FM[k]}  (${fc.get(k)})`])), true);
  const dco = new Map(), dcn = new Map();
  sel.forEach(ci => { CITIES[ci].dmo.forEach(k => dco.set(k, (dco.get(k) || 0) + 1)); CITIES[ci].dmn.forEach(k => dcn.set(k, (dcn.get(k) || 0) + 1)); });
  fillSelect($('fd'), [['', 'Toutes']].concat(DM.map((_, k) => k).filter(k => dco.has(k) || dcn.has(k)).map(k => [String(k), `${DM[k]}  (anc. ${dco.get(k) || 0} · nouv. ${dcn.get(k) || 0})`])), true);
}

// Sauvegarde d'une modification depuis la carte éditable
window.savePointEdit = function(ci, b, i) {
  const c = CITIES[ci];
  const r = (b === 'o' ? c.old : c.new)[i];
  const typeIdx = +$('ed-type').value;
  const wVal = $('ed-watts').value.trim();
  const watts = wVal === '' ? null : parseFloat(wVal);
  const zoneName = $('ed-zone').value.trim();

  r[5] = typeIdx;
  r[8] = watts;
  if (zoneName) {
    let zi = ZN.indexOf(zoneName);
    if (zi < 0) { ZN.push(zoneName); zi = ZN.length - 1; }
    r[2] = zi;
  }
  if (b === 'n') c.newType = true;

  const edits = JSON.parse(localStorage.getItem('ec_edits') || '{}');
  edits[`${ci}|${b}|${i}`] = { typeIdx, watts, zoneName };
  localStorage.setItem('ec_edits', JSON.stringify(edits));

  delete PAIRC[ci];
  MC.clear();
  refreshDependent();
  render(false);
  maps.forEach(m => m.closePopup());
};

function popupHtml(h) {
  if (h.b === 'a') { const a = h.a; return `<div class="pop"><h3>${a[5] === 'A' ? 'Ancienne' : 'Nouvelle'} base · armoire / poste n° ${esc(a[0])}</h3><div><span class="k">Ville :</span> ${esc(CITIES[a[4]].name)}</div><div><span class="k">Zone :</span> ${esc(a[1]) || '—'}</div><div><span class="k">GPS :</span> ${a[2].toFixed(6)}, ${a[3].toFixed(6)}</div></div>`; }
  const c = CITIES[h.ci], isO = h.b === 'o', r = (isO ? c.old : c.new)[h.i], m = getMatch(h.ci, +$('tol').value);
  const j = isO ? m.o2n[h.i] : m.n2o[h.i], other = j >= 0 ? (isO ? c.new : c.old)[j] : null;
  const st = isO ? statOld(c, m, h.i) : statNew(c, m, h.i), dl = j >= 0 && (isO ? isDL(c, h.i, j) : isDL(c, j, h.i));
  const d = j >= 0 ? m.pairs.find(p => isO ? p.i === h.i : p.j === h.i).d : 0;
  const cp = other ? `<div><span class="k">Correspondance GPS :</span> ${isO ? 'nouveau' : 'ancien'} point n° <b>${esc(other[0])}</b> (ID ${esc(other[1])}), lampe ${badge(other[5])}, écart <b>${d.toFixed(1)} m</b></div>`
    : `<div><span class="k">Correspondance GPS :</span> aucun point de ${isO ? 'la nouvelle' : 'l’ancienne'} base à moins de ${$('tol').value} m</div>`;
  const par = PR[r[6]], dep = DP[r[7]], fmi = isO ? c.fmo[h.i] : (j >= 0 ? c.fmo[j] : -1), dmi = isO ? c.dmo[h.i] : (c.dmn ? c.dmn[h.i] : -1), dmj = j >= 0 ? (isO ? (c.dmn ? c.dmn[j] : -1) : c.dmo[j]) : -1;

  let editHtml = '';
  if (window.IS_EDITABLE) {
    const opts = T.map((t, idx) => `<option value="${idx}" ${idx === r[5] ? 'selected' : ''}>${esc(tlab(idx))}</option>`).join('');
    editHtml = `<div class="pop-edit">
      <div style="font-weight:bold;color:#1F2A44;margin-bottom:4px">✏️ Modifier ce point lumineux</div>
      <label>Type de lampe</label><select id="ed-type">${opts}</select>
      <label>Puissance (W)</label><input type="number" id="ed-watts" value="${r[8] != null ? r[8] : ''}" placeholder="ex: 45">
      <label>Zone / Rue</label><input type="text" id="ed-zone" value="${esc(ZN[r[2]] || '')}">
      <button type="button" style="width:100%;margin-top:4px" onclick="savePointEdit(${h.ci}, '${h.b}', ${h.i})">💾 Enregistrer la modification</button>
    </div>`;
  }

  return `<div class="pop"><h3>${isO ? 'Ancienne' : 'Nouvelle'} base · point n° ${esc(r[0])}</h3><div><span class="k">Ville :</span> ${esc(c.name)} · <span class="k">ID :</span> ${esc(r[1])}</div>
    <div><span class="k">Zone :</span> ${esc(ZN[r[2]]) || '—'}</div>${dmi >= 0 ? `<div><span class="k">Domanialité :</span> <b>${esc(DM[dmi])}</b>${dmj >= 0 && dmj !== dmi ? ` <span class="mut">(autre base : ${esc(DM[dmj])})</span>` : ''}</div>` : ''}<div><span class="k">Type de lampe :</span> ${badge(r[5])}${r[8] != null ? ' · ' + r[8] + ' W' : ''}</div>${fmi >= 0 ? `<div><span class="k">Luminaire (ancienne base) :</span> ${esc(FM[fmi])}</div>` : ''}
    ${par ? `<div><span class="k">Parent :</span> ${esc(par)}</div>` : ''}${dep ? `<div><span class="k">Départ :</span> <b style="color:${depColor(dep)}">${esc(dep)}</b></div>` : ''}
    <div><span class="k">GPS :</span> ${r[3].toFixed(6)}, ${r[4].toFixed(6)}</div>${cp}
    <div><span class="k">Statut :</span> <b style="color:${STAT_COL[st]}">${STAT_LAB[st]}</b>${dl ? ' · <b style="color:#16a34a">passage décharge → LED</b>' : ''}</div>${editHtml}</div>`;
}

maps.forEach((m, k) => {
  m.on('click', e => {
    const h = layers[k].hit(e.containerPoint);
    if (!h) { if (SEL_ARM) { SEL_ARM = null; layers.forEach(l => l.redraw()); } maps.forEach(x => x.closePopup()); return; }
    if (h.b === 'a') { openArmPair(h.a, k, e.latlng); return; }
    if (SEL_ARM) { SEL_ARM = null; layers.forEach(l => l.redraw()); }
    openPair(h, k, e.latlng);
  });
  let last = 0; m.on('mousemove', e => { const t = Date.now(); if (t - last < 70) return; last = t; m.getContainer().style.cursor = layers[k].hit(e.containerPoint) ? 'pointer' : ''; });
});

function render(fit) {
  const tol = +$('tol').value; $('tolv').textContent = tol;
  const sel = selCities(), single = sel.length === 1, hl = $('hl').checked, sf = $('fs').value, zf = $('fz').value, pf = $('fp').value, fmv = $('fm').value, fdv = $('fd').value, txOn = $('tx').checked;
  const S = {o: {x: [], y: [], c: [], a: [], ring: [], ci: [], i: []}, n: {x: [], y: [], c: [], a: [], ring: [], ci: [], i: []}, dep: {o: new Map(), n: new Map()}, links: [], arm: {A: [], N: []}};
  const pw = {o: {s: 0, n: 0}, n: {s: 0, n: 0}}, tot = {vo: 0, vn: 0, pairs: 0, same: 0, chg: 0, nt: 0, dl: 0, oldOnly: 0, newOnly: 0, nOld: 0, nNew: 0};
  const typeCnt = {o: new Map(), n: new Map()}, trans = new Map(), dlBy = new Map(), noType = [];
  sel.forEach(ci => {
    const c = CITIES[ci], m = getMatch(ci, tol), visO = new Uint8Array(c.old.length), visN = new Uint8Array(c.new.length);
    if (!c.newType) noType.push(c.name);
    tot.nOld += c.old.length; tot.nNew += c.new.length; tot.pairs += m.pairs.length; tot.oldOnly += c.old.length - m.pairs.length; tot.newOnly += c.new.length - m.pairs.length;
    const garde = r => !(txOn && TRAVAUX.has(String(r[1])));
    c.old.forEach(r => { if (garde(r)) typeCnt.o.set(r[5], (typeCnt.o.get(r[5]) || 0) + 1); }); c.new.forEach(r => { if (garde(r)) typeCnt.n.set(r[5], (typeCnt.n.get(r[5]) || 0) + 1); });
    m.pairs.forEach(p => {
      const k = pairKind(c, p.i, p.j); tot[k]++;
      if (c.newType) { const key = T[c.old[p.i][5]] + '|' + T[c.new[p.j][5]]; trans.set(key, (trans.get(key) || 0) + 1); }
      if (isDL(c, p.i, p.j)) { tot.dl++; const kk = T[c.old[p.i][5]]; dlBy.set(kk, (dlBy.get(kk) || 0) + 1); }
    });
    const pass = (r, st, dlf, fmi, dmi) => {
      if (!typeOk(r[5])) return false; if (txOn && TRAVAUX.has(String(r[1]))) return false; if (fmv !== '' && fmi !== +fmv) return false; if (fdv !== '' && dmi !== +fdv) return false; if (zf && ZN[r[2]] !== zf) return false;
      if (pf) { if (c.ht ? DP[r[7]] !== pf : PR[r[6]] !== pf) return false; }
      if (sf === 'dl') return dlf; return !sf || st === sf;
    };
    const oTmp = [], nTmp = [], oDim = [], nDim = [];
    c.old.forEach((r, i) => { const j = m.o2n[i], dlf = j >= 0 && isDL(c, i, j); if (pass(r, statOld(c, m, i), dlf, c.fmo[i], c.dmo[i])) { visO[i] = 1; tot.vo++; if (r[8] != null) { pw.o.s += r[8]; pw.o.n++; } (hl && !dlf ? oDim : oTmp).push([r, i, dlf]); } });
    c.new.forEach((r, j) => { const i = m.n2o[j], dlf = i >= 0 && isDL(c, i, j); if (pass(r, statNew(c, m, j), dlf, i >= 0 ? c.fmo[i] : -2, c.dmn ? c.dmn[j] : 0)) { visN[j] = 1; tot.vn++; if (r[8] != null) { pw.n.s += r[8]; pw.n.n++; } (hl && !dlf ? nDim : nTmp).push([r, j, dlf]); } });
    const flush = (list, dst, ring) => list.forEach(([r, i, dlf]) => { dst.x.push(r[9]); dst.y.push(r[10]); dst.c.push(colorOfT(r[5])); dst.a.push(hl && !dlf ? .2 : 1); dst.ring.push(ring && hl && dlf ? 1 : 0); dst.ci.push(ci); dst.i.push(i); });
    flush(oDim, S.o, false); flush(oTmp, S.o, false); flush(nDim, S.n, false); flush(nTmp, S.n, true);
    if ($('dep').checked && c.ht) [['o', c.old, visO], ['n', c.new, visN]].forEach(([b, rows, vis]) => depEdges(ci, b).forEach(([a, z, dep]) => {
      if (!vis[a] || !vis[z]) return; const col = depColor(DP[dep]); if (!S.dep[b].has(col)) S.dep[b].set(col, []);
      S.dep[b].get(col).push(rows[a][9], rows[a][10], rows[z][9], rows[z][10]);
    }));
    if ($('links').checked) m.pairs.forEach(p => {
      if (!visO[p.i] || !visN[p.j] || p.d <= 0.3) return; const dlf = isDL(c, p.i, p.j), k = pairKind(c, p.i, p.j);
      if (hl && !dlf) return; const o = c.old[p.i], n = c.new[p.j];
      S.links.push({a: [o[9], o[10]], b: [n[9], n[10]], col: dlf ? '#facc15' : (k === 'chg' ? '#fb923c' : '#f9fafb'), w: dlf ? 2.4 : 1.4});
    });
  });
DATA.arm.forEach(a => { if (sel.includes(a[4]) && (!zf || a[1] === zf)) (a[5] === 'A' ? S.arm.A : S.arm.N).push(a); });
  if (!S.arm.A.length) S.arm.A = S.arm.N;
  ST = S; layers.forEach(l => l.redraw());
  if ($('arm').checked) {
    const nbArm = new Set([...S.arm.A, ...S.arm.N]).size;
    $('t1').textContent = `ANCIENNE BASE ◆ armoires · ${S.arm.A.length} postes`;
    $('t2').textContent = `NOUVELLE BASE ◆ armoires · ${S.arm.N.length} postes`;
    $('t3').textContent = `COMPARATIF ◆ armoires · ${nbArm} postes`;
  } else {
    $('t1').textContent = `ANCIENNE BASE ● cercles · ${tot.vo} points`;
    $('t2').textContent = `NOUVELLE BASE ■ carrés · ${tot.vn} points`;
    $('t3').textContent = `COMPARATIF ● ancienne + ■ nouvelle · ${tot.vo + tot.vn} points`;
  }
  const nm = single ? CITIES[sel[0]].name : 'Les 6 villes';
  $('stats').innerHTML = `<b>${esc(nm)}</b> · Ancienne : <b>${tot.nOld}</b> · Nouvelle : <b>${tot.nNew}</b> · Appariés (≤ ${tol} m) : <b>${tot.pairs}</b> (même type : ${tot.same} · type modifié : <b style="color:#ea580c">${tot.chg}</b>${tot.nt ? ` · type nouveau non fourni : ${tot.nt}` : ''}) · <b style="color:#16a34a">Décharge → LED : ${tot.dl}</b> · Ancienne seule : <b style="color:#dc2626">${tot.oldOnly}</b> · Nouvelle seule : <b style="color:#2563eb">${tot.newOnly}</b>`;
  const w = $('warn');
  if (noType.length) { w.style.display = 'block'; w.textContent = `Type de lampe de la nouvelle base non fourni pour : ${noType.join(', ')}. Ses points apparaissent en gris « Non renseigné » ; le passage décharge → LED et les types modifiés ne sont calculables que pour les autres villes.`; } else w.style.display = 'none';
  renderChips(sel, typeCnt, single); renderSummary(sel, typeCnt, trans, dlBy, tot, noType, pw, pf); syncBoutons();
  if (fit) fitAll();
}
function fitAll() {
  let a = 90, b = 190, c2 = -90, d = -190;
  selCities().forEach(ci => CITIES[ci].old.concat(CITIES[ci].new).forEach(r => { if (r[3] < a) a = r[3]; if (r[3] > c2) c2 = r[3]; if (r[4] < b) b = r[4]; if (r[4] > d) d = r[4]; }));
  maps.forEach(m => m.invalidateSize()); maps[2].fitBounds([[a, b], [c2, d]], {padding: [20, 20]});
}
function renderChips(sel, typeCnt, single) {
  const ts = Array.from(new Set([...typeCnt.o.keys(), ...typeCnt.n.keys()])).sort((a, b) => T[a] === 'LED' ? -1 : T[b] === 'LED' ? 1 : T[a].localeCompare(T[b]));
  let h = '<b>Types de lampe :</b> ' + ts.map(i => `<span class="chip tp${$('ft').value === 't:' + T[i] ? ' on' : ''}" data-t="${esc(T[i])}" style="border-color:${colorOfT(i)}"><i style="background:${colorOfT(i)}"></i><b>${esc(tlab(i))}</b> ${typeCnt.o.get(i) || 0} → ${typeCnt.n.get(i) || 0}</span>`).join('');
  if (single && CITIES[sel[0]].ht) {
    const c = CITIES[sel[0]], dc = new Map(); c.old.concat(c.new).forEach(r => { if (DP[r[7]]) dc.set(r[7], (dc.get(r[7]) || 0) + 1); });
    h += '<span class="sep"></span><b>Départs HT :</b> ' + Array.from(dc.keys()).sort((a, b) => DP[a].localeCompare(DP[b])).map(i => `<span class="chip dep${$('fp').value === DP[i] ? ' on' : ''}" data-d="${esc(DP[i])}" style="border-color:${depColor(DP[i])}"><i style="background:${depColor(DP[i])}"></i>${esc(DP[i])}</span>`).join('');
  } else if (sel.some(ci => CITIES[ci].ht)) h += '<span class="sep"></span><i>Départs HT tracés pour Épinay-sur-Seine et Saint-Ouen-sur-Seine (choisir une ville pour le détail).</i>';
  $('chips').innerHTML = h;
  document.querySelectorAll('.chip.dep').forEach(el => el.onclick = () => bascule('fp', el.dataset.d));
  document.querySelectorAll('.chip.tp').forEach(el => el.onclick = () => bascule('ft', 't:' + el.dataset.t));
}
function renderSummary(sel, typeCnt, trans, dlBy, tot, noType, pw, pf) {
  const ts = Array.from(new Set([...typeCnt.o.keys(), ...typeCnt.n.keys()])).sort((a, b) => T[a] === 'LED' ? -1 : T[b] === 'LED' ? 1 : T[a].localeCompare(T[b]));
  const withType = sel.filter(ci => CITIES[ci].newType);
  let h = '';
  if (withType.length) {
    let ledLed = 0, disDis = 0, ledOther = 0;
    trans.forEach((v, k) => { const [a, b] = k.split('|'); if (a === 'LED' && b === 'LED') ledLed += v; else if (DIS.has(a) && DIS.has(b)) disDis += v; else if (a === 'LED') ledOther += v; });
    h += `<div><span class="kpi">Décharge → LED<br><b style="color:#16a34a">${tot.dl}</b></span><span class="kpi">Déjà LED (inchangées)<br><b>${ledLed}</b></span><span class="kpi">Restées à décharge<br><b>${disDis}</b></span><span class="kpi">LED → autre type<br><b>${ledOther}</b></span></div>`;
    if (dlBy.size) h += `<div>Détail du passage vers la LED : ${Array.from(dlBy.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<b>${esc(k)}</b> → LED : ${v}`).join(' · ')}</div>`;
    h += `<div style="color:#6b7280;font-size:11px">Calculé uniquement pour : ${withType.map(ci => esc(CITIES[ci].name)).join(', ')} (types de lampe disponibles dans les deux bases). Lampes à décharge = SHP, IM, CDMT, SBP, BF, CW, FLUO.</div>`;
  } else h += '<div>Aucune des villes sélectionnées n’a de type de lampe dans la nouvelle base : la comparaison de type est impossible.</div>';
  h += '<table><tr><th>Type</th><th>Ancienne</th><th>Nouvelle</th></tr>';
  ts.forEach(i => h += `<tr><td style="color:${colorOfT(i)};font-weight:bold">${esc(tlab(i))}</td><td>${typeCnt.o.get(i) || 0}</td><td>${typeCnt.n.get(i) || 0}</td></tr>`);
  h += `<tr><th>Total</th><th>${tot.nOld}</th><th>${tot.nNew}</th></tr></table>`;
  if (withType.length) {
    const tt = Array.from(new Set(Array.from(trans.keys()).flatMap(k => k.split('|')))).sort((a, b) => a === 'LED' ? -1 : b === 'LED' ? 1 : a.localeCompare(b));
    h += `<div><b>Transitions de type entre points appariés</b> (ligne = ancienne, colonne = nouvelle ; tolérance ${tot.nOld ? $('tol').value : ''} m)</div><table><tr><th></th>${tt.map(t => `<th>${esc(t)}</th>`).join('')}</tr>`;
    tt.forEach(a => h += `<tr><th>${esc(a)}</th>${tt.map(b => { const v = trans.get(a + '|' + b) || 0; return `<td style="${v && a !== b ? (DIS.has(a) && b === 'LED' ? 'background:#dcfce7;font-weight:bold' : 'background:#ffedd5;font-weight:bold') : ''}">${v || ''}</td>`; }).join('')}</tr>`);
    h += '</table>';
  }
  h += `<div class="charts"><div><canvas id="cv1" width="240" height="250"></canvas></div><div><canvas id="cv2" width="240" height="250"></canvas></div>${pf ? '<div><canvas id="cv3" width="280" height="250"></canvas><div class="mut" id="pwinfo"></div></div>' : ''}</div>`;
  $('sumbody').innerHTML = h;
  drawCharts(typeCnt, pw, pf);
}

const GRP = [['LED', '#16a34a'], ['Décharge', '#f59e0b'], ['Inconnu / non renseigné', '#7c3aed'], ['Autres', '#6b7280']];
function groupCounts(cnt) {
  const g = [0, 0, 0, 0];
  cnt.forEach((n, ti) => { const code = T[ti]; g[code === 'LED' ? 0 : DIS.has(code) ? 1 : UNK.has(code) ? 2 : 3] += n; });
  return g;
}
function chart(id, type, titre, labels, data, colors) {
  const el = $(id); if (!el || typeof Chart === 'undefined') return;
  if (CH[id]) { try { CH[id].destroy(); } catch (e) {} }
  CH[id] = new Chart(el, {type, data: {labels, datasets: [{data, backgroundColor: colors}]},
    options: {responsive: false, animation: false, plugins: {title: {display: true, text: titre}, legend: {display: type === 'doughnut', position: 'bottom', labels: {boxWidth: 10, font: {size: 10}}}}}});
}
function drawCharts(typeCnt, pw, pf) {
  chart('cv1', 'doughnut', 'Avant (ancienne base)', GRP.map(g => g[0]), groupCounts(typeCnt.o), GRP.map(g => g[1]));
  chart('cv2', 'doughnut', 'Après audit (nouvelle base)', GRP.map(g => g[0]), groupCounts(typeCnt.n), GRP.map(g => g[1]));
  if (pf && $('cv3')) {
    if (pw.n.n === 0) { $('cv3').style.display = 'none'; $('pwinfo').textContent = 'Puissance non fournie dans la nouvelle base pour cette ville : comparaison impossible.'; return; }
    chart('cv3', 'bar', 'Puissance installée (kW) · ' + pf, ['Avant', 'Après audit'], [+(pw.o.s / 1000).toFixed(2), +(pw.n.s / 1000).toFixed(2)], ['#f59e0b', '#16a34a']);
    $('pwinfo').textContent = `Calculé sur ${pw.o.n} points (avant) et ${pw.n.n} points (après) ayant une puissance renseignée${Math.abs(pw.o.n - pw.n.n) > 0.2 * Math.max(pw.o.n, pw.n.n) ? ' : écart important, à prendre avec prudence.' : '.'}`;
  }
}
function exportCsv() {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', tol = +$('tol').value;
  const rows = [['Ville', 'Statut', 'Passage décharge → LED', 'N° ancien', 'ID ancien', 'Zone ancienne', 'Parent ancien', 'Départ ancien', 'Type ancien', 'N° nouveau', 'ID nouveau', 'Zone nouvelle', 'Parent nouveau', 'Départ nouveau', 'Type nouveau', 'Écart GPS (m)', 'Domanialité ancienne', 'Domanialité nouvelle']];
  selCities().forEach(ci => {
    const c = CITIES[ci], m = getMatch(ci, tol);
    c.old.forEach((o, i) => { const j = m.o2n[i], n = j >= 0 ? c.new[j] : null, p = j >= 0 ? m.pairs.find(x => x.i === i) : null;
      rows.push([c.name, STAT_LAB[statOld(c, m, i)], n && isDL(c, i, j) ? 'Oui' : 'Non', o[0], o[1], ZN[o[2]], PR[o[6]], DP[o[7]], tlab(o[5]), n ? n[0] : '', n ? n[1] : '', n ? ZN[n[2]] : '', n ? PR[n[6]] : '', n ? DP[n[7]] : '', n ? tlab(n[5]) : '', p ? p.d.toFixed(2).replace('.', ',') : '', DM[c.dmo[i]], j >= 0 && c.dmn ? DM[c.dmn[j]] : '']); });
    c.new.forEach((n, j) => { if (m.n2o[j] < 0) rows.push([c.name, STAT_LAB.new, 'Non', '', '', '', '', '', '', n[0], n[1], ZN[n[2]], PR[n[6]], DP[n[7]], tlab(n[5]), '', '', c.dmn ? DM[c.dmn[j]] : '']); });
  });
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'correspondance_' + ($('fc').value === '' ? '6_villes' : CITIES[+$('fc').value].k) + '_' + tol + 'm.csv'; a.click();
}
fillSelect($('fc'), [['', 'Les 6 villes']].concat(CITIES.map((c, i) => [String(i), c.name + (c.ht ? ' (HT)' : ' (BT)')])), false);
['fc'].forEach(id => $(id).addEventListener('change', () => { $('fp').value = ''; $('fz').value = ''; refreshDependent(); render(true); }));
['fp', 'fz', 'ft', 'fs', 'fm', 'fd', 'tx', 'hl', 'dep', 'arm', 'links'].forEach(id => $(id).addEventListener('change', () => render(false)));
$('tol').addEventListener('input', () => render(false));
$('fb').addEventListener('change', setBase);
$('fit').onclick = fitAll; $('csv').onclick = exportCsv;
window.addEventListener('resize', () => maps.forEach(m => m.invalidateSize()));

$('qdl').onclick = () => bascule('fs', 'dl');
$('qun').onclick = () => bascule('ft', 'g:UNK');
$('qrs').onclick = () => { ['fp', 'fz', 'ft', 'fs', 'fm', 'fd'].forEach(id => $(id).value = ''); $('hl').checked = false; $('tx').checked = false; for (const k in memo) delete memo[k]; render(false); };

$('txf').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    TRAVAUX.clear(); String(rd.result).split(/[\r\n;,\t]+/).map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean).forEach(x => TRAVAUX.add(x));
    $('tx').disabled = TRAVAUX.size === 0; $('tx').checked = TRAVAUX.size > 0; $('txn').textContent = '(' + TRAVAUX.size + ' ID)'; render(false);
  };
  rd.readAsText(f);
});

function buildHome() {
  const led = a => a.filter(r => T[r[5]] === 'LED').length;
  $('cards').innerHTML = CITIES.map((c, ci) => {
    const pa = (100 * led(c.old) / c.old.length).toFixed(1), pn = c.newType ? (100 * led(c.new) / c.new.length).toFixed(1) : null;
    const dl = c.newType ? getMatch(ci, 10).pairs.filter(p => isDL(c, p.i, p.j)).length : 0;
    return `<div class="card" data-ci="${ci}"><h3>${esc(c.name)}</h3>
      <div>LED : <b>${pa}%</b> → ${pn === null ? '<i>type non fourni</i>' : `<span class="big">${pn}%</span>`}</div>
      <div class="bar"><i style="width:${pn === null ? 0 : pn}%"></i></div>
      <div class="mut">${pn === null ? '' : dl + ' points décharge → LED<br>'}${c.old.length} points avant · ${c.new.length} après</div></div>`;
  }).join('') + '<div class="card" data-ci=""><h3>Les 6 villes</h3><div class="mut">Toutes les villes sur la même carte</div></div>';
}
$('cards').onclick = e => {
  const k = e.target.closest('.card'); if (!k) return;
  $('fc').value = k.dataset.ci; $('fp').value = ''; $('fz').value = ''; refreshDependent();
  $('home').style.display = 'none'; render(true);
};
$('homebtn').onclick = () => { buildHome(); $('home').style.display = 'block'; };

const memo = {};
function bascule(id, valeur) {
  const el = $(id);
  if (el.value === valeur) { el.value = memo[id] !== undefined && memo[id] !== valeur ? memo[id] : ''; delete memo[id]; }
  else { memo[id] = el.value; el.value = valeur; }
  render(false);
}
function syncBoutons() {
  $('qdl').classList.toggle('on', $('fs').value === 'dl');
  $('qun').classList.toggle('on', $('ft').value === 'g:UNK');
}

function openPair(h, k, latlng) {
  const c = CITIES[h.ci], mt = getMatch(h.ci, +$('tol').value);
  const io = h.b === 'o' ? h.i : mt.n2o[h.i], jn = h.b === 'n' ? h.i : mt.o2n[h.i];
  const pop = (map, b, i, ll, pan) => L.popup({
    maxWidth: 420,
    autoPan: pan,
    autoPanPaddingTopLeft: [10, 34],
    autoPanPaddingBottomRight: [10, 10]
  }).setLatLng(ll).setContent(popupHtml({b, ci: h.ci, i})).openOn(map);
  const lo = io >= 0 ? [c.old[io][3], c.old[io][4]] : null, ln = jn >= 0 ? [c.new[jn][3], c.new[jn][4]] : null;
  if (k === 2) {
    if (lo) pop(maps[0], 'o', io, lo, false); else maps[0].closePopup();
    if (ln) pop(maps[1], 'n', jn, ln, false); else maps[1].closePopup();
    pop(maps[2], h.b, h.i, latlng, true);
  } else {
    if (k === 0) { if (ln) pop(maps[1], 'n', jn, ln, false); else maps[1].closePopup(); }
    if (k === 1) { if (lo) pop(maps[0], 'o', io, lo, false); else maps[0].closePopup(); }
    pop(maps[k], h.b, h.i, latlng, true);
  }
}

function findMirrorArm(list, a) {
  return list.find(x => x[4] === a[4] && x[0] === a[0])
    || list.find(x => x[4] === a[4] && Math.hypot(x[2] - a[2], x[3] - a[3]) < 0.0005)
    || null;
}

function openArmPair(a, k, latlng) {
  SEL_ARM = {num: a[0], ci: a[4]};
  layers.forEach(l => l.redraw());
  const aOld = findMirrorArm(ST.arm.A, a);
  const aNew = findMirrorArm(ST.arm.N, a);
  const pop = (map, arm, ll, pan) => L.popup({maxWidth: 440, autoPan: pan}).setLatLng(ll).setContent(popupHtml({b: 'a', a: arm})).openOn(map);
  if (k === 2) {
    if (aOld) pop(maps[0], aOld, [aOld[2], aOld[3]], false);
    if (aNew) pop(maps[1], aNew, [aNew[2], aNew[3]], false);
    pop(maps[2], a, latlng, true);
  } else {
    if (k === 0 && aNew) pop(maps[1], aNew, [aNew[2], aNew[3]], false);
    if (k === 1 && aOld) pop(maps[0], aOld, [aOld[2], aOld[3]], false);
    pop(maps[k], a, latlng, true);
  }
}
refreshDependent(); setBase(); render(true); buildHome();

// ==RECHERCHE UNIVERSELLE==
(function initGlobalSearch() {
  const inp = $('gsearch');
  const listEl = $('gsearch-list');
  const clr = $('gsearch-clear');
  if (!inp || !listEl) return;

  const SEARCH_FUZZY = true; // passer à false pour désactiver la correction de fautes
  const SEARCH_STOP = new Set([
    'rue', 'avenue', 'av', 'boulevard', 'bd', 'allee', 'impasse', 'place',
    'square', 'villa', 'chemin', 'passage', 'quai', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd'
  ]);

  const normS = s => String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’\-]/g, ' ')
    .replace(/\s+/g, ' ').trim();

  // Distance de Damerau-Levenshtein (gère lettres en trop, manquantes et inversées)
  function dlev(a, b) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    const d = Array.from({ length: la + 1 }, () => new Int32Array(lb + 1));
    for (let i = 0; i <= la; i++) d[i][0] = i;
    for (let j = 0; j <= lb; j++) d[0][j] = j;
    for (let i = 1; i <= la; i++) {
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, d[i - 2][j - 2] + 1);
        }
        d[i][j] = v;
      }
    }
    return d[la][lb];
  }

  function fuzzyScore(q, t) {
    if (!q || !t) return null;
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.includes(q)) return 2;
    if (!SEARCH_FUZZY) return null;

    const qtAll = q.split(' ');
    if (qtAll.some(w => /^\d+$/.test(w))) return null;
    const qt = qtAll.filter(w => !SEARCH_STOP.has(w));
    const tt = t.split(' ').filter(w => !SEARCH_STOP.has(w));
    const qWords = qt.length ? qt : qtAll;
    const tWords = tt.length ? tt : t.split(' ');

    let total = 0;
    for (const qw of qWords) {
      let best = 999;
      for (const tw of tWords) {
        let d = dlev(qw, tw);
        if (qw.length >= 3 && tw.startsWith(qw)) d = Math.min(d, 0.2);
        if (d < best) best = d;
      }
      const maxErr = qw.length <= 2 ? 0 : (qw.length <= 4 ? 1 : (qw.length <= 7 ? 2 : 3));
      if (best > maxErr) return null;
      total += best;
    }
    return 10 + total;
  }

  // Construction de l'index une seule fois au chargement
  const textItems = [];
  const pointItems = [];
  const zonesMap = new Map();
  const parentsMap = new Map();
  const depsMap = new Map();

  CITIES.forEach((c, ci) => {
    textItems.push({
      kind: 'city', tag: 'Ville', ci,
      label: c.name, sub: `${c.old.length} anc. · ${c.new.length} nouv.`,
      key: normS(c.name)
    });

    const scan = (rows, b) => rows.forEach((r, i) => {
      // Index points (numéro & ID)
      pointItems.push({
        kind: 'point', ci, b, i, r,
        num: String(r[0] || ''),
        id: String(r[1] || ''),
        numN: normS(r[0]),
        idN: normS(r[1])
      });
      // Rues / zones par ville
      const zName = ZN[r[2]];
      if (zName) {
        const k = ci + '|' + r[2];
        if (!zonesMap.has(k)) zonesMap.set(k, { ci, name: zName, o: 0, n: 0, rows: [] });
        const z = zonesMap.get(k);
        b === 'o' ? z.o++ : z.n++;
        z.rows.push(r);
      }
      // Parents (armoires BT)
      const pName = PR[r[6]];
      if (pName) {
        const k = ci + '|' + r[6];
        if (!parentsMap.has(k)) parentsMap.set(k, { ci, name: pName, o: 0, n: 0, rows: [] });
        const p = parentsMap.get(k);
        b === 'o' ? p.o++ : p.n++;
        p.rows.push(r);
      }
      // Départs
      const dName = DP[r[7]];
      if (dName) {
        const k = ci + '|' + r[7];
        if (!depsMap.has(k)) depsMap.set(k, { ci, name: dName, parentVal: pName || '', o: 0, n: 0, rows: [] });
        const dp = depsMap.get(k);
        b === 'o' ? dp.o++ : dp.n++;
        dp.rows.push(r);
      }
    });
    scan(c.old, 'o');
    scan(c.new, 'n');
  });

  zonesMap.forEach(z => textItems.push({
    kind: 'zone', tag: 'Rue / Zone', ci: z.ci, val: z.name, rows: z.rows,
    label: z.name, sub: `${CITIES[z.ci].name} · ${z.o} anc. · ${z.n} nouv.`,
    key: normS(z.name)
  }));
  parentsMap.forEach(p => textItems.push({
    kind: 'parent', tag: 'Parent', ci: p.ci, val: p.name, rows: p.rows,
    label: `Parent ${p.name}`, sub: `${CITIES[p.ci].name} · ${p.o} anc. · ${p.n} nouv.`,
    key: normS(p.name)
  }));
  depsMap.forEach(dp => textItems.push({
    kind: 'dep', tag: CITIES[dp.ci].ht ? 'Départ HT' : 'Départ', ci: dp.ci,
    val: dp.name, parentVal: dp.parentVal, rows: dp.rows,
    label: dp.name,
    sub: `${CITIES[dp.ci].name}${!CITIES[dp.ci].ht && dp.parentVal ? ' · parent ' + dp.parentVal : ''} · ${dp.o + dp.n} pts`,
    key: normS(dp.name)
  }));
  DATA.arm.forEach(a => textItems.push({
    kind: 'arm', tag: 'Armoire', ci: a[4], arm: a, lat: a[2], lon: a[3],
    label: `Armoire ${a[0]}`, sub: `${CITIES[a[4]].name}${a[1] ? ' · ' + a[1] : ''} (${a[5] === 'A' ? 'anc.' : 'nouv.'})`,
    key: normS(a[0] + ' ' + (a[1] || ''))
  }));
  FM.forEach((name, k) => {
    if (!name) return;
    textItems.push({
      kind: 'fm', tag: 'Luminaire', val: String(k),
      label: name, sub: 'Modèle (ancienne base)',
      key: normS(name)
    });
  });
  T.forEach((code, idx) => {
    if (!code) return;
    const lbl = tlab(idx);
    textItems.push({
      kind: 'type', tag: 'Lampe', val: code,
      label: lbl, sub: 'Filtrer par type de lampe',
      key: normS(lbl)
    });
  });

  function resetSearchFilters() {
    ['fp', 'fz', 'ft', 'fs', 'fm', 'fd'].forEach(id => { if ($(id)) $(id).value = ''; });
    if ($('hl')) $('hl').checked = false;
    if ($('tx')) $('tx').checked = false;
    if ($('arm')) $('arm').checked = false;
    for (const k in memo) delete memo[k];
  }

  function fitPoints(rows) {
    if (!rows || !rows.length) return;
    let a = 90, b = 190, c2 = -90, d = -190;
    rows.forEach(r => {
      if (r[3] < a) a = r[3];
      if (r[3] > c2) c2 = r[3];
      if (r[4] < b) b = r[4];
      if (r[4] > d) d = r[4];
    });
    maps.forEach(m => m.invalidateSize());
    if (a === c2 && b === d) {
      maps.forEach(m => m.setView([a, b], 18, { animate: false }));
    } else {
      maps.forEach(m => m.fitBounds([[a, b], [c2, d]], { padding: [30, 30], maxZoom: 18, animate: false }));
    }
  }

  function applyItem(it) {
    listEl.style.display = 'none';
    inp.value = it.label;
    clr.style.display = 'block';
    if ($('home')) $('home').style.display = 'none';

    if (it.kind === 'city') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); refreshDependent(); render(true);
    } else if (it.kind === 'zone') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); refreshDependent();
      $('fz').value = it.val; render(false); fitPoints(it.rows);
    } else if (it.kind === 'parent') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); refreshDependent();
      $('fp').value = it.val; render(false); fitPoints(it.rows);
    } else if (it.kind === 'dep') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); refreshDependent();
      if (CITIES[it.ci].ht) $('fp').value = it.val;
      else if (it.parentVal) $('fp').value = it.parentVal;
      render(false); fitPoints(it.rows);
    } else if (it.kind === 'fm') {
      const k = +it.val;
      const curCity = $('fc').value;
      if (curCity !== '' && !CITIES[+curCity].fmo.includes(k)) $('fc').value = '';
      resetSearchFilters(); refreshDependent();
      $('fm').value = it.val; render(false);
      const rows = [];
      selCities().forEach(ci => CITIES[ci].old.forEach((r, i) => { if (CITIES[ci].fmo[i] === k) rows.push(r); }));
      fitPoints(rows);
    } else if (it.kind === 'type') {
      resetSearchFilters(); refreshDependent();
      $('ft').value = 't:' + it.val; render(false);
    } else if (it.kind === 'arm') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); $('arm').checked = true;
      refreshDependent(); render(false);
      maps.forEach(m => m.setView([it.lat, it.lon], 18, { animate: false }));
      setTimeout(() => openArmPair(it.arm, 2, [it.lat, it.lon]), 60);
    } else if (it.kind === 'point') {
      $('fc').value = String(it.ci);
      resetSearchFilters(); refreshDependent(); render(false);
      const ll = [it.r[3], it.r[4]];
      maps.forEach(m => m.setView(ll, 19, { animate: false }));
      setTimeout(() => openPair({ b: it.b, ci: it.ci, i: it.i }, 2, ll), 60);
    }
  }

  let currentResults = [];
  function runSearch(raw) {
    const q = normS(raw);
    clr.style.display = raw ? 'block' : 'none';
    if (q.length < 2) { listEl.style.display = 'none'; currentResults = []; return; }

    const hits = [];
    for (const it of textItems) {
      const sc = fuzzyScore(q, it.key);
      if (sc !== null) hits.push({ sc, fuzzy: sc >= 10, it });
    }
    // Recherche exacte / préfixe / sous-chaîne sur numéros et IDs de points
    let ptCount = 0;
    for (const p of pointItems) {
      if (ptCount >= 8) break;
      let sc = null;
      if (p.numN === q || p.idN === q) sc = -1;
      else if (p.numN.startsWith(q) || p.idN.startsWith(q)) sc = 3;
      else if (q.length >= 4 && (p.numN.includes(q) || p.idN.includes(q))) sc = 4;
      if (sc !== null) {
        ptCount++;
        hits.push({
          sc, fuzzy: false,
          it: {
            kind: 'point', tag: p.b === 'o' ? 'Pt ancien' : 'Pt nouveau',
            ci: p.ci, b: p.b, i: p.i, r: p.r,
            label: `Point n° ${p.num || '—'}`,
            sub: `${CITIES[p.ci].name} · ID ${p.id} · ${ZN[p.r[2]] || '—'}`
          }
        });
      }
    }

    hits.sort((a, b) => a.sc - b.sc || a.it.label.localeCompare(b.it.label, 'fr'));
    currentResults = hits.slice(0, 20);

    if (!currentResults.length) {
      listEl.innerHTML = `<div class="gs-empty">Aucun résultat pour « ${esc(raw)} »</div>`;
    } else {
      listEl.innerHTML = currentResults.map((h, idx) =>
        `<div class="gs-item${idx === 0 ? ' active' : ''}" data-idx="${idx}">
          <div><div class="gs-main">${esc(h.it.label)}</div><div class="gs-sub">${esc(h.it.sub)}</div></div>
          <span class="gs-tag${h.fuzzy ? ' fuzzy' : ''}">${esc(h.fuzzy ? 'Approchant · ' + h.it.tag : h.it.tag)}</span>
        </div>`
      ).join('');
    }
    listEl.style.display = 'block';
  }

  inp.addEventListener('input', e => runSearch(e.target.value));
  inp.addEventListener('focus', () => { if (inp.value.trim().length >= 2) runSearch(inp.value); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Escape') listEl.style.display = 'none';
    if (e.key === 'Enter' && currentResults.length) { e.preventDefault(); applyItem(currentResults[0].it); }
  });
  listEl.addEventListener('click', e => {
    const row = e.target.closest('.gs-item');
    if (!row) return;
    applyItem(currentResults[+row.dataset.idx].it);
  });
  clr.addEventListener('click', () => {
    inp.value = ''; clr.style.display = 'none'; listEl.style.display = 'none'; inp.focus();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.gsearch-wrap')) listEl.style.display = 'none';
  });
})();


// ==ZOOM AUTO + RECENTRER (BASÉ SUR LES CARTES DU HAUT)==
(function () {
  function recentrerSurVilles() {
    if (typeof maps === 'undefined' || !maps.length) return;
    const pf = $('fp') ? $('fp').value : '';
    const zf = $('fz') ? $('fz').value : '';
    const pts = [];

    selCities().forEach(ci => {
      const c = CITIES[ci];
      c.old.concat(c.new).forEach(r => {
        if (zf && ZN[r[2]] !== zf) return;
        if (pf && (c.ht ? DP[r[7]] : PR[r[6]]) !== pf) return;
        if (r[3] && r[4]) pts.push([r[3], r[4]]);
      });
      if (!pf && $('arm') && $('arm').checked && typeof DATA !== 'undefined' && DATA.arm) {
        DATA.arm.forEach(a => {
          if (a[4] === ci && (!zf || a[1] === zf) && a[2] && a[3]) pts.push([a[2], a[3]]);
        });
      }
    });

    if (!pts.length) return;
    let a = 90, b = 190, c2 = -90, d = -190;
    pts.forEach(([lat, lon]) => {
      if (lat < a) a = lat;
      if (lat > c2) c2 = lat;
      if (lon < b) b = lon;
      if (lon > d) d = lon;
    });

    maps.forEach(m => m.invalidateSize());
    const ref = maps.reduce((best, m) => (m.getSize().y > best.getSize().y ? m : best), maps[0]);
    const pad = (pf || zf) ? [12, 12] : [10, 10];
    if (a === c2 && b === d) {
      ref.setView([a, b], 18, { animate: false });
    } else {
      ref.fitBounds([[a, b], [c2, d]], { padding: pad, maxZoom: 18, animate: false });
    }
    const center = ref.getCenter();
    const zoom = ref.getZoom();
    maps.forEach(m => {
      if (m !== ref) m.setView(center, zoom, { animate: false });
    });
  }

  function verifierZoomRecherche() {
    setTimeout(function () {
      if (document.querySelector('.leaflet-popup')) return;
      if (($('fz') && $('fz').value) || ($('fp') && $('fp').value)) {
        recentrerSurVilles();
      }
    }, 80);
  }

  if ($('fz')) $('fz').addEventListener('change', recentrerSurVilles);
  if ($('fp')) $('fp').addEventListener('change', recentrerSurVilles);

  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    if (e.target.closest('#fit')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      recentrerSurVilles();
    } else if (e.target.closest('#gsearch-list .gs-item')) {
      verifierZoomRecherche();
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'gsearch') {
      verifierZoomRecherche();
    }
  }, true);

  if (typeof fitAll === 'function') fitAll = recentrerSurVilles;
})();