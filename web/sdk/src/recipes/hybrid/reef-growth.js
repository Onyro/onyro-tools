// Screen-independent planning. Compare projected crown volumes before tessellation.
import {V, TAU, sweep, rngOf} from '../alien-sheets/blocks.js';
const {add,sub,scl,norm,dot,cross}=V;
const Y=[0,1,0];
// Scatter one point in each longitudinal band on the host. A limb's own
// geometry is the support, so never draw a cable back to the same limb.
export function scatterBand(out,host,point,bands,salt) {
  const rand=rngOf(salt);
  for(let i=0;i<bands;i++) {
    const u=0.11+0.74*(i+0.22+0.56*rand())/bands;
    out.push({host,p:point(u),phase:rand()*TAU});
  }
}

// Kruskal on a distance-limited graph. Keep short redundant paths only
// where they enclose a window. An isolated group stays on its host.
export function linksOf(points,H,limit) {
  const root=points.map((_,i)=>i), degree=root.map(()=>0), edges=[], links=[], loops=[];
  function find(i){while(root[i]!==i)i=root[i];return i;}
  for(let i=0;i<points.length;i++) for(let j=0;j<i;j++) {
    if(points[i].host===points[j].host) continue;
    const length=Math.hypot(...sub(points[i].p,points[j].p));
    if(length>0.042*H && length<0.32*H) edges.push({i,j,length});
  }
  edges.sort((a,b)=>a.length-b.length);
  const connect=e=>{links.push(e);degree[e.i]++;degree[e.j]++;};
  for(const e of edges) {
    if(links.length>=limit) break;
    const a=find(e.i), b=find(e.j);
    if(degree[e.i]>=3 || degree[e.j]>=3) continue;
    if(a===b){loops.push(e);continue;}
    root[b]=a;
    connect(e);
  }
  for(const e of loops) {
    if(links.length>=limit) break;
    if(degree[e.i]<3 && degree[e.j]<3 && e.length<0.18*H) connect(e);
  }
  return links;
}

export function laceHosts(B,points,K,level,limit,part) {
  const n=[13,7,3][level], sides=[7,5,3][level];
  for(const {i,j,length} of linksOf(points,K.height,limit)) {
    const a=points[i], b=points[j], chord=sub(b.p,a.p), d=norm(chord);
    const side=norm(cross(d,Math.abs(d[1])<0.93?Y:[1,0,0])), axis=cross(side,d);
    const path=[], width=Math.min(length*0.115,K.height*(part?0.009:0.013))*(0.78+0.22*Math.cos(a.phase));
    for(let k=0;k<=n;k++) {
      const u=k/n, bow=4*u*(1-u)*length;
      const twist=(u-0.5)*K.twist*2.4+a.phase;
      const offset=add(scl(side,0.17*Math.sin(twist)),scl(axis,0.15*Math.cos(twist)));
      path.push(add(add(a.p,scl(chord,u)),scl(offset,bow)));
    }
    sweep(B,path,u=>width*(0.68+0.8*(2*u-1)**4),{sides,part,seed:a.phase/TAU,
      along:u=>0.38+0.49*Math.sin(u*Math.PI),thick:()=>0.48,start:true,close:true,closeOut:0});
  }
}

