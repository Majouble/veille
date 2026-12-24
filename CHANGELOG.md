# Journal des versions

## Lues et non lues, pour chaque personne : liseuse 0.1.0-alpha.23 (24/12/2026)

- Chaque onglet indique ses fiches non lues. Le filtre « Non lues » ne montre qu'elles, sans tenir compte de la période ; une fiche ouverte y
  reste affichée tant que le filtre est mis. « Tout marquer comme lu » vaut pour tout l'onglet, quels que soient les filtres, et s'annule
  pendant 8 secondes. « Remettre en non lue » sur une fiche ouverte.
- Première ouverture : seules les fiches des 7 derniers jours sont non lues (`veille.liseuse`, clé facultative `non_lues_jours`). Ce point de
  départ est ensuite fixe, dans deux lignes de Lectures sans fiche : chacun ne voit que les siennes, comme le reste de cette table.
- Dans le fonds, une fiche retenue est nouvelle à partir de sa qualification, pas de sa collecte. Une lecture ajoutée par soi-même est lue.
- Ni colonne, ni règle d'accès, ni workflow n8n à changer. Essayé sur un faux Grist seulement.

## Analyse et source dès l'ajout d'une lecture : liseuse 0.1.0-alpha.22 (23/12/2026)

- « Notre analyse » remplace « Commentaire d'analyste » (colonne Commentaire_analyste) et « Pourquoi cette lecture » : même champ à l'ajout
  et à la qualification, facultatif, affiché au centre de la fiche dès l'ajout. Un « Pourquoi » déjà saisi est repris si l'analyse est
  vide ; la colonne Pourquoi n'est plus écrite, rien n'est effacé.
- Ajout d'une lecture : la source est proposée d'après le site du lien. L'animateur peut créer celle d'un site inconnu ; elle n'est relevée
  que s'il le demande. La source d'une fiche se corrige au crayon, avec le titre.
- W1 (« Trier les signalements ») et W1a (« Compléter la fiche ») : le lien d'une lecture ajoutée est noté sans sa source, sinon le premier
  relevé d'une nouvelle source créerait jusqu'à 100 fiches pour ses articles sans date. Une ligne à changer dans chaque nœud, sans réimport.

## Tout replier, tout déplier : liseuse 0.1.0-alpha.21 (23/12/2026)

- « À qualifier » : un bouton replie ou déplie tous les blocs d'un coup. Le choix est gardé tant que la page reste ouverte.

## Corriger une fiche au crayon, et des phrases entières : liseuse 0.1.0-alpha.20 (23/12/2026)

- Un crayon sur chaque rubrique ouvre sa correction sur place : titre, date et type ; extrait ; synthèse d'Albert ou résumé ; commentaire ;
  articles cités ; texte complet. Échap ou « Annuler » referme sans rien changer. La synthèse d'Albert corrigée devient le résumé de
  l'équipe, les colonnes IA_* ne changent pas. Une qualification en cours de saisie n'est pas perdue. Crayon visible de ceux qui peuvent
  qualifier la fiche ; pour les articles cités et le texte, de ceux qui peuvent fournir un texte. Pas de règle d'accès nouvelle.
- Phrases coupées par la mise en forme d'un mail ou d'un PDF : recollées à l'affichage, y compris dans les fiches déjà créées.
- W1c : un retour à la ligne de la source HTML ne coupe plus une phrase, un mot en partie en gras n'est plus séparé. Un seul nœud à
  remplacer dans n8n : « Préparer la lettre ». W1, W1a et W2 profitent du premier point au prochain import, sans urgence.

## Une fiche par sujet, et des sources mieux découvertes : liseuse 0.1.0-alpha.19, administration 0.1.0-alpha.12, modèle 0.4.10 (23/12/2026)

- W1c, synthèses de presse : avec le nouveau choix « Sujets de la lettre » de Sources.Contenu_a_lire, une fiche par sujet au lieu d'une
  fiche par lien. Albert reçoit les lignes numérotées et dit lesquelles vont ensemble ; leur texte est repris mot pour mot par le code.
  Un titre dont les mots ne sont pas dans le passage est remplacé par la première phrase. Les articles cités ne sont pas ouverts : ils
  sont listés à la fin du texte. Consigne réglable : clé `lettres_sujets` de `veille.consignes_albert`. Les numéros de ligne sont compris
  sous plusieurs écritures ; une réponse d'Albert vide ou sans sujet exploitable est notée dans Journal_collecte et Demandes_IA.
