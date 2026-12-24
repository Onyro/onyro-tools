// @part job: Tideglass crowns for the hybrid tree. Attach to real terminal frames.
import { V, TAU, grid, beads, sweep, ribbon, rngOf } from '../alien-sheets/blocks.js';
import { oralDisc } from './oral-disc.js';
import { flutedHead } from '../fluted-anemone.js';
import { discHead } from '../disc-anemone.js'; import { newLook } from '../../shading/look-rounds.js';
import { branchSkeleton, movedBag } from '../components/tip-heads.js';
const { add, scl, cross, norm } = V;

// The disc anemone's branching grammar, copied into the hybrid stem contract.
// Never rescale the cached grammar in place.
export function discSkeleton(K) {
  const H=K.height, gens=Math.min(3,Math.max(1,K.levels-1));
  const split=gens===3?2:K.branching<0.76?2:3;
  const tree=branchSkeleton({branchGens:gens,branchSplit:split,branchSeed:K.seed,
    branchFalloff:0.94-K.clearTrunk*0.68,branchSpread:34*K.spread,branchCurl:K.twist*0.6-K.droop},
    {seed:K.seed,trunkLen:H*0.4,footR:H*0.028*K.girth});
  const min=[0,0,0], max=[0,0,0];
  const stems=tree.branches.map(b=>{
    const ids=b.parent<0?b.pts:[tree.branches[b.parent].pts.at(-1),...b.pts];
    const pts=ids.map((idx,i)=>{
      const p=tree.nodes[idx].slice();
      p[0]+=p[1]*Math.tan(K.lean*Math.PI/180);
      for(let j=0;j<3;j++){min[j]=Math.min(min[j],p[j]);max[j]=Math.max(max[j],p[j]);}
      return [...p,b.r0+(b.r1-b.r0)*i/(ids.length-1)];
    });
    // Start the fork inside the parent. The shoulder follows its tangent
    // before curving out, avoiding a flat socket at the first split.
    if (b.parent>=0) {
      const parent=tree.branches[b.parent], end=pts[0].slice(0,3);
      const prev=tree.nodes[parent.pts.at(-2)].slice();
      prev[0]+=prev[1]*Math.tan(K.lean*Math.PI/180);
      const axis=norm(V.sub(end,prev)), out=norm(V.sub(pts[1],end));
      const reach=Math.min(parent.r1*2.7,Math.hypot(...V.sub(end,prev))*0.85);
      pts[0]=[...add(end,scl(axis,-reach)),Math.min(b.r0,parent.r1*0.68)];
      pts.splice(1,0,[...add(add(end,scl(axis,-reach*0.29)),scl(out,reach*0.22)),b.r0*1.17]);
    }
    const dirs=pts.map((p,i)=>norm(V.sub(pts[Math.min(i+1,pts.length-1)],pts[Math.max(i-1,0)])));
    return {pts,dirs,id:b.id,level:b.gen,parent:b.parent<0?null:{id:b.parent}};
  });
  return {stems,bounds:{min,max},height:max[1]};
}