// Grow supports into the first fork and attach bridges to the drawn centreline.
export function vineBase(B,sp,K,level,forkY) {
  const count=K.reefVines, H=K.height, points=sp.sp;
  if (!count || points.length<3 || forkY<0.08*H) return false;
  const top=Math.min(forkY,points.at(-1)[1]*0.89);
  let edge=1;
  while(edge<points.length-1 && points[edge][1]<top) edge++;
  const prev=points[edge-1], next=points[edge];
  if(next[1]<=prev[1]) return false;
  const fraction=(top-prev[1])/(next[1]-prev[1]);
  const cut=(edge-1+fraction)/(points.length-1);
  const position=u=>{
    const f=u*(points.length-1), i=Math.min(points.length-2,Math.floor(f));
    return add(points[i],scl(sub(points[i+1],points[i]),f-i));
  };
  const radius=sp.r, knot=position(cut);
  const trunkIn=Math.max(0.86*cut,cut*(top-0.022*H)/top);
  const overlap=Math.min(1-cut,0.038*H*cut/top);
  const anchors=[];
  const turns=0.38+K.twist*0.94, steps=[37,20,11][level];
  for(let j=0;j<count;j++) {
    const phase=TAU*(j/count+K.seed*0.137), path=[];
    const strand=t=>{
      const f=t*t*(3-2*t);
      const a=phase+TAU*turns*f+0.19*Math.sin(phase*3+t*6);
      const r=H*(0.092*(1-t)**5+0.061*Math.sin(Math.PI*t)**1.4)
        *(1+0.29*Math.sin(phase*2+t*7))+radius(cut)*0.43;
      const fit=1-t**12;
      return add(position(cut*t+overlap*t**6),[Math.cos(a)*r*fit,0,Math.sin(a)*r*fit]);
    };
    // Plan analytically, then bind endpoints to the actual polygonal centreline.
    for(let i=0;i<=steps;i++) path.push(strand(i/steps));
    if(K.reefLinks) scatterBand(anchors,j,u=>{
      const q=u*steps, k=Math.floor(q);
      return add(path[k],scl(sub(path[k+1],path[k]),q-k));
    },3,K.seed*109+j*881);
    const width=Math.min(H*0.013,radius(0)*0.49)*(1+0.18*Math.cos(phase));
    sweep(B,path,(u,a)=>width*(0.78+0.52*(1-u)**5+0.2*Math.sin(u*8+phase)+0.28*u**6-0.61*u**12)
      *(1+0.082*Math.cos(a*3+u*12)),{sides:[9,6,4][level],part:0,
        along:u=>0.14+0.66*u,seed:j/count,thick:()=>0.58,close:true,start:true});
  }
  laceHosts(B,anchors,K,level,K.reefLinks??0,0);
  sp.sp=[position(trunkIn),knot,...points.slice(edge+(fraction>0.99999?1:0))];
  sp.r=u=>radius(trunkIn+(1-trunkIn)*u)*(0.36+0.64*Math.min(1,u*(sp.sp.length-1)));
  return true;
}

export function envelope(K,t,scale=1) {
  const size=K.height*K.tipSize*(0.7+0.6*t.seed)*scale;
  const long=['choir','spireFlute','spiral'].includes(K.tips);
  return {p:add(t.p,scl(t.d,size*(long?1.18:0.68))),r:size*(long?0.79:0.87)};
}

export function spreadTips(K,tips,count) {
  // A bounded farthest-first pass. Prefer a new direction when two tips
  // have similar clearance. Use the same order at every detail level.
  const pool=tips.slice().sort((a,b)=>a.k-b.k).map(t=>({t,env:envelope(K,t),score:Infinity}));
  const spacing=K.reefSpace??1;
  if(spacing===0) return pool.slice(0,count).map(c=>c.t);
  const chosen=[];
  while(pool.length && chosen.length<count) {
    let best=0;
    for(let i=1;i<pool.length;i++) if(pool[i].score>pool[best].score) best=i;
    const {t}=pool.splice(best,1)[0];
    let bestGap=-Infinity, factor=1;
    for(const f of [1,0.89,0.78,0.67,0.56]) {
      const e=envelope(K,t,f);
      let gap=Infinity;
      for(const other of chosen) gap=Math.min(gap,Math.hypot(...sub(e.p,other.p))-spacing*(e.r+other.r));
      if(gap>bestGap){bestGap=gap;factor=f;}
      if(gap>=0) break;
    }
    const e=envelope(K,t,factor);
    chosen.push({...e,t:{...t,small:factor}});
    for(const candidate of pool) {
      const c=candidate.env;
      const gap=Math.hypot(...sub(c.p,e.p))/(c.r+e.r);
      candidate.score=Math.min(candidate.score,gap+0.12*(1-dot(candidate.t.d,t.d))-Math.max(0,1-spacing)*candidate.t.k);
    }
  }
  return chosen.map(c=>c.t);
}

