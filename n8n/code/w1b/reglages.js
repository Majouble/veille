// À adapter une fois, à l'installation. Aucun secret ici : les clés sont dans les identifiants « Grist veille » et « Albert API ».
const reglages = {
  grist: 'https://grist.exemple.gouv.fr', // adresse de l'instance Grist, sans barre finale
  doc: 'IDENTIFIANT_DU_DOCUMENT',          // identifiant du document de veille (dans son adresse)
  albert: 'https://albert.api.etalab.gouv.fr/v1',
  fiches_par_passage: 12, // un passage doit finir avant le suivant, un quart d'heure plus tard
  pause_secondes: 7,      // 10 requêtes par minute au plus pour un compte d'expérimentation
  texte_max: 40000,       // caractères envoyés à Albert ; au-delà, le début du document seulement
  extrait_min: 120,       // en dessous, trop peu de matière pour une synthèse
};
return [{ json: { reglages } }];
