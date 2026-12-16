// Sources à découvrir : actives avec un site, et sans mode de collecte, ou à redécouvrir (case cochée, ou en erreur depuis plus d'un jour).
const { reglages } = $('Réglages').first().json;
const maintenant = Math.floor(Date.now() / 1000);
const auto = ['Flux RSS', 'Plan du site', 'Page web'];
const sources = ($input.first().json.records || []).filter((r) => {
  const f = r.fields;
  if (!f.Active || !absolu(f.Site)) return false;
  const verifie = f.Verifie_le || 0;
  if (f.Redecouvrir) return true;
  if (!f.Mode_collecte) return !(/^Site injoignable/.test(f.Etat_flux || '') && maintenant - verifie < 6 * 3600);
  return auto.includes(f.Mode_collecte) && /^Erreur/.test(f.Etat_flux || '') && maintenant - verifie > 86400;
}).slice(0, 10);
return sources.map((r) => ({ json: { reglages, source: {
  id: r.id, nom: r.fields.Nom || '', site: r.fields.Site, mode: r.fields.Mode_collecte || '', flux: r.fields.Flux || '',
  robots: absolu('/robots.txt', r.fields.Site),
} } }));
