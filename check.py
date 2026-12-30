# SPDX-License-Identifier: AGPL-3.0-or-later
from restore import *
import pymupdf as pdf
idx=root/'daily.json'
data=json.loads(idx.read_bytes())
basePapers=[x for x in json.loads((root/'catalog.json').read_bytes())['articles'] if x.get('paper')]
seen={a['doi'].lower() for a in basePapers}
editorial=json.loads(Path('editorial.json').read_bytes())
for a in data['articles'][:]:
    doi=a['doi']
    if doi in editorial['exclude']:
        for path in paths(a):(root/path).unlink()
        data['articles'].remove(a)
        continue
    if doi in editorial['titles']:
        a['localizedTitle']=a['localized']['title']=editorial['titles'][doi]
        a['pinned']=True
    if doi in editorial['summaries']:a['localizedSummary']=editorial['summaries'][doi]
size=sum(f.stat().st_size for f in root.rglob('*') if f.is_file())
# Preserve seed articles. Old additions remain available through the publisher DOI.
seed=json.loads((root/'seed.json').read_bytes())
for a in sorted(data['articles'][:],key=lambda x:x['publishedAt']):
    if size<710000000:break
    if a['paper'] in seed or a.get('pinned'):continue
    for path in paths(a):
        size-=(root/path).stat().st_size
        (root/path).unlink()
    data['articles'].remove(a)
assert size<810000000
for a in data['articles']:
    assert a['doi'].lower() not in seen
    seen.add(a['doi'].lower())
    titles={'10.3390/mi17111353':'Eletroerosão a fio assistida por computador para fabricar microssupercapacitores assimétricos em espiral de Mo@CoO//MoOₓ','10.3390/ma19224816':'Parâmetros de corte no fresamento de cerâmica de alumina com assistência ultrassônica para produzir canais estreitos'}
    if a['doi'] in titles:a['localizedTitle']=a['localized']['title']=titles[a['doi']]
    assert a['license']=='CC BY 4.0' and a['rightsVerified'] and a['pages']>=4 and '▁' not in str(a)
    assert a['url']=='https://doi.org/'+a['doi']
    for path in paths(a):
        f=root/path
        if path.endswith('.pdf'):
            with pdf.open(f) as doc:
                assert len(doc)==(a['translatedPages'] if '-pt.pdf' in path else a['pages'])
                assert not doc.needs_pass and not doc.embfile_count()
                if '-pt.pdf' in path:assert all('▁' not in doc[i].get_text() for i in range(0,len(doc),2))
        else:
            text=json.loads(f.read_bytes())
            assert len(text['content'])>4000 and (not a.get('localized') or len(text['translated'])>3000)
        if a['paper'] not in seed:
            (archive/'papers').mkdir(parents=True,exist_ok=True)
            shutil.copyfile(f,archive/path)
retained={p for a in data['articles'] for p in paths(a)}
for p in (archive/'papers').glob('j*'):
    if 'papers/'+p.name not in retained:p.unlink()
data['articles'].sort(key=lambda a:a['publishedAt'],reverse=True)
idx.write_text(json.dumps(data,ensure_ascii=False,indent=1),'utf8')
print('Artigos:',len(seen),'páginas originais:',sum(a['pages'] for a in data['articles']+basePapers),'bytes:',size)
