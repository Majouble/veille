// Une fiche par élément ; l'adresse du robots.txt de son site est calculée ici.
const e = $input.first().json;
return (e.fiches || []).filter((f) => f && f.fiche_id).map((f) => ({ json: {
  fiche: { ...f, robots: absolu('/robots.txt', f.lien) || 'https://lien-invalide.invalid/robots.txt' },
  config: e.config, reglages: e.reglages,
} }));
