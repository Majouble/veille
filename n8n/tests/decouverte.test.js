// W2 · Découverte : fonctions et nœuds Code simulés sur des sites fictifs
const fs = require('fs');
const { fonction, reponseTexte } = require('./bac.js');
const W2 = JSON.parse(fs.readFileSync(__dirname + '/../W2_Decouverte_des_sources.json'));
const sorties = {};
function run(nom, entree) {
  const n = W2.nodes.find((x) => x.name === nom);
  const $ = (x) => ({ first: () => sorties[x][0], all: () => sorties[x], get item() { return sorties[x][0]; } });
  const f = fonction(['$', '$input'], n.parameters.jsCode);
  const res = f($, { first: () => entree[0], all: () => entree });
  sorties[nom] = res; return res;
}
let ok = 0, ko = 0; const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const now = Math.floor(Date.now() / 1000);
sorties['Réglages'] = run('Réglages', [{ json: {} }]);
const choisies = run('Sources à découvrir', [{ json: { records: [
  { id: 1, fields: { Nom: 'Neuve', Site: 'https://a.fr', Active: true, Mode_collecte: '' } },
  { id: 2, fields: { Nom: 'Inactive', Site: 'https://b.fr', Active: false } },
  { id: 3, fields: { Nom: 'En place', Site: 'https://c.fr', Active: true, Mode_collecte: 'Flux RSS', Etat_flux: 'Flux RSS trouvé…' } },
  { id: 4, fields: { Nom: 'En erreur ancienne', Site: 'https://d.fr', Active: true, Mode_collecte: 'Flux RSS', Etat_flux: 'Erreur au relevé…', Verifie_le: now - 2 * 86400 } },
  { id: 5, fields: { Nom: 'En erreur récente', Site: 'https://e.fr', Active: true, Mode_collecte: 'Flux RSS', Etat_flux: 'Erreur au relevé…', Verifie_le: now - 3600 } },
  { id: 6, fields: { Nom: 'À redécouvrir', Site: 'https://f.fr', Active: true, Mode_collecte: 'Manuel', Redecouvrir: true } },
  { id: 7, fields: { Nom: 'Injoignable récente', Site: 'https://g.fr', Active: true, Mode_collecte: '', Etat_flux: 'Site injoignable le …', Verifie_le: now - 3600 } }] } }]);
eq(choisies.map((c) => c.json.source.id), [1, 4, 6], 'sources choisies');
eq(choisies[0].json.source.robots, 'https://a.fr/robots.txt', 'robots.txt');
const scenario = (site, robots, accueil, reponses) => {
  sorties['Une source à la fois'] = [{ json: { reglages: sorties['Réglages'][0].json.reglages, source: { id: 9, nom: 'Test', site, robots: site + '/robots.txt' } } }];
  sorties['Lire robots.txt'] = [robots === null ? { json: { error: { message: '404' } } } : reponseTexte(W2, 'Lire robots.txt', robots)];
  const cands = run("Analyser l'accueil", [accueil === null ? { json: { error: { message: 'getaddrinfo ENOTFOUND' } } } : reponseTexte(W2, "Lire l'accueil", accueil)]);
  const rep = cands.map((c) => (reponses[c.json.url] !== undefined ? reponseTexte(W2, 'Essayer les adresses', reponses[c.json.url]) : { json: { error: { message: '404 Not Found' } } }));
  sorties['Essayer les adresses'] = rep;
  const suite = run('Adresses à approfondir', rep);
  const rep2 = suite.map((c) => (reponses[c.json.url] !== undefined ? reponseTexte(W2, 'Essayer ces adresses', reponses[c.json.url]) : { json: { error: { message: '404 Not Found' } } }));
  return { cands: cands.map((c) => c.json.url), suite: suite.map((c) => c.json.url), champs: run('Choisir le mode', rep2)[0].json.actions[0][3] };
};
const flux = (n) => `<rss><channel>${Array.from({ length: n }, (_, i) => `<item><title>Article ${i + 1}</title><link>https://a.fr/actu/${i}</link></item>`).join('')}</channel></rss>`;
// 1. flux déclaré dans la page d'accueil
let r = scenario('https://a.fr', 'User-agent: *\nDisallow: /admin/\nSitemap: https://a.fr/sitemap-news.xml',
  '<html><head><link rel="alternate" type="application/rss+xml" href="/flux/actualites.xml"><link rel="alternate" type="application/rss+xml" href="/comments/feed"></head></html>',
  { 'https://a.fr/flux/actualites.xml': flux(12) });
