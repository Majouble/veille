import json, uuid, pathlib, sys
# python3 construire.py [W1] [W1b] [W1c] [W2] : les workflows à réécrire (tous par défaut). Chaque réécriture tire de nouveaux
# identifiants et un nouveau chemin de webhook : à réimporter dans n8n.
CIBLES = set(sys.argv[1:]) or {'W1', 'W1b', 'W1c', 'W2'}
R = pathlib.Path(__file__).resolve().parent
C = R / 'code'
MOD = {m: (C / f'{m}.js').read_text() for m in ['outils', 'lecture', 'extraction', 'matiere', 'decouverte', 'libelles', 'lettre']}

def code(fichier, modules=(), chaque=False, noms=None):
    corps = (C / fichier).read_text()
    for ancien, nouveau in (noms or {}).items():  # même code, dans un workflow dont les nœuds portent d'autres noms
        corps = corps.replace(f"$('{ancien}')", f"$('{nouveau}')")
    entete = ''.join(MOD[m] + '\n' for m in modules)
    p = {'jsCode': entete + corps}
    if chaque: p['mode'] = 'runOnceForEachItem'
    return p

class W:
    def __init__(self, nom):
        self.nom, self.nodes, self.cx = nom, [], {}
    def n(self, nom, typ, ver, params, pos, **opts):
        nd = {'parameters': params, 'id': str(uuid.uuid4()), 'name': nom, 'type': typ, 'typeVersion': ver, 'position': pos}
        nd.update(opts)
        self.nodes.append(nd)
        return nom
    def lie(self, a, b, sortie=0):
        outs = self.cx.setdefault(a, {'main': []})['main']
        while len(outs) <= sortie: outs.append([])
        outs[sortie].append({'node': b, 'type': 'main', 'index': 0})
    def json(self, settings):
        return {'name': self.nom, 'nodes': self.nodes, 'connections': self.cx, 'active': False, 'settings': settings,
                'pinData': {}, 'meta': {'templateCredsSetupCompleted': False}, 'tags': []}

CRED = {'httpHeaderAuth': {'id': '', 'name': 'Grist veille'}}
TOL = {'onError': 'continueRegularOutput', 'alwaysOutputData': True}

def grist(methode, chemin, base, corps=None, requete=None, retry=False):
    p = {'method': methode, 'url': '={{ ' + base + '.grist }}/api/docs/{{ ' + base + '.doc }}' + chemin,
         'authentication': 'genericCredentialType', 'genericAuthType': 'httpHeaderAuth', 'options': {'timeout': 30000}}
    if requete:
        p['sendQuery'] = True
        p['queryParameters'] = {'parameters': [{'name': k, 'value': v} for k, v in requete]}
    if corps:
        p['sendBody'] = True; p['contentType'] = 'json'; p['specifyBody'] = 'json'; p['jsonBody'] = corps
    extra = dict(TOL, credentials=CRED)
    if retry: extra.update(retryOnFail=True, maxTries=3, waitBetweenTries=3000)
    return p, extra

def site(url, agent, fichier=False, delai=20000):
    fmt = {'fullResponse': True, 'responseFormat': 'file' if fichier else 'text'}
    # sans ce réglage, n8n range le texte de la réponse dans « data » ; les nœuds Code le lisent dans « body »
    fmt['outputPropertyName'] = 'data' if fichier else 'body'
    return {'method': 'GET', 'url': url, 'sendHeaders': True,
            'headerParameters': {'parameters': [{'name': 'User-Agent', 'value': agent},
                                                {'name': 'Accept', 'value': 'text/html,application/xhtml+xml,application/xml,application/rss+xml,application/atom+xml,application/pdf;q=0.9,*/*;q=0.8'}]},
            'options': {'timeout': delai, 'response': {'response': fmt}}}

def si(expr, op):
    ops = {'vrai': {'type': 'boolean', 'operation': 'true', 'singleValue': True},
           'nonvide': {'type': 'string', 'operation': 'notEmpty', 'singleValue': True},
           'positif': {'type': 'number', 'operation': 'gt'}}
    c = {'id': str(uuid.uuid4()), 'leftValue': expr, 'operator': ops[op]}
    c['rightValue'] = 0 if op == 'positif' else ''
    return {'conditions': {'options': {'caseSensitive': True, 'leftValue': '', 'typeValidation': 'loose'},
                           'conditions': [c], 'combinator': 'and'}, 'options': {}}

def appel(nom_wf):
    return {'workflowId': {'__rl': True, 'value': '', 'mode': 'list', 'cachedResultName': nom_wf},
            'workflowInputs': {'mappingMode': 'defineBelow', 'value': {}, 'matchingColumns': [], 'schema': [],
                               'attemptToConvertTypes': False, 'convertFieldsToString': True},
            'mode': 'once', 'options': {'waitForSubWorkflow': True}}

IFV, CODEV, HTTPV = 2, 2, 4.2