// Find roots on the actual outer mantle, including imported head meshes.
// One scan per crown. Empty angular bins are left alone.
export function mantleRoots(B,start,t,size,count) {
  const axis=t.socket?.T??t.d;
  const X=norm(cross(axis,Math.abs(axis[1])>0.9?[1,0,0]:Y)), Z=cross(X,axis);
  const bins=Array(count);
  for(let i=start;i<B.part.length;i++) {
    if(B.part[i]!==4) continue;
    const p=B.pos.slice(3*i,3*i+3), q=sub(p,t.p);
    const x=dot(q,X), z=dot(q,Z), r=Math.hypot(x,z);
    if(r<size*0.16) continue;
    const a=Math.atan2(z,x)/TAU+1;
    const slot=Math.floor((a-Math.floor(a))*count);
    if(!bins[slot] || bins[slot].r<r) bins[slot]={p,r,out:norm(add(scl(X,x),scl(Z,z))),axis,size,seed:t.seed,angle:a*TAU};
  }
  return bins.filter(Boolean);
}

// Spend only the remaining triangle allowance. Round-robin across heads,
// alternating opposite sides before filling in neighbouring filaments.
export function floaters(B,roots,K,level,room) {
  if(!roots.length || room<=0) return;
  const limit=Math.ceil((K.reefCount??18)*[1,8/18,2/18][level]);
  const requested=roots.reduce((n,r)=>n+Math.min(limit,r.length),0);
  // When geometry headroom allows, spend it on roundness and curve sampling.
  const macro=level===0 && room>=requested*240;
  const sides=macro?6:[4,3,3][level], steps=macro?19:[13,6,3][level], cost=sides*(2*steps+2);
  for(let i=0;i<limit;i++) for(const ring of roots) {
    if(room<cost) return;
    if(i>=ring.length) continue;
    const {p,out,axis,size,seed,angle}=ring[(i%2)*Math.ceil(ring.length/2)+Math.floor(i/2)];
    const phase=angle*3+seed*TAU, side=cross(axis,out);
    const len=size*(K.reefReach??1)*(1.13+K.coverLength*5)*(1+0.29*Math.sin(phase+angle*2));
    const bend=0.07+0.065*K.curl;
    const allowance=Math.max(0.13*size,K.height*1.27-p[1]-Math.max(0,out[1])*size*0.68-Math.abs(side[1])*size*0.35);
    const spine=[];
    for(let j=0;j<=steps;j++) {
      const u=j/steps, lift=u*u*(2-u);
      const spread=size*(0.46*Math.sin(u*2.35)+0.23*u+bend*lift*Math.sin(phase+u*6.8));
      const curl=size*u*(0.13+0.23*K.curl)*Math.sin(phase+u*6.4);
      const rise=Math.min(len,allowance)*lift;
      const drift=size*lift*(0.38+0.27*Math.sin(seed*TAU))+0.65*(len*lift-rise);
      const offset=add(scl(axis,size*0.48*u*(1-u)),add(scl(out,spread),scl(side,curl)));
      spine.push(add(p,add(offset,[drift,rise,0.22*drift])));
    }
    const width=size*(0.021+0.009*Math.cos(angle*2)**2)*(level?1.35:1);
    sweep(B,spine,u=>width*(1-0.8*u+0.49*Math.exp(-((u-0.94)**2)*720)),
      {sides,part:10,along:u=>u,seed,thick:u=>0.39-0.35*u,close:true,start:true,startOut:width});
    room-=cost;
  }
}
