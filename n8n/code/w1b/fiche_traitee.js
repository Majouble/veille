// Résultat d'une fiche. Si Grist refuse l'écriture, le passage s'arrête en erreur : inutile de rappeler Albert pour rien.
const l = $('Lire la réponse').item.json;
const r = $input.item.json;
if (r.error) throw new Error('Écriture dans Grist refusée : ' + message(r.error));
return { json: { fiche: l.fiche, base: l.base || '', erreur: l.erreur } };