# ======================= W1a · Lecture des articles =======================
a = W('W1a · Lecture des articles')
RA = "$('Fiches à lire').first().json.reglages"
a.n("Appel depuis W1", 'n8n-nodes-base.executeWorkflowTrigger', 1.1, {'inputSource': 'passthrough'}, [-60, 300])
p, x = grist('GET', '/tables/Sources/records', "$('Appel depuis W1').first().json.reglages", retry=True)
a.n("Lire les réglages des sources", 'n8n-nodes-base.httpRequest', HTTPV, p, [110, 300], **x)
a.n("Fiches à lire", 'n8n-nodes-base.code', CODEV, code('w1a/fiches_a_lire.js', ['outils']), [270, 300])
a.n("Une fiche à la fois", 'n8n-nodes-base.splitInBatches', 3, {'batchSize': 1, 'options': {}}, [440, 300])
a.n("Bilan", 'n8n-nodes-base.code', CODEV, code('w1a/bilan.js'), [660, 100])
a.n("Lire robots.txt", 'n8n-nodes-base.httpRequest', HTTPV, site('={{ $json.fiche.robots }}', '={{ $json.reglages.agent_http }}', delai=8000), [660, 400], **TOL)
a.n("Robots", 'n8n-nodes-base.code', CODEV, code('w1a/robots.js', ['outils', 'lecture', 'extraction'], True), [880, 400])
a.n("Lecture autorisée ?", 'n8n-nodes-base.if', IFV, si('={{ $json.autorise }}', 'vrai'), [1100, 400])
a.n("Pause", 'n8n-nodes-base.wait', 1.1, {'amount': '={{ $json.pause }}', 'unit': 'seconds'}, [1320, 300], webhookId=str(uuid.uuid4()))
a.n("Lire l'article", 'n8n-nodes-base.httpRequest', HTTPV,
    site("={{ $('Une fiche à la fois').item.json.fiche.lien }}", "={{ $('Une fiche à la fois').item.json.reglages.agent_http }}", fichier=True, delai=30000), [1540, 300], **TOL)
a.n("Type de document", 'n8n-nodes-base.code', CODEV, code('w1a/type_document.js', ['outils'], True), [1760, 300])
a.n("PDF ?", 'n8n-nodes-base.if', IFV, si("={{ $json.type === 'pdf' }}", 'vrai'), [1980, 300])
a.n("Page web ?", 'n8n-nodes-base.if', IFV, si("={{ $json.type === 'html' }}", 'vrai'), [2200, 400])
a.n("Lire le PDF", 'n8n-nodes-base.extractFromFile', 1, {'operation': 'pdf', 'binaryPropertyName': 'data',
    'options': {'maxPages': "={{ $('Une fiche à la fois').item.json.config.extraction.pages_pdf }}"}}, [2420, 200], **TOL)
a.n("Lire la page", 'n8n-nodes-base.extractFromFile', 1, {'operation': 'text', 'binaryPropertyName': 'data', 'destinationKey': 'html', 'options': {}}, [2420, 380], **TOL)
# Page qui ne fait que présenter un document : on lit son PDF
a.n("Chercher le PDF joint", 'n8n-nodes-base.code', CODEV, code('w1a/pdf_joint.js', ['outils', 'lecture', 'extraction', 'matiere'], True), [2640, 380])
a.n("PDF joint ?", 'n8n-nodes-base.if', IFV, si('={{ $json.pdf }}', 'nonvide'), [2860, 380])
a.n("Pause avant le PDF", 'n8n-nodes-base.wait', 1.1, {'amount': "={{ $('Robots').item.json.pause }}", 'unit': 'seconds'}, [3080, 280], webhookId=str(uuid.uuid4()))
a.n("Télécharger le PDF joint", 'n8n-nodes-base.httpRequest', HTTPV,
    site("={{ $('Chercher le PDF joint').item.json.pdf }}", "={{ $('Une fiche à la fois').item.json.reglages.agent_http }}", fichier=True, delai=30000), [3300, 280], **TOL)
a.n("Lire le PDF joint", 'n8n-nodes-base.extractFromFile', 1, {'operation': 'pdf', 'binaryPropertyName': 'data',
    'options': {'maxPages': "={{ $('Une fiche à la fois').item.json.config.extraction.pages_pdf }}"}}, [3520, 280], **TOL)