export const reefTips = {
  lagoonBell:{name:'Lagoon bells',words:'folded violet bells with a dense lime fringe',most:5,cost:23500,reef:true},
  aurora:{name:'Aurora tendrils',words:'swept translucent fingers, pearl bulbs and a rippled throat',most:5,cost:23500,reef:true},
  vesper:{name:'Ember colony',words:'a deep velvet well ringed with fluorescent feeding buds',most:6,cost:17800,reef:true},
  moonmilk:{name:'Moonmilk disc',words:'a radially veined disc ringed by three rows of translucent fingers',most:5,cost:22200,reef:true},
  spireFlute: { name:'Cathedral flutes', words:'rising spires with deeply pleated lips', most:12, cost:4800, reef:true },
  spiral: { name:'Helix bells', words:'twisting translucent trumpets with curling petal sails', most:12, cost:6500, reef:true },
  nova: { name:'Star discs', words:'scalloped sunbursts with radially striped gills', most:13, cost:4800, reef:true },
  manta: { name:'Manta discs', words:'a rolling saddle of fleshy twin fins with a luminous pupil', most:11, cost:6200, reef:true },
  choir: { name: 'Fluted choir', words: 'pleated fluted anemones with disc anemone satellites', most: 9, cost: 9100, reef: true },
  aureole: { name: 'Eclipse disc', words: 'pleated black opal parasols, gilt gills and an electric eye', most: 23, cost: 4100, reef: true },
  vellum: { name: 'Veil petals', words: 'a double whorl of floating glass fins around a fluted trumpet', most: 15, cost: 7500, reef: true },
  medusa: { name: 'Medusa flutes', words: 'ribbed throats and long curling tentacles with luminous pearls', most: 19, cost: 5600, reef: true }
};

// Follow the final branch frame into the head instead of rotating the base in
// place. Reuse its exact end ring including normals. Bundle hosts have no ring
// in the hybrid stream, so bury the start just inside the original limb.
function neckOf(B,t,up,size,level) {
  const socket=t.socket, d=socket?.T??t.d, start=socket?.p??add(t.p,scl(d,-0.5*t.r));
  const radius=Math.min(size*0.19,Math.max(size*0.064,t.r*1.08));
  const length=Math.max(0.19*size,2.4*Math.min(t.r,size*0.16));
  const steps=[7,4,2][level], sides=socket?.sides??[9,6,4][level];
  const spine=[start];
  for(let i=0;i<steps;i++) {
    const u=i/(steps-1), w=u*u*(3-2*u);
    const dir=norm(add(scl(d,1-w),scl(up,w)));
    spine.push(add(spine[i],scl(dir,length/steps)));
  }
  const along=socket?.along??0.87;
  const {v0}=sweep(B,spine,u=>t.r+(radius-t.r)*u*u*(3-2*u),{
    sides, close:true, closeOut:radius*0.25, up:socket?.N, part:1, seed:t.seed, along:u=>along+(1-along)*u, thick:()=>0.72
  });
  if(socket) for(let j=0;j<=sides;j++) {
    const a=socket.ring?.[j%sides]??socket.first+j, b=v0+j;
    for(const field of [B.pos,B.nrm]) for(let c=0;c<3;c++) field[b*3+c]=field[a*3+c];
    B.thick[b]=B.thick[a]; B.seed[b]=B.seed[a];
  }
  return {...t,p:spine.at(-1),r:radius};
}

