"""Apply an index-aligned translation file (N|text lines, lists joined by ';;') to the core key set -> locale JSON files.
Usage: python3 apply_translation.py <lang> <core.json> <file1> [file2 ...]
Validates that every {{placeholder}} of the English source survives, and reports missing indices."""
import json, re, sys
from locale_tools import write
lang, corefile, *files = sys.argv[1:]
core = json.load(open(corefile))
tr = {}
for f in files:
    for line in open(f, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip(): continue
        n, _, text = line.partition('|')
        tr[int(n)] = text
missing = [i for i in range(len(core)) if i not in tr]
ph = lambda s: sorted(re.findall(r'\{\{\w+\}\}', s))
bad = []
buckets = {}
for i, (k, en) in enumerate(core):
    if i not in tr: continue
    val = tr[i].split(';;') if isinstance(en, list) else tr[i]
    src = ' '.join(en) if isinstance(en, list) else en
    if ph(src) != ph(' '.join(val) if isinstance(val, list) else val): bad.append((i, k))
    top = k.split('.')[0]
    file = 'common' if top in {'common','nav','brand','units','validation','errors','notify','lang','voice','status','pickupFlow','biomass'} else 'scan' if top == 'scan' else 'public' if top in {'landing','auth','role'} else 'seller'
    buckets.setdefault(file, {})[k] = val
print('translated', len(tr), 'of', len(core), '| missing', missing[:20], '| placeholder mismatches', bad)
if '--dry' not in sys.argv:
    for file, flat in buckets.items(): write(lang, file, flat)
