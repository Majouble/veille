// ===== Extraction d'un article, robots.txt, proximité des titres =====
function metas(html) {
  const res = {};
  for (const m of String(html).matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    const cle = (a.property || a.name || a.itemprop || '').toLowerCase();
    if (cle && a.content !== undefined && res[cle] === undefined) res[cle] = decoder(a.content);
  }
  return res;
}
function lienCanonique(html, base) {
  for (const m of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    if ((a.rel || '').toLowerCase().split(/\s+/).includes('canonical') && a.href) return absolu(a.href, base);
  }
  return null;
}
function lireJsonLd(html) {
  const res = { titre: '', date: null, texte: '' };
  for (const m of String(html).matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let d;
    try { d = JSON.parse(m[1].trim()); } catch (e) { continue; }
    const liste = [].concat(d).flatMap((o) => (o && o['@graph'] ? [].concat(o['@graph']) : [o]));
    for (const o of liste) {
      if (!o || typeof o !== 'object') continue;
      const types = [].concat(o['@type'] || []).join(' ');
      if (!/Article|Report|BlogPosting|NewsArticle|Posting|Legislation/i.test(types)) continue;
      res.titre = res.titre || texteBrut(o.headline || o.name || '');
      res.date = res.date || lireDate(o.datePublished || o.dateCreated);
      const corps = texteBrut(o.articleBody || o.text || '');
      if (corps.length > res.texte.length) res.texte = corps;
    }
  }
  return res;
}
function blocPrincipal(html) {
  let h = String(html).replace(/<!--[\s\S]*?-->/g, ' ');
  h = h.replace(/<(script|style|noscript|template|svg|iframe|form|button|select)\b[\s\S]*?<\/\1>/gi, ' ');
  h = h.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
  // Menus, partages, bandeaux : reconnus au mot entier (« social-share », pas « shareSelected »), et laissés s'ils portent l'essentiel des phrases
  const allege = h.replace(/<(div|section|ul)\b[^>]*\b(class|id)\s*=\s*["'](?:[^"']*[\s_-])?(menu|breadcrumb|fil-ariane|share|partage|cookie|newsletter|related|pagination|sidebar)s?(?:[\s_-][^"']*)?["'][^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const phrases = (x) => texteBrut(x).split('\n').filter((l) => l.length >= 80 && !/^\s*-/.test(l)).join('').length;
  if (phrases(allege) * 2 >= phrases(h)) h = allege;
  const articles = [...h.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map((m) => texteBrut(m[1]));
  const article = articles.sort((a, b) => b.length - a.length)[0] || '';
  const main = h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || h.match(/<[^>]+role\s*=\s*["']main["'][^>]*>([\s\S]*)/i);
  const principal = main ? texteBrut(main[1]) : '';
  // des <article> bien plus courts que le corps de la page ne sont que des vignettes vers d'autres articles
  if (article && (article.length >= 500 || article.length * 2 >= principal.length)) return article;
  if (main) return principal;
  const corps = h.match(/<body\b[^>]*>([\s\S]*?)(<\/body>|$)/i);
  return texteBrut(corps ? corps[1] : h);
}
const MENTIONS_PAYANT = /(réservé aux abonnés|réservé à nos abonnés|article réservé|abonnez-vous pour|déjà abonné|pour lire la suite|contenu réservé|subscribers only|subscribe to read)/i;
function extrairePage(html, base, seuil) {
  const ld = lireJsonLd(html);
  const m = metas(html);
  const titreHtml = texteBrut((String(html).match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  let texte = ld.texte;
  if (texte.length < seuil) {
    const bloc = blocPrincipal(html);
    if (bloc.length > texte.length) texte = bloc;
  }
  return {
    titre: couper([ld.titre, m['og:title'], m['twitter:title'], titreHtml].map((t) => String(t || '').replace(/\s+/g, ' ').trim()).find(Boolean), 300),
    date: ld.date || lireDate(m['article:published_time'] || m['datepublished'] || m['dc.date'] || m['date']),
    canonique: lienCanonique(html, base) || absolu(m['og:url'], base),
    texte,
    payant: texte.length < seuil && MENTIONS_PAYANT.test(texteBrut(html)),
  };
}
function robotsAutorise(txt, chemin, agent) {
  const groupes = [];
  let courant = null;
  let dernierEtaitAgent = false;
  for (const brute of String(txt ?? '').split(/\r?\n/)) {
    const ligne = brute.replace(/#.*$/, '').trim();
    const m = ligne.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const cle = m[1].toLowerCase();
    const val = m[2].trim();
    if (cle === 'user-agent') {
      if (!dernierEtaitAgent) { courant = { agents: [], regles: [] }; groupes.push(courant); }
      courant.agents.push(val.toLowerCase());
      dernierEtaitAgent = true;
    } else {
      dernierEtaitAgent = false;
      if (courant && (cle === 'allow' || cle === 'disallow')) courant.regles.push({ permis: cle === 'allow', motif: val });
    }
  }
  const nom = String(agent).toLowerCase().split('/')[0];
  const groupe = groupes.find((g) => g.agents.some((a) => a !== '*' && nom.includes(a))) || groupes.find((g) => g.agents.includes('*'));
  if (!groupe) return true;
  let meilleur = null;
  for (const r of groupe.regles) {
    if (!r.motif) continue;
    const re = new RegExp('^' + r.motif.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(chemin) && (!meilleur || r.motif.length > meilleur.motif.length || (r.motif.length === meilleur.motif.length && r.permis))) meilleur = r;
  }
  return !meilleur || meilleur.permis;
}
function titreNormalise(t) { return String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function proximite(a, b) {
  const paires = (s) => { const r = []; for (let i = 0; i < s.length - 1; i++) r.push(s.slice(i, i + 2)); return r; };
  const x = paires(titreNormalise(a));
  const y = paires(titreNormalise(b));
  if (!x.length || !y.length) return 0;
  const reste = [...y];
  let communs = 0;
  for (const g of x) { const i = reste.indexOf(g); if (i >= 0) { communs++; reste.splice(i, 1); } }
  return Math.round((2 * communs / (x.length + y.length)) * 100) / 100;
}
// ===== fin de l'extraction =====
