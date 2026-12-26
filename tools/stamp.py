# Перед выкладкой: номер сборки (для автообновления у игроков) и метки версий картинок по их содержимому
import re,time,json,os,hashlib,glob
os.chdir(os.path.dirname(os.path.abspath(__file__))+'/..')
v=time.strftime('%Y%m%d%H%M%S')
def h(paths):
    m=hashlib.md5()
    for p in sorted(paths): m.update(p.encode()); m.update(open(p,'rb').read())
    return m.hexdigest()[:8]
tags={'map.jpg':h(['map.jpg']),'map_lo.jpg':h(['map_lo.jpg']),'ui/map_blur.jpg':h(['ui/map_blur.jpg'])}
cardv=h(glob.glob('ui/cards/*'))
for f in ['igra.html','redaktor.html']:
    s=open(f,encoding='utf-8').read()
    s=re.sub(r"const BUILD='[^']*';",f"const BUILD='{v}';",s)
    for name,t in tags.items(): s=re.sub(re.escape(name)+r'\?v=[0-9a-z]+',f'{name}?v={t}',s)
    s=re.sub(r"const CARDV=[^;]*;",f"const CARDV='{cardv}';",s)
    open(f,'w',encoding='utf-8').write(s)
s=open('rules/index.html',encoding='utf-8').read()
s=re.sub(r"const BUILD='[^']*';",f"const BUILD='{v}';",s)
s=re.sub(r'src="p/(\d+)\.html(\?v=[0-9a-z]+)?"',lambda m:f'src="p/{m.group(1)}.html?v={h(["rules/p/"+m.group(1)+".html"])}"',s)
open('rules/index.html','w',encoding='utf-8').write(s)
json.dump({'v':v},open('version.json','w')); print(v,tags,cardv)
