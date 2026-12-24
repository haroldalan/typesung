#!/usr/bin/env python3
"""python3 -I tools/score/score.py <outDir> [other outDir]: one table for all videos, the same measures for each.

Every measure is a share of the time words are up, judged on the bare film by Apple's detectors (see.swift), not by the extension's own eyes.
  face    a word in front lies on a face at least a tenth of the frame high
  text    words lie on writing that is in the film itself (our letters only)
  hidden  at least half of a word is behind somebody
  small   letters set at less than 5.6% of the frame, so capitals of about 4% (YouTube's own captions: about 3.5%)
  jumps   words that were up and moved by more than 4% of the frame's width between two looks, a minute
A stretch FAILS a measure over the limits below. Videos held back are counted, never named.
A film with lyrics of its own (our letters only) is told by lines of ours that can be read in it: the viewer has them twice, and the moment
the film shows a line says whether ours is in time. Most films say nothing of the kind: for them the timing is NOT measured."""
import difflib, json, os, re, sys, statistics as st
LIMIT = {'face': 0.05, 'text': 0.10, 'hidden': 0.20, 'small': 0.50, 'jumps': 0.0}
ROOT = os.path.dirname(os.path.abspath(__file__))
songs = json.load(open(os.path.join(ROOT, 'songs.json')))
read = lambda p: json.load(open(p)) if os.path.exists(p) else None
meet = lambda a, b: max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])) * max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))

def inner(f): return [f[0] + f[2] * .1, f[1] + f[3] * .1, f[2] * .8, f[3] * .8]
def covered(people, w, W=64, H=36):
    n = hit = 0
    for i in range(12):
        for j in range(3):
            x, y = int((w[0] + w[2] * (i + .5) / 12) * W), int((w[1] + w[3] * (j + .5) / 3) * H); n += 1
            if 0 <= x < W and 0 <= y < H: hit += people[y * W + x] == '1'
    return hit / n

def judge(notes, seen):
    """What one showing of one stretch did."""
    # Writing is letters that are read twice running in one place: knives and fences are read once.
    real = lambda q: sum(c.isalnum() for c in q[4]) >= max(4, 0.7 * len(q[4]))
    at = [i for i, s in enumerate(seen) if 'text' in s]; lines = {i: [q for q in seen[i]['text'] if real(q)] for i in at}
    held = {i: [q for q in lines[i] if any(j in lines and any(meet(q, p) > 0.4 * q[2] * q[3] for p in lines[j]) for j in (at[k - 1] if k else -1, at[k + 1] if k + 1 < len(at) else -1))] for k, i in enumerate(at)}
    texts = [held[max((j for j in at if j <= i), default=at[0])] if at else [] for i in range(len(seen))]
    # One picture all through: it is not shown, words stand on colours taken from it.
    still = st.mode(s['people'] for s in seen); still = sum(sum(a != b for a, b in zip(s['people'], still)) < 12 for s in seen) > 0.95 * len(seen) and '1' in still
    up = dict(face=0, text=0, hidden=0, small=0); words = looks = jumps = 0; before, high, worst = {}, [], []
    for n in notes:
        i = min(range(len(seen)), key=lambda k: abs(seen[k]['t'] - n['film']))
        if abs(seen[i]['t'] - n['film']) > 0.16: continue
        looks += 1; now = {}
        if not n['words']: before = {}; continue
        words += 1; hit = dict.fromkeys(up, False)
        for id_, x, y, w, h, tall, deep in n['words']:
            b = [x, y, w, h]; now[id_] = b; high.append(tall); front = deep < 0.5; area = max(1e-6, w * h)
            if front and not still and any(f[3] >= 0.1 and meet(b, inner(f)) > min(0.25 * area, 0.12 * f[2] * f[3]) for f in seen[i]['faces']): hit['face'] = True
            if any(meet(b, q) > 0.25 * min(area, q[2] * q[3]) for q in texts[i]): hit['text'] = True
            if not front and covered(seen[i]['people'], b) >= 0.5: hit['hidden'] = True
            if id_ in before and abs(before[id_][0] + before[id_][2] / 2 - x - w / 2) > 0.04: jumps += 1
        if st.median(t[5] for t in n['words']) < 0.056: hit['small'] = True
        for k in up: up[k] += hit[k]
        if hit['face'] or hit['text']: worst.append((round(n['film'], 1), 'face' if hit['face'] else 'text'))
        before = now
    if not words: return None
    span = max(1, notes[-1]['film'] - notes[0]['film'])
    return {**{k: v / words for k, v in up.items()}, 'jumps': jumps * 60 / span, 'filled': words / max(1, looks), 'high': st.median(high), 'fps': st.median(n['fps'] for n in notes), 'plan': max(n['plan'] for n in notes), 'planned': notes[-1]['planned'] > notes[0]['planned'] or notes[0]['planned'] > 0, 'worst': worst}

