// Ce que W1a renvoie au workflow qui l'a appelé.
const lignes = $input.all().map((i) => i.json);
return [{ json: {
  lues: lignes.length,
  sans_page: lignes.filter((l) => l.origine !== 'Page').map((l) => ({ fiche: l.fiche, raison: l.raison })),
  erreurs: lignes.filter((l) => l.erreur_ecriture).map((l) => ({ fiche: l.fiche, erreur: l.erreur_ecriture })),
} }];
