# SPDX-License-Identifier: AGPL-3.0-or-later
import json,shutil,requests,re,os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
root=Path('site')
archive=Path('../archive')
base='https://diego08av.github.io/folio-mecanica/'
def fetch(url, timeout):
    # Allow transient Pages errors to recover without dropping any papers.
    from requests.adapters import HTTPAdapter
    from urllib3.util.retry import Retry
    retry = Retry(total=4, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504))
    with requests.Session() as session:
        session.mount('https://', HTTPAdapter(max_retries=retry))
        return session.get(url, timeout=timeout)

def paths(a):
    slug=a['paper']
    assert re.fullmatch('j[0-9a-f]{15}',slug)
    return ['papers/'+slug+x for x in (['.pdf','.json','-pt.pdf'] if a.get('localized') else ['.pdf','.json'])]
if __name__=='__main__':
    idx=root/'daily.json'
    initial=json.loads(idx.read_bytes())
    prev=fetch(base+'daily.json?run='+os.getenv('GITHUB_RUN_ID','local'),timeout=45)
    if prev.status_code==404 and os.getenv('GITHUB_RUN_NUMBER')=='1':exit()
    prev.raise_for_status()
    data=prev.json()
    merged={x['paper']:x for x in data['articles']+initial['articles']}
    def restore(path):
        target=root/path
        if target.exists():return
        if (archive/path).exists():shutil.copyfile(archive/path,target)
        else:
            r=fetch(base+path,timeout=90)
            r.raise_for_status()
            target.write_bytes(r.content)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(restore,[p for a in merged.values() for p in paths(a)]))
    data['articles']=list(merged.values())
    idx.write_text(json.dumps(data,ensure_ascii=False),'utf8')
