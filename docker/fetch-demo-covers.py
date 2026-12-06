#!/usr/bin/env python3
"""Download public-domain (CC0) paintings from The Metropolitan Museum of Art Open
Access API as demo book covers, session covers and avatars for the local demo content.

Output: Client/public/dev-covers/ (git-ignored). Existing files are kept, so it is
safe to run repeatedly. Standard library only. Local development use only."""
import json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
OUT = os.path.join(ROOT, 'Client', 'public', 'dev-covers')
API = 'https://collectionapi.metmuseum.org/public/collection/v1/objects/'
HEADERS = {'User-Agent': 'betik-local-demo/1.0 (local development script)'}

# file name -> Met object id (all verified isPublicDomain at download time)
IMAGES = {
    # digital book covers
    'limanin-sisi': 13245, 'kis-mektuplari': 437686, 'ucuncu-kat': 437406, 'mars': 436535,
    'fener': 11127, 'masallar': 435971, 'yarim-okuma': 13210, 'agustos-yagmuru': 438616,
    'yildizsiz-sehir': 437654, 'piyano': 459112,
    # printed catalog covers
    'p-utu': 436174, 'p-banyo': 459110, 'p-servante': 437437, 'p-collie': 12475,
    'p-sakayik': 436961, 'p-maria': 438821, 'p-tahiti': 436451, 'p-uyuyan': 437878,
    'p-alegori': 437877, 'p-anne': 435977, 'p-matador': 436960, 'p-lavta': 437880,
    # session covers
    's-zeytin': 437998, 's-cayir': 437683, 's-deniz': 436005, 's-balikci': 436012,
    's-gri': 438015, 's-bugday': 437097,
    # avatars
    'a-bernier': 437424, 'a-suzanne': 436957, 'a-breyer': 436000,
    'a-lemaistre': 435961, 'a-titus': 437420, 'a-scriverius': 436619,
    'a-promayet': 436008, 'a-dihau': 436150,
}

def get(url, binary=False):
    request = urllib.request.Request(url, headers=HEADERS)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                data = response.read()
                return data if binary else json.loads(data)
        except Exception:
            if attempt == 3:
                raise
            time.sleep(1.5 * (attempt + 1))

def main():
    os.makedirs(OUT, exist_ok=True)
    credits, missing = [], []
    for key, object_id in IMAGES.items():
        target = os.path.join(OUT, key + '.jpg')
        meta = get(API + str(object_id))
        if not meta.get('isPublicDomain') or not meta.get('primaryImageSmall'):
            print('SKIP (not public domain / no image):', key, object_id, file=sys.stderr)
            missing.append(key)
            continue
        credits.append('- `%s.jpg` — %s, %s (%s). %s' % (
            key, meta['title'], meta.get('artistDisplayName') or 'Unknown', meta.get('objectDate') or 'n.d.', meta['objectURL']))
        if os.path.exists(target) and os.path.getsize(target) > 1000:
            continue
        with open(target, 'wb') as handle:
            handle.write(get(meta['primaryImageSmall'], binary=True))
        print('ok', key)
        time.sleep(0.3)
    with open(os.path.join(OUT, 'CREDITS.md'), 'w', encoding='utf-8') as handle:
        handle.write('# Demo images\n\nPublic-domain (CC0) paintings from The Metropolitan Museum of Art '
                     'Open Access (https://www.metmuseum.org/about-the-met/policies-and-documents/open-access). '
                     'Local development only; not committed.\n\n' + '\n'.join(credits) + '\n')
    print('done:', len(credits), 'images;', len(missing), 'skipped')
    return 1 if missing else 0

if __name__ == '__main__':
    sys.exit(main())
