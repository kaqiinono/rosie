"""Import workbook PDFs or photographed pages into the private page library and catalog."""
from pathlib import Path
from subprocess import check_output
from hashlib import sha256
import sys, json, re, tempfile

here = Path(__file__).resolve().parent
root = here.parents[2]
source = Path(sys.argv[1])
config = Path(sys.argv[2]) if len(sys.argv)>2 else here/'g2a.json'
output = root/'apps/web/workbook-library'
output.mkdir(exist_ok=True)
package = root/'packages/workbook/src'
package.mkdir(parents=True,exist_ok=True)

def atomic(file, data):
    with tempfile.NamedTemporaryFile(dir=file.parent, delete=False) as tmp:
        tmp.write(data)
    Path(tmp.name).replace(file)

def resolve(pattern):
    matches = sorted(source.rglob(pattern))
    if len(matches)!=1:
        raise ValueError(f'{pattern} matched {len(matches)} files')
    path = matches[0]
    return path,sha256(path.read_bytes()).hexdigest()[:16]

def render(pdf, page, key, scale):
    path, digest = pdf
    name = f'{key}-{digest}-{page}-{scale}.jpg'
    if not (output/name).exists():
        data = check_output(['pdftoppm','-singlefile','-f',str(page),'-l',str(page),
                             '-scale-to',str(scale),'-jpeg','-jpegopt','quality=87',str(path)])
        if not data.startswith(b'\xff\xd8'):
            raise ValueError(f'{key} p{page}')
        atomic(output/name,data)
    return name

def photo_file(pattern, page, key):
    if isinstance(pattern, dict):
        parts = []
        sources = []
        for filename, *bounds in pattern['parts']:
            path, digest = resolve(filename)
            parts.append([str(path), *bounds])
            sources.append([digest, *bounds])
        # Keep paths out of the key so the same originals can be reimported elsewhere.
        rotation = pattern.get('rotation', 0)
        signature = json.dumps(['photo-v1', rotation, sources]).encode()
        name = f'{key}-{sha256(signature).hexdigest()[:16]}-{page}.jpg'
        if not (output/name).exists():
            data = check_output(['node', str(here/'photo.mjs'), str(rotation), json.dumps(parts)])
            atomic(output/name, data)
        return name
    path, digest = resolve(pattern)
    data = path.read_bytes()
    if not data.startswith(b'\xff\xd8'):
        raise ValueError(f'Expected JPEG: {path.name}')
    name = f'{key}-{digest}-{page}.jpg'
    if not (output/name).exists():
        atomic(output/name,data)
    return name

def photo_pages(spec):
    slug = spec['id']
    for page, photo in enumerate(spec['photos'],1):
        reading = photo.get('reading') is True
        if not (photo.get('regions') or photo.get('words') or reading or photo.get('choices') is True):
            raise ValueError(f'{slug} p{page}: missing question layout')
        entry = dict(key=f'{slug}-{page}',page=page,group=photo['group'],sample=None,
                     words=photo.get('words',[]),regions=photo.get('regions',[]),
                     image=photo_file(photo['image'],page,slug),
                     refs=[] if reading and 'answer' not in photo else [photo_file(photo['answer'],page,slug+'-key')])
        if 'rotateAnswer' in photo:
            if photo['rotateAnswer'] not in (-90, 90):
                raise ValueError('Expected a quarter turn (-90 or 90)')
            entry['rotateAnswer'] = photo['rotateAnswer']
        yield entry

def text(pdf):
    data = check_output(['pdftotext','-tsv',str(pdf[0]),'-']).decode()
    pages = {}
    for line in data.splitlines():
        cols = line.split('\t')
        if len(cols)==12 and cols[0]=='5':
            pages.setdefault(int(cols[1]),[]).append((*map(float,cols[6:10]),cols[-1]))
    return pages

def chinese_regions(blank, key):
    # Only read the locations of headings in the blank PDF. Its hidden text includes wrong characters.
    headings = sorted((round(y*1.2)-2,s) for x,y,w,h,s in blank if x<55 and re.match('^[一二三四五六七八九十]+、',s))
    if len(headings)<2:
        raise ValueError('Missing headings, supply manual regions')
    words = []
    rows = {}
    for x,y,w,h,s in key:
        if 18<h<22 and y>100 and y*1.2<headings[1][0] and re.fullmatch('[一-龥]+',s):
            rows.setdefault(round(y/6),[]).append((x,y,w,s))
    for row in sorted(rows):
        groups = []
        for item in sorted(rows[row]):
            if not groups or item[0]-groups[-1][-1][0]-groups[-1][-1][2]>18:
                groups.append([])
            groups[-1].append(item)
        for group in groups:
            x,y,_,_ = group[0]
            word = ''.join(g[3] for g in group)
            if not 2<=len(word)<=4: return [],[(s,[22,t,670,b-t]) for (t,s),(b,_) in zip(headings,headings[1:]+[(991,'')])]
            words.append((word,[round(x*1.2)-5,round(y*1.2)-5,len(word)*34,34]))
    if words: headings = headings[1:]
    return words,[(s,[22,t,670,b-t]) for (t,s),(b,_) in zip(headings,headings[1:]+[(991,'')])]

