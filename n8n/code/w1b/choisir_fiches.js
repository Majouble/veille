// Choisit les fiches à préqualifier : demandées par un agent d'abord, puis les plus récentes.
const base = $('Configuration').first().json;
const lignes = (nom) => {
  const r = $(nom).first().json;
  if (r.error) throw new Error(nom + ' : ' + message(r.error));
  return r.records || [];
};
const maintenant = Math.floor(Date.now() / 1000);
const axes = lignes('Lire les axes').filter((a) => a.fields.Actif !== false && a.fields.Nom)
  .map((a) => ({ id: a.id, nom: a.fields.Nom, description: a.fields.Description || '' }));
const tousLesTags = lignes('Lire les tags').filter((t) => t.fields.Libelle);
const tags = tousLesTags.filter((t) => t.fields.Statut === 'Validé').map((t) => ({ id: t.id, libelle: t.fields.Libelle, definition: t.fields.Definition || '' }));
const sources = new Map(lignes('Lire les sources').map((s) => [s.id, s.fields.Nom || '']));
// Source réglée sur « À la main » : le résumé du flux ne vaut rien, Albert s'en tient au titre jusqu'à ce qu'un agent fournisse le texte
const aLaMain = new Set(lignes('Lire les sources').filter((s) => s.fields.Contenu_a_lire === 'À la main').map((s) => s.id));
const sansResume = (r) => aLaMain.has(r.fields.Source) && !['Formulaire', 'Mail', 'Manuel'].includes(r.fields.Voie_entree);
const echecs = new Map(); // fiche → nombre d'erreurs déjà notées
const pannes = [];        // erreurs du service, sans fiche
for (const d of lignes('Lire les erreurs')) {
  if (d.fields.Fiche) echecs.set(d.fields.Fiche, (echecs.get(d.fields.Fiche) || 0) + 1);
  else pannes.push({ id: d.id, erreur: d.fields.Erreur || '' });
}
const aFaire = (r) => {
  const f = r.fields;
  if (f.Doublon_de) return false;
  if (!f.Texte_disponible && !f.Extrait && (!f.Titre || /^Sans titre/.test(f.Titre))) return false; // aucune matière
  if (f.IA_statut === 'Demandée') return true;
  if ((echecs.get(r.id) || 0) >= 3) return false; // trois échecs : un agent peut encore la redemander
  if (!f.IA_statut) return (f.Texte_disponible && !f.A_traiter) || maintenant - (f.Collecte_le || 0) > 1800; // laisse à W1a le temps de lire la page
  if (f.IA_statut !== 'Proposée') return false;
  // la page a été lue, ou un extrait est arrivé, depuis des propositions faites sans
  if (['Extrait', 'Titre seul'].includes(f.IA_base) && f.Origine_texte === 'Page') return true;
  return f.IA_base === 'Titre seul' && !sansResume(r) && nettoyer(f.Extrait).length >= base.reglages.extrait_min;
};
const fiches = lignes('Lire les fiches');
if (fiches.length && !('IA_theme_absent' in fiches[0].fields)) throw new Error('Colonne IA_theme_absent absente : mettez le document à jour (administration, onglet Installation)');
// Tags et thèmes absents des listes : Albert reprend le libellé déjà suggéré, et ne revient pas sur ce que l'équipe a abandonné
const absents = {
  tags: sansDoublon([...tousLesTags.filter((t) => t.fields.Statut === 'Proposé').map((t) => t.fields.Libelle), ...fiches.flatMap((r) => lireLibelles(r.fields.IA_tags_absents))]).slice(0, 60),
  themes: sansDoublon(fiches.map((r) => r.fields.IA_theme_absent || '')).slice(0, 60),
  tagsAbandonnes: tousLesTags.filter((t) => t.fields.Statut === 'Abandonné').map((t) => ({ libelle: t.fields.Libelle, remplace_par: t.fields.Remplace_par || 0 })),
  axesInactifs: lignes('Lire les axes').filter((a) => a.fields.Actif === false && a.fields.Nom).map((a) => a.fields.Nom),
};
return fiches.filter(aFaire)
  .sort((a, b) => (b.fields.IA_statut === 'Demandée') - (a.fields.IA_statut === 'Demandée') || (b.fields.Collecte_le || 0) - (a.fields.Collecte_le || 0))
  .slice(0, base.reglages.fiches_par_passage)
  .map((r) => ({ json: { ...base, axes, tags, absents, pannes, fiche: {
    id: r.id, titre: r.fields.Titre || '', extrait: sansResume(r) ? '' : r.fields.Extrait || '', sans_resume: sansResume(r), source: sources.get(r.fields.Source) || '',
    axe_pressenti: r.fields.Axe_pressenti || 0, demandee: r.fields.IA_statut === 'Demandée',
  } } }));
