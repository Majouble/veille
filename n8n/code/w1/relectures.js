// Seconde tentative de lecture : fiches de 45 minutes à 3 heures dont la page n'a pas pu être lue.
const base = $('Configuration').first().json;
const sansPage = new Set(($('Lire les sources').first().json.records || []).filter((s) => ['Résumé du flux', 'À la main'].includes(s.fields.Contenu_a_lire)).map((s) => s.id));
const maintenant = Math.floor(Date.now() / 1000);
const fiches = ($input.first().json.records || []).filter((r) => {
  const f = r.fields;
  const age = maintenant - (f.Collecte_le || 0);
  return age >= 2700 && age <= 3 * 3600 && f.Lien && f.Statut !== 'Rejeté'
    && !['Lettre', 'Manuel'].includes(f.Voie_entree) && f.Origine_texte !== 'Page' && !sansPage.has(f.Source);
}).slice(0, 20).map((r) => ({
  fiche_id: r.id, lien: r.fields.Lien, titre: r.fields.Titre || '', extrait: r.fields.Extrait || '', contenu: '',
  voie: r.fields.Voie_entree || '', source: r.fields.Source || 0,
  date_publication: r.fields.Date_publication || null, type_media: r.fields.Type_media || '',
}));
return [{ json: { reglages: base.reglages, config: base.config, fiches, lire: !!base.config.traitements.extraction && fiches.length > 0 } }];