- Liseuse : encadré « Articles cités », un lien par article.
- W2 : ouvre la page « Flux RSS » d'un site pour y trouver ses flux, retient celui des actualités et cite les autres dans Etat_flux. Un plan
  du site qui redonne la même date à toutes ses pages est écarté. Essayé sur le vrai site du Conseil d'État, hors de n8n.
- W1a : titre perdu quand la page le fait précéder de centaines d'espaces (« [20 janvier… »). Texte court gardé pour une fiche sans lien.
- À appliquer par l'administration (Installation), puis W1a, W1c et W2 à réimporter. Pas essayé dans n8n, ni avec le vrai Albert.

## Fil de la liseuse : trier d'un côté, lire de l'autre, liseuse 0.1.0-alpha.18 (23/12/2026)

- Deux onglets : « À qualifier », puis « Tout le fonds ». « Mes sujets » et « Favoris » deviennent deux filtres du fonds, cumulables.
- « Tout le fonds » ne montre plus que les fiches retenues ou archivées. Pour y remettre les fiches non qualifiées : `articles_bruts` à `true`
  dans `veille.liseuse`. Un favori reste trouvable même s'il n'est pas qualifié.
- « À qualifier » est rangé en blocs : à confirmer par vous, ajoutées par l'équipe, intérêt fort, moyen, sans avis d'Albert, faible, en attente
  d'un référent. L'intérêt choisi par une personne prime sur celui d'Albert ; une lecture ajoutée par une personne n'est jamais classée « faible ».
- Bloc « Intérêt faible » : replié, en liste serrée. « Garder » passe la fiche en intérêt moyen ; « Écarter ces fiches » rejette le reste avec le
  motif « Sans intérêt ». Rien n'est écrit pendant 8 secondes, le temps d'annuler : une fiche rejetée devient illisible pour un contributeur.
- Tri partout : jour affiché sur la carte, du plus récent au plus ancien, puis source par ordre alphabétique.
- L'axe proposé par Albert sert à ranger et à filtrer une fiche sans axe ; il ne donne aucun droit.
- Nouveaux filtres : source et intérêt. Le filtre « Statut » disparaît, les blocs et les onglets le remplacent.

## Lettres d'information reçues par mail : W1c, administration 0.1.0-alpha.11, modèle 0.4.9 (23/12/2026)

- Nouveau workflow W1c : lit la boîte de veille (IMAP), reconnaît la source à l'adresse de l'expéditeur (`Sources.Adresse_expediteur` :
  une ou plusieurs adresses, ou `@domaine.fr`), et crée une fiche par article annoncé.
- Albert reçoit la lettre avec des liens numérotés, jamais leurs adresses. Un numéro inconnu, un titre ou un extrait absent de la lettre
  sont écartés. Les liens de désinscription, de réseaux sociaux et du réseau interne n'ont pas de numéro : ils ne sont jamais ouverts.
- Sans Albert, ou si la lettre n'annonce aucun article, la lettre entière devient une fiche.
- Un second nœud, désactivé par défaut, lit un dossier RSS rempli par Outlook : la source est celle dont le site porte le lien.
- Consigne réglable sans réimport : clé `lettres` de `veille.consignes_albert`. Chaque demande est tracée dans Demandes_IA
  (type « Découpage de lettre », ajouté au modèle).
- `trier.js` est commun à W1 et W1c ; W1 se comporte comme avant, inutile de le réimporter.

## Pages de la Cour des comptes : W1a et liseuse 0.1.0-alpha.17 (23/12/2026)

- Correction, W1a : le corps des pages de la Cour des comptes était retiré, car le nom de son bloc (`shareSelected`) contient « share »,
  comme les boutons de partage. Ces blocs sont reconnus au mot entier, et gardés s'ils portent l'essentiel des phrases de la page.
- Liseuse : « Redemander à Albert » fait aussi relire la page quand seul l'extrait de la source est connu. Le texte venu du flux
  n'est plus annoncé comme « Texte complet récupéré ».
- W1a est à réimporter ; W1 et W1b ne changent pas.
- Consigne d'Albert : les conséquences pour les établissements ne sont données que si le document les énonce (une phrase inventée a été
  vue sur une vraie fiche) ; l'axe doit correspondre au sujet principal. Applicable sans réimport, par la clé `veille.consignes_albert`.
