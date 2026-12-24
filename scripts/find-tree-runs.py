# Lists the pistes that run through trees, for TREE_RUNS in snow-data.js. Run by hand (not by a workflow): pip install rasterio numpy
# A stretch counts when the ESA WorldCover 2021 tree map (10 m, CC BY 4.0) has trees on both sides, 35 to 80 m from our piste line.
# Our lines have at most 12 points per run, so treat the percentages as rough and check a run on the map before naming it.
import json,math,re,sys,collections
import numpy as np,rasterio
from rasterio.windows import from_bounds
import os,subprocess
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','')
areas=json.loads(subprocess.check_output(['node','-e',"const {AREAS}=require('./resorts.js');console.log(JSON.stringify(Object.fromEntries(Object.entries(AREAS).map(([k,a])=>[k,a.villages.map(v=>[v.id,v.name,v.lat,v.lon])]))))"],cwd=R))
def tile(la,lo):
  a=math.floor(la/3)*3;o=math.floor(lo/3)*3
  return f"{'N' if a>=0 else 'S'}{abs(a):02d}{'E' if o>=0 else 'W'}{abs(o):03d}",a,o
def load(b):
  parts=[]
  for a in range(math.floor(b[0]/3)*3,math.ceil(b[2]/3)*3,3):
    for o in range(math.floor(b[1]/3)*3,math.ceil(b[3]/3)*3,3):
      t=tile(a,o)[0]
      ds=rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif')
      s,w,n,e=max(b[0],a),max(b[1],o),min(b[2],a+3),min(b[3],o+3)
      win=from_bounds(w,s,e,n,ds.transform).round_offsets().round_lengths()
      parts.append((s,w,n,e,ds.read(1,window=win),ds.window_transform(win)))
  def at(la,lo):
    for s,w,n,e,g,T in parts:
      if s<=la<n and w<=lo<e:
        c,r=~T*(lo,la);r=int(r);c=int(c)
        if 0<=r<g.shape[0] and 0<=c<g.shape[1]: return g[r,c]==10
    return False
  return at
for a in (sys.argv[1:] or areas):
  runs=json.load(open(R+f'pistes-lines-{a}.json'))['runs']
  P=[p for r in runs for p in r['p']];la=[p[0] for p in P];lo=[p[1] for p in P]
  at=load((min(la)-.01,min(lo)-.01,max(la)+.01,max(lo)+.01))
  G=collections.OrderedDict()
  for r in runs:
    if r['c'] not in('g','b','r'): continue
    k=(r.get('f') or '',re.sub(r'\s+',' ',r.get('n') or ''))
    tot=tr=0
    for (y0,x0),(y1,x1) in zip(r['p'],r['p'][1:]):
      kx=111320*math.cos(math.radians(y0));dx=(x1-x0)*kx;dy=(y1-y0)*110574;d=math.hypot(dx,dy)
      if d<1: continue
      nx,ny=-dy/d,dx/d;n=max(1,round(d/25))
      for i in range(n):
        t=(i+.5)/n;y=y0+(y1-y0)*t;x=x0+(x1-x0)*t
        side=[sum(at(y+s*o*ny/110574,x+s*o*nx/kx) for o in(35,50,65,80))>=2 for s in(1,-1)]
        tot+=d/n;tr+=d/n*all(side)
    v=min(areas[a],key=lambda v:sum((v[2]-p[0])**2+((v[3]-p[1])*.7)**2 for p in r['p'])/len(r['p']))
    g=G.setdefault(k+(v[0],),dict(t=0,f=0,e=[],c=collections.Counter()));g['t']+=tot;g['f']+=tr;g['e']+=r['e'] or [];g['c'][r['c']]+=tot
  T=sum(g['t'] for g in G.values());F=sum(g['f'] for g in G.values())
  print('##',a,f'all g/b/r {T/1000:.0f} km, tree-lined {100*F/T:.0f}%')
  for k,g in sorted(G.items(),key=lambda z:-z[1]['f']):
    if g['t']>=700 and g['f']/g['t']>=.6: print('  ',k,g['c'].most_common(1)[0][0],round(g['t']),'m',round(100*g['f']/g['t']),'%',max([x for x in g['e'] if x] or [0]),min([x for x in g['e'] if x] or [0]))