eq(r.cands, ['https://a.fr/flux/actualites.xml', 'https://a.fr/sitemap-news.xml'], 'adresses essayées : flux déclaré, plan de robots.txt');
eq([r.champs.Mode_collecte, r.champs.Flux, r.champs.Redecouvrir], ['Flux RSS', 'https://a.fr/flux/actualites.xml', false], 'flux déclaré');
eq(/12 articles\. Premiers titres : « Article 1 » ; « Article 2 » ; « Article 3 »/.test(r.champs.Etat_flux), true, 'état du flux : ' + r.champs.Etat_flux);
// 2. flux à une adresse courante
r = scenario('https://b.fr', null, '<html><body>Accueil</body></html>', { 'https://b.fr/rss.xml': flux(3) });
eq(r.cands.length, 7, 'six adresses courantes et le plan par défaut');
eq([r.champs.Mode_collecte, r.champs.Flux], ['Flux RSS', 'https://b.fr/rss.xml'], 'flux à une adresse courante');
// 3. plan du site
r = scenario('https://c.fr', 'Sitemap: https://c.fr/plan.xml', '<html></html>', { 'https://c.fr/plan.xml': '<urlset><url><loc>https://c.fr/p/1</loc><lastmod>2026-12-10</lastmod></url><url><loc>https://c.fr/p/2</loc><lastmod>2026-12-15</lastmod></url></urlset>' });
eq([r.champs.Mode_collecte, r.champs.Flux], ['Plan du site', 'https://c.fr/plan.xml'], 'plan du site');
eq(r.champs.Etat_flux.includes('« https://c.fr/p/2 »'), true, 'plan : plus récente d\'abord');
// 4. page web, motif de lien deviné
const liens = Array.from({ length: 6 }, (_, i) => `<a href="/actualites/2026/article-${i}">Titre d'un article d'actualité numéro ${i}</a>`).join('') + '<a href="/contact/form">Nous contacter pour toute question utile</a>';
r = scenario('https://d.fr', '', `<html><body>${liens}</body></html>`, {});
eq([r.champs.Mode_collecte, r.champs.Flux, r.champs.Motif_lien], ['Page web', 'https://d.fr', '/actualites/'], 'page web et motif');
// 5. robots.txt interdit tout
r = scenario('https://e.fr', 'User-agent: *\nDisallow: /', '<html></html>', {});
eq([r.champs.Mode_collecte, /interdite par le robots\.txt/.test(r.champs.Etat_flux)], ['Manuel', true], 'robots.txt interdit');
// 6. rien d'exploitable
r = scenario('https://f.fr', '', '<html><body><a href="/a">Court</a></body></html>', {});
eq(r.champs.Mode_collecte, 'Manuel', 'rien d\'exploitable : manuel');
// 7. site injoignable : le mode n'est pas touché
r = scenario('https://g.fr', null, null, {});
eq(['Mode_collecte' in r.champs, /^Site injoignable/.test(r.champs.Etat_flux)], [false, true], 'site injoignable');
// flux annoncé par un simple lien, et adresses inconnues qui répondent par une page « introuvable » sans code d'erreur
const introuvable = '<html><body>Page introuvable</body></html>';
const lie = scenario('https://k.fr', '', '<a href="/flux-rss/">Flux RSS</a><a href="/avis/feed/">Avis</a>', { 'https://k.fr/avis/feed/': flux(3), 'https://k.fr/feed/': introuvable, 'https://k.fr/rss': introuvable });
eq([lie.cands[0], lie.cands[1], lie.champs.Mode_collecte, lie.champs.Flux], ['https://k.fr/flux-rss/', 'https://k.fr/avis/feed/', 'Flux RSS', 'https://k.fr/avis/feed/'], 'flux trouvé par un lien de la page');
// page qui liste plusieurs flux, derrière un lien de l'accueil (cas du Conseil d'État)
r = scenario('https://l.fr', null, '<a href="/outils/flux-rss">Flux RSS</a>', {
  'https://l.fr/outils/flux-rss': '<a href="/outils/flux-rss">Flux RSS</a><a href="/rss/avis-rss">Avis</a><a href="/rss/actualites-rss">Actualités</a><a href="/rss/vide-rss">Vide</a>',
  'https://l.fr/rss/avis-rss': flux(4), 'https://l.fr/rss/actualites-rss': flux(5), 'https://l.fr/rss/vide-rss': introuvable });
eq([r.suite[0], r.champs.Mode_collecte, r.champs.Flux, /Autres flux du site : https:\/\/l\.fr\/rss\/avis-rss\./.test(r.champs.Etat_flux)], ['https://l.fr/rss/actualites-rss', 'Flux RSS', 'https://l.fr/rss/actualites-rss', true], 'flux listés par une page');
// plan du site régénéré chaque nuit : écarté, y compris derrière un index
const plan = (n, date) => `<urlset>${Array.from({ length: n }, (_, i) => `<url><loc>https://m.fr/p/${i}</loc><lastmod>${date(i)}</lastmod></url>`).join('')}</urlset>`;
const index = '<sitemapindex><sitemap><loc>https://m.fr/s1.xml</loc><lastmod>2026-12-22</lastmod></sitemap></sitemapindex>';
r = scenario('https://m.fr', null, '<html></html>', { 'https://m.fr/sitemap.xml': index, 'https://m.fr/s1.xml': plan(30, () => '2026-12-22') });
eq([r.suite, r.champs.Mode_collecte, /même date à toutes ses pages/.test(r.champs.Etat_flux)], [['https://m.fr/s1.xml'], 'Manuel', true], 'plan sans vraies dates : manuel');
r = scenario('https://m.fr', null, `<html>${liens}</html>`, { 'https://m.fr/sitemap.xml': plan(30, () => '2026-12-22') });
eq([r.champs.Mode_collecte, r.champs.Motif_lien], ['Page web', '/actualites/'], 'plan sans vraies dates : page web');
r = scenario('https://m.fr', null, '<html></html>', { 'https://m.fr/sitemap.xml': index, 'https://m.fr/s1.xml': plan(30, (i) => '2026-11-' + String(1 + (i % 28)).padStart(2, '0')) });
eq([r.champs.Mode_collecte, r.champs.Flux], ['Plan du site', 'https://m.fr/sitemap.xml'], 'plan aux vraies dates : gardé');
console.log(ok, 'réussis,', ko, 'échecs');
