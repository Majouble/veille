// ===== Outils communs (recopiés dans chaque nœud Code qui en a besoin) =====
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï', oelig: 'œ', Eacute: 'É', Egrave: 'È', Ecirc: 'Ê', Agrave: 'À', Ccedil: 'Ç', deg: '°', euro: '€', shy: '', middot: '·', copy: '©' };
function decoder(t) {
  return String(t ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c) => {
    if (c[0] === '#') {
      const n = c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITES[c] ?? m;
  });
}
function sansCdata(t) { return String(t ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'); }
function texteBrut(html) {
  let t = String(html ?? '');
  t = t.replace(/<!--[\s\S]*?-->/g, ' ');
  t = t.replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  // Dans du HTML, un retour à la ligne de la source n'est qu'une espace : seules les balises coupent le texte (sauf <pre>)
  if (/<(p|br|div|li|td|h[1-6])\b/i.test(t)) t = t.split(/(<pre\b[\s\S]*?<\/pre>)/i).map((m, i) => (i % 2 ? m : m.replace(/[\r\n]+/g, ' '))).join('');
  t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n- ');
  t = t.replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|pre|ul|ol|table|figure|figcaption)>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = decoder(t);
  return t.replace(/[ \t \r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function couper(t, n) { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; }
// n8n n'offre pas URL dans ses nœuds Code : cette classe en reprend ce dont la collecte a besoin (adresses http et https).
// new Adresse(lien, base) lève une erreur si l'adresse est invalide, comme URL.
class Adresse {
  constructor(brut, base) {
    const refuser = () => { throw new Error('Adresse invalide : ' + brut); };
    let reste = String(brut ?? '').trim().replace(/[\t\r\n]/g, '');
    const schema = /^([a-z][a-z0-9+.-]*):/i.exec(reste);
    const socle = !schema && base !== undefined ? new Adresse(base) : null;
    if (!schema && !socle) refuser();
    this.protocol = schema ? schema[1].toLowerCase() + ':' : socle.protocol;
    if (!/^https?:$/.test(this.protocol)) refuser(); // mailto:, javascript:, data:…
    if (schema) reste = '//' + reste.slice(schema[0].length).replace(/^[\\/]+/, '');
    const coupure = (signe) => { const i = reste.indexOf(signe); if (i < 0) return ''; const fin = reste.slice(i); reste = reste.slice(0, i); return fin; };
    const ancre = coupure('#');
    const requete = coupure('?');
    reste = reste.replace(/\\/g, '/');
    let chemin;
    if (reste.startsWith('//')) {
      const [, autorite, suite] = /^\/\/([^/]*)(.*)$/.exec(reste);
      const hote = /^(.*?)(?::(\d*))?$/.exec(autorite.replace(/^.*@/, ''));
      this.hostname = hote[1].toLowerCase();
      if (!this.hostname || /[\s<>"^`{|}%:\\]/.test(this.hostname) || Number(hote[2] || 0) > 65535) refuser();
      this.port = hote[2] && Number(hote[2]) !== (this.protocol === 'https:' ? 443 : 80) ? String(Number(hote[2])) : '';
      chemin = suite;
    } else {
      this.hostname = socle.hostname;
      this.port = socle.port;
      if (!reste) chemin = socle.pathname;
      else chemin = reste.startsWith('/') ? reste : socle.pathname.replace(/[^/]*$/, '') + reste;
    }
    const segments = [];
    const morceaux = chemin.replace(/^\//, '').split('/');
    morceaux.forEach((m, i) => {
      const dernier = i === morceaux.length - 1;
      const point = m.replace(/%2e/gi, '.');
      if (point === '..') { segments.pop(); if (dernier) segments.push(''); }
      else if (point === '.') { if (dernier) segments.push(''); }
      else segments.push(m);
    });
    const coder = (t, reserves) => t.replace(reserves, encodeURIComponent);
    this.pathname = '/' + coder(segments.join('/'), /[^\x21-\x7e]|["<>^`{}]/gu);
    const recherche = requete || (!reste && socle ? socle.search : '');
    this.search = recherche.length > 1 ? coder(recherche, /[^\x21-\x7e]|["<>]/gu).replace(/'/g, '%27') : '';
    this.hash = ancre.length > 1 ? coder(ancre, /[^\x21-\x7e]|["<>`]/gu) : '';
    this.href = this.protocol + '//' + this.hostname + (this.port ? ':' + this.port : '') + this.pathname + this.search + this.hash;
  }
  // Paramètres de la requête : [[nom, valeur], …]
  parametres() {
    const lire = (t) => { const s = t.replace(/\+/g, ' '); try { return decodeURIComponent(s); } catch (e) { return s; } };
    return this.search.slice(1).split('&').filter(Boolean).map((p) => {
      const i = p.indexOf('=');
      return i < 0 ? [lire(p), ''] : [lire(p.slice(0, i)), lire(p.slice(i + 1))];
    });
  }
}
function ecrireParametres(parametres) {
  const coder = (t) => encodeURIComponent(t).replace(/[!'()~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, '+');
  return parametres.map(([nom, valeur]) => coder(nom) + '=' + coder(valeur)).join('&');
}
function normaliserLien(brut, suivi) {
  let u;
  try { u = new Adresse(brut); } catch (e) { return null; }
  const hote = u.hostname.replace(/^www\./, '');
  const params = u.parametres().filter(([nom]) => {
    const n = nom.toLowerCase();
    return !suivi.some((s) => (s.endsWith('_') ? n.startsWith(s) : n === s));
  });
  const chemin = u.pathname.replace(/\/+$/, '');
  const requete = params.length ? '?' + ecrireParametres(params) : '';
  return 'https://' + hote + (u.port ? ':' + u.port : '') + chemin + requete;
}
function absolu(href, base) {
  try { return new Adresse(decoder(href), base).href; } catch (e) { return null; }
}
// Date lue par la source -> secondes depuis 1970, ou null si illisible ou dans le futur
function lireDate(v) {
  if (v === null || v === undefined || v === '') return null;
  const ms = typeof v === 'number' ? (v > 1e12 ? v : v * 1000) : Date.parse(String(v).trim());
  if (!Number.isFinite(ms)) return null;
  if (ms > Date.now() + 3600 * 1000) return null;
  return Math.floor(ms / 1000);
}
// Colonne Date de Grist : minuit UTC du jour, compté à l'heure de Paris
function jourParis(sec) {
  if (!sec) return null;
  const s = new Date(sec * 1000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 1000;
}
function dateLisible(sec) {
  return new Date(sec * 1000).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
}
function nomDuSite(lien) { try { return new Adresse(lien).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
function message(err) { if (!err) return ''; if (typeof err === 'string') return err; return String(err.message || err.description || JSON.stringify(err)).slice(0, 300); }
// ===== fin des outils communs =====
