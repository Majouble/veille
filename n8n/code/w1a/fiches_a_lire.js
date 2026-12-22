// Une fiche par élément, avec l'adresse du robots.txt de son site et le réglage « Contenu_a_lire » de sa source (vide : automatique).
// Sources illisible : tout est lu en automatique.
const e = $('Appel depuis W1').first().json;
const contenus = new Map(($input.first().json.records || []).map((s) => [s.id, s.fields.Contenu_a_lire || '']));
return (e.fiches || []).filter((f) => f && f.fiche_id).map((f) => ({ json: {
  fiche: { ...f, contenu_a_lire: contenus.get(f.source) || '', robots: absolu('/robots.txt', f.lien) || 'https://lien-invalide.invalid/robots.txt' },
  config: e.config, reglages: e.reglages,
} }));
