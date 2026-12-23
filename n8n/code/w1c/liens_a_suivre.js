// Un élément par lien à suivre, avec son rang dans la liste des articles.
return $('Lire le découpage').first().json.articles.map((a, rang) => ({ json: { rang, lien: a.lien, suivre: a.suivre } })).filter((i) => i.json.suivre);
