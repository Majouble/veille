// À adapter une fois, à l'installation. Aucun secret ici : la clé d'API est dans l'identifiant « Grist veille ».
const reglages = {
  grist: 'https://grist.exemple.gouv.fr', // adresse de l'instance Grist, sans barre finale
  doc: 'IDENTIFIANT_DU_DOCUMENT',          // identifiant du document de veille (dans son adresse)
  agent_http: 'feed-reader/1.0',           // en-tête anonyme présenté aux sites : ni service, ni ministère
};
const entree = $input.first().json;
const signalements = Array.isArray(entree.body) ? entree.body : null; // webhook Grist : tableau de fiches
return [{ json: { reglages, signalements, debut: Math.floor(Date.now() / 1000) } }];
