// Reef epidermis. Reuse the four existing volume samples in colourBreakup.
// Raw signals are differentiated before screen-space filtering. Never take
// a screen derivative of a derivative. No extra light, sampler or render pass.
export function reefSkin(T,K,F,S) {
  const {float,sin,abs,smoothstep,mix,step,normalize,dot,normalViewGeometry,positionViewDirection,vec3}=T;
  const {part,v,flow,along,thin,membrane,stalk,fibre,silk,organ,pigment,nacre,resolved}=S;
  const is=id=>float(1).sub(step(0.5,abs(part.sub(id))));
  const oral=is(11).toVar(), finger=is(12).toVar(), bud=is(3).toVar();
  const petal=membrane.add(oral).toVar(), soft=silk.add(finger).toVar();
  const coarse=F.coarse.g, fine=F.fine.b, micro=F.micro.r;
  const warp=coarse.mul(2.4).add(fine.mul(0.84)).toVar();
  const mottle=coarse.mul(0.47).add(fine.mul(F.keepFine).mul(0.41))
    .add(micro.mul(F.keepMicro).mul(0.28)).toVar();

  // Broken interlacing ridges, deep longitudinal hollows, fine cross cracks.
  const wood=flow.mul(7).add(warp.mul(2.4)).add(sin(v.mul(13)).mul(1.1)).toVar();
  const split=v.mul(23).add(fine.mul(1.8)).toVar();
  const barkLOD=resolved(wood).mul(resolved(split)).mul(stalk).toVar();
  const barkLine=sin(wood).add(sin(split).mul(0.68)).add(micro.mul(0.28)).toVar();
  const fissure=float(1).sub(smoothstep(0.015,0.28,abs(barkLine))).toVar();
  const groove=fissure.mul(barkLOD).toVar();

  // A main radial vein plus short side veins that converge on either side.
  const ribs=flow.mul(T.uniform(K.tips==='vesper'?32:40)).add(warp.mul(0.47)).add(sin(v.mul(12)).mul(0.53)).toVar();
  const main=sin(ribs).toVar(), veinLOD=resolved(ribs).mul(petal).toVar();
  const cap=v.mul(114).add(abs(main).mul(4.5)).add(warp.mul(2)).toVar();
  const side=smoothstep(0.62,1,sin(cap)).mul(smoothstep(-0.65,0.72,main)).toVar();
  const line=smoothstep(0.74,0.98,main).toVar();
  const branches=resolved(cap).mul(veinLOD).toVar();
  const veins=line.mul(veinLOD).mul(0.7).add(side.mul(branches).mul(0.38)).toVar();

  // Transverse wrinkles, very small raised glands and subtle pigmentation.
  const ripple=v.mul(156).add(sin(flow.mul(3)).mul(1.8)).add(warp.mul(3.2)).toVar();
  const folds=sin(ripple).toVar();
  const foldLOD=resolved(ripple).mul(soft.mul(0.72).add(petal.mul(0.44))).toVar();
  const papilla=smoothstep(0.16,0.57,F.micro.g.add(fine.mul(0.32))).toVar();
  const texture=papilla.mul(F.keepMicro).toVar();
  // Three fine creases per fold. Break their continuity with independent
  // channels of the object-space volume. Filter phases before adding relief.
  const tissueMask=petal.add(soft).toVar();
  const finePhase=ripple.mul(3).add(fine.mul(4.1)).add(F.micro.b.mul(2.6)).toVar();
  const fineWeight=resolved(finePhase).mul(tissueMask).mul(F.keepFine).toVar();
  const creases=sin(finePhase).toVar();
  const thread=flow.mul(17).add(v.mul(59)).add(coarse.mul(7)).add(F.fine.r.mul(3)).toVar();
  const filaments=sin(thread).toVar();
  const threadWeight=resolved(thread).mul(tissueMask).toVar();
  const cells=smoothstep(0.23,0.54,F.micro.b.add(filaments.mul(0.16)).add(folds.mul(0.14))).toVar();
  const cellWeight=F.keepMicro.mul(threadWeight).mul(resolved(ripple)).toVar();
  const raised=cells.mul(cellWeight).toVar();
  const striae=creases.mul(fineWeight).mul(0.065).add(filaments.mul(threadWeight).mul(0.082)).toVar();
  const rough=float(0.51).add(stalk.mul(0.26)).add(petal.mul(0.074)).sub(soft.mul(0.053))
    .add(mottle.mul(0.20)).add(groove.mul(0.22)).sub(texture.mul(0.19)).sub(veins.mul(0.087))
    .add(striae.mul(0.53)).sub(raised.mul(0.12)).sub(float(K.gloss).sub(0.6).mul(0.33)).toVar();
  const value=float(1).add(mottle.mul(0.46)).sub(groove.mul(0.58)).sub(veins.mul(0.49))
    .add(striae).add(raised.mul(0.18)).add(folds.mul(foldLOD).mul(0.12)).add(texture.mul(0.14)).toVar();
  const radial=oral.mul(smoothstep(0.08,0.66,v)).toVar();
  const tips=finger.mul(smoothstep(0.61,0.98,along)).toVar();
  const colour=base=>mix(base.mul(value),nacre,radial.mul(veins).mul(0.16))
    .add(nacre.mul(texture.mul(0.072).mul(float(1).sub(stalk))));
  // View-relative transmission approximation. Keep the centre dark, tint
  // silhouettes through a thin wall and reserve concentrated light for tips.
  const N=normalize(normalViewGeometry), V=normalize(positionViewDirection);
  const edge=float(1).sub(abs(dot(N,V)).clamp(0,1)).pow(2.25).toVar();
  const broad=dot(N,normalize(vec3(-0.73,0.46,0.22))).mul(0.5).add(0.5);
  const rim=edge.mul(broad.mul(0.82).add(0.18)).mul(thin)
    .mul(petal.add(soft).add(stalk.mul(0.23))).mul(K.through.mul(0.68)).toVar();
  const fluorescence=texture.mul(0.19).mul(petal.add(soft)).add(tips.mul(0.49))
    .add(radial.mul(veins).mul(0.13)).add(bud.mul(0.055));
  // A cool-to-warm grazing film over thin tissue. Modulate by thickness
  // and pigment noise so adjacent fingers do not share a uniform outline.
  const grazing=float(1).sub(abs(dot(N,V)).clamp(0,1)).toVar();
  const fresnel=grazing.pow(5).mul(0.68).add(edge.mul(0.32)).toVar();
  const phase=grazing.mul(7.5).add(thin.mul(3.8)).add(coarse.mul(1.7));
  const spectrum=sin(vec3(0,2.094,4.189).add(phase)).mul(0.37).add(0.63);
  const iridescence=mix(nacre,spectrum,0.68).mul(fresnel)
    .mul(tissueMask.add(stalk.mul(0.32))).mul(K.sheen.mul(0.68));
  const emit=mix(nacre,pigment,thin).mul(rim).add(iridescence)
    .add(pigment.mul(fluorescence).mul(K.glow)).add(S.base.mul(float(0.052).mul(K.through)));
  const slope=d=>d(fissure).mul(barkLOD).mul(-1.32)
    .add(d(line).mul(veinLOD).mul(0.36)).add(d(side).mul(branches).mul(0.21))
    .add(d(creases).mul(fineWeight).mul(0.105)).add(d(filaments).mul(threadWeight).mul(0.18))
    .add(d(cells).mul(cellWeight).mul(0.34)).add(d(folds).mul(foldLOD).mul(0.23)).add(d(papilla).mul(F.keepMicro).mul(0.34))
    .add(d(micro).mul(F.keepMicro).mul(0.55)).add(d(fine).mul(F.keepFine).mul(0.88));
  return {colour,rough,emit,slope,relief:tissueMask.mul(0.96).mul(threadWeight)};
}
