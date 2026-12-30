from publish import *
from restore import paths
import publish
area=sys.argv[1]
topics=['Energia eólica','Rolamentos e transmissões','Transferência de calor','Manufatura aditiva','Soldagem','Usinagem','Bombas e cavitação','Aerodinâmica','Fadiga e fratura','Robótica','Motores e veículos','Vibrações','Metamateriais','Tribologia','Energia térmica','Pesquisa brasileira']
pool=json.loads(Path('selecao.json').read_bytes())[area]
result=Path('result')
(result/'papers').mkdir(parents=True,exist_ok=True)
publish.folder=result/'papers'
publish.idx=result/('index'+area+'.json')
items.clear()
try:
    live=requests.get('https://diego08av.github.io/folio-mecanica/daily.json',timeout=40).json()
    known.update(a['doi'].lower() for a in live['articles'])
except Exception:pass
init()
for x in pool:
    if len(items)>=11:break
    if x['doi'].lower() in known or x['license']!='cc by':continue
    try:
        pull(('en',x,x['pmcid']))
        slug='j'+hashlib.sha256(x['doi'].lower().encode()).hexdigest()[:15]
        if not (cache/(slug+'.json')).exists():continue
        a=json.loads((cache/(slug+'.json')).read_bytes())
        a['topic']=topics[int(area)]
        a['title']=BeautifulSoup(html.unescape(a['title']),'html.parser').get_text()
        src=cache/(slug+'.pdf')
        with fitz.open(src) as doc:
            if doc.embfile_count() or len(doc)>32:continue
            if src.stat().st_size>1350000:
                doc.rewrite_images(dpi_threshold=170,dpi_target=145,quality=79)
                b=doc.tobytes(garbage=4,deflate=True,use_objstms=1)
            else:b=None
        if b and len(b)<src.stat().st_size:src.write_bytes(b)
        if src.stat().st_size>2450000:continue
        export(a)
        a['changesNotice']+=' Imagens podem ter resolução reduzida. Consulte a edição da revista pelo DOI.'
        if sum((result/f).stat().st_size for f in paths(a))>5200000:items.remove(a)
    except Exception as e:print('Ignorado',str(e)[:140])
retained={f for a in items for f in paths(a)}
for f in publish.folder.glob('j*'):
    if 'papers/'+f.name not in retained:f.unlink()
save()
print('Área',area,len(items))