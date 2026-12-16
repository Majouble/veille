// Complète la fiche (titre, date, type, doublon par lien canonique) et note le lien canonique dans la mémoire.
const ctx = $('Une fiche à la fois').item.json;
const f = ctx.fiche;
const x = $('Extraire').item.json;
const r = $input.item.json;
const maintenant = Math.floor(Date.now() / 1000);
const maj = { A_traiter: false };
if (x.titre && (!f.titre || /^Sans titre/.test(f.titre))) maj.Titre = x.titre;
if (x.date && !f.date_publication) maj.Date_publication = jourParis(x.date);
if (x.pdf && (!f.type_media || f.type_media === 'Article')) maj.Type_media = 'Rapport';
const actions = [];
const lienFiche = normaliserLien(f.lien, ctx.config.dedoublonnage.parametres_suivi);
if (x.canonique && x.canonique !== lienFiche && !r.error) {
  const connu = (r.records || [])[0];
  if (connu && connu.fields.Fiche && connu.fields.Fiche !== f.fiche_id) maj.Canonique_de = connu.fields.Fiche;
  else if (!connu) actions.push(['AddRecord', 'Liens_vus', null, { Identifiant: x.canonique, Lien: x.canonique, Source: f.source || 0, Vu_le: maintenant, Suite: 'Fiche créée', Fiche: f.fiche_id }]);
}
actions.unshift(['UpdateRecord', 'Fiches_veille', f.fiche_id, maj]);
return { json: { actions, fiche: f.fiche_id, origine: x.origine, raison: x.raison } };
