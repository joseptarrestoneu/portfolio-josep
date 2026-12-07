// Exporta els senders del mapa de senders (mapa-grs/index.html) a mapa-ultraciclisme/senders.json,
// el fitxer que el mapa d'ultraciclisme baixa només quan s'activa un xip de senders.
// Els dos mapes comparteixen la base (mateixa projecció), de manera que els traçats no es tornen a projectar.
// Ús (des d'aquesta carpeta):  node export_senders.mjs
import fs from 'fs';
const G = '../index.html', OUT = '../../mapa-ultraciclisme/senders.json';
const line = fs.readFileSync(G, 'utf8').split('\n').find((l) => l.startsWith('<script>const SD=['));
const SD = JSON.parse(line.slice('<script>const SD='.length).replace(/;\s*$/, ''));
const out = SD.map((s) => ({ id: s.id, t: s.t, ref: s.ref, nom: s.nom, bk: s.bk, web: s.web, from: s.from, to: s.to, cc: s.cc, km: s.km, kmOsm: s.kmOsm, eu: s.eu, wp: s.wp, op: s.op, osm: s.osm, inc: s.inc, n: s.n, bb: s.bb, d: s.d }));
fs.writeFileSync(OUT, JSON.stringify(out));
const c = {}; out.forEach((s) => { c[s.t] = (c[s.t] || 0) + 1; });
console.log('senders.json', out.length, JSON.stringify(c), '— actualitza SEN_COUNT a mapa-ultraciclisme/index.html si han canviat els recomptes');
