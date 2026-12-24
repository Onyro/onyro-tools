// A branching cage with a continuous two-sided wall. At each fork the
// children inherit arcs of the same ring and share their dividing ribs.
import {V,TAU,frames,resample,rngOf} from '../alien-sheets/blocks.js';
const {add,sub,scl,cross,dot,norm}=V;
const mean=ps=>scl(ps.reduce(add,[0,0,0]),1/ps.length);
const mix=(a,b,t)=>add(a,scl(sub(b,a),t));
const distance=(a,b)=>Math.hypot(...sub(a,b));
const ring=(fn)=>Array.from({length:6},(_,i)=>fn(i));
const rotate=(a,i)=>a.slice(i).concat(a.slice(0,i));
const edges=(face,fn)=>face.forEach((a,i)=>fn(a,face[(i+1)%face.length],i));

function normals(P,F) {
  const N=P.map(()=>[0,0,0]);
  for(const f of F) {
    let n=[0,0,0];
    edges(f,(a,b)=>{n=add(n,cross(sub(P[a],P[f[0]]),sub(P[b],P[f[0]])));});
    const unit=norm(n);
    for(const i of f) N[i]=add(N[i],unit);
  }
  return N.map(n=>norm(n));
}

// Split each edge exactly once, including edges shared across forks.
function refine(P,F,edgeMids) {
  const cache=new Map(), quads=[];
  for(const f of F) {
    const mid=[];
    edges(f,(a,b)=>{
      const key=Math.min(a,b)*65536+Math.max(a,b);
      if(!cache.has(key)) cache.set(key,P.push(mix(P[a],P[b],0.5))-1);
      mid.push(cache.get(key));
      edgeMids.get(a)?.set(b,cache.get(key));
      edgeMids.get(b)?.set(a,cache.get(key));
    });
    const center=P.push(mean(f.map(i=>P[i])))-1;
    f.forEach((v,i)=>quads.push([v,mid[i],center,mid[(i+3)%4]]));
  }
  return quads;
}

function relax(P,F,passes,locked) {
  const adj=P.map(()=>[]);
  for(const f of F) edges(f,(a,b)=>adj[a].push(b));
  for(let t=0;t<passes;t++) {
    const next=P.map((p,i)=>locked.has(i)?p:mix(p,mean(adj[i].map(j=>P[j])),0.48));
    for(let i=0;i<P.length;i++) P[i]=next[i];
  }
}

// The dual of an irregular triangulation gives rounded cells of varying
// valence. Walk incident corners in winding order, including open ends.
function cells(cage,faces,radii,ends,rand) {
  const P=[], R=[], loops=[], fans=cage.map(()=>new Map()), boundary=new Map();
  function point(p,r){R.push(r);return P.push(p)-1;}
  function face(f) {
    const center=point(mean(f.map(i=>cage[i])),f.reduce((r,i)=>r+radii[i],0)/f.length);
    edges(f,(i,next,j)=>fans[i].set(next,{center,prev:f[(j+f.length-1)%f.length]}));
  }
  for(const q of faces) {
    const [a,b,c,d]=rotate(q,rand()>0.5?1:0);
    if(rand()<0.18) face(q);
    else {face([a,b,c]);face([c,d,a]);}
  }
  for(const end of ends) {
    const row=end.row, rim=[];
    edges(row,(i,j)=>{
      rim.push(point(cage[i],radii[i]));
      const m=point(mix(cage[i],cage[j],0.5),(radii[i]+radii[j])*0.5);
      rim.push(m);
    });
    row.forEach((v,j)=>{
      const sign=end.base?-1:1;
      boundary.set(v,{a:rim[2*j],start:row[(j+sign+6)%6],
        from:rim[(2*j+sign+12)%12],to:rim[(2*j-sign+12)%12]});
    });
    end.row=rim;
  }
  fans.forEach((fan,i)=>{
    const rim=boundary.get(i), loop=rim?[rim.a,rim.from]:[];
    let key=rim?.start??fan.keys().next().value;
    for(let n=0;n<fan.size;n++) {
      const c=fan.get(key);
      if(!c) break;   /* a fan the walk cannot close: a smaller loop, never a throw */
      loop.push(c.center);
      key=c.prev;
    }
    if(rim) loop.push(rim.to);
    loops.push(loop);
  });
  return {P,R,loops};
}

