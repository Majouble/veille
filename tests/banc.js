// Monte une page de test : la liseuse réelle, avec le faux Grist et le document fictif, servie en local.
const fs = require('fs'), path = require('path'), http = require('http');
const racine = path.resolve(__dirname, '..');
const { tables } = require('./donnees-test.js');
tables.Agents = { id: [7], Axes_suivis: [['L', 1, 2]] };
const rest = { Textes: [{ id: 1, fields: { Fiche: 1, Texte: 'Premier paragraphe du texte intégral.\n\nSecond paragraphe, avec <balise> échappée.', Origine: 'Page', Article_payant: false } }],
  Liens_vus: [{ id: 9, fields: { Lien: 'https://ouest-france.fr/a', Fiche: 2, Statut_fiche: 'À qualifier', Fiche_creee_le: Math.floor(Date.now() / 1000) - 5 * 3600 } },
    { id: 10, fields: { Lien: 'https://lemonde.fr/rejet', Fiche: 3, Statut_fiche: 'Rejeté', Fiche_creee_le: Math.floor(Date.now() / 1000) - 86400 } }] };
function pageAvec(tablesPage) { return fs.readFileSync(path.join(racine, 'liseuse/index.html'), 'utf8')
  .replace('<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>',
    `<script>window.TABLES_TEST=${JSON.stringify(tablesPage)};window.REST_TEST=${JSON.stringify(rest)};</script><script src="/tests/faux-grist.js"></script>`); }
// ?beaucoup : 40 fiches de plus, pour éprouver le défilement continu
function beaucoup() {
  const t = JSON.parse(JSON.stringify(tables)); const f = t.Fiches_veille; const n = f.id.length;
  for (let i = 0; i < 40; i++) { for (const k of Object.keys(f)) f[k].push(f[k][0]); f.id[f.id.length - 1] = 100 + i; f.Titre[f.Titre.length - 1] = 'Fiche ' + i; }
  return t;
}
// ?proprietaire : toute l'équipe est visible, une autre personne en tête ; ?sanslecture : et aucune lecture encore
function proprietaire(sansLecture) {
  const t = JSON.parse(JSON.stringify(tables)); const u = t.Utilisateurs;
  const autre = { id: 1, Email: 'paul.durand@exemple.gouv.fr', Agent: 1, Axes_suivis: ['L', 3], Axes_referent: ['L', 1, 3], Role_veille: 'Référent', Bureau: 'BPGC' };
  for (const k of Object.keys(u)) u[k].unshift(autre[k] ?? null);
  t.Lectures.Agent_email = t.Lectures.id.map(() => 'claire.martin@exemple.gouv.fr');
  if (sansLecture) for (const k of Object.keys(t.Lectures)) t.Lectures[k] = [];
  return t;
}
// ?faibles : quatre articles jugés d'intérêt faible par Albert
function faibles() {
  const t = JSON.parse(JSON.stringify(tables)); const f = t.Fiches_veille; const modele = f.id.indexOf(6);
  for (const k of ['IA_statut', 'IA_base', 'IA_score', 'IA_resume']) f[k] = f.id.map(() => null);
  for (let i = 0; i < 4; i++) {
    for (const k of Object.keys(f)) f[k].push(f[k][modele]);
    Object.entries({ id: 200 + i, Titre: 'Faible ' + i, IA_statut: 'Proposée', IA_base: 'Texte', IA_score: 1, IA_resume: 'Résumé ' + i }).forEach(([k, v]) => { f[k][f[k].length - 1] = v; });
  }
  return t;
}
function tablesPour(url) {
  if (url.includes('faibles')) return faibles();
  if (url.includes('beaucoup')) return beaucoup();
  if (url.includes('proprietaire')) return proprietaire(url.includes('sanslecture'));
  if (url.includes('auteur') || url.includes('tiers')) return demande(url.includes('auteur') ? 7 : 1);
  return tables;
}
// ?auteur, ?tiers : confirmation demandée sur un axe dont la personne connectée (agent 7) n'est pas référente
function demande(auteur) {
  const t = JSON.parse(JSON.stringify(tables));
  t.Utilisateurs.Axes_referent = [['L', 3]];
  t.Fiches_veille.Confirmation_par = t.Fiches_veille.Confirmation_demandee.map((d) => (d ? auteur : 0));
  return t;
}
function servir() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/liseuse/' || u === '/liseuse/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(pageAvec(tablesPour(req.url))); }
      const f = path.join(racine, u);
      if (!f.startsWith(racine) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': /\.m?js$/.test(f) ? 'text/javascript; charset=utf-8' : f.endsWith('.css') ? 'text/css' : 'text/plain' });
      res.end(fs.readFileSync(f));
    }).listen(0, () => ok(s));
  });
}
module.exports = { servir };