a.n("Rapprocher le PDF", 'n8n-nodes-base.code', CODEV, code('w1a/rapprocher_pdf.js', [], True), [3740, 280])
a.n("Extraire", 'n8n-nodes-base.code', CODEV, code('w1a/extraire.js', ['outils', 'lecture', 'extraction'], True), [3960, 500])
# Pas d'écriture « ajouter ou modifier » (PUT /records) : Grist la refuse au compte de service, dont l'accès dépend des lignes.
# On cherche donc le texte déjà rangé ; « Compléter la fiche » l'ajoute ou le modifie avec le reste, en une seule écriture.
p, x = grist('GET', '/tables/Textes/records', RA, requete=[('filter', "={{ JSON.stringify({ Fiche: [$('Une fiche à la fois').item.json.fiche.fiche_id] }) }}")], retry=True)
a.n("Chercher le texte déjà rangé", 'n8n-nodes-base.httpRequest', HTTPV, p, [4290, 500], **x)
p, x = grist('GET', '/tables/Liens_vus/records', RA, requete=[('filter', "={{ $('Extraire').item.json.filtre_canonique }}")], retry=True)
a.n("Chercher le lien canonique", 'n8n-nodes-base.httpRequest', HTTPV, p, [4620, 500], **x)
a.n("Compléter la fiche", 'n8n-nodes-base.code', CODEV, code('w1a/completer_fiche.js', ['outils'], True), [4840, 500])
p, x = grist('POST', '/apply', RA, corps='={{ JSON.stringify($json.actions) }}')
a.n("Mettre à jour la fiche", 'n8n-nodes-base.httpRequest', HTTPV, p, [5060, 500], **x)
a.n("Fiche traitée", 'n8n-nodes-base.code', CODEV, code('w1a/fiche_traitee.js', ['outils'], True), [5280, 500])
for s, d, o in [("Appel depuis W1", "Lire les réglages des sources", 0), ("Lire les réglages des sources", "Fiches à lire", 0), ("Fiches à lire", "Une fiche à la fois", 0),
                ("Une fiche à la fois", "Bilan", 0), ("Une fiche à la fois", "Lire robots.txt", 1),
                ("Lire robots.txt", "Robots", 0), ("Robots", "Lecture autorisée ?", 0),
                ("Lecture autorisée ?", "Pause", 0), ("Lecture autorisée ?", "Extraire", 1),
                ("Pause", "Lire l'article", 0), ("Lire l'article", "Type de document", 0), ("Type de document", "PDF ?", 0),
                ("PDF ?", "Lire le PDF", 0), ("PDF ?", "Page web ?", 1), ("Page web ?", "Lire la page", 0), ("Page web ?", "Extraire", 1),
                ("Lire le PDF", "Extraire", 0), ("Lire la page", "Chercher le PDF joint", 0), ("Chercher le PDF joint", "PDF joint ?", 0),
                ("PDF joint ?", "Pause avant le PDF", 0), ("PDF joint ?", "Extraire", 1), ("Pause avant le PDF", "Télécharger le PDF joint", 0),
                ("Télécharger le PDF joint", "Lire le PDF joint", 0), ("Lire le PDF joint", "Rapprocher le PDF", 0), ("Rapprocher le PDF", "Extraire", 0), ("Extraire", "Chercher le texte déjà rangé", 0),
                ("Chercher le texte déjà rangé", "Chercher le lien canonique", 0), ("Chercher le lien canonique", "Compléter la fiche", 0),
                ("Compléter la fiche", "Mettre à jour la fiche", 0), ("Mettre à jour la fiche", "Fiche traitée", 0),
                ("Fiche traitée", "Une fiche à la fois", 0)]:
    a.lie(s, d, o)

# ======================= W1 · Collecte =======================
w = W('W1 · Collecte')
RW = "$('Réglages').first().json.reglages"
w.n("Toutes les heures en journée", 'n8n-nodes-base.scheduleTrigger', 1.2,
    {'rule': {'interval': [{'field': 'cronExpression', 'expression': '5 7-20 * * *'}]}}, [0, 300])
w.n("Signalement ou relance (Grist)", 'n8n-nodes-base.webhook', 2,
    {'httpMethod': 'POST', 'path': 'veille-signalement-' + uuid.uuid4().hex[:16], 'options': {}}, [0, 520], webhookId=str(uuid.uuid4()))