// Pair disjoint neighbouring pores along the growth direction. Leave
// opposite walls, sockets and the rim intact. Reuse the outer perimeter.
function pairPores(loops,skin,N,locked) {
  const owners=new Map(), candidates=[], paired=new Map(), taken=new Set();
  const centers=loops.map(f=>mean(f.map(i=>skin[i])));
  loops.forEach((f,i)=>edges(f,(a,b)=>{
    owners.set(a*skin.length+b,i);
    const j=owners.get(b*skin.length+a);
    if(j==null || f.some(x=>locked.has(2*x)) || loops[j].some(x=>locked.has(2*x))) return;
    if(f.filter(x=>loops[j].includes(x)).length!==2) return;
    const axis=sub(centers[i],centers[j]), span=Math.hypot(...axis);
    const ratio=distance(skin[a],skin[b])/span;
    if(ratio<0.24 || ratio>1.3 || Math.abs(axis[1])<span*0.52) return;
    const ring=rotate(f,f.indexOf(b)).concat(rotate(loops[j],loops[j].indexOf(a)).slice(1,-1));
    const n=norm(mean(ring.map(x=>N[x])));
    if(ring.some(x=>dot(n,N[x])<0.12)) return;
    candidates.push({i,j,ring,score:span*(1+ratio*0.45)});
  }));
  candidates.sort((a,b)=>b.score-a.score);
  for(const candidate of candidates) {
    const {i,j,ring}=candidate;
    if(ring.some(x=>taken.has(x))) continue;
    ring.forEach(x=>taken.add(x));
    paired.set(i,candidate);
    paired.set(j,null);
  }
  return paired;
}

/** the six-vertex start ring of one child: its share of the parent's rim, the neighbouring spoke, the hub centre (three children) and its own spoke; one child takes five rim vertices and its spoke, never a seventh */
export function sectorOf(rim,n,i,spoke,middle) {
  const step=Math.floor(6/n), sector=Array.from({length:n===1?5:step+1},(_,j)=>rim[(step*i+j)%6]);
  if(n>1) sector.push(spoke[(i+1)%n]);
  if(n===3) sector.push(middle);
  sector.push(spoke[i]);
  return sector;
}

