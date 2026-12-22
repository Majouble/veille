// Le site autorise-t-il la lecture automatique de cette page ? Un robots.txt absent ou illisible autorise tout.
const ctx = $('Une fiche à la fois').item.json;
const r = $input.item.json;
let autorise = !!absolu(ctx.fiche.lien);
if (autorise && !r.error && typeof r.body === 'string') {
  const u = new Adresse(ctx.fiche.lien);
  autorise = robotsAutorise(r.body, u.pathname + u.search, ctx.reglages.agent_http);
}
return { json: {
  autorise,
  raison: autorise ? '' : (absolu(ctx.fiche.lien) ? 'Lecture interdite par le robots.txt du site' : 'Pas de lien à lire'),
  pause: ctx.config.extraction.pause_secondes,
} };
