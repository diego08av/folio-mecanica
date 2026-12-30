# SPDX-License-Identifier: AGPL-3.0-or-later
import os,re,datetime as dt,json,html,hashlib,time,sys
from pathlib import Path
from bs4 import BeautifulSoup
import requests,pymupdf as fitz
from concurrent.futures import ThreadPoolExecutor
today=dt.date.today()
folder=Path('site/papers')
folder.mkdir(parents=True,exist_ok=True)
cache=Path('../scratch')
cache.mkdir(exist_ok=True)
idx=Path('site/daily.json')
items=json.loads(idx.read_text('utf8'))['articles'] if idx.exists() else []
lic='https://creativecommons.org/licenses/by/4.0/'
known={x['doi'].lower() for x in items}|{x['doi'].lower() for x in json.loads(Path('site/catalog.json').read_text('utf8'))['articles'] if x.get('paper')}
known.update(d.lower() for d in json.loads(Path('editorial.json').read_bytes())['exclude'])
def fetch(u):
    if not re.match(r'https://(?:www.scielo.br|pmc-oa-opendata.s3.amazonaws.com)/',u):raise ValueError(u)
    with requests.get(u,timeout=(10,35),stream=True) as r:
        r.raise_for_status()
        b=bytearray()
        for part in r.iter_content(65536):
            b.extend(part)
            if len(b)>18000000:raise ValueError('size')
        return bytes(b)
def clean(s):return ' '.join(s.split())
def soup(url):return BeautifulSoup(fetch(url).decode('utf8'),'html.parser')
def brazil():
    for y in range(today.year,today.year-(4 if os.getenv('SEED') else 2),-1):
        for journal in ['si','rmat']:
            try:
                links=soup(f'https://www.scielo.br/j/{journal}/i/{y}.v{y-1995}/').select('a[href*="pdf&lang=pt"]')
                print(journal,y,len(links))
                for a in reversed(links):
                    t=a.find_parent('tr')
                    if not t:continue
                    if journal=='rmat' and not re.search(r'usinagem|solda|manufatura|metalúrg|liga de|aço|fadiga|propelente|torneamento|lubrifica|liga metálica|fresamento|tribol|motor|compósito|alumínio|corrosão|desgaste|fuel cell|atrito|superliga|fratura',(t.find('strong') or t).get_text(' ',strip=True),re.I):continue
                    if any(d in str(t).lower() for d in known):continue
                    yield ('br','https://www.scielo.br'+a['href'].split('?')[0],t.td.get('data-date',str(y)))
            except Exception as e:print(journal,y,str(e)[:120])
def world(br=False):
    q='OPEN_ACCESS:Y AND LICENSE:"cc by" AND (TITLE:"milling" OR TITLE:"machining" OR TITLE:"gearbox" OR TITLE:"welding" OR TITLE:"turbine" OR TITLE:"friction stir" OR TITLE:"rolling bearing" OR TITLE:"centrifugal pump" OR TITLE:"rotor dynamics" OR TITLE:"metal additive manufacturing") AND NOT TITLE:"ball milling" sort_date:y'
    if br:q=q.replace(' sort_date:y',' AND (AFF:Brazil OR AFF:Brasil) sort_date:y')
    r=requests.get('https://www.ebi.ac.uk/europepmc/webservices/rest/search',params={'query':q,'format':'json','resultType':'core','pageSize':60},timeout=60)
    r.raise_for_status()
    for x in r.json()['resultList']['result']:
        pid=x.get('pmcid','')
        if not re.fullmatch('PMC[0-9]+',pid) or not x.get('doi') or x['doi'].lower() in known or x.get('license')!='cc by':continue
        if 'research-article' not in x.get('pubTypeList',{}).get('pubType',[]):continue
        if re.search(r'pulmonary|tuberculosis|propeller flap|propeller-like|magnetic resonance|cancer|angiography|molecular rotor|surgery|clinical|blood|genome|transcriptom|disease|gene |lung|concrete|correction|erratum|retract|dental|food|rice|wheat|powder into|dentin|tooth|teeth|molecular|bone|flour|grain milling|zirconia|prosthes|sugar|pharm|plant growth|tablet|coffee|corn|drug|maize',x['title'],re.I):continue
        if not re.search(r'welding|turbine|gearbox|machining|friction stir|rotor|metal additive|bearing|centrifugal pump|machinability|tool wear|end milling|face milling|milling of (?:ti|al|steel)|milling (?:process|force|cutter)',x['title'],re.I):continue
        if br and not re.search(r'Brazil|Brasil',str(x.get('authorList','')),re.I):continue
        yield ('en',x,pid)