export function lattice(B,sk,K,level,terminals,budget=Infinity) {
  const H=K.height, rand=rngOf(K.seed*497+19);
  const open=Math.min(1,Math.max(0,K.reefWindows??0));
  const cage=[], radii=[], faces=[], ends=[], locked=new Set();
  const vertex=(p,r)=>{radii.push(r);return cage.push(p)-1;};
  const children=new Map(sk.stems.map(s=>[s.id,[]]));
  for(const s of sk.stems) if(s.parent) children.get(s.parent.id).push(s);
  let skipped=0;
  const hosts=new Map();
  /* a triangle budget of its own: the belts a slider setting asks for are counted first (about 536 triangles a belt at the full level, 134 below, as the reserve below) and thinned together until they fit */
  const kidsOf=(s)=>(children.get(s.id)??[]).slice(0,3);
  const minOf=(lv)=>level===2?(lv?(lv>1?1:2):3):(lv?2:4);   /* the fewest belts of a stem; the far level may go lower (its floor was 5,276 triangles against a 5,000 budget) */
  const denseOf=(s,thin)=>{const d=s.level?[kidsOf(s).length?6:4,3,2][level]:[8,5,3][level]+Math.round(K.reefVines*[1,0.5,0.25][level]);return Math.max(minOf(s.level),Math.floor(d*thin));};
  const beltsOf=(thin)=>sk.stems.reduce((n,s)=>n+Math.max(minOf(s.level),denseOf(s,thin)-Math.round(open*(s.level?0.39:0.54)*denseOf(s,thin))),0);
  let thin=1;
  for(let i=0;i<8&&beltsOf(thin)*(level===0?536:134)>budget;i++) thin*=0.8;
  function grow(s,start,origin) {
    const kids=kidsOf(s), depth=s.level;
    const raw=s.pts.slice(depth?2:0).map(p=>p.slice(0,3));
    if(origin) raw.unshift(origin);
    const dense=denseOf(s,thin);
    // Remove whole belts of cells. Preserve both ends of a fork and never
    // decimate the terminal socket. Keep a denser belt at each shoulder.
    const count=Math.max(minOf(depth),dense-Math.round(open*(depth?0.39:0.54)*dense));
    skipped+=dense-count;
    const spine=resample(raw,count), F=frames(spine);
    let last=start;
    const bands=[];
    hosts.set(s.id,bands);
    for(let i=start?1:0;i<=count;i++) {
      const u=i/count, {p,N,B:bin,T}=F[i], phase=K.twist*u*(depth?1.4:4.7)*(1-0.42*open);
      const step=i>0 && i<count?Math.min(distance(p,F[i-1].p),distance(p,F[i+1].p)):0;
      const wave=0.36*open*step*Math.sin(i*1.72+s.id);
      const width=(depth===0?0.082:0.049*0.68**(depth-1))*H*Math.sqrt(K.girth);
      const radius=width*(1+(depth?0.24:1.04)*(1-u)**3.6+0.31*u**3)*(kids.length?1:1-0.8*u**3);
      let row=ring(j=>{
        const angle=TAU*(j+0.39*(rand()-0.5)+open*0.36*Math.sin(1.0472*j+i*0.63))/6+phase;
        const r=radius*(0.88+0.23*rand()+0.12*Math.cos(3*angle+u*5));
        const axis=add(scl(N,Math.cos(angle)),scl(bin,Math.sin(angle)));
        const h=wave+0.14*open*step*Math.sin(angle*2+i);
        const q=add(add(p,scl(axis,r*(1+0.17*open))),scl(T,h));
        if(!depth) {
          q[1]=Math.max(0,q[1]*Math.min(1,u*7));
          q[0]+=H*0.038*Math.sin(u*TAU)*(1-u);
          q[2]+=H*0.032*Math.sin(u*Math.PI);
        }
        return vertex(q,r);
      });
      if(last) {
        if(i===1 && start) {
          const costs=ring(j=>last.reduce((d,v,k)=>d+distance(cage[v],cage[row[(k+j)%6]]),0));
          row=rotate(row,costs.indexOf(Math.min(...costs))); /* spread-ok: six ring costs */
          F.forEach(f=>{
            const angle=TAU*costs.indexOf(Math.min(...costs))/6; /* spread-ok: six ring costs */
            const x=f.N,y=f.B;
            f.N=add(scl(x,Math.cos(angle)),scl(y,Math.sin(angle)));
            f.B=add(scl(y,Math.cos(angle)),scl(x,-Math.sin(angle)));
          });
        }
        edges(last,(a,b,j)=>faces.push([a,row[j],row[(j+1)%6],b]));
      } else ends.push({row,base:true});
      bands.push(row);
      last=row;
    }
    const frame=F.at(-1), p=frame.p;
    if(!kids.length) {ends.push({row:last,frame,tip:terminals.get(s)});return;}
    // Align sectors with outgoing limbs, checking both cyclic orientations.
    const n=kids.length, step=Math.floor(6/n);   /* n is 1 to 3 (kidsOf): 6, 3 or 2 */
    const dirs=kids.map(k=>norm(sub(k.pts.at(-1),p)));
    let best=-Infinity, order, rim;
    for(let shift=0;shift<6;shift++) for(const sign of [-1,1]) {
      const seq=kids.map((_,j)=>(n+j*sign)%n), row=rotate(last,shift);
      const score=seq.reduce((v,k,j)=>v+dot(dirs[k],norm(sub(cage[row[j*step+1]],p))),0);
      if(score>best){best=score;order=seq;rim=row;}
    }
    const r=radii[rim[0]], hub=add(p,scl(frame.T,0.75*r));
    const middle=n===3?vertex(hub,r):null;
    const spoke=order.map((_,i)=>vertex(mix(cage[rim[i*step]],hub,n===3?0.54:0.73),r));
    order.forEach((k,i)=>{
      grow(kids[k],sectorOf(rim,n,i,spoke,middle),p);
    });
  }
  grow(sk.stems[0]);
  for(const {row} of ends) for(const v of row) locked.add(v);
  relax(cage,faces,2,locked);
  const {P:skin,R,loops}=cells(cage,faces,radii,ends,rand);
  const N=normals(skin,loops), P=[], wall=[];
  for(let i=0;i<skin.length;i++) {
    const t=R[i]*0.17*Math.min(1,0.28+skin[i][1]*35/H);
    P.push(add(skin[i],scl(N[i],t)),add(skin[i],scl(N[i],-t)));
  }
  const fixed=new Set();
  for(const {row} of ends) for(const v of row) fixed.add(2*v);
  const pairs=K.reefBody==='cavernous'?pairPores(loops,skin,N,fixed):new Map();
  const holes=[];
  for(const [index,original] of loops.entries()) {
    const z=rand(), pair=pairs.get(index);
    if(pair===null) continue;
    const f=pair?.ring??original;
    const center=mean(f.map(i=>skin[i]));
    // Vary pore diameter separately from rib spacing. Leave small eyes
    // between large windows instead of inflating every hole uniformly.
    const opening=pair?0.86-0.003*K.reefLinks:(1-open)*(0.53+0.37*z)+open*(0.32+0.65*(1-(1-z)**2.4))-0.006*K.reefLinks;
    const hole=f.map(i=>P.push(mix(center,skin[i],opening))-1);
    holes.push({index,hole,other:pair?.j});
    edges(f,(a,b,i)=>{
      const x=hole[i], y=hole[(i+1)%f.length];
      wall.push([2*a,2*b,y,x],[2*b+1,2*a+1,x,y]);
    });
  }
  for(const {row,base} of ends) {
    edges(row,(a,b)=>{
      const q=[2*a,2*b,2*b+1,2*a+1];
      wall.push(base?q:q.reverse());
      fixed.add(2*a);
    });
  }
  const edgeMids=new Map([...fixed].map(i=>[i,new Map()]));
  const quads=level===0?refine(P,wall,edgeMids):wall;
  relax(P,quads,level===0?3:1,fixed);
  const normal=normals(P,quads), offset=B.part.length;
  P.forEach((p,i)=>{
    const u=Math.min(1,Math.max(0,p[1]/H));
    B.pos.push(...p); B.nrm.push(...normal[i]); B.part.push(u<0.36?0:1);
    B.along.push(u); B.seed.push(0.42); B.thick.push(0.64); B.fs.push(H*0.009);
    B.uv.push((p[0]+p[2])*2/H,u); B.chart.push(-1); B.st.push(0,0);
  });
  // Split warped cells along the diagonal with the least normal discontinuity.
  function agreement(a,b,c) {
    const n=norm(cross(sub(P[b],P[a]),sub(P[c],P[a])));
    return dot(n,add(normal[a],add(normal[b],normal[c])));
  }
  for(const [a,b,c,d] of quads) {
    if(Math.min(agreement(a,b,c),agreement(a,c,d))<Math.min(agreement(b,c,d),agreement(b,d,a)))
      B.idx.push(offset+b,offset+c,offset+d,offset+b,offset+d,offset+a);
    else B.idx.push(offset+a,offset+b,offset+c,offset+a,offset+c,offset+d);
    const part=B.part[offset+a];
    B.partTris[part]=(B.partTris[part]??0)+2;
  }
  // Bind the cover to a real cell edge on its own limb, never the hollow axis.
  const anchors=new Map();
  for(const [id,bands] of hosts) {
    anchors.set(id,bands.map(row=>row.map(i=>P[2*loops[i][0]])));
  }
  for(const {row,frame,tip} of ends) if(tip) {
    const ring=[];
    edges(row,(a,b)=>{
      ring.push(offset+2*a);
      if(level===0) ring.push(offset+edgeMids.get(2*a).get(2*b));
    });
    tip.socket={...frame,sides:ring.length,ring,along:1};
  }
  const anchor=site=>{
    const goal=add(site.p,scl(site.out,0.05*H));
    let bands=anchors.get(site.host);
    if(!bands) {   /* a stem the lattice did not grow (a fourth limb of one fork): the nearest grown row */
      let bd=Infinity; for(const bs of anchors.values()) for(const r of bs) for(const q of r) { const d=distance(q,goal); if(d<bd){bd=d;bands=[r];} }
    }
    const row=bands[Math.round(site.u*(bands.length-1))]??bands[0];
    return row.reduce((a,b)=>distance(a,goal)<distance(b,goal)?a:b);
  };
  // Six cells per removed belt, about 5.6 sides per cell, four
  // triangles per side before subdivision. Do not spend this on caps.
  return {anchor,reserve:skipped*(level===0?536:134)+pairs.size*(level===0?16:4),cells:holes.length,holes};
}
