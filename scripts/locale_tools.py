"""Helpers for writing locale JSON: flat dotted keys -> nested JSON files (apps/web/src/i18n/locales/<lang>/<file>.json)."""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web', 'src', 'i18n', 'locales')

def nest(flat):
    out = {}
    for k, v in flat.items():
        cur = out
        parts = k.split('.')
        for p in parts[:-1]:
            cur = cur.setdefault(p, {})
        cur[parts[-1]] = v
    return out

def write(lang, name, flat):
    d = os.path.join(ROOT, lang)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, name + '.json'), 'w', encoding='utf-8') as f:
        json.dump(nest(flat), f, ensure_ascii=False, indent=2)
        f.write('\n')
