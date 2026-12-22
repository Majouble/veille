# Journal des versions

## Liseuse 0.1.0-alpha.4 et administration 0.1.0-alpha.3 (22/12/2026)

- Qualification (RG-05) : les rubriques exigées pour « Retenir » se règlent dans Config, clé
  `veille.qualification_obligatoires`. Par défaut, le temps des essais, seul l'axe est exigé. Valeurs possibles : axe,
  nature, interet, droits, diffusion, publics, usages, resume, commentaire (ce dernier pour la newsletter seulement).
- « Relancer la lecture » devient « Récupérer à nouveau le texte ».

## Liseuse 0.1.0-alpha.3 (22/12/2026)

- « Signaler une lecture » devient « Ajouter une lecture ». Nouveau champ « Titre », facultatif : un titre saisi est gardé,
  sinon la fiche s'appelle « Sans titre (site) » jusqu'à ce que n8n lise celui de la page.

## Liseuse 0.1.0-alpha.2 (22/12/2026)

- Signaler une lecture : compteur de caractères sous le « Pourquoi », en rouge dès que la limite est dépassée ; le champ
  s'étend sur plusieurs lignes et ne coupe plus un texte collé trop long ; la touche Entrée n'envoie plus le signalement.

## Administration 0.1.0-alpha.2 (22/12/2026)

- Toutes les colonnes s'affichent dans la page de chaque table dès l'installation. Les références, les formules et les
  formules d'initialisation, ajoutées après la création de la table, restaient dans les « colonnes masquées » : elles
  sont désormais créées par AddVisibleColumn. Un document déjà installé n'est pas modifié.

## W2 0.1.0-alpha.1 et modèle 0.4.2 (16/12/2026)

- W2 · Découverte des sources : pour chaque source active sans mode de collecte, cochée « Redécouvrir » ou en erreur
  depuis plus d'un jour, essaie dans l'ordre le flux déclaré par la page d'accueil, six adresses courantes de flux,
  le plan du site déclaré par robots.txt (ou /sitemap.xml), un motif de lien deviné ; sinon suivi à la main. Respecte
  robots.txt, une adresse toutes les 1,5 seconde ; un site injoignable garde son mode et sera réessayé six heures après.
- Modèle 0.4.2 : Sources.Redecouvrir (case) et Sources.A_decouvrir (formule, colonne « prête » du webhook de W2).

## Administration 0.1.0-alpha.1 (16/12/2026)

- Widget d'administration : plan d'installation du modèle v0.4.1 (17 tables, 199 colonnes, déclencheurs, listes de
  choix, références affichées par leur nom, 18 clés de Config), pages Liseuse et Administration, 70 règles d'accès
  avec sauvegarde et restauration, lignes Utilisateurs, contrôles des données de démarrage, éditeur de Config.
- Méthodes reprises de l'administration de PRISME : recalcDeps posé sur la métadonnée de la colonne, règles écrites
  dans _grist_ACLResources et _grist_ACLRules, page créée par CreateViewSection.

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
