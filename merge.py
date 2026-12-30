# SPDX-License-Identifier: AGPL-3.0-or-later
from restore import *
from datetime import datetime,timezone
import re
idx=root/'daily.json'
data=json.loads(idx.read_bytes())
collection=data['articles']
seen={x['doi'].lower() for x in collection}
incoming=Path('editions')
queue=[]
for file in incoming.glob('index*.json'):
    a=json.loads(file.read_bytes())['articles']
    print(file.name,len(a))
    queue+=a
queue.sort(key=lambda x:x['publishedAt'],reverse=True)
size=sum(f.stat().st_size for f in root.rglob('*') if f.is_file())
for a in queue:
    if a['doi'].lower() in seen:continue
    if a['category']!='mechanical' or a['language']!='EN' or not a.get('localized'):continue
    if not 2025<=int(a['publishedAt'][:4])<=2026:continue
    if re.search('fruit|moisture migration|dentistry|particle separation in|surgical|physician|hands of patients|geopolymer|concrete|machine learning of drugs|surgery|substance|fracture.*teeth|medical|knee joint|pediatric|hip joint|saliva|orthopedic|molecular rotor|breast|ophthalmic|renal|immun|lung|inhaler|microorganism|orthodontic|inhaled|salmon|soccer|cheese|bacterial|ocular|respiratory|blueberry|catheter|body mass|retinal|mandible|cotton yarn|laser treatment of skin',a['title'],re.I):continue
    total=sum((incoming/f).stat().st_size for f in paths(a))
    if size+total>693000000:continue
    for path in paths(a):
        shutil.copyfile(incoming/path,root/path)
    seen.add(a['doi'].lower())
    size+=total
    collection.append(a)
    print(a['doi'],a['topic'],a['title'][:94])
data['updatedAt']=datetime.now(timezone.utc).isoformat()
idx.write_text(json.dumps(data,ensure_ascii=False),'utf8')
print('Mecânica:',9+sum(a['category']=='mechanical' for a in collection),'Cinema:',sum(a['category']=='cinema' for a in collection),'bytes:',size)
