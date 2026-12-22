const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const racine = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(racine, 'administration/index.html'), 'utf8')
  .replace('<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>', '<script src="/tests/faux-grist-document.js"></script>');
const serveur = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/administration/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page); }
  const f = path.join(racine, u);
  if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css' }); res.end(fs.readFileSync(f));
});
(async () => {
  await new Promise((ok) => serveur.listen(0, ok));
  const adresse = `http://localhost:${serveur.address().port}/administration/`;
  const S = require('../administration/schema.js');
  const navigateur = await chromium.launch();
  const p = await navigateur.newPage({ viewport: { width: 1200, height: 900 } });
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  let ok = 0, ko = 0;
  const verif = (c, m) => { c ? ok++ : ko++; if (!c) console.log('ÉCHEC', m); };
  const doc = () => p.evaluate(() => window.DOC_TEST);
  const oui = async () => { await p.click('#confirmation-oui'); };
  await p.goto(adresse);
  await p.waitForSelector('.etapes');
  const titres = await p.$$eval('.etapes strong', (s) => s.map((x) => x.textContent));
  verif(titres.includes('Créer les tables et les colonnes manquantes') && titres.includes('Ajouter les réglages manquants à Config'), 'plan proposé : ' + titres.join(' | '));
  await p.click('[data-geste="installer"]'); await oui();
  await p.waitForSelector('#statut-installation.ok, #statut-installation.erreur, .statut.erreur', { timeout: 20000 });
  const statuts = await p.$$eval('.statut', (s) => s.map((x) => x.textContent).filter(Boolean));
  verif(!statuts.some((t) => t.includes('Refusé')), 'étapes sans refus : ' + statuts.join(' | '));
  let d = await doc();
  const tablesDoc = d._grist_Tables.tableId;
  verif(S.TABLES.every((t) => tablesDoc.includes(t.id)), '17 tables créées');
  const col = (table, c) => { const ref = d._grist_Tables.id[d._grist_Tables.tableId.indexOf(table)]; const i = d._grist_Tables_column.colId.findIndex((x, j) => x === c && d._grist_Tables_column.parentId[j] === ref); return i < 0 ? null : Object.fromEntries(Object.keys(d._grist_Tables_column).map((k) => [k, d._grist_Tables_column[k][i]])); };
  const nbAttendu = S.TABLES.reduce((n, t) => n + t.colonnes.length, 0);
  verif(S.TABLES.every((t) => t.colonnes.every((c) => col(t.id, c.id))), `${nbAttendu} colonnes créées`);
  const affichees = new Set(d._grist_Views_section_field.colRef);
  const masquees = S.TABLES.flatMap((t) => t.colonnes.filter((c) => !affichees.has(col(t.id, c.id).id)).map((c) => `${t.id}.${c.id}`));
  verif(!masquees.length, 'colonnes toutes affichées, masquées : ' + masquees.join(', '));
  verif(col('Fiches_veille', 'Lien_normalise').isFormula && col('Fiches_veille', 'Signale_par').formula.includes('user.Email') && !col('Fiches_veille', 'Signale_par').isFormula, 'formules et formules d\'initialisation');
  const qp = col('Fiches_veille', 'Qualifie_par'); const st = col('Fiches_veille', 'Statut');
  verif(JSON.stringify(qp.recalcDeps) === JSON.stringify(['L', st.id]), 'déclencheur Qualifie_par sur Statut');
  verif(JSON.parse(st.widgetOptions).choices.join() === 'À qualifier,Retenu,Rejeté,Archivé', 'choix du statut');
  verif(JSON.parse(col('Fiches_veille', 'Publics').widgetOptions).choices.length === 4, 'publics repris de Config');
  verif(d.Config.Cle.length === 18 && d.Config.Cle.includes('veille.traitements'), 'Config : 18 clés');
  await p.waitForSelector('text=Le document est complet');
  verif(true, 'plan vide après installation');
  // pages
  await p.click('[data-geste="page-liseuse"]');
  await p.waitForSelector('text=Page « Liseuse » créée.');
  d = await doc();
  verif(JSON.parse(JSON.parse(d._grist_Views_section.options[d._grist_Views_section.parentKey.indexOf('custom')]).customView).url.endsWith('/liseuse/'), 'page liseuse : adresse');
  verif(await p.isVisible('.etapes li:first-child .pastille.ok'), 'page liseuse en place');
  // accès
  await p.click('[data-onglet="acces"]');
  verif((await p.textContent('.bandeau')).includes('Aucune règle'), 'règles absentes');
  await p.click('[data-geste="appliquer-acces"]'); await oui();
  await p.waitForSelector('#statut-acces.ok, #statut-acces.erreur');
  d = await doc();
  const nbRegles = S.REGLES.reduce((n, e) => n + e.regles.length, 0);
  verif(d._grist_ACLRules.id.length === nbRegles + 1, `règles écrites : ${d._grist_ACLRules.id.length} pour ${nbRegles} + 1`);
  verif(d._grist_ACLResources.colIds.includes('Axes_suivis,Digest_hebdo'), 'ressource de colonnes');
  verif(d.Config.Cle.includes('acces'), 'sauvegarde dans Config');
  verif((await p.textContent('.bandeau')).includes('en place et à jour'), 'règles à jour : ' + await p.textContent('.bandeau'));
  await p.click('[data-geste="appliquer-acces"]'); await oui();
  await p.waitForSelector('#statut-acces.ok');
  d = await doc();
  verif(d._grist_ACLRules.id.length === nbRegles + 1, 'réappliquer ne double pas les règles');
  const premiere = d._grist_ACLRules.memo.findIndex((m) => m.startsWith('Veille — fiche interne'));
  verif(premiere >= 0 && d._grist_ACLRules.aclFormula[premiere].includes('rec.Diffusion == "Interne bureau"'), 'règle RG-15 en place');
  // équipe et contrôles
  await p.evaluate(() => {
    const D = window.DOC_TEST; const a = D.Agents;
    const lignes = [{ Email: 'anim@ex.fr', Role_veille: 'Animateur', Actif: true }, { Email: 'n8n@ex.fr', Role_veille: 'Automate', Actif: true }, { Email: 'claire@ex.fr', Role_veille: 'Contributeur', Actif: true }];
    lignes.forEach((l, i) => { a.id.push(i + 1); for (const k of Object.keys(a)) if (k !== 'id') a[k].push(l[k] ?? null); });
    const ax = D.Axes; ax.id.push(1); for (const k of Object.keys(ax)) if (k !== 'id') ax[k].push({ Nom: 'Risques', Actif: true, Referent: 1, Suppleant: 0 }[k] ?? null);
  });
  await p.click('[data-onglet="equipe"]');
  await p.waitForSelector('.controles');
  const ko1 = await p.$$eval('.controles li.ko', (l) => l.map((x) => x.textContent));
  verif(ko1.some((t) => t.includes('suppléant')) && ko1.some((t) => t.includes('Utilisateurs')), 'contrôles en échec signalés');
  await p.click('[data-geste="creer-utilisateurs"]');
  await p.waitForSelector('#statut-equipe.ok');
  d = await doc();
  verif(d.Utilisateurs.Email.join() === 'anim@ex.fr,n8n@ex.fr,claire@ex.fr', 'lignes Utilisateurs créées');
  // réglages
  await p.click('[data-onglet="reglages"]');
  await p.fill('[id="r-veille.reprise_jours"]', '{oups');
  await p.click('[data-reglage="veille.reprise_jours"]');
  verif((await p.textContent('[id="s-veille.reprise_jours"]')).includes('JSON illisible'), 'JSON contrôlé');
  await p.fill('[id="r-veille.reprise_jours"]', '"trois"');
  await p.click('[data-reglage="veille.reprise_jours"]');
  verif((await p.textContent('[id="s-veille.reprise_jours"]')).includes('Format attendu'), 'format contrôlé');
  await p.fill('[id="r-veille.publics"]', '["Premier degré", "Inspection"]');
  await p.click('[data-reglage="veille.publics"]');
  await p.waitForSelector('[id="s-veille.publics"].ok');
  d = await doc();
  verif(JSON.parse(col('Fiches_veille', 'Publics').widgetOptions).choices.includes('Inspection'), 'publics : choix de la colonne mis à jour');
  // restauration
  await p.click('[data-onglet="acces"]');
  await p.click('[data-geste="restaurer-acces"]'); await oui();
  await p.waitForSelector('#statut-acces.ok, #statut-acces.erreur');
  d = await doc();
  verif(d._grist_ACLRules.id.length === nbRegles + 1, 'restaurer la sauvegarde (qui contenait déjà les règles) : ' + d._grist_ACLRules.id.length);
  // non-propriétaire
  const q = await navigateur.newPage();
  await q.addInitScript(() => { window.REGLES_ILLISIBLES = true; });
  await q.goto(adresse); await q.waitForSelector('.etapes');
  await q.click('[data-onglet="acces"]');
  verif((await q.textContent('#contenu')).includes('que par un propriétaire'), 'non-propriétaire prévenu');
  await p.screenshot({ path: '/tmp/admin-acces.png' });
  verif(!erreurs.length, 'aucune erreur JavaScript : ' + erreurs.join(' | '));
  console.log(ok, 'réussis,', ko, 'échecs');
  await navigateur.close(); serveur.close();
})();
