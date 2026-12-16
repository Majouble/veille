// À adapter une fois, à l'installation : mêmes valeurs que le nœud « Réglages » de W1.
const reglages = {
  grist: 'https://grist.exemple.gouv.fr', // adresse de l'instance Grist, sans barre finale
  doc: 'IDENTIFIANT_DU_DOCUMENT',          // identifiant du document de veille
  agent_http: 'feed-reader/1.0',           // en-tête anonyme présenté aux sites
};
return [{ json: { reglages } }];
