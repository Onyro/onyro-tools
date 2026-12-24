// The oral surface runs inward from the rim to a puckered slit. The
// tentacles use the very same surface points as the folds beneath them.
import { TAU, grid, sweep, V, rngOf } from '../alien-sheets/blocks.js';

export function oralDisc(B,K,t,size,level,at) {
  const bell=K.tips==='lagoonBell', aurora=K.tips==='aurora', colony=K.tips==='vesper', rand=rngOf(K.seed+Math.floor(t.seed*1e6));
  const spin=TAU*t.seed, sectors=colony?32:40;
  const M=[sectors*3,sectors,16][level], R=colony?0.68:0.73;
  const neck=t.r/size;
  const rows=[
    [neck,-0.025],[neck*1.35,0.12],[0.42,0.22],[0.78,0.29],[0.97,0.42],
    [1,0.56],[0.94,0.62],[0.84,0.65],[0.74,0.65],[0.64,0.63],
    [0.54,0.61],[0.42,0.60],[0.30,0.59],[0.19,0.59],[0.135,0.64],
    [0.095,0.61],[0.067,0.50],[0.003,0.49]
  ];
  const sample=(k,j)=>{
    const [r,h]=rows[k], f=j/M, a=f*TAU+spin+0.12*Math.sin(5*r+spin);
    const fold=level===0?Math.cos(sectors*f*TAU):0;
    const lip=bell?0.21*Math.sin(3*a+spin)+0.08*Math.sin(5*a):Math.sin(3*a+spin)*0.051+Math.cos(5*a)*0.022;
    const radius=k<2?r:R*r*(1+0.055*Math.cos(4*a+spin)+0.012*fold);
    const slit=k>12?(k-12)/5:0;
    const wave=r*r*lip+0.011*r*fold+(colony&&k>8?-0.135*(1-r):0);
    const axis=k>12?1-slit*0.68:1;
    const p=at(h*(bell?1.67:1)+wave,radius*(axis+slit*0.55*Math.cos(2*a)),a);
    return {p,a,r};
  };
  const slices=level===2?[0,3,5,8,13,16,17]:level===1?[0,2,4,5,6,7,8,9,10,12,14,16,17]:rows.map((_,i)=>i);
  // A duplicated boundary ring prevents interpolation through unrelated part IDs.
  const join=slices.indexOf(5);
  for(const [section,part] of [[slices.slice(0,join+1),4],[slices.slice(join),11]]) grid(B,section.length-1,M,(i,j)=>{
    const k=section[i], {p,r}=sample(k,j%M);
    return {p,part,along:part===4?k/5:1-r,u:j/M,v:part===4?k/5:r,seed:t.seed,thick:k<5?0.74-0.085*k:0.22+0.5*(1-r),fs:size*0.028};
  },{wrap:true});
  if(level===2) return;
  const bands=colony?[5,6,7,8,9,10]:[6,7,8];
  for(const k of bands) for(let j=0;j<sectors;j++) {
    // Generate variation in the same order even when dropping outer fingers.
    const variation=rand(), bias=rand()-0.5, shade=rand();
    if(level && (j%2 || (colony && k%2))) continue;
    const slot=Math.round((j+0.5*(k%2))*M/sectors)%M;
    const {p,a}=sample(k,slot);
    const n=level?4:colony?4:11, path=[];
    const reach=bell?0.15+0.17*variation:colony?0.072+0.104*variation:aurora?0.44+0.37*variation:0.24+0.31*variation;
    const slope=bell?0.12:colony?0.28:(8-k)*0.41+0.23;
    const outward=V.sub(at(0,1,a),t.p), tangent=V.sub(at(0,1,a+Math.PI/2),t.p);
    const vertical=V.sub(at(1,0,0),t.p);
    for(let i=0;i<=n;i++) {
      const u=!level && !colony && i===n-1?0.979:i/n, d=reach*u;
      const side=d*(bias*0.62+K.curl*0.22*Math.sin(u*4+spin+j)+(aurora?0.35*Math.sin(spin+a+2*u):0));
      const bend=d*(slope+u*0.23);
      const lift=d*(1-0.25*slope+0.16*Math.sin(u*3+j)-(aurora?u*u*(8-k)*0.54:0))-(1-u)**5*0.012;
      path.push(V.add(p,V.add(V.scl(outward,bend),V.add(V.scl(tangent,side),V.scl(vertical,lift)))));
    }
    const width=size*(colony?0.035:0.044)*(0.84+0.25*shade)*(level?1.32:1);
    // Spend the short buds' existing triangle allowance around the rim.
    // The final ring rounds inward before the cap instead of ending flat.
    const radius=u=>colony?0.63+0.4*Math.sin(u*2.9):1-0.77*u+0.1*Math.sin(6*u)+(aurora?0.24*u**14:0);
    sweep(B,path,u=>width*radius(u)*(u===1?(colony?0.58:0.56):1),
      {sides:level?3:colony?7:6,closeOut:width*radius(1)*0.18,part:12,seed:shade,thick:u=>0.53-0.41*u,along:u=>u,close:true});
  }
}
