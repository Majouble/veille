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
  t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n- ');
  t = t.replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|pre|ul|ol|table|figure|figcaption)>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = decoder(t);
  return t.replace(/[ \t \r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function couper(t, n) { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; }
function normaliserLien(brut, suivi) {
  let u;
  try { u = new URL(String(brut ?? '').trim()); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const hote = u.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...u.searchParams.entries()].filter(([nom]) => {
    const n = nom.toLowerCase();
    return !suivi.some((s) => (s.endsWith('_') ? n.startsWith(s) : n === s));
  });
  const chemin = u.pathname.replace(/\/+$/, '');
  const requete = params.length ? '?' + new URLSearchParams(params).toString() : '';
  return 'https://' + hote + (u.port ? ':' + u.port : '') + chemin + requete;
}
function absolu(href, base) {
  try { const u = new URL(decoder(String(href ?? '').trim()), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch (e) { return null; }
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
function nomDuSite(lien) { try { return new URL(lien).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
function message(err) { if (!err) return ''; if (typeof err === 'string') return err; return String(err.message || err.description || JSON.stringify(err)).slice(0, 300); }
// ===== fin des outils communs =====