w.n("Réglages", 'n8n-nodes-base.code', CODEV, code('w1/reglages.js'), [220, 400])
p, x = grist('GET', '/tables/Config/records', RW, retry=True)
w.n("Lire la configuration", 'n8n-nodes-base.httpRequest', HTTPV, p, [440, 400], **x)
w.n("Configuration", 'n8n-nodes-base.code', CODEV, code('w1/configuration.js', ['outils']), [660, 400])
w.n("Signalement ?", 'n8n-nodes-base.if', IFV, si('={{ !!$json.signalements }}', 'vrai'), [880, 400])
# --- branche planifiée
p, x = grist('GET', '/tables/Sources/records', RW, requete=[('filter', '{"Active":[true]}')], retry=True)
w.n("Lire les sources", 'n8n-nodes-base.httpRequest', HTTPV, p, [1100, 300], **x)
p, x = grist('GET', '/tables/Fiches_veille/records', RW, requete=[('sort', '-Collecte_le'), ('limit', '300')], retry=True)
w.n("Lire les fiches récentes", 'n8n-nodes-base.httpRequest', HTTPV, p, [1320, 300], **x)
w.n("Contexte", 'n8n-nodes-base.code', CODEV, code('w1/contexte.js', ['outils']), [1540, 200])
w.n("Une source à la fois", 'n8n-nodes-base.splitInBatches', 3, {'batchSize': 1, 'options': {}}, [1760, 200])
w.n("Fin des sources", 'n8n-nodes-base.noOp', 1, {}, [1980, 0])
w.n("Relever la vitrine", 'n8n-nodes-base.httpRequest', HTTPV, site('={{ $json.source.vitrine }}', '={{ $json.reglages.agent_http }}'), [1980, 200], **TOL)
w.n("Plan d'index ?", 'n8n-nodes-base.code', CODEV, code('w1/plan_index.js', ['outils', 'lecture'], True), [2200, 200])
w.n("Index de plans ?", 'n8n-nodes-base.if', IFV, si('={{ $json.sous_plan }}', 'nonvide'), [2420, 200])
w.n("Relever le sous-plan", 'n8n-nodes-base.httpRequest', HTTPV, site('={{ $json.sous_plan }}', "={{ $('Une source à la fois').item.json.reglages.agent_http }}"), [2640, 100], **TOL)
w.n("Lire la vitrine", 'n8n-nodes-base.code', CODEV, code('w1/lire_vitrine.js', ['outils', 'lecture'], True), [2860, 200])
w.n("Préparer la recherche", 'n8n-nodes-base.code', CODEV, code('w1/preparer_recherche.js'), [3080, 200])
p, x = grist('GET', '/tables/Liens_vus/records', RW, requete=[('filter', '={{ $json.filtre }}'), ('limit', '={{ $json.limite }}')], retry=True)
w.n("Chercher dans Liens_vus", 'n8n-nodes-base.httpRequest', HTTPV, p, [3300, 200], **x)
w.n("Trier", 'n8n-nodes-base.code', CODEV, code('w1/trier.js', ['outils', 'lecture', 'extraction']), [3520, 200])
p, x = grist('POST', '/apply', RW, corps='={{ JSON.stringify($json.actions) }}')
w.n("Créer liens, fiches et journal", 'n8n-nodes-base.httpRequest', HTTPV, p, [3740, 200], **x)
w.n("Fiches créées", 'n8n-nodes-base.code', CODEV, code('w1/fiches_creees.js', ['outils']), [3960, 200])
w.n("Rattacher ?", 'n8n-nodes-base.if', IFV, si('={{ $json.actions2.length }}', 'positif'), [4180, 200])
p, x = grist('POST', '/apply', RW, corps='={{ JSON.stringify($json.actions2) }}')
w.n("Rattacher les liens aux fiches", 'n8n-nodes-base.httpRequest', HTTPV, p, [4400, 100], **x)
w.n("Préparer la lecture", 'n8n-nodes-base.code', CODEV, code('w1/preparer_lecture.js'), [4620, 200])
w.n("Lire les articles ?", 'n8n-nodes-base.if', IFV, si('={{ $json.lire }}', 'vrai'), [4840, 200])
w.n("Lire les articles (W1a)", 'n8n-nodes-base.executeWorkflow', 1.2, appel('W1a · Lecture des articles'), [5060, 100], alwaysOutputData=True, onError='continueRegularOutput')
# --- secondes tentatives
w.n("Relectures", 'n8n-nodes-base.code', CODEV, code('w1/relectures.js'), [1540, 480])
w.n("Relire ?", 'n8n-nodes-base.if', IFV, si('={{ $json.lire }}', 'vrai'), [1760, 480])
w.n("Relire les articles (W1a)", 'n8n-nodes-base.executeWorkflow', 1.2, appel('W1a · Lecture des articles'), [1980, 440], alwaysOutputData=True, onError='continueRegularOutput')
# --- signalements et relances
w.n("Signalements reçus", 'n8n-nodes-base.code', CODEV, code('w1/signalements_recus.js', ['outils']), [1100, 700])
p, x = grist('GET', '/tables/Liens_vus/records', RW, requete=[('filter', '={{ $json.filtre }}')], retry=True)
w.n("Chercher les signalements", 'n8n-nodes-base.httpRequest', HTTPV, p, [1320, 700], **x)
w.n("Trier les signalements", 'n8n-nodes-base.code', CODEV, code('w1/trier_signalements.js'), [1540, 700])
w.n("Écrire ?", 'n8n-nodes-base.if', IFV, si('={{ $json.actions.length }}', 'positif'), [1760, 700])
p, x = grist('POST', '/apply', RW, corps='={{ JSON.stringify($json.actions) }}')
w.n("Enregistrer les signalements", 'n8n-nodes-base.httpRequest', HTTPV, p, [1980, 640], **x)
w.n("Préparer la lecture des signalements", 'n8n-nodes-base.code', CODEV, code('w1/preparer_lecture_signalements.js'), [2200, 700])
w.n("Lire les signalements ?", 'n8n-nodes-base.if', IFV, si('={{ $json.lire }}', 'vrai'), [2420, 700])
w.n("Lire les articles signalés (W1a)", 'n8n-nodes-base.executeWorkflow', 1.2, appel('W1a · Lecture des articles'), [2640, 660], alwaysOutputData=True, onError='continueRegularOutput')
for s, d, o in [("Toutes les heures en journée", "Réglages", 0), ("Signalement ou relance (Grist)", "Réglages", 0),
                ("Réglages", "Lire la configuration", 0), ("Lire la configuration", "Configuration", 0), ("Configuration", "Signalement ?", 0),
                ("Signalement ?", "Signalements reçus", 0), ("Signalement ?", "Lire les sources", 1),
                ("Lire les sources", "Lire les fiches récentes", 0),
                ("Lire les fiches récentes", "Contexte", 0), ("Lire les fiches récentes", "Relectures", 0),
                ("Contexte", "Une source à la fois", 0),
                ("Une source à la fois", "Fin des sources", 0), ("Une source à la fois", "Relever la vitrine", 1),
                ("Relever la vitrine", "Plan d'index ?", 0), ("Plan d'index ?", "Index de plans ?", 0),
                ("Index de plans ?", "Relever le sous-plan", 0), ("Index de plans ?", "Lire la vitrine", 1),
                ("Relever le sous-plan", "Lire la vitrine", 0), ("Lire la vitrine", "Préparer la recherche", 0),
                ("Préparer la recherche", "Chercher dans Liens_vus", 0), ("Chercher dans Liens_vus", "Trier", 0),
                ("Trier", "Créer liens, fiches et journal", 0), ("Créer liens, fiches et journal", "Fiches créées", 0),
                ("Fiches créées", "Rattacher ?", 0), ("Rattacher ?", "Rattacher les liens aux fiches", 0), ("Rattacher ?", "Préparer la lecture", 1),
                ("Rattacher les liens aux fiches", "Préparer la lecture", 0), ("Préparer la lecture", "Lire les articles ?", 0),
                ("Lire les articles ?", "Lire les articles (W1a)", 0), ("Lire les articles ?", "Une source à la fois", 1),
                ("Lire les articles (W1a)", "Une source à la fois", 0),
                ("Relectures", "Relire ?", 0), ("Relire ?", "Relire les articles (W1a)", 0),
                ("Signalements reçus", "Chercher les signalements", 0), ("Chercher les signalements", "Trier les signalements", 0),
                ("Trier les signalements", "Écrire ?", 0), ("Écrire ?", "Enregistrer les signalements", 0), ("Écrire ?", "Préparer la lecture des signalements", 1),
                ("Enregistrer les signalements", "Préparer la lecture des signalements", 0),
                ("Préparer la lecture des signalements", "Lire les signalements ?", 0),
                ("Lire les signalements ?", "Lire les articles signalés (W1a)", 0)]:
    w.lie(s, d, o)

