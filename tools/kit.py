import numpy as np,json,sys,os
from pathlib import Path
root=Path(__file__).resolve().parents[1]
os.chdir(sys.argv[1])
verts=[];groups={}
for line in open('base.obj'):
 a=line.split()
 if not a:continue
 if a[0]=='v':verts.append(list(map(float,a[1:])))
 if a[0]=='g':group=groups.setdefault(a[1],[])
 if a[0]=='f':group.append([int(v.split('/')[0])-1 for v in a[1:]])
V=np.array(verts)
for target,k in [('caucasian-male-young',1),('universal-male-young-maxmuscle-averageweight',.78)]:
 a=np.loadtxt(target+'.target')
 V[a[:,0].astype(int)]+=a[:,1:]*k*.001
V*=.1
V[:,1]-=V[np.unique(groups['body']),1].min()
rig=json.load(open('default.mhskel'))
weights=json.load(open('default_weights.mhw'))['weights']
def joint(b):
 return V[rig['joints'][rig['bones'][b]['head']]].mean(axis=0)
# Keep the source skin rig but collapse twist and finger influences for a mobile palette.
keys=['root','spine02','head']
parents=[-1,0,1]
for side in ['.L','.R']:
 n=len(keys)
 keys+=[k+side for k in ['upperleg01','lowerleg01','foot','upperarm01','lowerarm01','wrist']]
 parents.extend([0,n,n+1,1,n+3,n+4])
W=np.zeros((len(V),len(keys)))
for k,ws in weights.items():
 b=k
 while b not in keys:
  b=rig['bones'][b]['parent']
 for i,w in ws:W[i,keys.index(b)]+=w
W/=np.maximum(W.sum(1,keepdims=True),.001)
from scipy.spatial import cKDTree
body=np.unique(groups['body'])
tree=cKDTree(V[body])
missing=np.where(W.sum(1)<.5)[0]
W[missing]=W[body[tree.query(V[missing])[1]]]
J=np.array([joint(k) for k in keys])
J[2]=[0,1.405,.015]
T=V.copy()
# Tailor the supplied clothing topology. Preserve skin at cuffs and neckline.
for i in np.unique(groups['helper-tights']):
 x,y,z=V[i];s=np.sign(x)
 if y<.107:
  T[i,0]=x*1.02
  T[i,1]=max(0,y+.006)+max(0,z-.04)*.098
 elif .55<y<.952:
  k=np.clip((y-.55)/.067,0,1)
  T[i,0]*=1+.11*k
  T[i,2]=z*(1+.18*k)+.005*np.sin(69*y+x*28)*k
 elif y>=.952 and abs(x)<.23:
  k=np.clip((1.405-y)/.14,0,1)
  T[i,0]*=1+k*.083
  T[i,2]=z*(1+.115*k)+k*.006*np.sin(66*y+x*25)
 elif abs(x)>.23 and y>1.21:
  T[i,2]=z*1.075
 if y<.38 and y>.1:T[i,0]*=1.005
for i in np.unique(groups['helper-hair']):
 x,y,z=V[i]
 T[i]=[x*.91,1.54+max(-.053,y-1.54)*1.06+.018,z]
# material regions: skin, jersey, shorts, sock, boot, trim, hair, eye, iris
tri=[]
for group in ['body','helper-tights','helper-l-eye','helper-r-eye','helper-hair']:
 for q in groups[group]:
  x,y,z=V[q].mean(0);x=abs(x);role=0
  if group=='body':
   if not(y>1.392 or x>.371 and y<1.13):continue
   if y>1.602+max(-.08,(z-.105)*.59):role=6
  elif group=='helper-hair':
   if y<1.58+max(-.074,(z-.11)*.55):continue
   role=6
  elif 'eye' in group:role=8 if z>.134 else 7
  elif x>.391 and y>1:continue
  elif y<.098:role=4 if y>.012 else 5
  elif y<.397:role=5 if .352<y<.373 else 3
  elif y<.588:role=0
  elif y<.94:role=5 if .59<y<.614 else 2
  elif x>.246 and y<1.228:role=0
  elif y>1.395:role=0
  else:role=5 if (y>1.371 and x<.09 or x>.23 and y<1.25) else 1
  for k in range(2,len(q)):tri.append([q[0],q[k-1],q[k],role])
I=np.argsort(-W,axis=1)[:,:4];F=np.take_along_axis(W,I,axis=1);F/=np.maximum(F.sum(1,keepdims=True),.001)
# BVH joint samples are stored in degrees. Bake the walking cycle into our reduced rig.
lines=open('walk1.bvh').read().splitlines()
channels=[]
for line in lines:
 if 'JOINT ' in line or 'ROOT ' in line:key=line.split()[1]
 if 'CHANNELS' in line:channels.extend([key]*int(line.split()[1]))
a=np.array([list(map(float,l.split())) for l in lines[-14:]])
walk=[np.radians(a[:,channels.index(key+'_L')]).round(5).tolist() for key in ['UpLeg','LoLeg','Foot','UpArm']]
data=dict(positions=T.round(5).tolist(),joints=J.round(5).tolist(),parents=parents,ids=I.tolist(),weights=F.round(4).tolist(),tri=tri,walk=walk)
json.dump(data,open('kit.json','w'))
print('source triangles',len(tri))