// Import the source recipes' rootless heads, preserving UVs and the stalk's attachment.
function graft(B, K, t, up, X, Z, size, level, disc) {
  const keys={seed:K.seed,flutes:20,fluteDepth:0.21,waist:0.32,tentacles:54,rows:2,
    tentLength:0.38,twist:K.twist,curl:0.7+K.curl,feet:0,lean:0,
    ...(newLook('tideglass')?{}:{rootBlend:0,mouthFolds:0,tubeUV:1})};   /* the fluted anemone's new head comes in with this kind's own round */
  const get=disc?discHead:flutedHead;
  const head=get(keys,level+1,12), scale=size*1.26/get(keys,1,12).foot.height;
  const basis=[...scl(X,scale),0,...scl(up,scale),0,...scl(Z,scale),0,...t.p,1];
  // Match the broad base to the branch radius. Adjust normals by the inverse
  // transpose of the taper and leave the cached source geometry untouched.
  const attrs=head.bag.attrs, P=attrs.position.data.slice(), N=attrs.normal.data.slice();
  const base=Math.min(1,Math.max(0.035,t.r/(scale*head.foot.baseRadius)));
  let ymin=Infinity;
  for(let i=1;i<P.length;i+=3) ymin=Math.min(ymin,P[i]);
  // The head recipes sink their foot into soil. Ease that hidden section
  // inside the neck without dragging the crown or flattening its normals.
  const span=head.foot.height*0.38;
  const lift=Math.max(0,-ymin-t.r*0.52/scale);
  const reach=Math.max(span,3*lift);
  for(let i=0;i<P.length;i+=3) {
    const q=Math.min(1,(P[i+1]-ymin)/reach);
    P[i+1]+=lift*(1-q*q*(3-2*q));
    N[i+1]/=1-6*q*(1-q)*lift/reach;
    const u=Math.min(1,Math.max(0,P[i+1]/span));
    if(u===1) continue;
    const f=base+(1-base)*u*u*(3-2*u), slope=(1-base)*6*u*(1-u)/span;
    N[i]/=f; N[i+2]/=f;
    N[i+1]-=slope*(P[i]*N[i]+P[i+2]*N[i+2]);
    P[i]*=f; P[i+2]*=f;
  }
  const fitted={...head.bag,attrs:{...attrs,position:{w:3,data:P},normal:{w:3,data:N}}};
  const {attrs:a,n,idx}=movedBag(fitted,basis), off=B.part.length;
  // Disc UVs in the source are material lookup coordinates. Parameterise
  // the graft around its local axis before rotating it onto the branch.
  const append=(i,wrap=0)=>{
    const id=Math.round((a.partId??a.part).data[i]), u=a.curveu.data[i];
    const part=disc?(id===2?5:id===1?2:4):(id===4?2:id===3?5:4);
    B.pos.push(a.position.data[i*3],a.position.data[i*3+1],a.position.data[i*3+2]);
    B.nrm.push(a.normal.data[i*3],a.normal.data[i*3+1],a.normal.data[i*3+2]);
    if(disc) {
      const angle=Math.atan2(P[i*3+2],P[i*3])/TAU+0.5;
      const radial=Math.hypot(P[i*3],P[i*3+2])/head.foot.ext;
      B.uv.push(angle+wrap,id===3?P[i*3+1]/head.foot.height:radial);
    } else B.uv.push(a.uv.data[i*2],a.uv.data[i*2+1]);
    B.part.push(part); B.along.push(u); B.seed.push(t.seed);
    const tissue=disc?(id===3?0.83-0.36*u:0.22+0.19*u):(id===2?0.19:0.86-0.54*u);
    B.thick.push(part===4?tissue:part===5?0.46:0.42-0.31*u); B.fs.push(size*0.032);
  };
  for(let i=0;i<n;i++) append(i);
  const wrapped=new Map();
  for(let i=0;i<idx.length;i+=3) {
    const part=B.part[off+idx[i]];
    const A=B.uv[(off+idx[i])*2], C=B.uv[(off+idx[i+1])*2], D=B.uv[(off+idx[i+2])*2];
    const seam=disc && Math.max(A,C,D)-Math.min(A,C,D)>0.5;
    for(let j=i;j<i+3;j++) {
      const k=idx[j];
      if(seam && B.uv[(off+k)*2]<0.5) {
        if(!wrapped.has(k)){wrapped.set(k,B.part.length);append(k,1);}
        B.idx.push(wrapped.get(k));
      } else B.idx.push(off+k);
    }
    B.partTris[part]=(B.partTris[part]??0)+1;
  }
}

