// ===== Libellés : comparaison sans casse, accents, ponctuation ni pluriel (même règle que cleLibelle dans la liseuse) =====
function cleLibelle(t) {
  return String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .split(' ').map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m)).join(' ');
}
// « a ; b » rangé dans IA_tags_absents
function lireLibelles(t) { return String(t ?? '').split(';').map((x) => x.trim()).filter(Boolean); }
function sansDoublon(libelles) { return [...new Map(libelles.map((l) => [cleLibelle(l), l])).values()].filter(Boolean); }
