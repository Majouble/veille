// ===== Découverte d'une source : flux déclarés, adresses courantes, plans du site, motif de lien =====
// « /feed/ » avec sa barre finale : certains sites (CERT-FR) ne répondent pas à « /feed », les autres redirigent
const CHEMINS_FLUX = ['/feed/', '/rss', '/rss.xml', '/feed.xml', '/atom.xml', '/index.xml'];
function fluxDeclares(html, base) {
  const res = [];
  for (const m of String(html ?? '').matchAll(/<link\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    if ((a.rel || '').toLowerCase().split(/\s+/).includes('alternate') && /(rss|atom)\+xml/i.test(a.type || '')) {
      const lien = absolu(a.href, base);
      if (lien && !res.includes(lien) && !/comments?\/feed|commentaires/i.test(lien)) res.push(lien);
    }
  }
  return res.slice(0, 3);
}
// Liens ordinaires de la page d'accueil qui ont l'air de mener à un flux (« RSS » en pied de page)
function liensDeFlux(html, base, nombre = 3) {
  const res = [];
  for (const m of String(html ?? '').matchAll(/<a\b([^>]*)>/gi)) {
    const lien = (absolu(attributs(m[1]).href, base) || '').split('#')[0];
    if (lien && lien !== base && /\/(feeds?|rss|atom)\b|\b(rss|feeds?|atom)\.xml|[-_.]rss\b/i.test(lien) && !/comments?\/feed/i.test(lien) && !res.includes(lien)) res.push(lien);
  }
  // les actualités d'abord : c'est le flux le plus général
  return res.sort((a, b) => /actu|news/i.test(b) - /actu|news/i.test(a)).slice(0, nombre);
}
function plansDeclares(robots, base) {
  const res = [];
  for (const m of String(robots ?? '').matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)) { const l = absolu(m[1], base); if (l && !res.includes(l)) res.push(l); }
  // un plan « news » d'abord : il ne garde que les articles récents
  return res.sort((a, b) => /news|actu/i.test(b) - /news|actu/i.test(a)).slice(0, 2);
}
const estFlux = (corps) => /<(rss|feed|rdf:RDF)\b/i.test(String(corps ?? ''));
// Certains sites redonnent chaque nuit la même date à toutes leurs pages : leur plan ne dit pas lesquelles sont nouvelles
function planSansNouveautes(entrees) {
  const jours = entrees.filter((e) => e.date).map((e) => jourParis(e.date));
  if (jours.length < 10) return false;
  const compte = new Map();
  for (const j of jours) compte.set(j, (compte.get(j) || 0) + 1);
  return Math.max(...compte.values()) * 2 > jours.length;
}
// Motif de lien : le premier dossier de chemin le plus fréquent parmi les liens à titre long du site
function devinerMotif(html, base) {
  const hote = nomDuSite(base);
  const compte = new Map();
  for (const m of String(html ?? '').matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const lien = absolu(attributs(m[1]).href, base);
    if (!lien || nomDuSite(lien) !== hote) continue;
    const segments = new Adresse(lien).pathname.split('/').filter(Boolean);
    if (segments.length < 2 || texteBrut(m[2]).length < 25) continue;
    const motif = '/' + segments[0] + '/';
    compte.set(motif, (compte.get(motif) || 0) + 1);
  }
  const [motif, nombre] = [...compte].sort((a, b) => b[1] - a[1])[0] || [];
  if (!motif || nombre < 5) return null;
  return { motif, liens: lirePage(html, base, motif) };
}
// ===== fin de la découverte =====
