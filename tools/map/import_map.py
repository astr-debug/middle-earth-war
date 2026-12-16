"""Ставит в игру карту из файла редактора: python3 import_map.py karta.json
Пишет /home/claude/gamedata3.json (names, d, adj, pt) и замки/родовые земли в engine2.js."""
import json,re,sys,shutil,time
src=json.load(open(sys.argv[1],encoding='utf-8'))
assert src.get('format')=='middle-earth-map', 'не файл редактора'
nodes=src['nodes']; T=src['territories']
errs=[]
names=[t['name'].strip() for t in T]
if any(not n for n in names): errs.append('есть территория без названия')
dup={n for n in names if names.count(n)>1}
if dup: errs.append('повторяются названия: '+', '.join(sorted(dup)))
eng=open('/home/claude/game/engine2.js',encoding='utf-8').read()
fac=re.findall(r"'([^']+)':\s*\{c:'(#[0-9a-fA-F]{6})', home:'([^']+)'\}",eng)
homes={}
for t in T:
    if t.get('home'): homes.setdefault(t['home'],[]).append(t['name'])
for f,c,h in fac:
    if len(homes.get(f,[]))!=1: errs.append(f'у фракции {f} родовых земель: {len(homes.get(f,[]))}')
for t in T:
    if t.get('home') and not t['castle']: errs.append(f"родовая земля {t['name']} не замок")
    if len(t['ring'])<3: errs.append(f"{t['name']}: меньше 3 точек")
adj=sorted({(min(a,b),max(a,b)) for a,b in src['adjacency'] if a!=b})
deg=[0]*len(T)
for a,b in adj: deg[a]+=1; deg[b]+=1
for i,dg in enumerate(deg):
    if not dg: errs.append(f'{names[i]} ни с кем не граничит')
if errs:
    print('ОШИБКИ:'); [print(' -',e) for e in errs]
    if '--force' not in sys.argv: sys.exit(1)
fmt=lambda v: str(int(round(v))) if abs(v-round(v))<0.05 else f'{v:.1f}'
d=['M'+' '.join(fmt(nodes[n][0])+','+fmt(nodes[n][1]) for n in t['ring'])+'Z' for t in T]
gd={'names':names,'d':d,'adj':[list(x) for x in adj],'pt':[t['pt'] for t in T]}
stamp=time.strftime('%Y%m%d_%H%M%S')
shutil.copy('/home/claude/gamedata3.json',f'/home/claude/gamedata3_before_{stamp}.json')
shutil.copy('/home/claude/game/engine2.js',f'/home/claude/game/engine2_before_map_{stamp}.js')
json.dump(gd,open('/home/claude/gamedata3.json','w'),ensure_ascii=False,separators=(',',':'))
castles=[t['name'] for t in T if t['castle']]
eng=re.sub(r"const CASTLE = new Set\(\[.*?\]",'const CASTLE = new Set(['+','.join("'"+c+"'" for c in castles)+']',eng,count=1)
hm={h:t['name'] for t in T for h in [t.get('home')] if h}
for f,c,h in fac: eng=re.sub(r"('"+re.escape(f)+r"':\s*\{c:'#[0-9a-fA-F]{6}', home:')[^']+'",lambda m:m.group(1)+hm[f]+"'",eng,count=1) if f in hm else eng
open('/home/claude/game/engine2.js','w',encoding='utf-8').write(eng)
bg=src.get('background')
if bg and bg.get('data'):
    import base64,io,os
    from PIL import Image
    raw=base64.b64decode(bg['data'].split(',',1)[1]); im=Image.open(io.BytesIO(raw)).convert('RGB')
    W,H=2560,1718; canvas=Image.new('RGB',(W,H),(12,22,32))
    if bg.get('fit')=='none': canvas=im.resize((W,H),Image.LANCZOS)
    else:
        k=min(W/im.width,H/im.height); nw,nh=round(im.width*k),round(im.height*k); canvas.paste(im.resize((nw,nh),Image.LANCZOS),((W-nw)//2,(H-nh)//2))
    out=os.environ.get('MAP_JPG','/home/claude/middle-earth-war/map.jpg')
    if os.path.exists(out): shutil.copy(out,out.replace('.jpg',f'_before_{stamp}.jpg'))
    canvas.save(out,quality=86); print('фон карты записан:',out)
print(f'готово: территорий {len(T)}, соседств {len(adj)}, замков {len(castles)}; резервные копии с меткой {stamp}')
