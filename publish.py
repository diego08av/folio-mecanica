# SPDX-License-Identifier: AGPL-3.0-or-later
from collect import *
import zipfile,math,shutil
MODEL=Path('../translate-en_pt-1_9')
def init():
    global sp,engine
    import sentencepiece,ctranslate2
    if not MODEL.exists():
        r=requests.get('https://argos-net.com/v1/translate-en_pt-1_9.argosmodel',timeout=120)
        r.raise_for_status()
        assert hashlib.sha256(r.content).hexdigest()=='0c5350a2fa5b923de1346edc0d42e08e38bab2e33cede3a0b9a48eb4281ad8a9'
        import io
        zipfile.ZipFile(io.BytesIO(r.content)).extractall('..')
    sp=sentencepiece.SentencePieceProcessor(model_file=str(MODEL/'sentencepiece.model'))
    engine=ctranslate2.Translator(str(MODEL/'model'),device='cpu',compute_type='int8',intra_threads=2)
def translate(lines):
    if 'engine' not in globals():init()
    tokens=[];index=[];result=[[] for _ in lines]
    for i,line in enumerate(lines):
        for sentence in re.split(r'(?<=[.!?]) +(?=[A-Z])',line):
            seq=sp.encode(sentence,out_type=str)
            while seq:
                n=min(len(seq),140)
                if n<len(seq):n=next((j for j in range(n,90,-1) if seq[j].startswith('▁')),n)
                tokens.append(seq[:n]);index.append(i);seq=seq[n:]
    batch=engine.translate_batch(tokens,max_batch_size=24,beam_size=2,max_decoding_length=240,no_repeat_ngram_size=6)
    for i,b in zip(index,batch):
        sentence=clean(''.join(b.hypotheses[0]).replace('▁',' '))
        if not sentence:raise ValueError('Tradução vazia')
        result[i].append(sentence)
    return [' '.join(line) for line in result]
def paragraphs(page):
    return [clean(re.sub(r'(?<=[a-z])-\n(?=[a-z])','',block[4])) for block in page.get_text('blocks') if block[6]==0 and clean(block[4])]
def export(a):
    slug=a['paper']
    src=cache/(slug+'.pdf')
    doc=fitz.open(src)
    en=a['language']=='EN'
    raw=[paragraphs(p) for p in doc]
    body='\n\n'.join(sum(raw,[]))
    title,summary=a['title'],a['summary']
    a.update(id='paper-'+slug,category='mechanical',url='https://doi.org/'+a['doi'],fullContent=True,allowTranslation=en,allowExport=True,rightsVerified=True,license='CC BY 4.0',licenseUrl=lic,policyUrl=lic,kind='Artigo científico',daily=True,minutes=max(3,round(len(body.split())/200)),changesNotice='Texto extraído do PDF. Consulte o original para conferir tabelas e fórmulas.'+(' Tradução automática Fólio com OPUS-MT, sem revisão dos autores.' if en else ''))
    content={'content':body}
    if en:
        print('Traduzindo',slug,len(body))
        title,summary=translate([title,summary])
        targets=[];positions=[];refs=False
        for i,page in enumerate(raw):
            for j,s in enumerate(page):
                if re.match(r'^References\b',s):refs=True
                if not refs and len(re.findall('[A-Za-z]{3,}',s))>=4 and not re.match('https?://|www[.]|©',s):
                    targets.append(s);positions.append((i,j))
        for (i,j),s in zip(positions,translate(targets)):raw[i][j]=s
        content['translated']='\n\n'.join(sum(raw,[]))
        a['localized']=dict(title=title,provenance='Tradução automática Fólio • OPUS-MT • sem revisão científica',url=a['url'])
        out=fitz.open()
        for i,page in enumerate(raw):
            p=out.new_page(width=610,height=860)
            p.insert_text((28,25),'FÓLIO    /    Tradução automática não revisada    /    '+a['doi']+'    /    '+str(i+1),fontsize=9)
            p.insert_text((28,842),'CC BY 4.0   |   OPUS-MT   |   Figuras, tabelas e equações na página original a seguir.',fontsize=9)
            blocks=('<h2>'+html.escape(title)+'</h2>' if i==0 else '')+''.join('<p>'+html.escape(t)+'</p>' for t in page)
            spare,scale=p.insert_htmlbox((28,38,582,825),blocks,css='body{font:12pt serif;line-height:1.24} p{margin:0 0 6pt}')
            if spare<0:raise ValueError('Layout')
            out.insert_pdf(doc,from_page=i,to_page=i)
        out.subset_fonts()
        out.save(folder/(slug+'-pt.pdf'),garbage=4,deflate=True)
        a['translatedPages']=len(out)
    a.update(localizedTitle=title,localizedSummary=summary)
    shutil.copyfile(src,folder/(slug+'.pdf'))
    (folder/(slug+'.json')).write_text(json.dumps(content,ensure_ascii=False),'utf8')
    items.append(a);known.add(a['doi'].lower())
    print('Publicado no índice',slug,title[:75])
    save()
def save():
    idx.write_text(json.dumps(dict(updatedAt=dt.datetime.now(dt.timezone.utc).isoformat(),articles=sorted(items,key=lambda x:x['publishedAt'],reverse=True)),ensure_ascii=False,indent=1),'utf8')
if __name__=='__main__':
    n=0
    candidates=sorted([json.loads(f.read_text()) for f in cache.glob('j*.json')],key=lambda x:x['publishedAt'],reverse=True)
    br=[x for x in candidates if x['country']=='Brasil' and x['language']=='EN']
    rest=[x for x in candidates if x['country']!='Brasil']
    for a in [x for x in candidates if x['language']=='PT']+br[:1]+rest+br[1:]:
        a['title']=BeautifulSoup(html.unescape(a['title']),'html.parser').get_text()
        if re.search('concrete|argamassa|madeira|concreto|edificaç',a['title'],re.I):continue
        if a['doi'].lower() in known:continue
        if a['language']=='EN':
            if n>=int(os.getenv('LIMIT','2')):continue
            n+=1
        if sum(f.stat().st_size for f in folder.iterdir())>780000000:raise RuntimeError('Revisar limite de armazenamento')
        export(a)
    save()
