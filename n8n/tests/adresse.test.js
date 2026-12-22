// Adresse doit donner le même résultat que l'URL des navigateurs, sinon la liseuse et n8n ne reconnaîtraient pas les mêmes liens.
const fs = require('fs');
const { fonction } = require('./bac.js');
const { Adresse, normaliserLien, absolu } = fonction([], fs.readFileSync(__dirname + '/../code/outils.js', 'utf8') + ';return { Adresse, normaliserLien, absolu };')();
const Liseuse = require('../../liseuse/liseuse-moteur.js');
let ok = 0, ko = 0;
const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const tenter = (f) => { try { return f(); } catch (e) { return null; } };
const attendue = (l, b) => tenter(() => { const u = new URL(l, b); return /^https?:$/.test(u.protocol) ? [u.protocol, u.hostname, u.port, u.pathname, u.search, u.hash, u.href] : null; });
const obtenue = (l, b) => tenter(() => { const u = new Adresse(l, b); return [u.protocol, u.hostname, u.port, u.pathname, u.search, u.hash, u.href]; });
const adresses = [
  'https://www.ccomptes.fr/fr/publications/le-budget-2026', 'http://www2.assemblee-nationale.fr/feeds/detail/crs', 'https://anr.fr/rss/?news&aap',
  'https://www.aefinfo.fr/depeche/712345-titre?utm_source=rss&x=1#haut', 'HTTPS://WWW.Exemple.FR:443/A/B/', 'http://exemple.fr:8080', 'https://exemple.fr',
  'https://exemple.fr/école/été?q=crise à venir&l=é', "https://exemple.fr/a?b='c'&d=(e)~!*", 'https://exemple.fr/a/../b/./c/..', 'https://exemple.fr/a%20b/%C3%A9t%C3%A9?x=%C3%A9+1',
  'https://exemple.fr/a b/"c"<d>`{e}`', 'https://exemple.fr/a?b=1&&c&d=&=e', 'https://user:mdp@exemple.fr:80/x', ' https://exemple.fr/espace ',
  'https:\\\\exemple.fr\\a', 'mailto:a@exemple.fr', 'javascript:void(0)', 'exemple.fr', '', 'https://', 'https://ex emple.fr/', 'https://exemple.fr:99999/', 'https://exemple.fr/a;b=c,d@e:f$g|h[i]',
];
for (const a of adresses) {
  const n = attendue(a), o = obtenue(a);
  if (/@exemple.fr:80/.test(a)) { eq(o && o.slice(0, 6), n && n.slice(0, 6), a); continue; } // l'identifiant est retiré de href : on ne veut pas le garder
  eq(o, n, a);
}
const base = 'https://localtis.banquedesterritoires.fr/bibliotheque/liste?page=2#x';
for (const r of ['/actu/1', 'actu/2', '../actu/3', './', '?page=3', '#bas', '', '//autre.fr/x', 'https://autre.fr/y', '..', '/a/b/../../../c', 'mailto:x@y.fr', 'tel:+33', '/été?q=à'])
  eq(obtenue(r, base), attendue(r, base), 'relative ' + r);
const suivi = ['utm_', 'xtor', 'at_', 'fbclid', 'gclid'];
for (const a of adresses.concat('https://www.exemple.fr/x/?b=2&utm_medium=mail&a=é+à&XTOR=1', 'https://exemple.fr/x?a=%7E%2A'))
  eq(normaliserLien(a, suivi), Liseuse.normaliserLien(a, suivi), 'même lien normalisé que la liseuse : ' + a);
eq(absolu('/a?b=1&amp;c=2', 'https://exemple.fr'), 'https://exemple.fr/a?b=1&c=2', 'entités décodées');
eq(new Adresse('https://exemple.fr/a?#').href, 'https://exemple.fr/a', '« ? » et « # » vides retirés');
eq(absolu('mailto:a@b.fr'), null, 'mailto refusé');
console.log(ok, 'réussis,', ko, 'échecs');
