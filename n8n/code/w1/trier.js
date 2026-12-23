// Compare la vitrine à la mémoire des liens et prépare, en une seule écriture, les liens vus, les fiches et le journal.
const ctx = $('Une source à la fois').first().json;
// « avertissement » et « trace » ne viennent que des lettres (W1c)
const { elements, erreur: erreurVitrine, avertissement = '', trace = [] } = $('Lire la vitrine').first().json;
const requetes = $('Préparer la recherche').all();
const reponses = $input.all();
const cfg = ctx.config;
const s = ctx.source;
const maintenant = Math.floor(Date.now() / 1000);
let premier = true;
let erreurMemoire = '';
const connus = new Set();
reponses.forEach((r, i) => {
  if (r.json.error) { erreurMemoire = 'Lecture de Liens_vus : ' + message(r.json.error); return; }
  const lignes = r.json.records || [];
  if (requetes[i] && requetes[i].json.sorte === 'source') { if (lignes.length) premier = false; return; }
  for (const l of lignes) { connus.add(l.fields.Identifiant); connus.add(l.fields.Lien); }
});
const erreur = erreurVitrine || erreurMemoire;
const lus = erreur ? [] : elements; // sans mémoire lisible, on ne crée rien plutôt que de risquer des doublons
const nouveaux = lus.filter((e) => !connus.has(e.identifiant) && !connus.has(e.lien_normalise));
const limite = maintenant - cfg.reprise_jours * 86400;
const fenetre = maintenant - cfg.dedoublonnage.proches_jours * 86400;
const recentes = ($('Lire les fiches récentes').first().json.records || [])
  .filter((r) => (r.fields.Collecte_le || 0) >= fenetre && r.fields.Titre && !/^Sans titre/.test(r.fields.Titre))
  .map((r) => ({ id: r.id, titre: r.fields.Titre }));
const liens = [];
const fiches = [];
for (const e of nouveaux) {
  let suite = premier
    ? (e.date && e.date >= limite ? 'Fiche créée' : 'Reprise initiale')
    : (e.date && e.date < limite ? 'Trop ancien' : 'Fiche créée');
  if (suite === 'Fiche créée' && fiches.length >= 100) suite = 'Trop ancien'; // plafond d'un passage
  liens.push({ e, suite });
  if (suite !== 'Fiche créée') continue;
  let proche = 0;
  let meilleur = 0;
  if (e.titre) for (const r of recentes) { const p = proximite(e.titre, r.titre); if (p >= cfg.dedoublonnage.seuil_titres && p > meilleur) { meilleur = p; proche = r.id; } }
  fiches.push({ e, proche, rang: liens.length - 1 });
}
// Fiches déjà créées sans extrait, encore à qualifier : complétées si la source en fournit un
const sansExtrait = new Map(($('Lire les fiches récentes').first().json.records || [])
  .filter((r) => !r.fields.Extrait && r.fields.Statut === 'À qualifier' && r.fields.Source === s.id && r.fields.Lien)
  .map((r) => [normaliserLien(r.fields.Lien, cfg.dedoublonnage.parametres_suivi), r.id]));
const completer = lus.filter((e) => e.extrait && sansExtrait.has(e.lien_normalise));
const vitrine_saturee = !premier && s.mode !== 'Lettre' && lus.length >= 5 && nouveaux.length === lus.length;
const actions = [];
const plan = { idxLiens: -1, idxFiches: -1, rangs: fiches.map((f) => f.rang), fiches: [] };
if (liens.length) {
  plan.idxLiens = actions.length;
  actions.push(['BulkAddRecord', 'Liens_vus', liens.map(() => null), {
    Identifiant: liens.map((l) => l.e.identifiant), Lien: liens.map((l) => l.e.lien_normalise),
    Source: liens.map(() => s.id), Vu_le: liens.map(() => maintenant), Suite: liens.map((l) => l.suite),
  }]);
}
if (fiches.length) {
  plan.idxFiches = actions.length;
  const col = (fn) => fiches.map(fn);
  actions.push(['BulkAddRecord', 'Fiches_veille', fiches.map(() => null), {
    Titre: col((f) => f.e.titre || 'Sans titre (' + nomDuSite(f.e.lien) + ')'),
    Lien: col((f) => f.e.lien),
    Source: col(() => s.id),
    Date_publication: col((f) => jourParis(f.e.date)),
    Voie_entree: col((f) => f.e.voie),
    Extrait: col((f) => f.e.extrait),
    Statut: col(() => 'À qualifier'),
    Axe_pressenti: col(() => (s.axes.length === 1 ? s.axes[0] : 0)),
    Proche_de: col((f) => f.proche),
    Type_media: col((f) => (/\.pdf(\?|$)/i.test(f.e.lien) ? 'Rapport' : 'Article')),
  }]);
  plan.fiches = fiches.map((f) => ({
    lien: f.e.lien, titre: f.e.titre, extrait: f.e.extrait, contenu: f.e.contenu, voie: f.e.voie,
    source: s.id, date_publication: f.e.date || null, type_media: /\.pdf(\?|$)/i.test(f.e.lien) ? 'Rapport' : 'Article',
  }));
}
for (const e of completer) actions.push(['UpdateRecord', 'Fiches_veille', sansExtrait.get(e.lien_normalise), { Extrait: e.extrait }]);
plan.journal = {
  Source: s.id, Debut: maintenant, Nb_lus: lus.length, Nb_nouveaux: nouveaux.length,
  Nb_doublons: lus.length - nouveaux.length, Vitrine_saturee: vitrine_saturee, Erreur: erreur || avertissement,
};
actions.push(['AddRecord', 'Journal_collecte', null, plan.journal], ...trace);
if (erreur) actions.push(['UpdateRecord', 'Sources', s.id, { Etat_flux: 'Erreur au relevé du ' + dateLisible(maintenant) + ' : ' + erreur }]);
else if (/^Erreur/.test(s.etat)) actions.push(['UpdateRecord', 'Sources', s.id, { Etat_flux: 'Relevé correctement le ' + dateLisible(maintenant) }]);
return [{ json: { actions, plan } }];