// Same attachment, yaw and gross outline at every resolution. Part 4 is folded
// mantle, part 5 the luminous organ. Use the existing cover ramp for filaments.
export function addCrown(B, K, t, size, level, ordinal) {
  const up=t.socket?.T??norm(t.d);
  t=neckOf(B,t,up,size,level);
  const tower=K.tips==='spireFlute', helix=K.tips==='spiral', nova=K.tips==='nova', manta=K.tips==='manta';
  const sail = K.tips === 'vellum'||helix||manta, jelly = K.tips === 'medusa';
  const X = norm(cross(up, Math.abs(up[1]) > 0.9 ? [1,0,0] : [0,1,0])), Z = cross(X,up);
  const choir=K.tips==='choir', disc=K.skeleton==='discL'?ordinal%3!==1:ordinal%4===2;
  if(choir && level<2) return graft(B,K,t,up,X,Z,size,level,disc);
  const ray = a => add(scl(X,Math.cos(a)),scl(Z,Math.sin(a)));
  const at = (h,r,a) => add(t.p,scl(add(scl(up,h),scl(ray(a),r)),size));
  if(K.tips==='lagoonBell'||K.tips==='aurora'||K.tips==='vesper'||K.tips==='moonmilk') return oralDisc(B,K,t,size,level,at);
  if (level===2) {
    // Replace fragile decimated filaments with a continuous silhouette.
    const h=tower?1.42:helix?1.16:choir?1.19:jelly?0.98:sail?0.76:0.43, r=tower?0.54:choir?0.81:jelly?0.72:0.88;
    const profile=[[t.r/size,-0.026],[choir?0.19:0.22,h*0.49],
      [r*0.68,h*0.76],[r,h*(disc&&choir?0.91:0.84)],[r*0.81,h],[0.012,h*0.97]];
    grid(B,5,9,(i,j)=>({p:at(profile[i][1],profile[i][0],TAU*(j%9)/9),part:4,
      along:i/5,seed:t.seed,thick:0.68-i*0.09,fs:size*0.1}),{wrap:true});
    return;
  }
  const phase = TAU*t.seed, ribs = tower?12:nova?8:7+Math.round(t.seed*4);
  const R=tower?0.48:helix?0.4:nova?0.81:manta?0.66:sail?0.34:jelly?0.29:0.63;
  const H=tower?1.16:helix?0.86:manta?0.34:jelly?0.6:sail?0.42:0.23;
  const ripple=(a,k)=>Math.cos(ribs*a+k*(helix?1.24:tower?0.08:0.22));
  const waveAt=(a,k)=>manta?0.24*Math.cos(2*a+phase):tower?0.18*Math.cos(6*a):0.059*Math.sin(3*a+phase)+0.029*ripple(a,k);
  const radial=(a,k)=>1+(nova?0.22:tower||helix?0.15:0.085)*ripple(a,k)+(manta?0.27*Math.cos(2*a+phase):0);
  const neck = Math.max(0.055,Math.min(0.21,t.r/size));
  // Continuous lower neck, ribbed underside, rolled lip and recessed oral disc.
  const profile = [[neck,-0.04],[neck*1.17,H*0.23],[R*0.37,H*0.57],[R*0.74,H*0.74],
    [R,H],[R*0.97,H+0.048],[R*0.8,H+0.039],[R*0.5,H+0.07],[R*0.23,H+0.026],[R*0.04,H+0.024]];
  const rows = [[0,1,2,3,4,5,6,7,8,9],[0,2,4,5,7,9]][level], sides = [44,22][level];
  grid(B,rows.length-1,sides,(i,j)=>{
    const k=rows[i], [r,h]=profile[k], a=TAU*(j%sides)/sides+phase;
    const wave=(r/R)**2*waveAt(a,k);
    return {p:at(h+wave,r*radial(a,k),a),part:4,along:k/9,seed:t.seed,thick:0.87-0.69*r/R,fs:size*0.04};
  },{wrap:true});

  const bright=[{p:at(H+0.055,0,0),r:size*R*0.26,part:5,seed:t.seed,thick:0.12,along:1}];
  const count=tower?12:nova?20:manta?8:sail?10:jelly?24:16;
  for(let i=0;i<count;i+=level?2:1) {
    const a=phase+i*TAU/count, alternate=i%2, l=0.82+0.19*Math.sin(i*17+phase);
    const petal=sail || (!jelly && alternate), spine=[], n=level?3:petal?9:tower?18:10;
    for(let j=0;j<=n;j++) {
      const u=j/n, arc=u*Math.PI, curl=K.curl;
      const r=R*0.72+u*(sail?0.57:jelly?0.55:0.33)*l+0.11*Math.sin(arc);
      const h=H-0.055+l*((sail?0.46:jelly?0.65:0.23)*Math.sin(arc*0.82)
        +u*(alternate?0.19:-0.025)-curl*u*u*(jelly?0.62:0.32));
      // Seat each petal on the folded rim at its actual wave phase.
      const angle=a+u*((helix?1.06:0.17)+curl*0.32)+0.11*Math.sin(arc+phase);
      const seat=H*0.74+0.74**2*waveAt(angle,3);
      const blend=(1-u)**4;
      spine.push(at(h+(seat-H+0.055)*blend,r+R*(0.74*radial(angle,3)-0.72)*blend,angle));
    }
    if(petal) {
      ribbon(B,{spine,M:level?2:sail?7:4,side:k=>ray(a+Math.PI/2+k/n*0.4),
        width:u=>size*(sail?0.32:0.105)*(0.08+Math.sin(Math.PI*u)**0.7),
        cup:0.26, ribs:2,ribDepth:0.065,ruffle:0.15,edgeCurl:0.18,phase:a,
        part:()=>4, along:u=>u,thin:(u,x)=>0.44-0.21*Math.abs(x)-0.12*u,seed:t.seed});
    } else {
      sweep(B,spine,u=>size*(jelly?0.036:0.021)*(1-0.86*u),
        {sides:level?3:6,part:2,seed:t.seed,close:true,start:true,startOut:size*0.016,thick:u=>0.44-0.33*u});
      if(!level && K.tipBead>0.05) bright.push({p:spine[n],r:size*0.028*K.tipBead,part:5,along:1,seed:t.seed,thick:0.06});
    }
  }
  beads(B,bright,{rings:level?3:5,segs:level?6:9});
}