- Consigne d'Albert : échelle d'intérêt définie. Fort : cœur de métier du service ; moyen : contexte dans lequel il s'exerce ; faible : le reste.

## Tags et axes absents des listes : W1b, liseuse 0.1.0-alpha.16, administration 0.1.0-alpha.10, modèle 0.4.8 (22/12/2026, soir)

- W1b : quand aucun tag de la liste ne convient, Albert peut en suggérer un ou deux ; quand aucun axe ne convient, il note le
  thème qui manque. Seulement si le texte ou un extrait a été lu et si l'intérêt est moyen ou fort. Rien n'est créé. Un tag
  abandonné n'est plus suggéré ; un libellé déjà suggéré est repris à l'identique (casse, accents et pluriel ignorés).
- Liseuse : « Tag absent de la liste », avec un bouton « Proposer » (tag créé au statut « Proposé »). Une fois validé ou fusionné,
  il rejoint les propositions de la fiche. Proposer un tag qui existe déjà ne crée plus de doublon.
- Liseuse, animateur, onglet « À qualifier » : bloc « À décider » avec les thèmes sans axe, regroupés, et les tags proposés.
- Modèle 0.4.8 : Fiches_veille.IA_tags_absents et IA_theme_absent. À appliquer par l'administration avant de réimporter W1b,
  qui s'arrête sinon avec un message. Aucun essai encore avec la vraie API d'Albert.

## Réglage de la lecture par source : modèle 0.4.7, administration 0.1.0-alpha.9, W1, W1a et W1b (22/12/2026, soir)

- Sources.Contenu_a_lire : Automatique (ou vide), Page, PDF joint, Résumé du flux, À la main. Une source particulière se règle
  dans Grist, sans toucher aux workflows. Avec les deux derniers choix, la page n'est lue que si un agent le demande ; « À la
  main » écarte aussi le résumé du flux, et Albert s'en tient au titre jusqu'à ce qu'un agent fournisse le texte.
- Sources.Lecture et Sources.Lecture_detail : formules qui signalent une source mal lue (texte jamais obtenu ou souvent absent, même
  contenu répété, résumé absent), sur ses vingt dernières fiches collectées de plus d'une heure.
- W1a lit Sources au début de chaque appel ; si Sources est illisible, tout est lu en automatique.
- À appliquer par l'administration (Installation) ; W1, W1a et W1b à réimporter. Aucun essai encore dans un vrai Grist ni un vrai n8n.

## Workflows n8n W1, W1a et W1b (22/12/2026, soir)

- Correction, W1 : le résumé des flux qui le rangent dans `dc:description` (les quatre flux de Vie publique) était perdu. Il est lu,
  et reporté au relevé suivant sur les fiches à qualifier déjà créées sans extrait, tant que l'article est dans le flux.
- W1b : reprend une fiche traitée sur son titre seul quand un extrait arrive. Un extrait suffit à partir de 120 caractères (200 avant).
- W1a : quand la page ne fait que présenter un document (cas de la Cour des comptes), son PDF est lu à sa place : la synthèse de
  préférence au rapport entier, sur le même site, dans le respect de robots.txt ; ni réponses, ni communiqués, ni annexes.
- Lecture essayée sur les douze sources réelles : corps de page mieux repéré (Localtis), chapô dans `<lead>`, sommaire non compté
  comme du texte (Sénat). L'essai se relance avec `n8n/tests/sources-reelles.js`.
- W1b : pas de synthèse quand l'extrait ne dit rien du sujet du titre (présentation générale d'une collection).
- Les trois workflows sont à réimporter. Les pages de Vie publique restent illisibles pour n8n : le site exige un navigateur.

## Liseuse 0.1.0-alpha.15 (22/12/2026)

- Trois bandes verticales sur toute la hauteur : fil, lecture, qualification. Le titre et les boutons de la fiche restent dans
  celle du milieu. Bandeaux resserrés sur un écran peu haut ; « Retenir », le motif et « Rejeter » sur une ligne.
- Propositions d'Albert : dit quand aucun axe ni tag de la liste ne correspond, et quand il n'a eu que le titre. Dans ce cas,
  l'intérêt n'est plus montré.

