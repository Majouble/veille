// Une page qui ne fait que présenter un document (rapport, note) contient peu de texte : on cherche alors le PDF qu'elle
// propose sur le même site, la synthèse de préférence au document entier. Les réponses et communiqués sont laissés.
const ctx = $('Une fiche à la fois').item.json;
const html = $input.item.json.html;
if (typeof html !== 'string') return { json: { ...$input.item.json, pdf: '' } };
const page = extrairePage(html, ctx.fiche.lien, ctx.config.extraction.seuil_caracteres);
let pdf = '';
if (nettoyer(page.texte).length < ctx.config.extraction.seuil_caracteres && !page.payant) {
  const parPersonne = ['Formulaire', 'Mail', 'Manuel'].includes(ctx.fiche.voie);
  const robots = $('Lire robots.txt').item.json;
  const permis = (lien) => {
    const u = new Adresse(lien);
    return parPersonne || robots.error || typeof robots.body !== 'string' || robotsAutorise(robots.body, u.pathname + u.search, ctx.reglages.agent_http);
  };
  const candidats = [];
  const contenu = html.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' '); // pas les chartes et plaquettes du pied de page
  for (const m of contenu.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attributs(m[1]);
    const lien = absolu(decoder(a.href || ''), ctx.fiche.lien);
    if (!lien || !/\.pdf(\?|$)/i.test(lien) || nomDuSite(lien) !== nomDuSite(ctx.fiche.lien)) continue;
    const nom = titreNormalise([decoder(a['data-document'] || ''), decoder(a.title || ''), texteBrut(m[2]), lien.split('/').pop()].join(' ').replace('(nouvelle fenêtre)', ''));
    if (/^reponses? |^reponses?$|communique|dossier de presse|annexe|infographie|diaporama/.test(nom)) continue;
    candidats.push({ lien, rang: /synthese|essentiel|resume/.test(nom) ? 0 : 1 });
  }
  const choisi = candidats.filter((c) => permis(c.lien)).sort((a, b) => a.rang - b.rang)[0];
  pdf = choisi ? choisi.lien : '';
}
return { json: { html, pdf } };
