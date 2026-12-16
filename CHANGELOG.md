# Journal des versions

## 0.1.0-alpha.1 (16/12/2026)

Première version, pour le modèle de données v0.4.1.

- Liseuse : onglets Mes sujets, Tout le fonds, Mes favoris et À qualifier ; fil continu ; recherche et filtres ;
  fiche ouverte avec texte intégral (Textes, par l'API avec le jeton du widget) ; favori, note, proposition pour la
  newsletter, remarque au référent, relance de la lecture ; signalement avec vérification dans Liens_vus ;
  qualification (RG-05), rejet avec motif, tag proposé ; choix de ses sujets. Fichiers communs repris du socle v2 de
  PRISME (2.63.0-alpha.7).
- n8n : W1 · Collecte (flux RSS ou Atom, plan du site, page web ; signalements et relances par webhook ; seconde
  tentative de lecture) et W1a · Lecture des articles (robots.txt, page web ou PDF, lien canonique).
- Tests : moteur de la liseuse (26), page dans Chromium sur un faux Grist (29), fonctions de lecture n8n (31),
  simulation des nœuds Code (35). Aucun essai encore sur une vraie instance Grist ou n8n.
