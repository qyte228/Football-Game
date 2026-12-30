
const prefix='strike-'+self.registration.scope
const version=prefix+'-1798632902192'
self.oninstall=e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await c.addAll(["./app.webmanifest","./hero.png","./icon.png","./index.html","./licenses.txt","./small.png","./art/AmbientOcclusion.webp","./art/CC0.txt","./art/Color.webp","./art/NormalGL.webp","./art/Roughness.webp","./assets/abstractAudioBus-DMsuCizz.js","./assets/abstractSoundInstance-C76fcwTz.js","./assets/abstractSoundSource-DUI_8S63.js","./assets/basisTextureLoader-Mkble_se.js","./assets/clipPlaneFragment-DDlp8nZX.js","./assets/clipPlaneVertex-fL_uAQxb.js","./assets/color.fragment-BJcncFpX.js","./assets/color.fragment-UUcFfVZx.js","./assets/color.vertex-CdVfbpW4.js","./assets/color.vertex-DyOLsMO1.js","./assets/dds-CIZ0nVkA.js","./assets/ddsTextureLoader-BUTbBmTx.js","./assets/default.fragment-BtUtVcvA.js","./assets/default.fragment-QUocJ2Sc.js","./assets/default.vertex-B8qIqlG_.js","./assets/default.vertex-DrxLhwXl.js","./assets/defaultUboDeclaration-Bd4V7ZV-.js","./assets/defaultUboDeclaration-BdhwW6hu.js","./assets/depth.fragment-CkHCAca5.js","./assets/depth.vertex-9LxP9Xym.js","./assets/depthBoxBlur.fragment-DbJYcASi.js","./assets/depthBoxBlur.fragment-DnMIH5RD.js","./assets/dumpTools-DPrry9FR.js","./assets/envTextureLoader-CkOdR0Tt.js","./assets/exrTextureLoader-DwIswsw1.js","./assets/fogFragment-CZHRfuMD.js","./assets/fogFragment-FO_WbQRJ.js","./assets/glslang-DqqdIFnr.js","./assets/glslang-G7Yt_-32.wasm","./assets/harmonicsFunctions-C6BjxGkP.js","./assets/harmonicsFunctions-Dgnzkt8C.js","./assets/hdrTextureLoader-BhvOBvDu.js","./assets/helperFunctions-CV_1Um7D.js","./assets/iesTextureLoader-DM37am2V.js","./assets/index-Bgt4UXkq.css","./assets/index-CCU3wOww.js","./assets/kernelBlur.fragment-CrDeq7Xo.js","./assets/kernelBlur.fragment-j6pTkKhI.js","./assets/kernelBlur.vertex-BpLIdRW7.js","./assets/kernelBlur.vertex-SYPl7aOc.js","./assets/kernelBlurVaryingDeclaration-B4_xDouY.js","./assets/kernelBlurVaryingDeclaration-Bit0IXKN.js","./assets/ktxTextureLoader-De3Hc-Iy.js","./assets/logDepthDeclaration-B1B0ebRr.js","./assets/logDepthDeclaration-DqKTyeeg.js","./assets/logDepthVertex-C-WNLe73.js","./assets/logDepthVertex-DVxMYtkb.js","./assets/manrope-cyrillic-700-normal-C6MCNxUe.woff2","./assets/manrope-latin-700-normal-CXpbGuH5.woff2","./assets/mesh.vertexData.functions-ayNlGC5K.js","./assets/meshUboDeclaration-gvLNiiVJ.js","./assets/morphTargetsVertex-R2_ldL9y.js","./assets/oitFragment-CqvmjAG6.js","./assets/oitFragment-tDMeKzj2.js","./assets/oswald-cyrillic-700-normal-BdoKz_6u.woff2","./assets/oswald-latin-700-normal-BlK3cgst.woff2","./assets/packingFunctions-BYh-M2YK.js","./assets/pass.fragment-C_KDYbj2.js","./assets/pass.fragment-D6bdYbdO.js","./assets/passCube.fragment-BhOLn79l.js","./assets/passCube.fragment-dgrdfQsI.js","./assets/pbr.fragment-CKqcxK4O.js","./assets/pbr.fragment-D5ovKHSD.js","./assets/pbr.vertex-CpGT0N_T.js","./assets/pbr.vertex-DOw6MbD7.js","./assets/rgbdDecode.fragment-Bj-TEWkE.js","./assets/rgbdDecode.fragment-DwQXwH-J.js","./assets/rgbdEncode.fragment-BimzNqjk.js","./assets/rgbdEncode.fragment-DVs5Dm6R.js","./assets/shadowMap.fragment-BZ7Cu_yM.js","./assets/shadowMap.fragment-Ct7WGgpd.js","./assets/shadowMap.vertex-4xB5kGGm.js","./assets/shadowMap.vertex-C4rgn3CY.js","./assets/shadowMapFragmentSoftTransparentShadow-BCq4IAxB.js","./assets/shadowMapFragmentSoftTransparentShadow-BHNEZbSC.js","./assets/spatialWebAudio-ABrtkAPM.js","./assets/tgaTextureLoader-DqW0e99V.js","./assets/twgsl-CB--yrSG.wasm","./assets/twgsl-DqdFeK3J.js","./assets/vertexColorMixing-DzKhD8uP.js","./assets/vertexColorMixing-NKQSlrns.js","./assets/view-WF3HzZGi.js","./assets/webAudioBaseSubGraph-BKijQ36a.js","./assets/webAudioBus-4Uh28WZQ.js","./assets/webAudioMainBus-KS4WPTik.js","./assets/webAudioSoundSource-BMlYW_Zn.js","./assets/webAudioStaticSound-e4rTz_Fv.js","./assets/webAudioStreamingSound-CkIBZln6.js"].map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>(k.startsWith(prefix)||/^strike-\d+$/.test(k))&&k!==version)
 await Promise.all(old.slice(0,-1).map(k=>caches.delete(k)))
 await self.clients.claim()
 // An explicit upgrade link can also recover a previously installed cache-first shell.
 const tabs=await self.clients.matchAll({type:'window'})
 for(const tab of tabs){
   const url=new URL(tab.url)
   if(url.searchParams.has('upgrade')){
     url.searchParams.delete('upgrade')
     void tab.navigate(url.href)
   }
 }
})())
self.onfetch=e=>{
 const r=e.request
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const c=await caches.open(version)
 const key=r.mode==='navigate'?'./index.html':r
 if(r.mode==='navigate'){
   try {
     const fresh=await fetch(new Request(r,{cache:'no-cache'}))
     if(fresh.ok)return fresh
   }catch{}
 }
 const hit=await c.match(key,{ignoreVary:true})
 if(hit)return hit
 if(r.url.includes('/assets/')){
 const previous=await caches.match(key,{ignoreVary:true})
 if(previous)return previous
 }
 return fetch(r)
 })())
}