def zones(pdf, page, columns, first):
    # Prefer white gutters over fixed slices. Keep both sides of every split editable.
    img = check_output(['pdftoppm','-singlefile','-f',str(page),'-l',str(page),
                        '-scale-to-x','714','-scale-to-y','1010','-gray',str(pdf[0])])
    grid = img.split(b'\n',3)[-1]
    if len(grid)!=714*1010: raise ValueError('Invalid raster size')
    bounds = [12,702] if columns==1 else [12,355,702] if columns==2 else [12,245,477,702]
    result = []
    for col,(x,r) in enumerate(zip(bounds,bounds[1:])):
        counts = [len(grid[714*y+x+7:714*y+r-7].translate(None,bytes(range(172,256)))) for y in range(1010)]
        start = first
        while start<975:
            limit = 193 if columns==1 else 266
            end = 975 if 975-start<limit*1.5 else min(range(start+limit//2,start+limit+55),
                key=lambda y:sum(counts[y-3:y+4])*8+abs(start+limit-y)-sum(c<4 for c in counts[y-15:y+15])*4)
            if sum(counts[start:end])>40:
                label = (['左栏','中栏','右栏'][col if columns==3 else col*2]+' · ') if columns>1 else ''
                result.append((label+f'练习区 {len(result)+1}',[x,start,r-x,end-start]))
            start=end
    return result

def pdf_pages(spec):
    slug = spec['id']
    pdf = resolve(spec['file'])
    key = resolve(spec['keyFile']) if spec.get('keyFile') else pdf
    if spec['layout']=='chinese':
        blank,answers = text(pdf),text(key)
    for page in range(spec['start'],spec['end']+1):
        sample = spec.get('samples',{}).get(str(page))
        words,regions = [],[]
        override = spec.get('overrides',{}).get(str(page),{})
        if spec['layout']=='chinese':
            group,refs = f'第 {page} 天',[page]
            if sample is None and 'regions' not in override: words,regions = chinese_regions(blank[page],answers[page])
        else:
            sections = spec['sections']
            section = max(i for i,s in enumerate(sections) if s[0]<=page)
            _,name,*refs = sections[section]
            columns = 1 if spec['layout']=='single' else 3 if page>=spec.get('threeFrom',9999) else 2
            group = f'专项 {section+1} · {name}' if columns==1 else f'第 {section+1} 天 · {name}'
            if sample is None and 'regions' not in override:
                regions = zones(pdf,page,columns,35 if columns==1 else 126 if columns==3 else 53)
        if 'regions' in override: words,regions = [],override['regions']
        if sample is None and not (words or regions): raise ValueError((slug,page))
        entry = dict(key=f'{slug}-{page}',page=page,group=group,sample=sample,words=words,regions=regions,
                     image=render(pdf,page,slug,2150),refs=[render(key,n,slug+'-key',2700) for n in override.get('refs',refs)])
        yield entry
        if page%5==0: print(slug,page,flush=True)

target = package/'catalog.json'
existing = {book['id']: book for book in json.loads(target.read_text())} if target.exists() else {}
for spec in json.loads(config.read_text()):
    slug = spec['id']
    if not re.fullmatch('[a-z0-9-]+',slug): raise ValueError(slug)
    overrides = spec.get('groupStages',{})
    if spec['subject'] not in ('语文','数学'):
        raise ValueError(f'{slug}: invalid subject')
    prefix = re.match(r'^(语文|数学)\s*·',spec['title'])
    if prefix and prefix[1] != spec['subject']:
        raise ValueError(f'{slug}: title and subject disagree')
    for stage in [spec['stage'],*overrides.values()]:
        if not re.fullmatch('g[1-6][ab]',stage):
            raise ValueError(f'{slug}: invalid stage {stage}')
    old = existing.get(slug)
    if sys.argv[1]=='--stages-only':
        if not old: raise ValueError(f'{slug}: import the workbook first')
        book = {**old, 'title':spec['title'], 'subject':spec['subject'], 'stage':spec['stage']}
        book.pop('groupStages',None)
    else:
        pages = list(photo_pages(spec) if spec['layout']=='photos' else pdf_pages(spec))
        if not pages: raise ValueError(f'{slug}: no pages')
        if old and [p['image'] for p in old['pages']] != [p['image'] for p in pages]:
            raise ValueError('Source or pagination changed. Import as a new book ID.')
        book = dict(id=slug,title=spec['title'],subject=spec['subject'],stage=spec['stage'],pages=pages)
    if spec.get('continuous'):
        book['continuous'] = True
        for page in book['pages']:
            page['group'] = spec['title'].split('·', 1)[-1].strip()
    unknown = overrides.keys() - {p['group'] for p in book['pages']}
    if unknown: raise ValueError(f'{slug}: unknown groups {unknown}')
    if overrides: book['groupStages'] = overrides
    print(slug,len(book['pages']),'pages',sum(len(p['words']) for p in book['pages']),'words',
          sum(len(p['regions']) for p in book['pages']),'regions',flush=True)
    existing[slug] = book
atomic(target,json.dumps(list(existing.values()),ensure_ascii=False,indent=1).encode()+b'\n')