# ======================= W2 · Découverte des sources =======================
d = W('W2 · Découverte des sources')
RD = "$('Réglages').first().json.reglages"
d.n("Toutes les 15 minutes en journée", 'n8n-nodes-base.scheduleTrigger', 1.2,
    {'rule': {'interval': [{'field': 'cronExpression', 'expression': '*/15 7-20 * * *'}]}}, [0, 300])
d.n("Source à découvrir (Grist)", 'n8n-nodes-base.webhook', 2,
    {'httpMethod': 'POST', 'path': 'veille-decouverte-' + uuid.uuid4().hex[:16], 'options': {}}, [0, 500], webhookId=str(uuid.uuid4()))
d.n("Réglages", 'n8n-nodes-base.code', CODEV, code('w2/reglages.js'), [220, 400])
p, x = grist('GET', '/tables/Sources/records', RD, requete=[('filter', '{"Active":[true]}')], retry=True)
d.n("Lire les sources", 'n8n-nodes-base.httpRequest', HTTPV, p, [440, 400], **x)
d.n("Sources à découvrir", 'n8n-nodes-base.code', CODEV, code('w2/sources_a_decouvrir.js', ['outils']), [660, 400])
d.n("Une source à la fois", 'n8n-nodes-base.splitInBatches', 3, {'batchSize': 1, 'options': {}}, [880, 400])
d.n("Fin", 'n8n-nodes-base.noOp', 1, {}, [1100, 200])
d.n("Lire robots.txt", 'n8n-nodes-base.httpRequest', HTTPV, site('={{ $json.source.robots }}', '={{ $json.reglages.agent_http }}', delai=10000), [1100, 400], **TOL)
d.n("Lire l'accueil", 'n8n-nodes-base.httpRequest', HTTPV, site("={{ $('Une source à la fois').item.json.source.site }}", "={{ $('Une source à la fois').item.json.reglages.agent_http }}"), [1320, 400], **TOL)
d.n("Analyser l'accueil", 'n8n-nodes-base.code', CODEV, code('w2/analyser_accueil.js', ['outils', 'lecture', 'extraction', 'decouverte']), [1540, 400])
cand = site('={{ $json.url }}', "={{ $('Une source à la fois').first().json.reglages.agent_http }}", delai=15000)
cand['options']['batching'] = {'batch': {'batchSize': 1, 'batchInterval': 1500}}  # une adresse toutes les 1,5 seconde
d.n("Essayer les adresses", 'n8n-nodes-base.httpRequest', HTTPV, cand, [1760, 400], **TOL)
d.n("Adresses à approfondir", 'n8n-nodes-base.code', CODEV, code('w2/approfondir.js', ['outils', 'lecture', 'extraction', 'decouverte']), [1980, 400])
d.n("Essayer ces adresses", 'n8n-nodes-base.httpRequest', HTTPV, cand, [2200, 400], **TOL)
d.n("Choisir le mode", 'n8n-nodes-base.code', CODEV, code('w2/choisir_mode.js', ['outils', 'lecture', 'extraction', 'decouverte']), [2420, 400])
p, x = grist('POST', '/apply', RD, corps='={{ JSON.stringify($json.actions) }}')
d.n("Enregistrer dans Sources", 'n8n-nodes-base.httpRequest', HTTPV, p, [2640, 400], **x)
for s_, d_, o in [("Toutes les 15 minutes en journée", "Réglages", 0), ("Source à découvrir (Grist)", "Réglages", 0),
                  ("Réglages", "Lire les sources", 0), ("Lire les sources", "Sources à découvrir", 0),
                  ("Sources à découvrir", "Une source à la fois", 0), ("Une source à la fois", "Fin", 0),
                  ("Une source à la fois", "Lire robots.txt", 1), ("Lire robots.txt", "Lire l'accueil", 0),
                  ("Lire l'accueil", "Analyser l'accueil", 0), ("Analyser l'accueil", "Essayer les adresses", 0),
                  ("Essayer les adresses", "Adresses à approfondir", 0), ("Adresses à approfondir", "Essayer ces adresses", 0), ("Essayer ces adresses", "Choisir le mode", 0), ("Choisir le mode", "Enregistrer dans Sources", 0),
                  ("Enregistrer dans Sources", "Une source à la fois", 0)]:
    d.lie(s_, d_, o)

# ======================= W1b · Préqualification par Albert =======================
# Workflow autonome : il choisit lui-même les fiches à préqualifier. Une panne d'Albert ne touche donc pas la collecte.
b = W('W1b · Préqualification par Albert')
RB = "$('Réglages').first().json.reglages"
b.n("Toutes les 15 minutes en journée", 'n8n-nodes-base.scheduleTrigger', 1.2,
    {'rule': {'interval': [{'field': 'cronExpression', 'expression': '10,25,40,55 7-20 * * *'}]}}, [0, 300])
