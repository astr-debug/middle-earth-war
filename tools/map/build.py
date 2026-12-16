import json,re
topo=json.load(open('/home/claude/mapedit/topo.json')); d=json.load(open('/home/claude/gamedata3.json'))
eng=open('/home/claude/game/engine2.js',encoding='utf-8').read()
castles=json.loads('['+re.search(r"const CASTLE = new Set\(\[(.*?)\]",eng).group(1).replace("'",'"')+']')
fac=re.findall(r"'([^']+)':\s*\{c:'(#[0-9a-fA-F]{6})', home:'([^']+)'\}",eng)
INIT={'nodes':topo['nodes'],'rings':topo['rings'],'orig':topo['orig'],'names':d['names'],'pt':d['pt'],'castles':castles,'homes':{h:f for f,c,h in fac},'factions':[{'f':f,'c':c} for f,c,h in fac]}
assert len(fac)==13, len(fac)
js=open('/home/claude/mapedit/editor.js',encoding='utf-8').read()
html=open('/home/claude/mapedit/shell.html',encoding='utf-8').read()
out=html.replace('/*INIT*/','const INIT='+json.dumps(INIT,ensure_ascii=False,separators=(',',':'))+';').replace('/*JS*/',js)
open('/home/claude/mapedit/redaktor.html','w',encoding='utf-8').write(out); print(len(out))