flat = lambda t: re.sub(r'[^\w]', '', t.lower())
def own(find, seens):
    """Lines of ours that the film shows itself: how many, and how late the film is behind us, s."""
    found = next((k['answer'].get('found') for k in (find['kept'] or {}).values() if isinstance(k, dict) and 'answer' in k), None)
    late = {}
    for s in (s for seen in seens for s in seen if found and 'text' in s):
        for q in s['text']:
            a = flat(q[4]); same = [l for l in found['lines'] if len(a) >= 9 and difflib.SequenceMatcher(None, a, flat(l['text'])).ratio() > 0.6]
            if same: l = min(same, key=lambda l: abs(l['start'] - s['t'])); late.setdefault(l['start'], s['t'] - l['start'])
    return (len(late), round(st.median(late.values()), 1)) if len(late) >= 3 else None

def score(out):
    rows = []
    for s in songs:
        r = read(f'{out}/raw/{s["id"]}.json')
        if not r: continue
        got = {'song': s, 'find': r, 'turns': {1: [], 2: []}}
        for n in (0, 1):
            p, seen = read(f'{out}/play/{s["id"]}-{n}.json'), read(f'{out}/raw/{s["id"]}-{n}/seen.json')
            if p and seen:
                for t in (1, 2):
                    j = judge(p['turns'][t - 1], seen)
                    if j: got['turns'][t].append({**j, 'n': n})
        got['own'] = own(r, [x for x in (read(f'{out}/raw/{s["id"]}-{n}/seen.json') for n in (0, 1)) if x])
        rows.append(got)
    return rows

def show(rows, name):
    print(f'\n== {name}: {len(rows)} videos')
    if not rows: return
    up, by = sum(r['find']['up'] for r in rows), sum(r['find']['offered'] for r in rows)
    print(f'words come up by themselves {up}/{len(rows)}, only offered by ear {by}, nothing at all {len(rows) - up - by}')
    for t, label in ((1, 'first watch'), (2, 'replay')):
        js = [j for r in rows for j in r['turns'][t]]
        if js: print(f'{label:12} {len(js):3} stretches, share that fails: ' + '  '.join(f'{k} {sum(j[k] > LIMIT[k] for j in js) / len(js):.0%}' for k in LIMIT) + f'  | capitals about {st.median(j["high"] for j in js) * 0.71:.1%} of frame, words up {st.median(j["filled"] for j in js):.0%}, fps median {st.median(j["fps"] for j in js):.0f}, worst {min(j["fps"] for j in js):.0f}')

if __name__ == '__main__':
    for out in sys.argv[1:]:
        rows = score(out); known = [r for r in rows if r['song']['kind'] == 'known']; new = [r for r in rows if r['song']['kind'] != 'known']; seen = [r for r in new if not r['song']['held']]
        print(f'#### {out}')
        for r in seen + known:
            f = r['find']; print(f'{r["song"]["id"]} {r["song"]["kind"][:20]:20} ' + (f'up {f["fit"]}' if f['up'] else 'BY EAR' if f['offered'] else f'none: {f["why"] or f["wrong"]}')[:34].ljust(34), end='')
            for t in (1, 2): print(' | ' + (' ; '.join(' '.join(f'{k}{j[k]:.0%}' if k != 'jumps' else f'{k}{j[k]:.0f}' for k in LIMIT if j[k] > LIMIT[k]) or 'clean' for j in r['turns'][t]) or '-'), end='')
            print(f'  | FILM HAS ITS OWN LYRICS: {r["own"][0]} lines seen, {r["own"][1]:+} s behind ours' if r['own'] else '')
        show(seen, 'open videos'); show([r for r in new if r['song']['held']], 'held back'); show(known, 'songs it was made with')