b.n("Réglages", 'n8n-nodes-base.code', CODEV, code('w1b/reglages.js'), [220, 300])
p, x = grist('GET', '/tables/Config/records', RB, retry=True)
b.n("Lire la configuration", 'n8n-nodes-base.httpRequest', HTTPV, p, [440, 300], **x)
b.n("Configuration", 'n8n-nodes-base.code', CODEV, code('w1b/configuration.js', ['outils']), [660, 300])
lectures = [("Lire les fiches", 'Fiches_veille', [('filter', '{"Statut":["À qualifier"]}'), ('sort', '-Collecte_le'), ('limit', '1000')]),
            ("Lire les axes", 'Axes', None), ("Lire les tags", 'Tags', None), ("Lire les sources", 'Sources', None),
            ("Lire les erreurs", 'Demandes_IA', [('filter', '{"Statut":["Erreur"],"Type":["Préqualification"]}')])]
for i, (nom, table, requete) in enumerate(lectures):
    p, x = grist('GET', f'/tables/{table}/records', RB, requete=requete, retry=True)
    b.n(nom, 'n8n-nodes-base.httpRequest', HTTPV, p, [880 + 220 * i, 300], **x)
b.n("Choisir les fiches", 'n8n-nodes-base.code', CODEV, code('w1b/choisir_fiches.js', ['outils', 'matiere', 'libelles']), [1980, 300])
b.n("Une fiche à la fois", 'n8n-nodes-base.splitInBatches', 3, {'batchSize': 1, 'options': {}}, [2200, 300])
b.n("Bilan", 'n8n-nodes-base.code', CODEV, code('w1b/bilan.js'), [2420, 100])
p, x = grist('GET', '/tables/Textes/records', RB, requete=[('filter', '={{ JSON.stringify({ Fiche: [$json.fiche.id] }) }}')], retry=True)
b.n("Lire le texte", 'n8n-nodes-base.httpRequest', HTTPV, p, [2420, 400], **x)
b.n("Préparer la demande", 'n8n-nodes-base.code', CODEV, code('w1b/preparer_demande.js', ['outils', 'matiere'], True), [2640, 400])
b.n("Demander à Albert", 'n8n-nodes-base.httpRequest', HTTPV,
    {'method': 'POST', 'url': '={{ ' + RB + '.albert }}/chat/completions', 'authentication': 'genericCredentialType', 'genericAuthType': 'httpHeaderAuth',
     'sendBody': True, 'contentType': 'json', 'specifyBody': 'json', 'jsonBody': '={{ JSON.stringify($json.corps) }}', 'options': {'timeout': 120000}},
    [2860, 400], **dict(TOL, credentials={'httpHeaderAuth': {'id': '', 'name': 'Albert API'}}, retryOnFail=True, maxTries=2, waitBetweenTries=5000))
b.n("Lire la réponse", 'n8n-nodes-base.code', CODEV, code('w1b/lire_reponse.js', ['outils', 'libelles'], True), [3080, 400])
b.n("Service en panne ?", 'n8n-nodes-base.if', IFV, si('={{ $json.panne }}', 'vrai'), [3300, 400])
p, x = grist('POST', '/apply', RB, corps='={{ JSON.stringify($json.actions) }}')
b.n("Noter la panne et s'arrêter", 'n8n-nodes-base.httpRequest', HTTPV, p, [3520, 300], **x)
p, x = grist('POST', '/apply', RB, corps='={{ JSON.stringify($json.actions) }}')
b.n("Passage interrompu", 'n8n-nodes-base.stopAndError', 1, {'errorMessage': "={{ $('Lire la réponse').item.json.erreur }}"}, [3740, 300])
b.n("Enregistrer les propositions", 'n8n-nodes-base.httpRequest', HTTPV, p, [3520, 500], **x)
b.n("Fiche traitée", 'n8n-nodes-base.code', CODEV, code('w1b/fiche_traitee.js', ['outils'], True), [3740, 500])
b.n("Pause", 'n8n-nodes-base.wait', 1.1, {'amount': '={{ ' + RB + '.pause_secondes }}', 'unit': 'seconds'}, [3960, 500], webhookId=str(uuid.uuid4()))
chaine = ["Toutes les 15 minutes en journée", "Réglages", "Lire la configuration", "Configuration"] + [l[0] for l in lectures] + ["Choisir les fiches", "Une fiche à la fois"]
for s_, d_ in zip(chaine, chaine[1:]): b.lie(s_, d_)
for s_, d_, o in [("Une fiche à la fois", "Bilan", 0), ("Une fiche à la fois", "Lire le texte", 1), ("Lire le texte", "Préparer la demande", 0),
                  ("Préparer la demande", "Demander à Albert", 0), ("Demander à Albert", "Lire la réponse", 0), ("Lire la réponse", "Service en panne ?", 0),
                  ("Service en panne ?", "Noter la panne et s'arrêter", 0), ("Noter la panne et s'arrêter", "Passage interrompu", 0), ("Service en panne ?", "Enregistrer les propositions", 1),
                  ("Enregistrer les propositions", "Fiche traitée", 0), ("Fiche traitée", "Pause", 0), ("Pause", "Une fiche à la fois", 0)]:
    b.lie(s_, d_, o)

