// Lit dans Config si la préqualification est activée, avec quel modèle et quelle consigne. Sans modèle, rien ne part.
const reponse = $input.first().json;
if (reponse.error) throw new Error('Table Config illisible : ' + message(reponse.error));
const lire = (cle) => {
  const l = (reponse.records || []).find((r) => r.fields.Cle === 'veille.' + cle);
  try { return (l && JSON.parse(l.fields.Valeur)) || {}; } catch (e) { throw new Error('Config, clé veille.' + cle + ' : la valeur n\'est pas du JSON valide'); }
};
const c = lire('consignes_albert');
if (!lire('traitements').prequalification) return []; // préqualification désactivée : rien à faire
if (!c.modele) throw new Error('Préqualification activée, mais aucun modèle dans veille.consignes_albert');
return [{ json: { ...$('Réglages').first().json, albert: { modele: String(c.modele), version: String(c.version || '1'), consigne: String(c.prequalification || '') } } }];
