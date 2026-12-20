// Construeix index_new.html (PR de Navarra) a partir de la plantilla extreta del mapa publicat + senders_new.json + comarques_full.json
const fs = require('fs');
let h = fs.readFileSync('template_shell.html', 'utf8');
const rp = (a, b) => { if (!h.includes(a)) throw new Error('no trobat: ' + a.slice(0, 70)); h = h.split(a).join(b); };
rp("/fmrm/.test(web) ? 'lFmrm' : 'lFeec'", "/fmrm/.test(web) ? 'lFmrm' : /nafarmendi/.test(web) ? 'lFndme' : 'lFeec'");
rp("lFmrm: 'Llistat de la FMRM',", "lFmrm: 'Llistat de la FMRM', lFndme: 'Cercador de la FNDME',");
rp("lFmrm: 'Listado de la FMRM',", "lFmrm: 'Listado de la FMRM', lFndme: 'Buscador de la FNDME',");
rp("lFmrm: 'FMRM list',", "lFmrm: 'FMRM list', lFndme: 'FNDME trail finder',");
rp("Aragó i la Regió de Múrcia", "Aragó, la Regió de Múrcia i Navarra");
const sd = fs.readFileSync('senders_new.json', 'utf8'), com = fs.readFileSync('comarques_full.json', 'utf8');
rp('<script src="senders.js"></script>', '<script>const SD=' + sd + ';\nconst COM=' + com + ';\n</script>');
fs.writeFileSync('index_new.html', h);
console.log('index_new.html', (h.length / 1e6).toFixed(2), 'MB');
