// Versions cohérentes dans chaque widget, et rechargement d'une page restée sur une ancienne version
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const racine = path.resolve(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8');
let ok = 0, ko = 0;
const verif = (c, m) => { c ? ok++ : ko++; if (!c) console.log('ÉCHEC', m); };
for (const w of ['liseuse', 'administration']) {
  const { version } = JSON.parse(lire(`${w}/version.json`));
  const html = lire(`${w}/index.html`);
  verif(lire(`${w}/${w}.js`).includes(`VERSION = "${version} (`), `${w} : VERSION du script`);
  verif(html.includes(`data-version="${version}"`), `${w} : data-version`);
  verif([...html.matchAll(/\?v=([^"]+)"/g)].every((m) => m[1] === version), `${w} : adresses des fichiers`);
}
(async () => {
  let publiee = 'neuve', panne = false;
  const pages = [];
  const serveur = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/w/version.json') { res.writeHead(panne ? 500 : 200); return res.end(JSON.stringify({ version: publiee })); }
    if (u.pathname === '/mise-a-jour.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(lire('commun/mise-a-jour.js')); }
    if (u.pathname !== '/w/') { res.writeHead(404); return res.end(); }
    pages.push(req.url);
    // l'adresse sans v reste « ancienne » 10 minutes dans le cache du navigateur, comme sur GitHub Pages
    res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'max-age=600' });
    res.end(`<p>${u.searchParams.get('v') || 'ancienne'}</p><script src="/mise-a-jour.js" data-version="${u.searchParams.get('v') === 'neuve' ? 'neuve' : 'ancienne'}"></script>`);
  });
  await new Promise((r) => serveur.listen(0, r));
  const base = `http://localhost:${serveur.address().port}/w/?access=full`;
  const navigateur = await chromium.launch();
  const p = await navigateur.newPage();
  const ouvrir = async () => { pages.length = 0; await p.goto(base); await p.waitForTimeout(500); };
  await ouvrir();
  verif((await p.textContent('p')) === 'neuve' && p.url().includes('access=full'), 'ancienne page rechargée, paramètres de Grist gardés');
  verif(pages.length === 2, 'un seul rechargement');
  publiee = 'pas encore servie';
  await ouvrir();
  verif(pages.length <= 2, 'page servie en retard : pas de boucle');
  publiee = 'ancienne';
  await ouvrir();
  verif(!p.url().includes('v='), 'à jour : pas de rechargement');
  publiee = 'neuve'; panne = true;
  await ouvrir();
  verif(!p.url().includes('v='), 'version.json illisible : le widget continue');
  await navigateur.close(); serveur.close();
  console.log(`${ok} réussis, ${ko} échecs`);
  process.exit(ko ? 1 : 0);
})();
