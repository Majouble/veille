// À adapter une fois, à l'installation. Aucun secret ici : les clés sont dans les identifiants « Grist veille » et « Albert API ».
const reglages = {
  grist: 'https://grist.exemple.gouv.fr', // adresse de l'instance Grist, sans barre finale
  doc: 'IDENTIFIANT_DU_DOCUMENT',          // identifiant du document de veille (dans son adresse)
  albert: 'https://albert.api.etalab.gouv.fr/v1',
  agent_http: 'feed-reader/1.0',           // en-tête anonyme présenté aux sites : ni service, ni ministère
  texte_max: 40000,  // caractères d'une lettre envoyés à Albert
  articles_max: 40,  // articles retenus par lettre
};
return [{ json: { reglages, debut: Math.floor(Date.now() / 1000) } }];
