import json,re,math
from collections import defaultdict
d=json.load(open('/home/claude/gamedata3.json'))
TOL=5.0
P=[]
for p in d['d']:
    pts=[tuple(map(float,m)) for m in re.findall(r'(-?[\d.]+),(-?[\d.]+)',p)]
    if len(pts)>1 and pts[0]==pts[-1]: pts=pts[:-1]
    P.append(pts)
# union-find
flat=[(ti,vi,x,y) for ti,r in enumerate(P) for vi,(x,y) in enumerate(r)]
par=list(range(len(flat)))
def f(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
grid=defaultdict(list)
for k,(ti,vi,x,y) in enumerate(flat): grid[(int(x//TOL),int(y//TOL))].append(k)
for k,(ti,vi,x,y) in enumerate(flat):
    for gx in range(int(x//TOL)-1,int(x//TOL)+2):
        for gy in range(int(y//TOL)-1,int(y//TOL)+2):
            for j in grid[(gx,gy)]:
                if j!=k and math.hypot(flat[j][2]-x,flat[j][3]-y)<=TOL: par[f(j)]=f(k)
groups=defaultdict(list)
for k in range(len(flat)): groups[f(k)].append(k)
nid={}; nodes=[]
for g,ks in groups.items():
    i=len(nodes); nodes.append([round(sum(flat[k][2] for k in ks)/len(ks),1),round(sum(flat[k][3] for k in ks)/len(ks),1)])
    for k in ks: nid[k]=i
rings=[]; k=0
for ti,r in enumerate(P):
    ring=[]
    for vi in range(len(r)):
        n=nid[k]; k+=1
        if not ring or ring[-1]!=n: ring.append(n)
    if len(ring)>1 and ring[0]==ring[-1]: ring.pop()
    rings.append(ring)
# T-junctions
def segd(px,py,ax,ay,bx,by):
    dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy
    if L==0: return 1e9,0
    t=((px-ax)*dx+(py-ay)*dy)/L
    if t<=0.02 or t>=0.98: return 1e9,t
    qx,qy=ax+t*dx,ay+t*dy; return math.hypot(px-qx,py-qy),t
ng=defaultdict(set)
for i,(x,y) in enumerate(nodes): ng[(int(x//50),int(y//50))].add(i)
changed=True; ins=0; it=0
while changed and it<6:
    changed=False; it+=1
    for ti,ring in enumerate(rings):
        out=[]; rs=set(ring)
        for e in range(len(ring)):
            a=ring[e]; b=ring[(e+1)%len(ring)]; out.append(a)
            ax,ay=nodes[a]; bx,by=nodes[b]
            cand=set()
            for gx in range(int(min(ax,bx)//50)-1,int(max(ax,bx)//50)+2):
                for gy in range(int(min(ay,by)//50)-1,int(max(ay,by)//50)+2): cand|=ng[(gx,gy)]
            hits=[]
            for n in cand:
                if n in rs: continue
                dd,t=segd(nodes[n][0],nodes[n][1],ax,ay,bx,by)
                if dd<=TOL: hits.append((t,n))
            for t,n in sorted(hits): out.append(n); ins+=1; changed=True
        rings[ti]=out
# shared edges
E=defaultdict(set)
for ti,ring in enumerate(rings):
    for e in range(len(ring)):
        a,b=ring[e],ring[(e+1)%len(ring)]; E[(min(a,b),max(a,b))].add(ti)
auto=set()
for k,ts in E.items():
    ts=sorted(ts)
    for i in range(len(ts)):
        for j in range(i+1,len(ts)): auto.add((ts[i],ts[j]))
orig=set(tuple(sorted(x)) for x in d['adj'])
print('nodes',len(nodes),'inserted',ins,'auto',len(auto),'orig',len(orig),'missing(orig not auto)',len(orig-auto),'extra(auto not orig)',len(auto-orig))
N=d['names']
print('missing:',[(N[a],N[b]) for a,b in sorted(orig-auto)][:40])
print('extra:',[(N[a],N[b]) for a,b in sorted(auto-orig)][:40])
json.dump({'nodes':nodes,'rings':rings,'auto':sorted(auto),'orig':sorted(orig)},open('/home/claude/mapedit/topo.json','w'))
