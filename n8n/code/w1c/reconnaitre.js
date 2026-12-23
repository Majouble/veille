// Rapproche chaque mail reçu d'une source, par l'adresse de son expéditeur (Sources.Adresse_expediteur). Les autres mails sont ignorés.
// Les mails sont déjà marqués comme lus : si Grist ne répond pas, on s'arrête en erreur, et l'exécution peut être relancée dans n8n.
const base = $('Configuration').first().json;
const lignes = (nom) => {
  const r = $(nom).first().json;
  if (r.error) throw new Error('Grist ne répond pas (' + nom + ') : ' + message(r.error) + '. Relancez cette exécution pour ne pas perdre les mails reçus.');
  return r.records || [];
};
const consignes = (() => {
  const l = lignes('Lire la configuration').find((r) => r.fields.Cle === 'veille.consignes_albert');
  try { return (l && JSON.parse(l.fields.Valeur)) || {}; } catch (e) { return {}; }
})();
const albert = { actif: !!base.config.traitements.prequalification && !!consignes.modele, modele: String(consignes.modele || ''),
  version: String(consignes.version || '1'), consigne: String(consignes.lettres || '') };
// « lettre@site.fr » ou « @site.fr » (tout le domaine), plusieurs adresses possibles
const attendues = lignes('Lire les sources').flatMap((s) => String(s.fields.Adresse_expediteur || '').toLowerCase().split(/[\s,;<>]+/).filter((a) => a.includes('@')).map((adresse) => ({ adresse, s })));
function trouver(adresse) {
  const domaine = adresse.split('@')[1] || '';
  return attendues.find((a) => a.adresse === adresse)
    || attendues.find((a) => a.adresse[0] === '@' && (domaine === a.adresse.slice(1) || domaine.endsWith('.' + a.adresse.slice(1))));
}
return $('Nouveaux mails').all().map(({ json: m }) => {
  // Le nœud IMAP rend « html, text » (format Resolved) ou « textHtml, textPlain » (format Simple)
  const entetes = Object.fromEntries(Object.entries({ ...m.metadata, ...m.headers }).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const de = (m.from && m.from.value && m.from.value[0] && m.from.value[0].address) || (/[^\s<>"]+@[^\s<>"]+/.exec(String(m.from || '')) || [''])[0];
  const expediteur = String(de).toLowerCase();
  const objet = couper(String(m.subject || '').trim(), 300);
  const trouvee = trouver(expediteur);
  let raison = '';
  if (!trouvee) raison = 'Aucune source n\'a cette adresse dans Adresse_expediteur';
  else if (!trouvee.s.fields.Active) raison = 'Source désactivée : ' + (trouvee.s.fields.Nom || '');
  else if (/\bdmarc=fail\b/i.test(entetes['authentication-results'] || '')) raison = 'Expéditeur non authentifié (DMARC) : le mail peut être une imitation';
  if (raison) return { json: { retenu: false, expediteur, objet, raison } };
  const f = trouvee.s.fields;
  const date = lireDate(m.date) || base.debut;
  return { json: { ...base, albert, retenu: true,
    source: { id: trouvee.s.id, mode: 'Lettre', nom: f.Nom || '', site: f.Site || '', payante: !!f.Payante, axes: Array.isArray(f.Axes) ? f.Axes.slice(1) : [], etat: f.Etat_flux || '' },
    lettre: { id: 'mail:' + couper(String(m.messageId || entetes['message-id'] || expediteur + ' ' + date + ' ' + objet).replace(/^message-id:\s*/i, '').replace(/[<>]/g, '').trim(), 400),
      expediteur, objet, date, html: String(m.html || m.textHtml || ''), texte: String(m.text || m.textPlain || '') },
  } };
});
