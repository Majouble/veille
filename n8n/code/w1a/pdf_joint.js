// Une page qui ne fait que présenter un document (rapport, note) contient peu de texte : on cherche alors le PDF qu'elle
// propose sur le même site, la synthèse de préférence au document entier. Un sommaire ou une liste de liens ne compte pas comme
// du texte. Les réponses et les communiqués sont laissés. Source réglée sur « PDF joint » : on le cherche toujours ; sur « Page » : jamais.
const ctx = $('Une fiche à la fois').item.json;
const html = $input.item.json.html;
if (typeof html !== 'string') return { json: { ...$input.item.json, pdf: '' } };
const page = extrairePage(html, ctx.fiche.lien, ctx.config.extraction.seuil_caracteres);
let pdf = '';
const phrases = nettoyer(page.texte).split('\n').filter((l) => l.length >= 80 && !/^\s*-/.test(l)).join('\n');
const contenuALire = ctx.fiche.contenu_a_lire;
if (contenuALire === 'PDF joint' || (contenuALire !== 'Page' && phrases.length < ctx.config.extraction.seuil_caracteres && !page.payant)) {
  const parPersonne = ['Formulaire', 'Mail', 'Manuel'].includes(ctx.fiche.voie);
  const robots = $('Lire robots.txt').item.json;
  const permis = (lien) => {
    const u = new Adresse(lien);
    return parPersonne || robots.error || typeof robots.body !== 'string' || robotsAutorise(robots.body, u.pathname + u.search, ctx.reglages.agent_http);
  };
  const candidats = [];
  // l'en-tête, les menus et le pied de page portent des chartes et des plaquettes : on n'y retient qu'un PDF du même nom que la page
  const contenu = html.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
  const nomPage = new Adresse(ctx.fiche.lien).pathname.split('/').filter(Boolean).pop() || '';
  const racine = nomPage.replace(/\.\w+$/, '');
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attributs(m[1]);
    const lien = absolu(decoder(a.href || ''), ctx.fiche.lien);
    if (!lien || !/\.pdf(\?|$)/i.test(lien) || nomDuSite(lien) !== nomDuSite(ctx.fiche.lien)) continue;
    const fichier = lien.split('/').pop();
    if (!contenu.includes(m[0]) && !(racine.length >= 5 && fichier.startsWith(racine))) continue;
    const nom = titreNormalise([decoder(a['data-document'] || ''), decoder(a.title || ''), texteBrut(m[2]), fichier].join(' ').replace('(nouvelle fenêtre)', ''));
    if (/^reponses? |^reponses?$|communique|dossier de presse|annexe|infographie|diaporama/.test(nom)) continue;
    candidats.push({ lien, rang: /synthese|essentiel|resume/.test(nom) ? 0 : 1 });
  }
  const choisi = candidats.filter((c) => permis(c.lien)).sort((a, b) => a.rang - b.rang)[0];
  pdf = choisi ? choisi.lien : '';
}
return { json: { html, pdf } };
