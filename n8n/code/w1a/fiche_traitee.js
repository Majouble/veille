// Résultat d'une fiche, renvoyé à la boucle.
const c = $('Compléter la fiche').item.json;
const r = $input.item.json;
return { json: { fiche: c.fiche, origine: c.origine, raison: c.raison, erreur_ecriture: r.error ? message(r.error) : c.erreur_texte } };
