// Construeix index_new.html a partir de la plantilla extreta del mapa publicat + senders_new.json + comarques_full.json
const fs = require('fs');
let h = fs.readFileSync('template_shell.html', 'utf8');
const rp = (a, b) => { if (!h.includes(a)) throw new Error('no trobat: ' + a.slice(0, 70)); h = h.split(a).join(b); };
rp("(/femecv/.test(web) ? 'lFemecv' : 'lFeec')", "(/femecv/.test(web) ? 'lFemecv' : /senderosfam/.test(web) ? 'lFam' : 'lFeec')");
rp("lFeec: 'Llistat de la FEEC', lFemecv: 'Buscador de la FEMECV',", "lFeec: 'Llistat de la FEEC', lFemecv: 'Buscador de la FEMECV', lFam: 'Llistat de la FAM',");
rp("lFemecv: 'FEMECV trail finder',", "lFemecv: 'FEMECV trail finder', lFam: 'FAM list',");
// castellà: la clau lFemecv en es porta «Buscador de la FEMECV» també; afegim la FAM a la línia del castellà
const es = "lFeec: 'Listado de la FEEC', lFemecv: 'Buscador de la FEMECV',";
rp(es, es + " lFam: 'Listado de la FAM',");
rp("els petits recorreguts de Catalunya i la Comunitat Valenciana", "els petits recorreguts de Catalunya, la Comunitat Valenciana i Aragó");
rp("els PR de Catalunya i la Comunitat Valenciana", "els PR de Catalunya, la Comunitat Valenciana i Aragó");
const sd = fs.readFileSync('senders_new.json', 'utf8'), com = fs.readFileSync('comarques_full.json', 'utf8');
rp('<script src="senders.js"></script>', '<script>const SD=' + sd + ';\nconst COM=' + com + ';\n</script>');
fs.writeFileSync('index_new.html', h);
console.log('index_new.html', (h.length / 1e6).toFixed(2), 'MB');