def pull(job):
    kind,x,y=job
    try:
        if kind=='br':
            s=soup(x+'?lang=pt')
            def meta(k):return [clean(a['content']) for a in s.select('meta[name=citation_'+k+']')]
            doi=meta('doi')[0]
            if doi.lower() in known or not s.select_one('a[href*="creativecommons.org/licenses/by/4.0"]') or meta('language')!=['pt']:return
            title=meta('title')[0]
            author=' • '.join(meta('author'))
            university=', '.join(dict.fromkeys(meta('author_affiliation')))[:180]
            if not re.search(r'Universidade|Instituto Federal|Brasil|Brazil|Tecnol[oó]gica|SENAI|São Paulo|Brasileir',university,re.I):return
            journal=meta('journal_title')[0]
            abstract=re.sub('^Resumo *','',meta('abstract')[0])
            url=x+'?format=pdf&lang=pt'
            date=dt.date.fromisoformat(y).isoformat() if len(y)==8 else str(y)
            dat=s.find(string=re.compile(r'^\s*(Publicação nesta coleção|Publication in this collection)',re.I))
            if dat:
                match=re.search(r'(\d{1,2})\s+([A-Za-zç]+)\.?\s+(\d{4})',dat.parent.parent.get_text(' ',strip=True))
                if match:
                    d,m,yr=match.groups()
                    for months in ['jan fev mar abr mai jun jul ago set out nov dez','jan feb mar apr may jun jul aug sep oct nov dec']:
                        if m[:3].lower() in months.split():
                            date=f'{yr}-{months.split().index(m[:3].lower())+1:02}-{int(d):02}';break
        else:
            doi=x['doi']
            title=x['title']
            author=x['authorString']
            university=x['authorList']['author'][0]['authorAffiliationDetailsList']['authorAffiliation'][0]['affiliation'].rstrip('.')
            country=university.split(',')[-1].strip()
            country={'USA':'Estados Unidos','Brazil':'Brasil','Germany':'Alemanha','Poland':'Polônia','Türkiye':'Turquia','Italy':'Itália','Spain':'Espanha','Japan':'Japão','South Korea':'Coreia do Sul','Switzerland':'Suíça','United Kingdom':'Reino Unido','India':'Índia'}.get(country,country)
            university=next((p.strip() for pattern in ['Univers|Politec|Technische','Institute|College'] for p in university.split(',') if re.search(pattern,p)),university.split(',')[0])+' · '+country
            for researcher in x['authorList']['author']:
                for location in researcher.get('authorAffiliationDetailsList',{}).get('authorAffiliation',[]):
                    aff=location.get('affiliation','')
                    if re.search(r'\b(Brazil|Brasil)\b',aff,re.I):
                        unit=next((part.strip() for part in aff.split(',') if re.search(r'Univers|Instituto|Centro Federal',part)),aff.split(',')[0])
                        university=unit+' · Brasil'
                        break
                if university.endswith('· Brasil'):break
            journal=x['journalInfo']['journal']['title']
            abstract=BeautifulSoup(x['abstractText'],'html.parser').get_text(' ',strip=True)
            date=x['firstPublicationDate']
            if date>today.isoformat():return
            url=f'https://pmc-oa-opendata.s3.amazonaws.com/{y}.1/{y}.1.pdf'
        slug='j'+hashlib.sha256(doi.lower().encode()).hexdigest()[:15]
        if (cache/(slug+'.json')).exists():return
        pdf=fetch(url)
        if not pdf.startswith(b'%PDF-'):raise ValueError('not PDF')
        with fitz.open(stream=pdf,filetype='pdf') as doc:
            pages=len(doc)
            if not 4<=pages<=45:return
            text=[p.get_text() for p in doc]
            if len(''.join(text))<6000 or not re.search('Refer[eê]ncias|REFERENCES|References|BIBLIOGRAFIA',''.join(text[-6:]),re.I):return
            if doi.lower() not in re.sub(r'\s+','',text[0].lower()):raise ValueError('DOI mismatch')
            if kind=='en' and not any(l.get('uri','').replace('http:','https:').rstrip('/')==lic.rstrip('/') for page in (doc[0],doc[-1]) for l in page.get_links()) and not re.search(r'creativecommons.org/licenses/by/4.0',re.sub(r'\s+','',text[0]+text[-1])):raise ValueError('license')
        record=dict(paper=slug,title=title,author=author,source=journal,university=university,doi=doi,summary=abstract,originalPdf=url,publishedAt=date,pages=pages,language='PT' if kind=='br' else 'EN',country='Brasil' if kind=='br' or university.endswith('Brazil') else university.split(' · ')[-1])
        (cache/(slug+'.pdf')).write_bytes(pdf)
        (cache/(slug+'.json')).write_text(json.dumps(record),'utf8')
        print('OK',slug,pages,title[:52])
    except Exception as e:print(kind,str(e)[:150])
def collect():
    for fn in [brazil,lambda:world(True),world]:
        try:candidates=list(fn())
        except requests.RequestException as e:
            print('Fonte indisponível',str(e)[:160])
            continue
        with ThreadPoolExecutor(3) as pool:
            seen=set();jobs=[]
            for job in candidates:
                key=str(job[1])[:200] if job[0]=='br' else job[1]['doi']
                if key not in seen:seen.add(key);jobs.append(job)
            list(pool.map(pull,jobs[:(35 if fn==brazil else 14) if os.getenv('SEED') else (18 if fn==brazil else 12)]))
if __name__=='__main__' and 'fetch' in sys.argv:collect()
