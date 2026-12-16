// Repère un plan du site qui n'est qu'un index de plans : on relèvera alors le plus récent.
const ctx = $('Une source à la fois').item.json;
const r = $input.item.json;
const erreur = r.error ? message(r.error) : '';
const corps = erreur ? '' : String(r.body ?? '');
let sous_plan = '';
if (!erreur && ctx.source.mode === 'Plan du site') {
  const p = lirePlan(corps, ctx.source.vitrine);
  if (p.estIndex && p.entrees.length) sous_plan = p.entrees.sort((a, b) => (b.date || 0) - (a.date || 0))[0].lien;
}
return { json: { corps, erreur, sous_plan } };
