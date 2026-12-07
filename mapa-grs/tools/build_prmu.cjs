// Construeix index_new.html (PR de la Regió de Múrcia) a partir de la plantilla extreta del mapa publicat + senders_new.json + comarques_full.json
const fs = require('fs');
let h = fs.readFileSync('template_shell.html', 'utf8');
const rp = (a, b) => { if (!h.includes(a)) throw new Error('no trobat: ' + a.slice(0, 70)); h = h.split(a).join(b); };
rp("/senderosfam/.test(web) ? 'lFam' : 'lFeec'", "/senderosfam/.test(web) ? 'lFam' : /fmrm/.test(web) ? 'lFmrm' : 'lFeec'");
rp("lFam: 'Llistat de la FAM',", "lFam: 'Llistat de la FAM', lFmrm: 'Llistat de la FMRM',");
rp("lFam: 'Listado de la FAM',", "lFam: 'Listado de la FAM', lFmrm: 'Listado de la FMRM',");
rp("lFam: 'FAM list',", "lFam: 'FAM list', lFmrm: 'FMRM list',");
rp("la Comunitat Valenciana i Aragó", "la Comunitat Valenciana, Aragó i la Regió de Múrcia");
const sd = fs.readFileSync('senders_new.json', 'utf8'), com = fs.readFileSync('comarques_full.json', 'utf8');
rp('<script src="senders.js"></script>', '<script>const SD=' + sd + ';\nconst COM=' + com + ';\n</script>');
fs.writeFileSync('index_new.html', h);
console.log('index_new.html', (h.length / 1e6).toFixed(2), 'MB');
