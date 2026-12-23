// ===== Lettres d'information : texte dont les liens sont numérotés, adresses sûres =====
const ABONNEMENT = /(d[ée]s-?(inscri|abonn)|unsubscribe|opt-?out)/i;
const LIEN_DE_SERVICE = /^(mentions l[ée]gales|(politique de |charte de )?confidentialit[ée]|(protection des |vos )?donn[ée]es personnelles|contact(ez-nous)?|se connecter|pr[ée]f[ée]rences.{0,20}|(g[ée]rer|modifier|mettre à jour) (mon|ma|mes|votre|vos|son).{0,40}|(version|voir|lire|consulter|afficher)( la| le| ce| cet| cette)?( version| lettre| newsletter| mail| e-mail| courriel| message)?( en ligne| (dans|sur) (le|votre|un) navigateur)|view.{0,20}browser|(transf[ée]rer|envoyer) (à|cette lettre|ce mail).{0,30})$/i;
const HOTE_SOCIAL = /(^|\.)(facebook\.com|twitter\.com|x\.com|linkedin\.com|instagram\.com|tiktok\.com|threads\.net|bsky\.app|whatsapp\.com|wa\.me|t\.me)$/;
// Une lettre peut porter n'importe quelle adresse : seules celles d'un site public sont suivies, jamais une machine du réseau interne
function adressePublique(lien) {
  let u;
  try { u = new Adresse(lien); } catch (e) { return false; }
  const h = u.hostname.replace(/\.$/, '');
  return /\.[a-z][a-z0-9-]+$/.test(h) && !/\.(local|localhost|localdomain|internal|intranet|intra|lan|home|corp|test|invalid|arpa)$/.test(h);
}
// Lien réécrit par la messagerie (Outlook « Safe Links ») : l'adresse d'origine est dans le paramètre url
function sansProtection(lien) {
  try {
    const u = new Adresse(lien);
    if (!/(^|\.)safelinks\.protection\.outlook\.com$/.test(u.hostname)) return u.href;
    const url = u.parametres().find(([nom]) => nom.toLowerCase() === 'url');
    return url ? new Adresse(url[1]).href : u.href;
  } catch (e) { return ''; }
}
function sansSuivi(lien, suivi) {
  const u = new Adresse(lien);
  const gardes = u.parametres().filter(([nom]) => !suivi.some((s) => (s.endsWith('_') ? nom.toLowerCase().startsWith(s) : nom.toLowerCase() === s)));
  if (gardes.length === u.parametres().length) return u.href;
  return u.href.split(/[?#]/)[0] + (gardes.length ? '?' + ecrireParametres(gardes) : '') + u.hash;
}
// Phrase coupée par la mise en forme : la ligne reprend par une minuscule, ou la précédente finit sur une virgule, un mot de liaison ou dans une parenthèse (même règle dans liseuse/liseuse-moteur.js)
const MOT_DE_LIAISON = /(^|[\s’'])(les?|la|une?|des?|du|aux?|à|en|et|ou|sur|par|pour|dans|que|qui|avec|ce|cette|son|sa|ses)$/i;
function recoller(texte) {
  const lignes = [];
  for (const ligne of texte.split('\n')) {
    const avant = (lignes[lignes.length - 1] || '').trimEnd(), suite = ligne.trim();
    const coupee = avant && suite && !/^[-–•*] /.test(suite) && (/([,(-]|\([^()]{0,200})$/.test(avant) || MOT_DE_LIAISON.test(avant) || (/^[\p{Ll}(]/u.test(suite) && !/[.!?;:]$/.test(avant)));
    if (coupee) lignes[lignes.length - 1] = avant + (/(\(|\p{L}-)$/u.test(avant) ? '' : ' ') + suite; else lignes.push(ligne);
  }
  return lignes.join('\n');
}
// Rend le texte de la lettre, chaque lien utile suivi de « [lien 12] ». Désinscription, réseaux sociaux et version en ligne n'ont
// pas de numéro : ils ne peuvent donc être ni choisis par Albert, ni ouverts par n8n.
function lireLettre(html, texte) {
  const liens = [];
  const numero = (brut, intitule, avant) => {
    const lien = sansProtection(decoder(brut));
    if (!lien || !adressePublique(lien) || LIEN_DE_SERVICE.test(intitule)
      || (intitule.length <= 60 && ABONNEMENT.test(intitule)) || (intitule.length <= 30 && ABONNEMENT.test(avant)) || ABONNEMENT.test(lien) || HOTE_SOCIAL.test(new Adresse(lien).hostname)) return 0;
    const connu = liens.find((l) => l.lien === lien);
    if (connu) { if (intitule.length > connu.intitule.length) connu.intitule = intitule; return connu.n; }
    liens.push({ n: liens.length + 1, lien, intitule });
    return liens.length;
  };
  const marque = (n) => (n ? ` [lien ${n}] ` : ' ');
  if (String(html || '').trim()) {
    const corps = String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(head|script|style|title)\b[\s\S]*?<\/\1>/gi, ' ')
      // la mise en forme coupe parfois un mot : « <b>Vous</b><b>NousIls</b> »
      .replace(/<\/?(b|i|u|em|strong|span|font|sup|sub|o:p)\b[^>]*>/gi, '');
    const annote = corps.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (tout, attrs, dedans, position) => {
      const href = attributs(attrs).href || '';
      const alt = /<img\b[^>]*\balt\s*=\s*("([^"]*)"|'([^']*)')/i.exec(dedans);
      const intitule = (texteBrut(dedans) || (alt ? decoder(alt[2] || alt[3] || '') : '')).replace(/\s+/g, ' ').trim();
      const avant = texteBrut(corps.slice(Math.max(0, position - 400), position).replace(/^[^<]*>/, '')).split('\n').pop().slice(-80);
      return dedans + marque(numero(href, intitule, avant));
    });
    return { texte: recoller(texteBrut(annote)), liens };
  }
  const annote = String(texte || '').replace(/<?(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])>?/gi, (tout, lien, position, entier) =>
    marque(numero(lien, '', entier.slice(Math.max(0, position - 80), position).split('\n').slice(-2).join(' '))));
  return { texte: recoller(annote.replace(/[ \t\r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()), liens };
}
const sansMarques = (t) => String(t ?? '').replace(/ *\[lien \d+\]/g, '').replace(/[ \t]+/g, ' ').trim();
// Lignes choisies par Albert. Attendu : [[3, 12], [40, 40]] ; acceptés aussi : [3, 4, 5], "3-12, 40", ["§3-§12"], [{"debut": 3, "fin": 12}]
function lignesChoisies(choix, nombre) {
  const retenues = new Set();
  const plage = (debut, fin = debut) => { for (let n = Math.max(1, debut); n <= Math.min(fin, nombre); n++) retenues.add(n); };
  const nombres = (x) => (String(x).match(/\d+/g) || []).map(Number);
  const lire = (x) => {
    if (typeof x === 'number') plage(x);
    else if (typeof x === 'string') for (const m of x.replace(/[§[\]\s]/g, '').matchAll(/(\d+)(?:(?:-|–|—|à|\.\.)(\d+))?/g)) plage(Number(m[1]), Number(m[2] || m[1]));
    else if (Array.isArray(x)) {
      // deux numéros seuls : une première et une dernière ligne
      const paire = x.length === 2 && x.every((y) => ['number', 'string'].includes(typeof y) && nombres(y).length === 1) && x.flatMap(nombres);
      if (paire) plage(...paire); else x.forEach(lire);
    } else if (x && typeof x === 'object') lire(Object.values(x));
  };
  lire(choix);
  return [...retenues].sort((a, b) => a - b);
}
const texteDeLigne = (t) => sansMarques(t).replace(/\( +/g, '(').replace(/ +([,.)])/g, '$1');
// Titre de la rubrique de la liseuse qui liste les articles cités : le même dans liseuse-moteur.js
const TITRE_CITES = 'Articles cités :';
// ===== fin des lettres =====
