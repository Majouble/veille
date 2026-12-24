# Outil de veille du bureau

Trois parties : la **liseuse** et l'**administration**, widgets personnalisés Grist (dossiers `liseuse/`,
`administration/` et `commun/`), et les **workflows n8n** de collecte (dossier `n8n/`). Les spécifications fonctionnelles font foi :
https://claude.ai/artifact/SR1kYvme4NQMNeHj8d3xXx (sections « Automatisations », « Installer W1 et W1a »,
« Installer la liseuse », « Jeux de test »).

Le dépôt ne contient jamais de données.

## Liseuse

Widget personnalisé Grist de l'outil de veille : lire le fil des fiches, ouvrir le texte intégral, ajouter une lecture,
qualifier (contributeurs, référents et animateur), choisir ses sujets. Version **0.1.0-alpha.23 (24/12/2026)**, pour le modèle de données v0.4.10.

### Contenu

| Fichier | Rôle |
| --- | --- |
| `liseuse/index.html` | La page du widget |
| `liseuse/liseuse-moteur.js` | Les règles, sans affichage : fiches, droits, filtres, contrôles (RG-05, RG-18, RG-19), actions Grist |
| `liseuse/liseuse.js` | L'affichage et les gestes |
| `liseuse/lecture-pdf.js`, `vendor/pdfjs/` | Lecture d'un PDF sur le poste de l'agent (pdf.js 6.5.438, licence Apache 2.0), chargée au premier PDF |
| `liseuse/liseuse.css` | La mise en forme, thème clair ou sombre |
| `commun/outils.js`, `commun/donnees.js`, `commun/theme.js` | Fichiers communs du socle v2 de PRISME, repris tels quels (version 2.63.0-alpha.7) |
| `commun/mise-a-jour.js`, `*/version.json` | Recharge un widget resté sur une ancienne version. À chaque version, changer ensemble `VERSION`, `version.json` et `index.html` (contrôlé par les tests) |
| `tests/` | Tests du moteur (Node) et de la page dans un navigateur, sur un faux Grist |

### Installer

1. **Héberger** : passer le dépôt en public, puis activer GitHub Pages depuis `main` (Settings › Pages). L'adresse du
   widget est alors `https://majouble.github.io/veille/liseuse/`.
2. **Dans Grist**, créer une page « Liseuse » avec un widget personnalisé :
   - adresse : celle de l'étape 1 ;
   - accès : **accès complet au document** ;
   - données sélectionnées : **Fiches_veille**. Grist prévient alors la liseuse de chaque changement.
3. **Vérifier le modèle** : tables et colonnes du modèle v0.4.1, dont `Fiches_veille.A_traiter` (bouton « Relancer »),
   `Utilisateurs` (une ligne par agent, filtrée par la règle `rec.Email == user.Email`) et la colonne `Agents.Axes_suivis`
   modifiable par l'agent lui-même.
4. **Contrôler avec « Voir en tant que… »** un contributeur, un référent, un lecteur et l'animateur.

### Ce que la liseuse lit et écrit

- À l'ouverture et à chaque changement : `Fiches_veille`, `Lectures` (les siennes), `Utilisateurs` (sa ligne, retrouvée par son adresse),
  `Axes`, `Tags`, `Sources`, `Config`.
- À l'ouverture d'une fiche : sa ligne de `Textes`, par l'API REST de Grist avec le jeton du widget (lecture seule,
  jamais écrit dans la page).
- Avant un signalement : `Liens_vus`, de la même façon, filtré sur le lien normalisé.
- Écritures : `Lectures` (lu, favori, note, proposition ; et, sans fiche, les deux points de départ des non lues de la personne, un par onglet), `Fiches_veille` (signalement, qualification,
  relance, demande à Albert), `Textes` (texte fourni par un agent), `Demandes_IA` (suite donnée à une proposition), `Tags` (tag proposé), `Agents` (ses axes suivis). Les règles d'accès de Grist font foi : la liseuse ne fait
  que masquer les gestes impossibles.

### Écart avec le contrat du socle

Les noms de tables et de colonnes ne passent pas par les « colonnes attendues » de `socle.js` : ce mécanisme est propre
à PRISME. Ils sont réunis dans `TABLES` et `COLONNES`, en tête de `liseuse-moteur.js` : un renommage dans Grist se
reporte là, et seulement là.

### Tester (dans une session Claude, le poste étant verrouillé)

```
node tests/moteur.test.js      # règles : 77 vérifications
node tests/liseuse.test.js     # page dans Chromium sur un faux Grist : 117 vérifications (Playwright)
node tests/mise-a-jour.test.js # versions cohérentes et rechargement automatique : 11 vérifications (Playwright)
```

### Reporté

Dépôt d'une photo ou d'un document (P3), comparaison côte à
côte d'un doublon (un lien ouvre l'autre fiche).

## Administration

Widget personnalisé (dossier `administration/`), réservé aux propriétaires. Dans un document Grist **vide** :
ajouter une page avec un widget personnalisé à l'adresse `https://majouble.github.io/veille/administration/`, en
accès complet au document, puis suivre les onglets.

