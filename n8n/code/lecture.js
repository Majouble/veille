// ===== Lecture des vitrines : flux RSS ou Atom, plan du site, page web =====
function balise(bloc, nom) {
  const m = bloc.match(new RegExp('<' + nom + '\\b[^>]*>([\\s\\S]*?)</' + nom + '>', 'i'));
  return m ? sansCdata(m[1]).trim() : '';
}
function attributs(tag) {
  const a = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[m[1].toLowerCase()] = m[3] ?? m[4] ?? '';
  return a;
}
function lireFlux(xml, base) {
  const blocs = [...String(xml ?? '').matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  return blocs.map((b) => {
    let lien = decoder(balise(b, 'link'));
    if (!lien) {
      const liens = [...b.matchAll(/<link\b[^>]*>/gi)].map((m) => attributs(m[0]));
      const choisi = liens.find((a) => !a.rel || a.rel === 'alternate') || liens[0];
      lien = choisi ? decoder(choisi.href || '') : '';
    }
    const guid = decoder(balise(b, 'guid') || balise(b, 'id'));
    const contenu = balise(b, 'content:encoded') || balise(b, 'content');
    return {
      titre: texteBrut(decoder(balise(b, 'title'))),
      lien: absolu(lien || (/^https?:/.test(guid) ? guid : ''), base),
      guid,
      date: lireDate(balise(b, 'pubDate') || balise(b, 'published') || balise(b, 'dc:date') || balise(b, 'updated')),
      extrait: texteBrut(decoder(balise(b, 'description') || balise(b, 'dc:description') || balise(b, 'summary') || balise(b, 'lead') || balise(b, 'chapo'))),
      contenu: texteBrut(decoder(contenu)),
    };
  }).filter((e) => e.lien);
}
function lirePlan(xml, base) {
  const x = String(xml ?? '');
  const estIndex = /<sitemapindex\b/i.test(x);
  const entrees = [...x.matchAll(/<(url|sitemap)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => ({
    lien: absolu(decoder(balise(m[2], 'loc')), base),
    date: lireDate(balise(m[2], 'lastmod') || balise(m[2], 'news:publication_date')),
    titre: texteBrut(decoder(balise(m[2], 'news:title'))),
  })).filter((e) => e.lien);
  return { estIndex, entrees };
}
function lirePage(html, base, motif) {
  const hote = nomDuSite(base);
  const vus = new Set();
  const liens = [];
  for (const m of String(html ?? '').matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attributs(m[1]).href;
    const lien = absolu(href, base);
    if (!lien || nomDuSite(lien) !== hote) continue;
    const chemin = new Adresse(lien).pathname;
    if (motif ? !chemin.includes(motif) : chemin.length < 2) continue;
    const titre = texteBrut(m[2]) || decoder(attributs(m[1]).title || '');
    if (titre.length < (motif ? 10 : 25)) continue;
    const cle = lien.split('#')[0];
    if (vus.has(cle)) continue;
    vus.add(cle);
    liens.push({ titre, lien: cle, guid: '', date: null, extrait: '', contenu: '' });
  }
  return liens.slice(0, 100);
}
// ===== fin de la lecture des vitrines =====