# ======================= W1c · Lecture des lettres =======================
# Les lettres d'information de la boîte de veille : Albert les découpe en articles, puis la suite est celle de W1 (tri, fiches, lecture).
c = W('W1c · Lecture des lettres')
RC = "$('Réglages').first().json.reglages"
COMME_W1 = {'Une source à la fois': 'Une lettre à la fois', 'Lire la vitrine': 'Articles de la lettre'}
# Version 2 du nœud : tous les mails non lus des derniers jours à la publication, puis chaque mail à son arrivée
def boite(dossier, jours):
    return {'mailbox': dossier, 'postProcessAction': 'read', 'format': 'resolved', 'dataPropertyAttachmentsPrefixName': 'piece_',
            'options': {'customEmailConfig': "={{ JSON.stringify(['UNSEEN', ['SINCE', $now.minus({ days: %d }).toFormat('yyyy-MM-dd')]]) }}" % jours}}
IMAP = {'imap': {'id': '', 'name': 'Boîte de veille'}}
c.n("Nouvelles lettres", 'n8n-nodes-base.emailReadImap', 2, boite('INBOX', 7), [-220, 200], credentials=IMAP)
c.n("Flux RSS d'Outlook", 'n8n-nodes-base.emailReadImap', 2, boite('Flux RSS', 2), [-220, 420], credentials=IMAP, disabled=True)  # facultatif
c.n("Mails reçus", 'n8n-nodes-base.noOp', 1, {}, [0, 300])
c.n("Réglages", 'n8n-nodes-base.code', CODEV, code('w1c/reglages.js'), [220, 300])
p, x = grist('GET', '/tables/Config/records', RC, retry=True)
c.n("Lire la configuration", 'n8n-nodes-base.httpRequest', HTTPV, p, [440, 300], **x)
c.n("Configuration", 'n8n-nodes-base.code', CODEV, code('w1/configuration.js', ['outils']), [660, 300])
p, x = grist('GET', '/tables/Sources/records', RC, retry=True)
c.n("Lire les sources", 'n8n-nodes-base.httpRequest', HTTPV, p, [880, 300], **x)
p, x = grist('GET', '/tables/Fiches_veille/records', RC, requete=[('sort', '-Collecte_le'), ('limit', '300')], retry=True)
c.n("Lire les fiches récentes", 'n8n-nodes-base.httpRequest', HTTPV, p, [1100, 300], **x)
c.n("Reconnaître la source", 'n8n-nodes-base.code', CODEV, code('w1c/reconnaitre.js', ['outils', 'lecture', 'lettre']), [1320, 300])
c.n("Lettre d'une source ?", 'n8n-nodes-base.if', IFV, si('={{ $json.retenu }}', 'vrai'), [1540, 300])
c.n("Mails ignorés", 'n8n-nodes-base.noOp', 1, {}, [1760, 500])
c.n("Une lettre à la fois", 'n8n-nodes-base.splitInBatches', 3, {'batchSize': 1, 'options': {}}, [1760, 200])
c.n("Fin des lettres", 'n8n-nodes-base.noOp', 1, {}, [1980, 0])
c.n("Préparer la lettre", 'n8n-nodes-base.code', CODEV, code('w1c/preparer_decoupage.js', ['outils', 'lecture', 'lettre'], True), [1980, 200])
c.n("Demander à Albert ?", 'n8n-nodes-base.if', IFV, si('={{ $json.demander }}', 'vrai'), [2200, 200])
c.n("Découper avec Albert", 'n8n-nodes-base.httpRequest', HTTPV,
    {'method': 'POST', 'url': '={{ ' + RC + '.albert }}/chat/completions', 'authentication': 'genericCredentialType', 'genericAuthType': 'httpHeaderAuth',
     'sendBody': True, 'contentType': 'json', 'specifyBody': 'json', 'jsonBody': '={{ JSON.stringify($json.corps) }}', 'options': {'timeout': 240000}},
    [2420, 100], **dict(TOL, credentials={'httpHeaderAuth': {'id': '', 'name': 'Albert API'}}, retryOnFail=True, maxTries=4, waitBetweenTries=5000))
