// Signalements et relances envoyés par Grist (colonne A_traiter cochée) : on cherche leurs liens dans la mémoire.
const base = $('Configuration').first().json;
const cfg = base.config;
const suivi = cfg.dedoublonnage.parametres_suivi;
const seuilContenu = cfg.signalement.extrait_en_contenu;
const fiches = (base.signalements || []).filter((f) => f && f.id && f.A_traiter !== false).map((f) => {
  const extrait = String(f.Extrait || '');
  return {
    fiche_id: f.id, lien: f.Lien || '', lien_normalise: normaliserLien(f.Lien, suivi),
    titre: f.Titre || '', extrait: couper(extrait, 2000), contenu: extrait.length > seuilContenu ? extrait : '',
    voie: f.Voie_entree || 'Formulaire', source: typeof f.Source === 'number' ? f.Source : 0,
    date_publication: f.Date_publication || null, type_media: f.Type_media || '', a_la_demande: true,
  };
});
const morceaux = (liste, n) => { const r = []; for (let i = 0; i < liste.length; i += n) r.push(liste.slice(i, i + n)); return r; };
const requetes = [];
for (const m of morceaux(fiches.map((f) => f.fiche_id), 20)) requetes.push({ json: { filtre: JSON.stringify({ Fiche: m }) } });
for (const m of morceaux(fiches.map((f) => f.lien_normalise).filter(Boolean), 20)) requetes.push({ json: { filtre: JSON.stringify({ Lien: m }) } });
if (!requetes.length) requetes.push({ json: { filtre: JSON.stringify({ Lien: ['__aucun__'] }) } });
requetes[0].json.fiches = fiches;
return requetes;
