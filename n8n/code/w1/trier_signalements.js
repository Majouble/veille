// Pour chaque signalement : relance si son lien est déjà rattaché, doublon si le lien appartient à une autre fiche, sinon nouveau lien vu.
const base = $('Configuration').first().json;
const fiches = $('Signalements reçus').first().json.fiches || [];
const maintenant = Math.floor(Date.now() / 1000);
const rattachees = new Set();
const parLien = new Map();
for (const r of $input.all()) {
  for (const l of r.json.records || []) {
    if (l.fields.Fiche) rattachees.add(l.fields.Fiche);
    if (!parLien.has(l.fields.Lien)) parLien.set(l.fields.Lien, { id: l.id, fiche: l.fields.Fiche || 0 });
  }
}
const extraction = !!base.config.traitements.extraction;
const actions = [];
const lecture = [];
for (const f of fiches) {
  if (rattachees.has(f.fiche_id)) { lecture.push(f); continue; } // relance demandée depuis la liseuse
  if (!f.lien_normalise) { actions.push(['UpdateRecord', 'Fiches_veille', f.fiche_id, { A_traiter: false }]); continue; }
  const connu = parLien.get(f.lien_normalise);
  if (connu && connu.fiche && connu.fiche !== f.fiche_id) {
    actions.push(['UpdateRecord', 'Fiches_veille', f.fiche_id, { Canonique_de: connu.fiche, A_traiter: false }]);
    continue;
  }
  if (connu) actions.push(['UpdateRecord', 'Liens_vus', connu.id, { Fiche: f.fiche_id, Suite: 'Fiche créée' }]);
  else {
    // Pas de Source : une ligne qui la porte ferait croire que la source a déjà été relevée (premier relevé, voir trier.js)
    actions.push(['AddRecord', 'Liens_vus', null, { Identifiant: f.lien_normalise, Lien: f.lien_normalise, Source: 0, Vu_le: maintenant, Suite: 'Fiche créée', Fiche: f.fiche_id }]);
    parLien.set(f.lien_normalise, { id: -1, fiche: f.fiche_id }); // deux signalements du même lien dans le même envoi
  }
  lecture.push(f);
}
if (!extraction) for (const f of lecture.splice(0)) actions.push(['UpdateRecord', 'Fiches_veille', f.fiche_id, { A_traiter: false }]);
return [{ json: { actions, lecture } }];