## Préqualification par Albert : W1b, liseuse 0.1.0-alpha.14, administration 0.1.0-alpha.8, modèle 0.4.6 (22/12/2026)

- W1b · Préqualification par Albert (nouveau) : tous les quarts d'heure de 7 h à 21 h, douze fiches à qualifier au plus. Albert
  propose une synthèse, un axe, des tags (pris dans les listes du document, le reste est écarté) et un intérêt. Rien n'est écrit
  dans la qualification, sauf l'axe pressenti s'il est vide. Une panne arrête le passage sans toucher à la collecte ; trois
  erreurs sur une fiche, et elle n'est plus reprise que sur demande. Traces dans Demandes_IA.
- Sans texte complet, Albert résume l'extrait et la fiche le dit ; avec le titre seul, il ne rédige pas de synthèse. Au-delà de
  40 000 caractères, il ne lit que le début. Le « Pourquoi » et le nom des agents ne sont pas envoyés.
- Liseuse : synthèse d'Albert au centre tant que l'équipe n'a pas écrit son résumé, propositions en tête de la qualification,
  bouton « Reprendre ces propositions » qui remplit le formulaire sans enregistrer, « Redemander à Albert ».
- Liseuse : « Texte complet à fournir », en collant le texte ou en choisissant un PDF lu sur le poste (pdf.js 6.5.438 dans `vendor/`).
- W1a : un texte fourni par un agent n'est plus remplacé par un texte plus court. À réimporter.
- Modèle 0.4.6 : Fiches_veille.IA_base, Demandes_IA.Contexte ; deux règles d'accès pour les contributeurs (fournir un texte,
  valider ou écarter une proposition). À appliquer par l'administration : Installation, puis Accès.
- Aucun essai encore avec la vraie API d'Albert : les réponses sont simulées dans les tests.

## Liseuse 0.1.0-alpha.13 (22/12/2026)

- Au centre de la fiche : le résumé de l'équipe, sinon l'extrait reçu, sinon le début du texte récupéré. Le texte complet, qui
  perd la mise en page du site, est replié ; « Lire sur le site » devient le bouton principal.
- Le texte récupéré s'affiche sans les puces vides ni les liens de partage. Le texte rangé dans Textes n'est pas modifié.
- Qualification : le résumé vient juste après l'axe.

## Liseuse 0.1.0-alpha.12 (22/12/2026)

- On lit avant de qualifier. Écran large : lecture à gauche, qualification à droite, « Retenir » et « Rejeter » toujours visibles.
  Écran étroit ou téléphone : qualification sous le texte, atteinte par le bouton « Qualifier » de la barre qui reste à l'écran.
- Couleurs : une teinte par axe (liseré des cartes, pastille, haut de la fiche), pastilles « Retenue » et « Intérêt fort »,
  encadrés de couleur pour le « Pourquoi », le résumé, le commentaire et la note, bandeau bleu. Thèmes clair et sombre.
- Onglets et recherche sur une seule ligne, filtres repliés derrière un bouton qui annonce la période et le nombre de filtres.
- Après un geste (favori, confirmation…), la fiche reste à l'endroit où on la lisait.

## Workflows n8n W1, W1a et W2 (22/12/2026)

- Correction : n8n ne fournit pas `URL` dans ses nœuds Code. Toute adresse y était jugée invalide : aucune source relevée
  par W1, aucune source découverte par W2, « Pas de lien à lire » dans W1a. La classe `Adresse` (`n8n/code/outils.js`) le remplace.
- Correction : le texte des réponses HTTP est rangé dans le champ `body`, où les nœuds Code le lisent (n8n le met par défaut
  dans `data`). Sans cela, aucun flux n'était lisible et les robots.txt étaient ignorés.
- W1a : le texte est rangé par ajout ou modification simple, dans la même écriture que la fiche. L'écriture « ajouter ou
  modifier » de Grist est refusée à un compte dont l'accès dépend des lignes, et l'erreur n'était pas signalée dans le bilan.
- W1a : un article ajouté par une personne est lu sans tenir compte du robots.txt ; la collecte automatique le respecte toujours.
- W2 : essaie `/feed/` avec sa barre finale et suit les liens RSS ordinaires de la page d'accueil (cas du CERT-FR).
- Les tests exécutent désormais les nœuds dans un contexte isolé qui n'offre que ce que n8n fournit (`n8n/tests/bac.js`).
- Les trois workflows sont à réimporter.

