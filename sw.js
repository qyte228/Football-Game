
const prefix='strike-'+self.registration.scope
const version=prefix+'-1798630726251'
self.oninstall=e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await c.addAll(["./app.webmanifest","./hero.png","./icon.png","./index.html","./licenses.txt","./small.png","./assets/abstractAudioBus-AkdL-BZb.js","./assets/abstractSoundInstance-DIcNXoTr.js","./assets/abstractSoundSource-Dz-3WEdb.js","./assets/basisTextureLoader-D5-k_6-3.js","./assets/clipPlaneFragment-DWp2JpLv.js","./assets/clipPlaneVertex-CUKKLScE.js","./assets/color.fragment-BKwaMeJ1.js","./assets/color.fragment-qpE9iCm-.js","./assets/color.vertex-BER099Ti.js","./assets/color.vertex-CI0HgArE.js","./assets/cubemapToSphericalPolynomial-CCHi6SCj.js","./assets/dds-Cp6oLs1b.js","./assets/ddsTextureLoader-DzCWfalV.js","./assets/default.fragment-BtZaoxSq.js","./assets/default.fragment-DV-0iXL4.js","./assets/default.vertex-CMFwuRqj.js","./assets/default.vertex-WFXB7ycG.js","./assets/depth.fragment-D6LZfu0D.js","./assets/depth.vertex-OrD76kh8.js","./assets/depthBoxBlur.fragment-D_P5Gr8Z.js","./assets/depthBoxBlur.fragment-Dhg30Ucc.js","./assets/dumpTools-D28gbxC5.js","./assets/envTextureLoader-B21I9-T1.js","./assets/exrTextureLoader-BhInBpe_.js","./assets/fogFragment-D9dw1f56.js","./assets/fogFragment-Tysul9rP.js","./assets/hdrTextureLoader-CA5OcnaZ.js","./assets/helperFunctions-ClB_6WSH.js","./assets/iesTextureLoader-CuKbEYZf.js","./assets/index-B6azr_Ez.css","./assets/index-UoXm2lQp.js","./assets/kernelBlur.fragment-BsZe9iFb.js","./assets/kernelBlur.fragment-C-JFuNhw.js","./assets/kernelBlur.vertex-B_AFXWQ6.js","./assets/kernelBlur.vertex-CMEs-dbW.js","./assets/kernelBlurVaryingDeclaration-AuE4GXwc.js","./assets/kernelBlurVaryingDeclaration-CdwAf6eA.js","./assets/ktxTextureLoader-glOb9znp.js","./assets/logDepthDeclaration-4yicE1ll.js","./assets/logDepthDeclaration-CClrL3cJ.js","./assets/manrope-cyrillic-700-normal-C6MCNxUe.woff2","./assets/manrope-latin-700-normal-CXpbGuH5.woff2","./assets/mesh.vertexData.functions-ayNlGC5K.js","./assets/meshUboDeclaration-BmT_asgG.js","./assets/morphTargetsVertex-D257bDjO.js","./assets/oswald-cyrillic-700-normal-BdoKz_6u.woff2","./assets/oswald-latin-700-normal-BlK3cgst.woff2","./assets/packingFunctions-B_qOhtEX.js","./assets/pass.fragment-BSj9dCEj.js","./assets/pass.fragment-CXV_qEDA.js","./assets/passCube.fragment-DAye5fzN.js","./assets/passCube.fragment-uUGPaiZ1.js","./assets/rgbdDecode.fragment-BTQTXK3x.js","./assets/rgbdDecode.fragment-T6Ra45JF.js","./assets/shadowMap.fragment-DYAlPoqF.js","./assets/shadowMap.fragment-WzuLqhei.js","./assets/shadowMap.vertex-CLke_WQr.js","./assets/shadowMap.vertex-CbsFRgi8.js","./assets/shadowMapFragmentSoftTransparentShadow-89RX8Qoy.js","./assets/shadowMapFragmentSoftTransparentShadow-C2ceHhMe.js","./assets/spatialWebAudio-2Oo28GEl.js","./assets/tgaTextureLoader-DyFj5VYS.js","./assets/vertexColorMixing-BZ6qISpg.js","./assets/vertexColorMixing-C32YFriY.js","./assets/view-C9SPulbC.js","./assets/webAudioBaseSubGraph-e67b9Hby.js","./assets/webAudioBus-Cs4adIvQ.js","./assets/webAudioMainBus-CaDt8ONu.js","./assets/webAudioSoundSource-CIh-1ObB.js","./assets/webAudioStaticSound-Cu6xnnbG.js","./assets/webAudioStreamingSound-V7cKgM9-.js"].map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>(k.startsWith(prefix)||/^strike-\d+$/.test(k))&&k!==version)
 await Promise.all(old.slice(0,-1).map(k=>caches.delete(k)))
 await self.clients.claim()
})())
self.onfetch=e=>{
 const r=e.request
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const c=await caches.open(version)
 const key=r.mode==='navigate'?'./index.html':r
 const hit=await c.match(key,{ignoreVary:true})
 if(hit)return hit
 if(r.url.includes('/assets/')){
 const previous=await caches.match(key,{ignoreVary:true})
 if(previous)return previous
 }
 return fetch(r)
 })())
}
