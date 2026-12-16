// Choisit les sources à relever : actives, relevées automatiquement, dont la dernière collecte est plus ancienne que leur rythme.
const base = $('Configuration').first().json;
const sources = $('Lire les sources').first().json.records || [];
const maintenant = Math.floor(Date.now() / 1000);
const heures = { 'Toutes les 2 heures': 2, Quotidien: 24, Hebdomadaire: 168 };
const modes = ['Flux RSS', 'Plan du site', 'Page web'];
const dues = [];
for (const r of sources) {
  const f = r.fields;
  if (!f.Active || !modes.includes(f.Mode_collecte)) continue; // mode vide : W2 doit d'abord découvrir la source
  const rythme = (heures[f.Rythme] || 24) * 3600;
  if (f.Derniere_collecte && maintenant - f.Derniere_collecte < rythme - 600) continue; // 10 minutes de marge
  let vitrine = f.Flux || f.Site || '';
  if (f.Mode_collecte === 'Plan du site' && !f.Flux) vitrine = absolu('/sitemap.xml', f.Site) || '';
  if (!absolu(vitrine)) continue;
  dues.push({ json: { ...base, source: {
    id: r.id, nom: f.Nom || '', vitrine, mode: f.Mode_collecte, motif: f.Motif_lien || '',
    axes: Array.isArray(f.Axes) ? f.Axes.slice(1) : [], etat: f.Etat_flux || '',
  } } });
}
return dues;
