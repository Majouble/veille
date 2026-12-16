// Prépare les recherches dans Liens_vus : la source a-t-elle déjà été relevée, et quels liens sont déjà connus.
const s = $('Une source à la fois').first().json.source;
const { elements } = $('Lire la vitrine').first().json;
const morceaux = (liste, n) => { const r = []; for (let i = 0; i < liste.length; i += n) r.push(liste.slice(i, i + n)); return r; };
const requetes = [{ json: { sorte: 'source', filtre: JSON.stringify({ Source: [s.id] }), limite: 1 } }];
for (const m of morceaux(elements.map((e) => e.identifiant), 20)) requetes.push({ json: { sorte: 'identifiant', filtre: JSON.stringify({ Identifiant: m }), limite: 0 } });
for (const m of morceaux(elements.map((e) => e.lien_normalise), 20)) requetes.push({ json: { sorte: 'lien', filtre: JSON.stringify({ Lien: m }), limite: 0 } });
return requetes;
