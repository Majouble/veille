"""Vérifie le schéma de l'administration : syntaxe Python des formules Grist et des conditions des règles d'accès,
colonnes citées par les formules ($Colonne) et par les règles (rec., newRec.). Lancer : node -e ... | python3 tests/schema.test.py
(voir tests/README) ou python3 tests/schema.test.py <schema.json>."""
import ast, json, re, sys, textwrap
s = json.load(open(sys.argv[1]))
tables = {t['id']: {c['id']: c for c in t['colonnes']} for t in s['TABLES']}
ok = ko = 0
def verif(cond, msg):
    global ok, ko
    if cond: ok += 1
    else: ko += 1; print('ÉCHEC', msg)
def corps(f):
    # Grist : une formule est le corps d'une fonction ; la dernière expression est renvoyée
    return 'def _f():\n' + textwrap.indent(f.replace('$', 'rec.'), '  ')
for t, cols in tables.items():
    for c in cols.values():
        for cle in ('formule', 'initiale'):
            f = c.get(cle)
            if not f: continue
            try: ast.parse(corps(f)); verif(True, '')
            except SyntaxError as e: verif(False, f'{t}.{c["id"]} : syntaxe ({e})')
            for ref in re.findall(r'\$([A-Za-z_][A-Za-z0-9_]*)', f):
                verif(ref in cols or ref == 'id', f'{t}.{c["id"]} cite ${ref}, absent de {t}')
            for table, col in re.findall(r'\b([A-Z][A-Za-z_]+)\.lookup(?:Records|One)\(([A-Za-z_]+)=', f):
                verif(table in tables and col in tables[table], f'{t}.{c["id"]} : {table}.{col} inconnu')
        if c.get('declencheur'): verif(c['declencheur'] in cols, f'{t}.{c["id"]} : déclencheur {c["declencheur"]} absent')
        m = re.match(r'(Ref|RefList):(.+)', c['type'])
        if m: verif(m.group(2) in tables, f'{t}.{c["id"]} : table {m.group(2)} inconnue')
for e in s['REGLES']:
    t = e['table']
    if t != '*': verif(t in tables, f'règles : table {t} inconnue')
    if e['colonnes'] != '*':
        for col in e['colonnes'].split(','): verif(col in tables[t], f'règles : colonne {t}.{col} inconnue')
    for formule, droits, memo in e['regles']:
        verif(bool(formule.strip()), f'{t} : condition vide (Grist la refuse)')
        try: ast.parse(formule, mode='eval'); verif(True, '')
        except SyntaxError as err: verif(False, f'{t} : condition illisible {formule} ({err})')
        verif(re.fullmatch(r'([+-][CRUDS]+)+', droits) is not None, f'{t} : droits {droits}')
        for col in re.findall(r'\b(?:rec|newRec)\.([A-Za-z_]+)', formule):
            verif(t != '*' and col in tables[t], f'{t} : la règle « {memo} » cite {col}, absent de la table')
        for col in re.findall(r'\buser\.Agent\.([A-Za-z_]+)', formule):
            verif(col in tables['Agents'], f'{t} : user.Agent.{col} absent de Agents')
print(ok, 'réussis,', ko, 'échecs')
