#!/usr/bin/env python3
"""Build the real static weighted MathOverflow graph; standard library only."""
from array import array
import base64
from collections import Counter, deque
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data' / 'graphs'
URL = 'https://snap.stanford.edu/data/sx-mathoverflow.txt.gz'


def utc(timestamp):
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat()


def histogram(values):
    counts = Counter(values)
    bins, lo = [], 1
    while lo <= max(counts, default=0):
        hi = lo * 2
        bins.append(dict(label=str(lo) if lo == hi - 1 else f'{lo}–{hi - 1}',
                         lo=lo, hi=hi, count=sum(v for k, v in counts.items() if lo <= k < hi)))
        lo = hi
    return bins


def main():
    started = time.perf_counter()
    path = DATA / 'raw' / 'sx-mathoverflow.txt.gz'
    path.parent.mkdir(parents=True, exist_ok=True)
    download_seconds = 0.0
    if not path.exists():
        download_started = time.perf_counter()
        subprocess.run(['curl', '--fail', '--location', '--silent', '--show-error', URL, '-o', str(path)], check=True)
        download_seconds = time.perf_counter() - download_started
    processing_started = time.perf_counter()
    vertices, directed, frequency = set(), set(), Counter()
    rows = loops = 0
    first, last, examples = None, None, []
    with gzip.open(path, 'rt') as source:
        for line in source:
            if not line.strip() or line.startswith('#'):
                continue
            fields = line.split()
            if len(fields) != 3:
                raise ValueError('Expected SRC DST UNIXTS: ' + line[:100])
            u, v, timestamp = map(int, fields)
            if min(u, v, timestamp) < 0:
                raise ValueError('Negative source data field')
            rows += 1
            vertices.update((u, v))
            directed.add((u, v))
            first = timestamp if first is None else min(first, timestamp)
            last = timestamp if last is None else max(last, timestamp)
            if len(examples) < 6:
                examples.append(dict(source=u, destination=v, timestamp=timestamp, utc=utc(timestamp)))
            if u == v:
                loops += 1
            else:
                frequency[min(u, v), max(u, v)] += 1
    # Published statistics act as an independent check on the downloaded file.
    assert (len(vertices), rows, len(directed)) == (24818, 506550, 239978)
    adj = {v: [] for v in sorted(vertices)}
    for u, v in sorted(frequency):
        adj[u].append(v)
        adj[v].append(u)
    unseen = set(vertices)
    components = []
    for start in sorted(vertices):
        if start not in unseen:
            continue
        unseen.remove(start)
        queue, component = deque([start]), []
        while queue:
            v = queue.popleft()
            component.append(v)
            for u in adj[v]:
                if u in unseen:
                    unseen.remove(u)
                    queue.append(u)
        components.append(component)
    ids = sorted(max(components, key=len))
    index = {v: i for i, v in enumerate(ids)}
    selected = [(index[u], index[v], count) for (u, v), count in sorted(frequency.items()) if u in index and v in index]
    n, m = len(ids), len(selected)
    binary = bytearray(struct.pack('<4I', 0x4d4f5631, n, m, 1))
    for values in (ids, [e[0] for e in selected], [e[1] for e in selected], [e[2] for e in selected]):
        column = array('I', values)
        assert column.itemsize == 4
        if sys.byteorder != 'little':
            column.byteswap()
        binary.extend(column.tobytes())
    (DATA / 'mathoverflow.bin').write_bytes(binary)
    (DATA / 'mathoverflow-fallback.js').write_text('/* On-demand file:// fallback; never loaded initially. */\n'
        'globalThis.MATHOVERFLOW_BASE64="' + base64.b64encode(binary).decode('ascii') + '";\n')
    degrees = [len(adj[v]) for v in ids]
    frequencies = [e[2] for e in selected]
    metadata = dict(schemaVersion=1, dataset='sx-mathoverflow', title='Stanford SNAP · MathOverflow',
        source='https://snap.stanford.edu/data/sx-mathoverflow.html', download=URL,
        citation='A. Paranjape, A. R. Benson, J. Leskovec. Motifs in Temporal Networks. WSDM, 2017.',
        sourceSha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        binarySha256=hashlib.sha256(binary).hexdigest(), binaryBytes=len(binary),
        version='mathoverflow-static-frequency-v1',
        original=dict(vertices=len(vertices), temporalInteractions=rows, uniqueDirectedEdges=len(directed),
                      firstTimestamp=first, lastTimestamp=last, firstUTC=utc(first), lastUTC=utc(last),
                      exactSpanDays=(last-first)/86400, publishedSpanDays=2350),
        preprocessing=dict(removedSelfLoops=loops, retainedInteractions=rows-loops,
            uniqueUndirectedEdges=len(frequency), mergedInteractions=rows-loops-len(frequency),
            vertices=len(vertices), components=len(components), componentSizes=sorted(map(len, components), reverse=True),
            lccVertices=n, lccEdges=m, lccInteractions=sum(frequencies),
            excludedVertices=len(vertices)-n, excludedEdges=len(frequency)-m,
            interactionConservation=sum(frequency.values()) == rows-loops),
        lcc=dict(minDegree=min(degrees), maxDegree=max(degrees), meanDegree=sum(degrees)/n,
                 minFrequency=min(frequencies), maxFrequency=max(frequencies),
                 density=2*m/(n*(n-1))), examples=examples,
        degreeHistogram=histogram(degrees), frequencyHistogram=histogram(frequencies),
        downloadSeconds=download_seconds, preprocessingSeconds=time.perf_counter()-processing_started,
        totalScriptSeconds=time.perf_counter()-started,
        generatedAt=datetime.now(timezone.utc).isoformat())
    (DATA / 'mathoverflow-meta.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2)+'\n')
    (DATA / 'mathoverflow-meta.js').write_text('globalThis.MATHOVERFLOW_META='+json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+';\n')
    print(json.dumps(dict(original=metadata['original'], preprocessing=metadata['preprocessing'],
                         sha256=metadata['sourceSha256'], binaryBytes=len(binary)), indent=2))


if __name__ == '__main__':
    main()
