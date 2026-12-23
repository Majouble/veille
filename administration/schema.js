/* =====================================================================
   Veille — schéma du document : tables, colonnes, réglages par défaut et règles d'accès
   ---------------------------------------------------------------------
   Modèle de données v0.4.10 (« Modèle Grist de la veille ») et spécifications fonctionnelles (sections « Règles
   d'accès » et « Réglages de Config »). Le plan d'installation et l'onglet Accès de l'administration lisent ce
   fichier ; une évolution du modèle se fait ici.
   Colonne : { id, type, formule? (colonne formule), initiale? (formule d'initialisation), declencheur? (colonne dont
   le changement relance la formule d'initialisation), choix?, couleurs?, choixConfig? (liste tenue dans Config) }.

   Définit (window.VeilleSchema) : VERSION_MODELE, TABLES, CONFIG_DEFAUTS, MEMO, ATTRIBUT, REGLES, ADRESSES, AFFICHAGE.
   Utilise : rien.
   ===================================================================== */
(function (racine) {
  "use strict";

  const VERSION_MODELE = "0.4.10";

  // Sources.Lecture et Sources.Lecture_detail : les vingt dernières fiches collectées, hors celles que n8n est encore en train de lire
  const FICHES_RECENTES = `if not $Active or not $Mode_collecte or $Mode_collecte in ("Manuel", "Lettre d'information"):
  return ""
fiches = [f for f in Fiches_veille.lookupRecords(Source=$id) if f.Voie_entree in ("Flux", "Plan du site", "Page web") and f.Collecte_le and (NOW() - f.Collecte_le).total_seconds() > 3600]
fiches = sorted(fiches, key=lambda f: f.Collecte_le, reverse=True)[:20]
pages = [f for f in fiches if f.Origine_texte == "Page"]
contenus = [(Textes.lookupOne(Fiche=f.id).Texte if f.Origine_texte == "Page" else f.Extrait) or "" for f in fiches]
contenus = [c.strip() for c in contenus if c.strip()]
repete = max([contenus.count(c) for c in contenus] or [0])
`;

  const TABLES = [
    { id: "Agents", colonnes: [
      {"id": "Email", "type": "Text"},
      {"id": "Nom", "type": "Text"},
      {"id": "Prenom", "type": "Text"},
      {"id": "Bureau", "type": "Choice", "choix": []},
      {"id": "Role_veille", "type": "Choice", "choix": ["Animateur", "Contributeur", "Lecteur", "Automate"]},
      {"id": "Actif", "type": "Bool"},
      {"id": "Axes_suivis", "type": "RefList:Axes"},
      {"id": "Digest_hebdo", "type": "Bool"},
      {"id": "Axes_referent", "type": "RefList:Axes", "formule": "list(Axes.lookupRecords(Referent=$id)) + list(Axes.lookupRecords(Suppleant=$id))"},
      {"id": "Nb_signalements", "type": "Int", "formule": "len(Fiches_veille.lookupRecords(Signale_par=$id))"},
    ] },
    { id: "Axes", colonnes: [
      {"id": "Nom", "type": "Text"},
      {"id": "Description", "type": "Text"},
      {"id": "Referent", "type": "Ref:Agents"},
      {"id": "Suppleant", "type": "Ref:Agents"},
      {"id": "Referent_email", "type": "Text", "formule": "$Referent.Email"},
      {"id": "Suppleant_email", "type": "Text", "formule": "$Suppleant.Email"},
      {"id": "Bureau", "type": "Choice", "choix": []},
      {"id": "Ordre", "type": "Int"},
      {"id": "Actif", "type": "Bool"},
      {"id": "Nb_a_qualifier", "type": "Int", "formule": "len(Fiches_veille.lookupRecords(Axe_file=$id, Statut=\"À qualifier\"))"},
    ] },
    { id: "Tags", colonnes: [
      {"id": "Libelle", "type": "Text"},
      {"id": "Axe", "type": "Ref:Axes"},
      {"id": "Definition", "type": "Text"},
      {"id": "Statut", "type": "Choice", "choix": ["Proposé", "Validé", "Abandonné"]},
      {"id": "Propose_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)"},
      {"id": "Remplace_par", "type": "Ref:Tags"},
    ] },
    { id: "Sources", colonnes: [
      {"id": "Nom", "type": "Text"},
      {"id": "Site", "type": "Text"},
      {"id": "Type_source", "type": "Choice", "choix": ["Institutionnel", "Presse spécialisée", "Presse généraliste ou régionale", "Analyse et prospective", "Audiovisuel", "Données ouvertes", "Réseau social"]},
      {"id": "Axes", "type": "RefList:Axes"},
      {"id": "Rythme", "type": "Choice", "choix": ["Toutes les 2 heures", "Quotidien", "Hebdomadaire"]},
      {"id": "Fiabilite", "type": "Choice", "choix": ["1", "2", "3"]},
      {"id": "Licence", "type": "Choice", "choix": ["Licence ouverte", "Droits réservés", "À vérifier"]},
      {"id": "Payante", "type": "Bool"},
      {"id": "Couvert_CFC", "type": "Bool"},
      {"id": "Active", "type": "Bool"},
      {"id": "Suivie_par", "type": "Ref:Agents"},
      {"id": "Suppleant", "type": "Ref:Agents"},
      {"id": "Mode_collecte", "type": "Choice", "choix": ["Flux RSS", "Plan du site", "Page web", "Lettre d'information", "Manuel"]},
      {"id": "Flux", "type": "Text"},
      {"id": "Motif_lien", "type": "Text"},
      {"id": "Selecteur", "type": "Text"},
      {"id": "Contenu_a_lire", "type": "Choice", "choix": ["Automatique", "Page", "PDF joint", "Résumé du flux", "Sujets de la lettre", "À la main"]},
      {"id": "Adresse_expediteur", "type": "Text"},
      {"id": "Etat_flux", "type": "Text"},
      {"id": "Verifie_le", "type": "DateTime:Europe/Paris"},
      {"id": "Redecouvrir", "type": "Bool"},
      {"id": "A_decouvrir", "type": "Bool", "formule": "$Active and bool($Site) and (not $Mode_collecte or $Redecouvrir)"},
      {"id": "Derniere_collecte", "type": "DateTime:Europe/Paris", "formule": "j = Journal_collecte.lookupRecords(Source=$id)\nreturn max(j.Debut) if j else None"},
      {"id": "A_relever", "type": "Bool", "formule": "if not $Active or $Mode_collecte in (\"Manuel\", \"Lettre d'information\"):\n  return False\nheures = {\"Toutes les 2 heures\": 2, \"Quotidien\": 24, \"Hebdomadaire\": 168}.get($Rythme, 24)\nreturn not $Derniere_collecte or (NOW() - $Derniere_collecte).total_seconds() >= heures * 3600"},
      {"id": "Nb_fiches", "type": "Int", "formule": "len(Fiches_veille.lookupRecords(Source=$id))"},
      {"id": "Taux_retenus", "type": "Numeric", "formule": "tous = Fiches_veille.lookupRecords(Source=$id)\nvues = [f for f in tous if f.Statut != \"À qualifier\"]\ngardees = [f for f in vues if f.Statut != \"Rejeté\"]\nreturn round(len(gardees) / len(vues), 2) if vues else None"},
      {"id": "Site_en_double", "type": "Bool", "formule": "bool($Site) and len(Sources.lookupRecords(Site=$Site)) > 1"},
      {"id": "Sante", "type": "Choice", "formule": "if not $Active:\n  return \"Désactivée\"\nif $Mode_collecte == \"Manuel\":\n  return \"Suivi manuel\"\nj = Journal_collecte.lookupRecords(Source=$id)\ndernier = max(j, key=lambda r: r.Debut) if j else None\nif dernier and dernier.Erreur:\n  return \"En erreur\"\nif dernier and dernier.Vitrine_saturee:\n  return \"Vitrine saturée\"\nif not $Derniere_collecte or (NOW() - $Derniere_collecte).days > 30:\n  return \"Muette\"\nif $Nb_fiches >= 50 and ($Taux_retenus or 0) < 0.1:\n  return \"Peu pertinente\"\nreturn \"OK\"", "choix": ["OK", "Désactivée", "Suivi manuel", "En erreur", "Vitrine saturée", "Muette", "Peu pertinente"], "couleurs": {"OK": "#C9F2D5", "En erreur": "#FFD9D6", "Vitrine saturée": "#FEE7D3", "Muette": "#FEE7D3", "Peu pertinente": "#FEE7D3", "Désactivée": "#E6E6E6", "Suivi manuel": "#E6E6E6"}},
      {"id": "Lecture", "type": "Choice", "formule": FICHES_RECENTES + `if $Contenu_a_lire == "À la main":
  return "À la main"
if len(fiches) < 3:
  return "Trop peu de fiches"
if repete >= 3:
  return "Même contenu répété"
if $Contenu_a_lire == "Résumé du flux":
  return "Résumé seulement" if contenus else "Résumé absent"
if not pages:
  return "Texte jamais obtenu"
if len(pages) * 2 < len(fiches):
  return "Texte souvent absent"
return "Bien lue"`, "choix": ["Bien lue", "Résumé seulement", "À la main", "Trop peu de fiches", "Texte souvent absent", "Texte jamais obtenu", "Même contenu répété", "Résumé absent"], "couleurs": {"Bien lue": "#C9F2D5", "Résumé seulement": "#E6E6E6", "À la main": "#E6E6E6", "Trop peu de fiches": "#E6E6E6", "Texte souvent absent": "#FEE7D3", "Texte jamais obtenu": "#FFD9D6", "Même contenu répété": "#FFD9D6", "Résumé absent": "#FFD9D6"}},
      {"id": "Lecture_detail", "type": "Text", "formule": FICHES_RECENTES + `if not fiches:
  return ""
detail = "Texte complet : %d sur %d" % (len(pages), len(fiches))
return detail + (" ; même contenu : %d fiches" % repete if repete >= 3 else "")`},
    ] },
    { id: "Journal_collecte", colonnes: [
      {"id": "Source", "type": "Ref:Sources"},
      {"id": "Debut", "type": "DateTime:Europe/Paris"},
      {"id": "Nb_lus", "type": "Int"},
      {"id": "Nb_nouveaux", "type": "Int"},
      {"id": "Nb_doublons", "type": "Int"},
      {"id": "Vitrine_saturee", "type": "Bool"},
      {"id": "Erreur", "type": "Text"},
    ] },
    { id: "Liens_vus", colonnes: [
      {"id": "Identifiant", "type": "Text"},
      {"id": "Lien", "type": "Text"},
      {"id": "Source", "type": "Ref:Sources"},
      {"id": "Vu_le", "type": "DateTime:Europe/Paris"},
      {"id": "Suite", "type": "Choice", "choix": ["Fiche créée", "Reprise initiale", "Trop ancien"]},
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Statut_fiche", "type": "Text", "formule": "$Fiche.Statut"},
      {"id": "Fiche_creee_le", "type": "DateTime:Europe/Paris", "formule": "$Fiche.Collecte_le"},
    ] },
    { id: "Fiches_veille", colonnes: [
      {"id": "Cle", "type": "Text", "initiale": "UUID()"},
      {"id": "Titre", "type": "Text"},
      {"id": "Lien", "type": "Text"},
      {"id": "Source", "type": "Ref:Sources"},
      {"id": "Type_media", "type": "Choice", "choix": ["Article", "Rapport", "Texte officiel", "Vidéo", "Podcast", "Données", "Publication sur un réseau social"]},
      {"id": "Date_publication", "type": "Date"},
      {"id": "Collecte_le", "type": "DateTime:Europe/Paris", "initiale": "NOW()"},
      {"id": "Voie_entree", "type": "Choice", "choix": ["Flux", "Plan du site", "Page web", "Lettre", "Formulaire", "Mail", "Manuel"]},
      {"id": "Extrait", "type": "Text"},
      {"id": "Signale_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)"},
      {"id": "Signale_par_email", "type": "Text", "formule": "$Signale_par.Email"},
      {"id": "Pourquoi", "type": "Text"},
      {"id": "Usages_pressentis", "type": "ChoiceList", "choix": ["Newsletter", "Formation", "Proposé au fonds"]},
      {"id": "Axe_pressenti", "type": "Ref:Axes"},
      {"id": "A_traiter", "type": "Bool", "initiale": "$Voie_entree in (\"Formulaire\", \"Manuel\")"},
      {"id": "Texte_disponible", "type": "Bool", "formule": "bool(Textes.lookupOne(Fiche=$id))"},
      {"id": "Origine_texte", "type": "Text", "formule": "Textes.lookupOne(Fiche=$id).Origine or \"\""},
      {"id": "Lien_normalise", "type": "Text", "formule": "import json\nfrom urllib.parse import urlsplit, parse_qsl, urlencode, quote\ncfg = Config.lookupOne(Cle=\"veille.dedoublonnage\")\nsuivi = json.loads(cfg.Valeur).get(\"parametres_suivi\") if cfg else None\nsuivi = suivi or [\"utm_\", \"xtor\", \"at_\", \"fbclid\", \"gclid\"]\ntry:\n  u = urlsplit(($Lien or \"\").strip())\n  port = u.port\nexcept ValueError:\n  return None\nif u.scheme.lower() not in (\"http\", \"https\") or not u.hostname:\n  return None\nhote = u.hostname.lower().encode(\"idna\").decode()\nif hote.startswith(\"www.\"):\n  hote = hote[4:]\ndef garde(nom):\n  n = nom.lower()\n  return not any(n.startswith(s) if s.endswith(\"_\") else n == s for s in suivi)\nparams = [(k, v) for k, v in parse_qsl(u.query, keep_blank_values=True) if garde(k)]\nchemin = quote(u.path, safe=\"/%:@!$&'()*+,;=-._~\").rstrip(\"/\")\nrequete = \"?\" + urlencode(params) if params else \"\"\nreturn \"https://\" + hote + (\":%d\" % port if port else \"\") + chemin + requete"},
      {"id": "Canonique_de", "type": "Ref:Fiches_veille"},
      {"id": "Doublon_de", "type": "Ref:Fiches_veille", "formule": "avant = [f for f in Fiches_veille.lookupRecords(Lien_normalise=$Lien_normalise) if f.id < $id] if $Lien_normalise else []\nreturn avant[0] if avant else $Canonique_de"},
      {"id": "Proche_de", "type": "Ref:Fiches_veille"},
      {"id": "IA_statut", "type": "Choice", "choix": ["Demandée", "Proposée", "Validée", "Rejetée"]},
      {"id": "IA_base", "type": "Choice", "choix": ["Texte complet", "Début du texte", "Extrait", "Titre seul"]},
      {"id": "IA_resume", "type": "Text"},
      {"id": "IA_axe", "type": "Ref:Axes"},
      {"id": "IA_tags", "type": "RefList:Tags"},
      {"id": "IA_score", "type": "Numeric"},
      {"id": "IA_tags_absents", "type": "Text"},
      {"id": "IA_theme_absent", "type": "Text"},
      {"id": "Resume", "type": "Text"},
      {"id": "Axe", "type": "Ref:Axes"},
      {"id": "Nature", "type": "Choice", "choix": ["Réglementaire et normatif", "Opérationnel", "Stratégique et analyse"], "choixConfig": "natures"},
      {"id": "Tags", "type": "RefList:Tags"},
      {"id": "Publics", "type": "ChoiceList", "choix": [], "choixConfig": "publics"},
      {"id": "Interet", "type": "Choice", "choix": ["1 Faible", "2 Moyen", "3 Fort"]},
      {"id": "Usages", "type": "ChoiceList", "choix": ["Newsletter", "Formation", "Proposé au fonds"]},
      {"id": "Statut", "type": "Choice", "choix": ["À qualifier", "Retenu", "Rejeté", "Archivé"], "couleurs": {"À qualifier": "#FEE7D3", "Retenu": "#C9F2D5", "Rejeté": "#FFD9D6", "Archivé": "#E6E6E6"}},
      {"id": "Motif_rejet", "type": "Choice", "choix": ["Doublon", "Hors périmètre", "Peu fiable", "Sans intérêt"]},
      {"id": "Commentaire_analyste", "type": "Text"},
      {"id": "Droits", "type": "Choice", "initiale": "$Source.Licence", "choix": ["Licence ouverte", "Citation courte seulement", "Droits réservés", "À vérifier"]},
      {"id": "Diffusion", "type": "Choice", "choix": ["Public", "Interne sous-direction", "Interne bureau"]},
      {"id": "Qualifie_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)", "declencheur": "Statut"},
      {"id": "Qualifie_le", "type": "DateTime:Europe/Paris", "initiale": "NOW()", "declencheur": "Statut"},
      {"id": "Axe_file", "type": "Ref:Axes", "formule": "$Axe or $Axe_pressenti"},
      {"id": "Referent_email", "type": "Text", "formule": "$Axe_file.Referent_email"},
      {"id": "Suppleant_email", "type": "Text", "formule": "$Axe_file.Suppleant_email"},
      {"id": "Bureau", "type": "Text", "formule": "$Axe_file.Bureau"},
      {"id": "Nb_lectures", "type": "Int", "formule": "len(Lectures.lookupRecords(Fiche=$id))"},
      {"id": "Nb_favoris", "type": "Int", "formule": "len(Lectures.lookupRecords(Fiche=$id, Favori=True))"},
      {"id": "Nb_propositions", "type": "Int", "formule": "len(Lectures.lookupRecords(Fiche=$id, Propose_newsletter=True))"},
      {"id": "Confirmation_demandee", "type": "Bool"},
      {"id": "Question_confirmation", "type": "Text"},
      {"id": "Confirmation_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email) if $Confirmation_demandee else None", "declencheur": "Confirmation_demandee"},
      {"id": "Confirmation_par_nom", "type": "Text", "formule": "a = $Confirmation_par\nreturn \" \".join(x for x in (a.Prenom, a.Nom) if x) or a.Email or \"\""},
      {"id": "Utilise_dans", "type": "RefList:Productions", "formule": "Production_fiches.lookupRecords(Fiche=$id).Production"},
      {"id": "Publie", "type": "Bool", "formule": "any(p.Statut == \"Diffusée\" for p in $Utilise_dans)"},
      {"id": "Statut_versement", "type": "Choice", "choix": ["Proposé", "Versé", "Écarté"]},
      {"id": "Lien_fonds", "type": "Text"},
    ] },
    { id: "Textes", colonnes: [
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Texte", "type": "Text"},
      {"id": "Origine", "type": "Choice", "choix": ["Page", "Flux", "Lettre", "Agent"]},
      {"id": "Lu_le", "type": "DateTime:Europe/Paris"},
      {"id": "Article_payant", "type": "Bool"},
      {"id": "Nb_caracteres", "type": "Int", "formule": "len($Texte or \"\")"},
      {"id": "Doublon", "type": "Bool", "formule": "len(Textes.lookupRecords(Fiche=$Fiche)) > 1"},
      {"id": "Statut_fiche", "type": "Text", "formule": "$Fiche.Statut"},
      {"id": "Diffusion", "type": "Text", "formule": "$Fiche.Diffusion"},
      {"id": "Bureau", "type": "Text", "formule": "$Fiche.Bureau"},
      {"id": "Referent_email", "type": "Text", "formule": "$Fiche.Referent_email"},
      {"id": "Suppleant_email", "type": "Text", "formule": "$Fiche.Suppleant_email"},
    ] },
    { id: "Lectures", colonnes: [
      {"id": "Agent", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)"},
      {"id": "Agent_email", "type": "Text", "initiale": "user.Email"},
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Lu_le", "type": "DateTime:Europe/Paris", "initiale": "NOW()"},
      {"id": "Favori", "type": "Bool"},
      {"id": "Note", "type": "Text"},
      {"id": "Propose_newsletter", "type": "Bool"},
    ] },
    { id: "Utilisateurs", colonnes: [
      {"id": "Email", "type": "Text"},
      {"id": "Agent", "type": "Ref:Agents", "formule": "Agents.lookupOne(Email=$Email)"},
      {"id": "Axes_suivis", "type": "RefList:Axes", "formule": "$Agent.Axes_suivis"},
      {"id": "Axes_referent", "type": "RefList:Axes", "formule": "$Agent.Axes_referent"},
      {"id": "Role_veille", "type": "Text", "formule": "$Agent.Role_veille"},
      {"id": "Bureau", "type": "Text", "formule": "$Agent.Bureau"},
    ] },
    { id: "Demandes_IA", colonnes: [
      {"id": "Type", "type": "Choice", "choix": ["Préqualification", "Découpage de lettre", "Premier jet"]},
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Production", "type": "Ref:Productions"},
      {"id": "Demandee_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)"},
      {"id": "Demandee_le", "type": "DateTime:Europe/Paris", "initiale": "NOW()"},
      {"id": "Statut", "type": "Choice", "choix": ["En attente", "Proposée", "Validée", "Rejetée", "Erreur"]},
      {"id": "Modele", "type": "Text"},
      {"id": "Version_consigne", "type": "Text"},
      {"id": "Contexte", "type": "Text"},
      {"id": "Reponse", "type": "Text"},
      {"id": "Valide_par", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)", "declencheur": "Statut"},
      {"id": "Version_validee", "type": "Text"},
      {"id": "Traitee_le", "type": "DateTime:Europe/Paris"},
      {"id": "Erreur", "type": "Text"},
    ] },
    { id: "Productions", colonnes: [
      {"id": "Type", "type": "Choice", "choix": ["Newsletter", "Note flash", "Revue de presse", "Fiche thématique"]},
      {"id": "Numero", "type": "Int"},
      {"id": "Titre", "type": "Text"},
      {"id": "Periode_debut", "type": "Date"},
      {"id": "Periode_fin", "type": "Date"},
      {"id": "Publics", "type": "ChoiceList", "choix": [], "choixConfig": "publics"},
      {"id": "Responsable", "type": "Ref:Agents"},
      {"id": "Statut", "type": "Choice", "choix": ["Sélection", "Premier jet demandé", "En relecture", "Validée", "Diffusée"]},
      {"id": "Date_diffusion", "type": "Date"},
      {"id": "Date_limite_contenu", "type": "Date", "formule": "DATEADD($Date_diffusion, days=-7) if $Date_diffusion else None"},
      {"id": "Candidats", "type": "RefList:Fiches_veille", "formule": "if not ($Periode_debut and $Periode_fin):\n  return []\nplaces = set(p.Fiche.id for p in Production_fiches.lookupRecords(Production=$id))\nreturn [f for f in Fiches_veille.lookupRecords(Statut=\"Retenu\")\n        if \"Newsletter\" in (f.Usages or [])\n        and f.Collecte_le\n        and $Periode_debut <= f.Collecte_le.date() <= $Periode_fin\n        and (not $Publics or set(f.Publics or []) & set($Publics))\n        and f.id not in places]"},
      {"id": "Nb_fiches", "type": "Int", "formule": "len(Production_fiches.lookupRecords(Production=$id))"},
      {"id": "Repartition_nature", "type": "Text", "formule": "from collections import Counter\nplaces = Production_fiches.lookupRecords(Production=$id)\nif not places:\n  return \"\"\nc = Counter(p.Fiche.Nature or \"Sans nature\" for p in places)\nreturn \", \".join(\"%s %d %%\" % (k, round(100.0 * v / len(places))) for k, v in c.most_common())"},
      {"id": "Edito", "type": "Text"},
      {"id": "Premier_jet", "type": "Text"},
      {"id": "Texte_final", "type": "Text"},
    ] },
    { id: "Production_fiches", colonnes: [
      {"id": "Production", "type": "Ref:Productions"},
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Fiche_titre", "type": "Text", "formule": "$Fiche.Titre"},
      {"id": "Rubrique", "type": "Choice", "choix": ["À la une", "Ce qui change", "Sur le terrain", "Pour aller plus loin", "Agenda"]},
      {"id": "Ordre", "type": "Int"},
      {"id": "Breve_IA", "type": "Text"},
      {"id": "Breve", "type": "Text"},
    ] },
    { id: "Cas_pedagogiques", colonnes: [
      {"id": "Titre", "type": "Text"},
      {"id": "Fiche", "type": "Ref:Fiches_veille"},
      {"id": "Fait", "type": "Text"},
      {"id": "Enseignement", "type": "Text"},
      {"id": "Modules", "type": "ChoiceList", "choix": []},
      {"id": "Visuel", "type": "Attachments"},
      {"id": "Droits_visuel", "type": "Choice", "initiale": "$Fiche.Droits", "choix": ["Licence ouverte", "Citation courte seulement", "Droits réservés", "À vérifier"]},
      {"id": "Credit", "type": "Text", "initiale": "($Fiche.Source.Nom or \"\") + \", \" + str($Fiche.Date_publication or \"\")"},
      {"id": "Statut", "type": "Choice", "choix": ["Proposé", "Validé"]},
      {"id": "Auteur", "type": "Ref:Agents", "initiale": "Agents.lookupOne(Email=user.Email)"},
    ] },
    { id: "Notifications", colonnes: [
      {"id": "Type", "type": "Choice", "choix": ["Digest hebdo", "Rappel de qualification", "Alerte"]},
      {"id": "Destinataire", "type": "Ref:Agents"},
      {"id": "Objet", "type": "Text"},
      {"id": "Contenu", "type": "Text"},
      {"id": "Statut", "type": "Choice", "choix": ["À envoyer", "Envoyé", "Erreur"]},
      {"id": "Envoye_le", "type": "DateTime:Europe/Paris"},
    ] },
    { id: "Config", colonnes: [
      {"id": "Cle", "type": "Text"},
      {"id": "Valeur", "type": "Text"},
      {"id": "Modifie_le", "type": "DateTime:Europe/Paris", "initiale": "NOW()", "declencheur": "Valeur"},
    ] },
    { id: "Administration", colonnes: [
      {"id": "Note", "type": "Text"},
    ] },
  ];

  /* ---------- Clés de Config et valeurs par défaut (spécifications, « Réglages de Config ») ---------- */
  const CONFIG_DEFAUTS = {
    "veille.publics": ["Premier degré", "Second degré", "Enseignement supérieur et recherche", "Services déconcentrés"],
    "veille.natures": ["Réglementaire et normatif", "Opérationnel", "Stratégique et analyse"],
    "veille.texte_integral": "toutes",
    "veille.traitements": { extraction: true, prequalification: false },
    "veille.reprise_jours": 7,
    "veille.extraction": { seuil_caracteres: 500, pages_pdf: 30, plafond_caracteres: 100000, pause_secondes: 2 },
    "veille.dedoublonnage": { proches_jours: 7, seuil_titres: 0.85, parametres_suivi: ["utm_", "xtor", "at_", "fbclid", "gclid"] },
    "veille.signalement": { pourquoi_max: 280, extrait_en_contenu: 2000 },
    "veille.qualification_obligatoires": ["axe"],
    "veille.liseuse": { lot_cartes: 30, periode_jours: 30 },
    "veille.purge_liens_mois": 6,
    "veille.purge_textes_rejetes_mois": 3,
    "veille.archivage_mois": 12,
    "veille.rythme_digest": { jour: "lundi", heure: "07:00" },
    "veille.consignes_albert": { modele: "openweight-large", version: "1", prequalification: "" },
    "veille.rubriques": [
      { nom: "À la une", nature: null }, { nom: "Ce qui change", nature: "Réglementaire et normatif" },
      { nom: "Sur le terrain", nature: "Opérationnel" }, { nom: "Pour aller plus loin", nature: "Stratégique et analyse" },
      { nom: "Agenda", nature: null },
    ],
    "veille.equilibre": null,
    "veille.gel_contenu_jours": 7,
    "veille.gabarit_newsletter": "",
  };

  /* ---------- Règles d'accès (spécifications, « Règles d'accès ») ---------- */
  const MEMO = "Veille";
  const ATTRIBUT = { name: "Agent", tableId: "Agents", lookupColId: "Email", charId: "Email" };
  const PROPRIETAIRE = "user.Access == OWNER";
  const NON_PROPRIETAIRE = "user.Access != OWNER";
  const INACTIF = "not user.Agent.Actif";
  const ROLE = (r) => `user.Agent.Role_veille == "${r}"`;
  const AUTOMATE_OU_ANIMATEUR = `${ROLE("Automate")} or ${ROLE("Animateur")}`;
  const AUTRE_BUREAU = `rec.Diffusion == "Interne bureau" and rec.Bureau != user.Agent.Bureau and user.Agent.Role_veille != "Automate"`;
  const rejeteCache = (colonneStatut) =>
    `rec.${colonneStatut} == "Rejeté" and user.Agent.Role_veille != "Animateur" and user.Agent.Role_veille != "Automate"` +
    " and rec.Referent_email != user.Email and rec.Suppleant_email != user.Email";
  // deux règles en tête de chaque table (sauf Lectures) : propriétaire, puis agent inactif ou absent de l'équipe
  const tete = (table) => [
    [PROPRIETAIRE, "+CRUD", `propriétaires : tous les droits sur ${table}`],
    [INACTIF, "-CRUD", "hors de l'équipe ou agent inactif : aucun accès"],
  ];
  const REGLES = [
    { table: "*", colonnes: "*", regles: [
      [NON_PROPRIETAIRE, "-S", "structure réservée aux propriétaires"],
      [PROPRIETAIRE, "+CRUD", "propriétaires : tous les droits"],
      ["user.Agent.Actif", "+R-CUD", "équipe : lecture seule, sauf règle contraire"],
      [NON_PROPRIETAIRE, "-CRUD", "hors de l'équipe : aucun accès"],
    ] },
    { table: "Fiches_veille", colonnes: "*", regles: [...tete("Fiches_veille"),
      [AUTRE_BUREAU, "-CRUD", "fiche interne à un autre bureau (RG-15)"],
      [rejeteCache("Statut"), "-R", "fiche rejetée : animateur et référents de son axe seulement (RG-38)"],
      [ROLE("Animateur"), "+CRUD", "animateur : toutes les fiches (RG-14, RG-16)"],
      [ROLE("Automate"), "+CRU-D", "n8n : crée et complète les fiches, sans supprimer"],
      ["rec.Referent_email == user.Email or rec.Suppleant_email == user.Email", "+U", "référent et suppléant : fiches de leur axe (RG-14, RG-39)"],
      [`${ROLE("Contributeur")} and rec.Statut != "Archivé"`, "+U", "contributeur : qualifie et corrige toutes les fiches, sauf archivées (RG-13, RG-14)"],
      [`${ROLE("Contributeur")} and newRec.Statut == "À qualifier"`, "+C", "contributeur : ajouter une lecture"],
    ] },
    { table: "Textes", colonnes: "*", regles: [...tete("Textes"),
      [AUTRE_BUREAU, "-CRUD", "texte d'une fiche interne à un autre bureau"],
      [rejeteCache("Statut_fiche"), "-R", "texte d'une fiche rejetée (RG-38)"],
      [AUTOMATE_OU_ANIMATEUR, "+CRUD", "n8n et animateur : textes, relectures et purges (RG-36, RG-37)"],
      [`${ROLE("Contributeur")} and newRec.Origine == "Agent"`, "+CU", "contributeur : fournit le texte qu'n8n n'a pas pu lire"],
    ] },
    { table: "Liens_vus", colonnes: "*", regles: [...tete("Liens_vus"),
      [AUTOMATE_OU_ANIMATEUR, "+CRUD", "n8n et animateur : mémoire des liens (RG-01, RG-35)"],
    ] },
    { table: "Lectures", colonnes: "*", regles: [
      [INACTIF, "-CRUD", "hors de l'équipe ou agent inactif : aucun accès"],
      ["rec.Agent_email != user.Email", "-RUD", "lectures : chacun les siennes, propriétaires compris (RG-17)"],
      ["newRec.Agent_email != user.Email", "-CU", "lectures : chacun les siennes (RG-17)"],
      ["user.Agent.Actif", "+CRUD", "lectures : chacun les siennes (RG-17)"],
    ] },
    { table: "Utilisateurs", colonnes: "*", regles: [...tete("Utilisateurs"),
      ["rec.Email == user.Email", "+R", "chacun voit sa ligne : la liseuse sait qui est connecté"],
      [ROLE("Animateur"), "+CRUD", "animateur : lignes des agents"],
      [NON_PROPRIETAIRE, "-CRUD", "lignes des autres agents invisibles"],
    ] },
    { table: "Agents", colonnes: "Axes_suivis,Digest_hebdo", regles: [
      ["rec.Email == user.Email and user.Agent.Actif", "+U", "chacun règle ses sujets et son digest"],
    ] },
    { table: "Agents", colonnes: "*", regles: [...tete("Agents"),
      [ROLE("Animateur"), "+CRU", "animateur : tient l'équipe (on désactive, on ne supprime pas)"],
    ] },
    { table: "Axes", colonnes: "*", regles: [...tete("Axes"), [ROLE("Animateur"), "+CRUD", "animateur : axes"]] },
    { table: "Tags", colonnes: "*", regles: [...tete("Tags"),
      [ROLE("Animateur"), "+CRUD", "animateur : valide et fusionne les tags (RG-07, RG-08)"],
      ['user.Agent.Role_veille != "Lecteur" and newRec.Statut == "Proposé"', "+C", "tout agent sauf lecteur : proposer un tag (RG-07)"],
    ] },
    { table: "Sources", colonnes: "Mode_collecte,Flux,Motif_lien,Selecteur,Etat_flux,Verifie_le,Redecouvrir", regles: [
      [AUTOMATE_OU_ANIMATEUR, "+U", "n8n et animateur : réglages de collecte (RG-31)"],
    ] },
    { table: "Sources", colonnes: "*", regles: [...tete("Sources"), [ROLE("Animateur"), "+CRUD", "animateur : sources"]] },
    { table: "Journal_collecte", colonnes: "*", regles: [...tete("Journal_collecte"),
      [ROLE("Automate"), "+C", "n8n : écrit le journal (RG-30)"],
      [ROLE("Animateur"), "+RD", "animateur : lit et purge le journal"],
      [NON_PROPRIETAIRE, "-CRUD", "journal réservé à l'animateur"],
    ] },
    { table: "Demandes_IA", colonnes: "Statut,Version_validee,Valide_par", regles: [
      [`${ROLE("Contributeur")} and user.Agent.Actif`, "+U", "contributeur : valide ou écarte une proposition d'Albert (RG-10)"],
    ] },
    { table: "Demandes_IA", colonnes: "*", regles: [...tete("Demandes_IA"), [AUTOMATE_OU_ANIMATEUR, "+CRU", "n8n et animateur : demandes à Albert (P2)"]] },
    { table: "Notifications", colonnes: "*", regles: [...tete("Notifications"), [AUTOMATE_OU_ANIMATEUR, "+CRU", "n8n et animateur : envois (P2)"]] },
    { table: "Productions", colonnes: "*", regles: [...tete("Productions"), [ROLE("Animateur"), "+CRUD", "animateur : productions (P3)"]] },
    { table: "Production_fiches", colonnes: "*", regles: [...tete("Production_fiches"), [ROLE("Animateur"), "+CRUD", "animateur : productions (P3)"]] },
    { table: "Cas_pedagogiques", colonnes: "*", regles: [...tete("Cas_pedagogiques"), [ROLE("Animateur"), "+CRUD", "animateur : cas pédagogiques (P3)"]] },
    { table: "Config", colonnes: "*", regles: [...tete("Config"),
      ['rec.Cle == "acces" and user.Access != OWNER', "-R", "sauvegarde des règles réservée aux propriétaires"],
    ] },
    { table: "Administration", colonnes: "*", regles: [
      [PROPRIETAIRE, "+CRUD", "propriétaires : administration"],
      [NON_PROPRIETAIRE, "-CRUD", "administration réservée aux propriétaires"],
    ] },
  ];

  /* ---------- Adresses des widgets, relatives à celle de l'administration ---------- */
  const ADRESSES = {
    liseuse: (adresseAdmin) => new URL("../liseuse/", adresseAdmin).href,
    administration: (adresseAdmin) => new URL("./", adresseAdmin).href,
  };

  /* ---------- Colonne affichée par les références vers chaque table ---------- */
  const AFFICHAGE = { Agents: "Email", Axes: "Nom", Tags: "Libelle", Sources: "Nom", Fiches_veille: "Titre", Liens_vus: "Identifiant", Productions: "Titre" };

  const api = { VERSION_MODELE, TABLES, CONFIG_DEFAUTS, MEMO, ATTRIBUT, REGLES, ADRESSES, AFFICHAGE };
  racine.VeilleSchema = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
