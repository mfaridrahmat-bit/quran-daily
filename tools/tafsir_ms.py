"""Helpers for the Malay (AI-translated) Ibn Kathir tafsir files in tafsir-ms/.

Source text: Tafsir Ibn Kathir (abridged, English) as published in the
spa5k/tafsir_api dataset on GitHub (originally from Quran.com / QUL).

Workflow for one verse S:A
  1. python3 tools/tafsir_ms.py prep S:A WORKDIR
       -> WORKDIR/S_A.src.txt : English paragraphs, numbered "### n".
          Arabic is replaced by markers like [[1]] so it is never retyped.
          Paragraphs that are Arabic only are listed as "### n AR" and need no translation.
  2. Write WORKDIR/S_A.ms.txt with the same "### n" headings (skip AR ones),
     translating each paragraph into Bahasa Melayu and keeping every [[k]] marker.
  3. python3 tools/tafsir_ms.py build S:A WORKDIR
       -> tafsir-ms/S_A.json (markers restored to the original Arabic).
     The build fails if a paragraph or marker is missing.
"""
import json, os, re, sys, urllib.request, datetime

SRC = 'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/en-tafisr-ibn-kathir/{s}/{a}.json'
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'tafsir-ms')

AR = '؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿'
AR_RUN = re.compile(f'[{AR}](?:[{AR}\\s\\-–—«»()\\[\\],.:!?؛،"\']*[{AR}])?[»)]?')
LATIN = re.compile('[A-Za-z]')


def parse_key(k):
    s, a = k.split(':')
    return int(s), int(a)


def paragraphs(s, a):
    with urllib.request.urlopen(SRC.format(s=s, a=a)) as r:
        text = json.load(r)['text']
    return [p.strip() for p in re.split(r'\n\s*\n', text) if p.strip()]


def mask(p):
    runs = []
    def sub(m):
        runs.append(m.group(0))
        return f'[[{len(runs)}]]'
    return AR_RUN.sub(sub, p), runs


def prep(key, work):
    s, a = parse_key(key)
    os.makedirs(work, exist_ok=True)
    paras = paragraphs(s, a)
    lines, meta = [], []
    for i, p in enumerate(paras, 1):
        if not LATIN.search(p):
            lines.append(f'### {i} AR\n')
            meta.append({'ar': True, 'text': p})
            continue
        masked, runs = mask(p)
        lines.append(f'### {i}\n{masked}\n')
        meta.append({'ar': False, 'runs': runs})
    with open(os.path.join(work, f'{s}_{a}.src.txt'), 'w') as f:
        f.write('\n'.join(lines))
    with open(os.path.join(work, f'{s}_{a}.meta.json'), 'w') as f:
        json.dump(meta, f, ensure_ascii=False)
    print(f'{key}: {len(paras)} paragraphs, '
          f'{sum(len(p) for p in paras)} chars -> {work}/{s}_{a}.src.txt')


def build(key, work):
    s, a = parse_key(key)
    meta = json.load(open(os.path.join(work, f'{s}_{a}.meta.json')))
    ms = open(os.path.join(work, f'{s}_{a}.ms.txt')).read()
    parts = {int(m.group(1)): m.group(2).strip()
             for m in re.finditer(r'^### (\d+)\s*\n(.*?)(?=^### \d+|\Z)', ms, re.S | re.M)}
    blocks, errors = [], []
    for i, m in enumerate(meta, 1):
        if m['ar']:
            blocks.append({'kind': 'ar', 'text': m['text']})
            continue
        t = parts.get(i)
        if not t:
            errors.append(f'paragraph {i} missing')
            continue
        for k, run in enumerate(m['runs'], 1):
            if f'[[{k}]]' not in t:
                errors.append(f'paragraph {i}: marker [[{k}]] missing')
            t = t.replace(f'[[{k}]]', run)
        if re.search(r'\[\[\d+\]\]', t):
            errors.append(f'paragraph {i}: unknown marker left')
        t = re.sub(r'\s*\n\s*', ' ', t)
        heading = len(t) < 110 and not t.startswith('(') and not re.search(r'[.:,;!?)"\'\]]$', t)
        blocks.append({'kind': 'h' if heading else 'p', 'text': t})
    if errors:
        sys.exit(f'{key}: ' + '; '.join(errors))
    os.makedirs(OUT, exist_ok=True)
    doc = {
        'ref': f'{s}:{a}',
        'source': 'Tafsir Ibn Kathir (abridged, English), via Quran.com / QUL',
        'translation': 'Terjemahan AI (Claude) ke Bahasa Melayu, bukan edisi rasmi',
        'generated': datetime.date.today().isoformat(),
        'blocks': blocks,
    }
    with open(os.path.join(OUT, f'{s}_{a}.json'), 'w') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print(f'{key}: wrote tafsir-ms/{s}_{a}.json ({len(blocks)} blocks)')


if __name__ == '__main__':
    cmd, key, work = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '/tmp/tafsir-work'
    {'prep': prep, 'build': build}[cmd](key, work)