## Liseuse 0.1.0-alpha.11 (22/12/2026)

- Une demande de confirmation en cours se voit aussi chez son auteur et chez les autres : l'onglet « À qualifier » en donne
  le nombre, la carte porte un liseré et une pastille orange pleine à la place de « À qualifier », et l'auteur lit
  « Votre demande de confirmation est en cours ».
- Le filtre « Statut » propose « Confirmation demandée ».

## Liseuse 0.1.0-alpha.10 (22/12/2026)

- Correction : un propriétaire ou l'animateur, qui voit toutes les lignes d'Utilisateurs, était pris pour la première personne
  de la table (axes, rôle, « À confirmer par vous », et « Mes sujets » enregistrés sur la ligne de cette autre personne).
- La liseuse reconnaît désormais la personne à l'adresse portée par ses propres lectures. Si elle n'en a encore aucune, une
  ligne vide de Lectures est créée, relue puis supprimée ; sans adresse reconnue, la liseuse le dit au lieu de choisir.

## Liseuse 0.1.0-alpha.9 (22/12/2026)

- Confirmation demandée : l'écran du référent se distingue de celui des autres. Le référent de l'axe (l'animateur pour une
  fiche sans axe) voit « À confirmer par vous », qui la lui demande, et le bouton « Confirmer et retenir ».
- Les autres voient « En attente de confirmation » : ni « Retenir » ni « Rejeter » tant que la demande n'est pas annulée.
  C'est un guidage de la liseuse ; les règles d'accès de Grist ne l'imposent pas.
- Le référent de l'axe choisi n'a plus de bouton pour se demander confirmation à lui-même.

## Liseuse 0.1.0-alpha.8 et administration 0.1.0-alpha.7 (22/12/2026)

- Mise à jour immédiate : à l'ouverture, chaque widget lit son `version.json` sans cache et se recharge de lui-même si une
  version plus récente est publiée. Plus besoin de Ctrl+F5 ni d'attendre les 10 minutes de cache de GitHub Pages.

## Liseuse 0.1.0-alpha.7, administration 0.1.0-alpha.6 et modèle 0.4.5 (22/12/2026)

- La « Remarque au référent » disparaît : la demande de confirmation est la seule voie vers le référent. Un lecteur ne peut
  donc plus rien lui transmettre. Ajouter une lecture déjà connue indique sa date et son statut et propose de l'ouvrir.
- Modèle 0.4.5 : Fiches_veille.Remarques et Lectures.Remarque sont retirées. Sur un document déjà installé, les supprimer
  à la main, Remarques d'abord (sa formule lit l'autre colonne) ; les laisser ne gêne pas.

## Liseuse 0.1.0-alpha.6, administration 0.1.0-alpha.5 et modèle 0.4.4 (22/12/2026)

- La « demande de concours » devient la « demande de confirmation », et la question au référent est facultative : case à
  cocher à l'ajout, bouton « Demander confirmation » dans la qualification. Une question écrite sans cocher vaut demande.
- La demande garde la qualification déjà saisie : le référent la relit, la corrige au besoin et retient. Elle s'annule.
- Modèle 0.4.4 : Fiches_veille.Confirmation_demandee, Question_confirmation, Confirmation_par, Confirmation_par_nom. Elles
  remplacent Question_concours, Concours_par et Concours_par_nom (modèle 0.4.3), à supprimer à la main si elles existent.

## Liseuse 0.1.0-alpha.5, administration 0.1.0-alpha.4 et modèle 0.4.3 (22/12/2026)

- Nouveau circuit : tout contributeur qualifie, retient, rejette et corrige toutes les fiches qu'il voit, sauf archivées,
  y compris celles collectées par n8n. La règle « son signalement tant qu'il est à qualifier » (RG-13) est remplacée.
- Demande de concours : une question au référent, à l'ajout d'une lecture ou depuis la qualification. La fiche reste
  « À qualifier », marquée « Concours demandé », et passe en tête de la file du référent de l'axe (de l'animateur sans axe).
- Modèle 0.4.3 : Fiches_veille.Question_concours, Concours_par, Concours_par_nom. Sur un document déjà installé : appliquer
  le plan de l'onglet Installation, puis réappliquer les règles d'accès. Avant cela, la liseuse ne propose pas de concours.
- Reste à faire : prévenir le référent par mail (n8n).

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
