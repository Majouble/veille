// Le site autorise-t-il la lecture automatique de cette page ? Un robots.txt absent ou illisible autorise tout.
// Un article choisi et ajouté par une personne est lu quand même : robots.txt vise les robots qui parcourent un site.
const ctx = $('Une fiche à la fois').item.json;
const r = $input.item.json;
const parPersonne = ['Formulaire', 'Mail', 'Manuel'].includes(ctx.fiche.voie);
let autorise = !!absolu(ctx.fiche.lien);
if (autorise && !parPersonne && !r.error && typeof r.body === 'string') {
  const u = new Adresse(ctx.fiche.lien);
  autorise = robotsAutorise(r.body, u.pathname + u.search, ctx.reglages.agent_http);
}
// Source réglée sur le résumé ou « À la main » : la page n'est lue que si une personne le demande.
const sansPage = ['Résumé du flux', 'À la main'].includes(ctx.fiche.contenu_a_lire) && !ctx.fiche.a_la_demande;
if (sansPage) autorise = false;
return { json: {
  autorise,
  raison: autorise ? '' : sansPage ? 'Page non lue, réglage de la source : ' + ctx.fiche.contenu_a_lire : (absolu(ctx.fiche.lien) ? 'Lecture interdite par le robots.txt du site' : 'Pas de lien à lire'),
  pause: ctx.config.extraction.pause_secondes,
} };