| Onglet | Ce qu'il fait |
| --- | --- |
| Installation | Plan d'installation comparé au modèle v0.4.10 (`schema.js`) : tables et colonnes manquantes (formules, formules d'initialisation, déclencheurs, listes de choix), noms affichés dans les références, clés de Config par défaut. Crée la page « Liseuse » et la page « Administration » protégée. Rien n'est renommé ni supprimé ; une colonne d'un autre type est signalée. |
| Accès | Les 72 règles des spécifications et l'attribut « Agent », mémo « Veille — … » ; sauvegarde préalable dans Config (clé `acces`) et restauration. |
| Équipe et contrôles | Crée les lignes Utilisateurs manquantes ; contrôles des données de démarrage (source sans axe, site en double, axe sans suppléant actif…). |
| Réglages | Les 19 clés de Config, format vérifié avant l'enregistrement ; publics et natures mettent à jour les listes de choix. |

Tests : `node tests/administration.test.js` (28 vérifications sur un faux document vide) et
`node -e "process.stdout.write(JSON.stringify(require('./administration/schema.js')))" > /tmp/schema.json && python3 tests/schema.test.py /tmp/schema.json && python3 tests/lecture.test.py /tmp/schema.json`
(syntaxe Python des 67 formules, conditions des règles et colonnes qu'elles citent : 563 vérifications ; calcul de `Sources.Lecture` sur des fiches fictives : 15).

## Workflows n8n

| Fichier | Rôle |
| --- | --- |
| `n8n/W1_Collecte.json` | W1 · Collecte : relève les sources dues, compare à Liens_vus, crée les fiches, traite signalements et relances |
| `n8n/W1a_Lecture_des_articles.json` | W1a · Lecture des articles : robots.txt, page ou PDF (y compris le PDF d'un rapport que la page ne fait que présenter), texte dans Textes, fiche complétée. Suit la colonne `Contenu_a_lire` de Sources |
| `n8n/W1b_Prequalification_Albert.json` | W1b · Préqualification par Albert : synthèse, axe, tags et intérêt proposés, à valider par un agent ; tags et thème absents des listes, signalés à part |
| `n8n/W2_Decouverte_des_sources.json` | W2 · Découverte des sources : trouve seul le mode de collecte d'une source active (flux déclaré, adresse courante de flux, flux listé par une page du site, plan du site dont les dates sont crédibles, motif de lien, sinon suivi à la main). Cite les autres flux du site dans `Etat_flux` |
| `n8n/code/` | Le code des nœuds Code, lisible hors de n8n (`outils.js`, `lecture.js`, `extraction.js`, `matiere.js` sont recopiés dans les nœuds qui en ont besoin) |
| `n8n/construire.py` | Reconstruit les fichiers JSON à partir de `n8n/code/` |
| `n8n/W1c_Lecture_des_lettres.json` | W1c · Lecture des lettres : lettres d'information reçues dans la boîte de veille (IMAP), source reconnue à `Adresse_expediteur`, articles relevés par Albert, vraies adresses retrouvées derrière les compteurs de clics, puis même suite que W1. Synthèse de presse (`Contenu_a_lire` = « Sujets de la lettre ») : une fiche par sujet, avec les articles cités. Sans Albert, une fiche par lettre. Peut aussi lire un dossier RSS d'Outlook (nœud désactivé par défaut) |
| `n8n/tests/` | Adresses web (67 vérifications), fonctions de lecture (37), simulation des nœuds Code de W1 et W1a (58), de W1b (35), de W1c (37) et de W2 sur dix sites fictifs (18), dans un contexte isolé comme celui de n8n (`bac.js`). `sources-reelles.js` montre ce qui est lu d'une vraie source |

Installation : importer W1a puis W1, créer l'identifiant « Grist veille » (Header Auth, `Authorization: Bearer <clé>`),
renseigner le nœud « Réglages », brancher le webhook Grist sur `Fiches_veille.A_traiter`. Le détail est dans les
spécifications, section « Installer W1 et W1a ».

W1b tourne tous les quarts d'heure de 7 h à 21 h. Il lui faut un second identifiant, « Albert API » (Header Auth,
`Authorization: Bearer <clé>`), le modèle dans Config (`veille.consignes_albert`) et
`veille.traitements.prequalification` à `true`. Sans ce dernier réglage, il ne fait rien.

W2 tourne toutes les 15 minutes de 7 h à 20 h, et sur webhook : dans Grist, un webhook sur la table Sources, colonne
« prête » `A_decouvrir`, vers l'adresse du nœud « Source à découvrir (Grist) ». Renseigner aussi son nœud « Réglages ».

Après une modification de `n8n/code/` : `python3 n8n/construire.py [W1] [W1b] [W1c] [W2]`, puis les tests. La reconstruction tire de nouveaux
identifiants de nœuds et un nouveau chemin de webhook : réimporter les deux workflows et mettre à jour l'adresse du
webhook dans Grist.