export function species(seed) {
  const rng=rngOf(seed), pick=a=>a[Math.floor(rng()*a.length)];
  const skeleton=pick(['candelabra','fan','cloud','lantern','spire','coral']);
  const classic=pick(['choir','aureole','vellum','medusa']), fork=seed%8===0;
  const tips=seed>=30 && (seed%10===6 || seed===30)?'lagoonBell':seed>=29 && seed%10===9?'aurora':seed>=27 && seed%10===7?'vesper':seed>=28 && seed%10===8?'moonmilk':seed%10>=5 || seed<20 || seed===44 ? classic : ['spireFlute','spiral','nova','manta','choir'][seed%10];
  const anatomy=tips==='lagoonBell'||tips==='aurora'||tips==='vesper'||tips==='moonmilk';
  const cellular=anatomy||fork||seed===7||seed===20||seed===22;
  return {seed,skeleton:cellular?'discL':skeleton,tips:anatomy?tips:fork?'choir':tips,palette:anatomy?tips:pick(tips===classic?['nacre','nightfire','brine']:['lagoonFire','ion','ghostReef']),
    height:4+6*rng(),levels:3,spread:0.8+0.65*rng(),twist:0.27+0.55*rng(),branching:0.68+0.44*rng(),
    droop:-0.32+0.53*rng(),covering:pick(['tendrils','beads','cilia']),coverDensity:0.15+0.28*rng(),
    coverLength:0.045+0.08*rng(),hang:-0.88+0.76*rng(),curl:0.32+0.98*rng(),tipSize:0.105+0.085*rng(),
    reefBody:cellular?'cavernous':'auto',reefWindows:cellular?0.78+0.055*(seed%5):0,reefCount:anatomy?3:18,reefLinks:seed%3===0?0:8+seed%9,reefVines:!cellular?0:seed%5===0?5:3+seed%4,tipCount:1,tipBead:0.64+0.62*rng(),through:1.04,sheen:0.72,gloss:0.74,glow:0.67,sway:0.48,knobsV:'2'};
}
