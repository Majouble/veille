// Récupère les numéros attribués par Grist et prépare le rattachement de chaque lien vu à sa fiche.
const { plan } = $('Trier').first().json;
const r = $input.first().json;
const actions2 = [];
let lecture = [];
if (r.error) {
  actions2.push(['AddRecord', 'Journal_collecte', null, { ...plan.journal, Erreur: 'Écriture dans Grist impossible : ' + message(r.error) }]);
} else {
  const rv = r.retValues || [];
  const idsLiens = plan.idxLiens >= 0 ? rv[plan.idxLiens] || [] : [];
  const idsFiches = plan.idxFiches >= 0 ? rv[plan.idxFiches] || [] : [];
  if (idsFiches.length) actions2.push(['BulkUpdateRecord', 'Liens_vus', plan.rangs.map((i) => idsLiens[i]), { Fiche: idsFiches }]);
  lecture = plan.fiches.map((f, i) => ({ ...f, fiche_id: idsFiches[i] })).filter((f) => f.fiche_id);
}
return [{ json: { actions2, lecture } }];