c.n("Lire le découpage", 'n8n-nodes-base.code', CODEV, code('w1c/lire_decoupage.js', ['outils', 'lettre'], True), [2640, 200])
c.n("Vraies adresses à chercher ?", 'n8n-nodes-base.if', IFV, si('={{ $json.suivre }}', 'vrai'), [2860, 200])
c.n("Liens à suivre", 'n8n-nodes-base.code', CODEV, code('w1c/liens_a_suivre.js'), [3080, 100])
suivre = site('={{ $json.lien }}', '={{ ' + RC + '.agent_http }}', delai=15000)
suivre['options']['redirect'] = {'redirect': {'followRedirects': False}}  # on lit seulement l'adresse vers laquelle le lien renvoie
suivre['options']['response']['response']['neverError'] = True
suivre['options']['batching'] = {'batch': {'batchSize': 1, 'batchInterval': 500}}
c.n("Suivre le lien", 'n8n-nodes-base.httpRequest', HTTPV, suivre, [3300, 100], **TOL)
c.n("Articles de la lettre", 'n8n-nodes-base.code', CODEV, code('w1c/articles_de_la_lettre.js', ['outils', 'lettre']), [3520, 200])
c.n("Préparer la recherche", 'n8n-nodes-base.code', CODEV, code('w1/preparer_recherche.js', noms=COMME_W1), [3740, 200])
p, x = grist('GET', '/tables/Liens_vus/records', RC, requete=[('filter', '={{ $json.filtre }}'), ('limit', '={{ $json.limite }}')], retry=True)
c.n("Chercher dans Liens_vus", 'n8n-nodes-base.httpRequest', HTTPV, p, [3960, 200], **x)
c.n("Trier", 'n8n-nodes-base.code', CODEV, code('w1/trier.js', ['outils', 'lecture', 'extraction'], noms=COMME_W1), [4180, 200])
p, x = grist('POST', '/apply', RC, corps='={{ JSON.stringify($json.actions) }}')
c.n("Créer liens, fiches et journal", 'n8n-nodes-base.httpRequest', HTTPV, p, [4400, 200], **x)
c.n("Fiches créées", 'n8n-nodes-base.code', CODEV, code('w1/fiches_creees.js', ['outils']), [4620, 200])
c.n("Rattacher ?", 'n8n-nodes-base.if', IFV, si('={{ $json.actions2.length }}', 'positif'), [4840, 200])
p, x = grist('POST', '/apply', RC, corps='={{ JSON.stringify($json.actions2) }}')
c.n("Rattacher les liens aux fiches", 'n8n-nodes-base.httpRequest', HTTPV, p, [5060, 100], **x)
c.n("Préparer la lecture", 'n8n-nodes-base.code', CODEV, code('w1/preparer_lecture.js', noms=COMME_W1), [5280, 200])
c.n("Lire les articles ?", 'n8n-nodes-base.if', IFV, si('={{ $json.lire }}', 'vrai'), [5500, 200])
c.n("Lire les articles (W1a)", 'n8n-nodes-base.executeWorkflow', 1.2, appel('W1a · Lecture des articles'), [5720, 100], alwaysOutputData=True, onError='continueRegularOutput')
for s_, d_, o in [("Nouvelles lettres", "Mails reçus", 0), ("Flux RSS d'Outlook", "Mails reçus", 0), ("Mails reçus", "Réglages", 0), ("Réglages", "Lire la configuration", 0), ("Lire la configuration", "Configuration", 0),
                  ("Configuration", "Lire les sources", 0), ("Lire les sources", "Lire les fiches récentes", 0), ("Lire les fiches récentes", "Reconnaître la source", 0),
                  ("Reconnaître la source", "Lettre d'une source ?", 0), ("Lettre d'une source ?", "Une lettre à la fois", 0), ("Lettre d'une source ?", "Mails ignorés", 1),
                  ("Une lettre à la fois", "Fin des lettres", 0), ("Une lettre à la fois", "Préparer la lettre", 1), ("Préparer la lettre", "Demander à Albert ?", 0),
                  ("Demander à Albert ?", "Découper avec Albert", 0), ("Demander à Albert ?", "Lire le découpage", 1), ("Découper avec Albert", "Lire le découpage", 0),
                  ("Lire le découpage", "Vraies adresses à chercher ?", 0), ("Vraies adresses à chercher ?", "Liens à suivre", 0), ("Vraies adresses à chercher ?", "Articles de la lettre", 1),
                  ("Liens à suivre", "Suivre le lien", 0), ("Suivre le lien", "Articles de la lettre", 0), ("Articles de la lettre", "Préparer la recherche", 0),
                  ("Préparer la recherche", "Chercher dans Liens_vus", 0), ("Chercher dans Liens_vus", "Trier", 0), ("Trier", "Créer liens, fiches et journal", 0),
                  ("Créer liens, fiches et journal", "Fiches créées", 0), ("Fiches créées", "Rattacher ?", 0), ("Rattacher ?", "Rattacher les liens aux fiches", 0),
                  ("Rattacher ?", "Préparer la lecture", 1), ("Rattacher les liens aux fiches", "Préparer la lecture", 0), ("Préparer la lecture", "Lire les articles ?", 0),
                  ("Lire les articles ?", "Lire les articles (W1a)", 0), ("Lire les articles ?", "Une lettre à la fois", 1), ("Lire les articles (W1a)", "Une lettre à la fois", 0)]:
    c.lie(s_, d_, o)

out = R
out.mkdir(exist_ok=True)
if 'W1' in CIBLES: (out / 'W1a_Lecture_des_articles.json').write_text(json.dumps(a.json({'executionOrder': 'v1', 'timezone': 'Europe/Paris', 'callerPolicy': 'workflowsFromSameOwner'}), ensure_ascii=False, indent=2))
if 'W1' in CIBLES: (out / 'W1_Collecte.json').write_text(json.dumps(w.json({'executionOrder': 'v1', 'timezone': 'Europe/Paris'}), ensure_ascii=False, indent=2))
if 'W1b' in CIBLES: (out / 'W1b_Prequalification_Albert.json').write_text(json.dumps(b.json({'executionOrder': 'v1', 'timezone': 'Europe/Paris'}), ensure_ascii=False, indent=2))
if 'W1c' in CIBLES: (out / 'W1c_Lecture_des_lettres.json').write_text(json.dumps(c.json({'executionOrder': 'v1', 'timezone': 'Europe/Paris'}), ensure_ascii=False, indent=2))
if 'W2' in CIBLES: (out / 'W2_Decouverte_des_sources.json').write_text(json.dumps(d.json({'executionOrder': 'v1', 'timezone': 'Europe/Paris'}), ensure_ascii=False, indent=2))
print(len(a.nodes), 'nœuds W1a ;', len(w.nodes), 'nœuds W1 ;', len(b.nodes), 'nœuds W1b ;', len(c.nodes), 'nœuds W1c ;', len(d.nodes), 'nœuds W2')
