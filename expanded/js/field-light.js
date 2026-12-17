/* Real scene-referred light. The sky and prefiltered reflections share the same coordinates. */
function makeLight(renderer,scene) {
 const T=THREE, U=T.DataUtils.toHalfFloat, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const sunDir=new T.Vector3(4.7,5.25,4.15).normalize();
 const sideDir=new T.Vector3(-4,1.7,-3).normalize();
 const w=512,h=256,skyData=new Uint16Array(w*h*4);
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
   const lat=Math.PI*((y+.5)/h-.5),lon=2*Math.PI*((x+.5)/w-.5);
   const v=new T.Vector3(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon));
   const vSun=clamp(v.dot(sunDir)),rim=clamp(v.dot(sideDir)),t=clamp(v.y*1.6);
   const ridge=.036*Math.sin(3*lon)+.014*Math.sin(17*lon+1)+.018*Math.cos(lon*83);
   const peak=Math.max(0,1-v.y*4),clouds=Math.max(0,1-.2*Math.sin(17*lon)*Math.cos(v.y*37)-.12*Math.cos(7*lon+15*v.y));
   const warm=Math.pow(vSun,68)*2.5+Math.pow(vSun,2000)*60+Math.pow(rim,70)*1.7;
   let color;
   if(v.y<-.025) {
      const soil=.132+.021*Math.sin(lon*39)*Math.cos(lat*49)+.037*Math.sin(lon*7+lat*9);
      color=[soil,soil*.65,soil*.42]
   }else if(v.y<.116+ridge) {
      const tree=.105+.025*Math.sin(lon*179)*Math.cos(v.y*107);
      color=[tree,tree*1.19,tree*.65]
   }else color=[.96*(1-t)+.25*t,.99*(1-t)+.53*t,1.1*(1-t)+1.04*t].map(k=>k*(.92+.04*clouds+.34*peak));
   skyData[i]=U(color[0]+warm);skyData[i+1]=U(color[1]+warm*.89);skyData[i+2]=U(color[2]+warm*.71);skyData[i+3]=U(1);
 }
 const tex=new T.DataTexture(skyData,w,h,T.RGBAFormat,T.HalfFloatType);
 tex.mapping=T.EquirectangularReflectionMapping; tex.minFilter=tex.magFilter=T.LinearFilter;
 tex.colorSpace=T.LinearSRGBColorSpace;tex.needsUpdate=true;
 const pmrem=new T.PMREMGenerator(renderer);const probe=pmrem.fromEquirectangular(tex);pmrem.dispose();
 scene.environment=probe.texture;
 scene.background=new T.Color(0xc2def8);scene.fog=new T.FogExp2(0xd1dfed,.014);
 const sun=new T.DirectionalLight(0xffe1b4,4.78); sun.position.copy(sunDir).multiplyScalar(9);sun.target.position.set(0,.36,-.62);
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);Object.assign(sun.shadow.camera,{left:-3,right:3,bottom:-2.6,top:2.9,near:2,far:18});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.01; sun.shadow.bias=-.00018;sun.shadow.radius=1.45;
 const bounce=new T.HemisphereLight(0xd6e6ff,0xcf9351,.77),edge=new T.DirectionalLight(0xffe9c0,.62);edge.position.copy(sideDir);
 // A warm reflected strip from the afternoon field through the rear aperture.
 const loam=new T.DirectionalLight(0xffd0a0,.4);
 loam.position.set(3.85,1.04,4.6);
 scene.add(sun,sun.target,bounce,edge,loam);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.025;renderer.outputColorSpace=T.SRGBColorSpace;
 return {sun,probe,tex,expose(k) {
   loam.intensity=.42+2.33*k;
   sun.intensity=4.78-.26*k;
   edge.intensity=.92+1.77*k;
   renderer.toneMappingExposure=1.13+.108*k;
 }};
}
// Images here are intermediate render targets only. No artwork or impostor geometry.
function makeLens(renderer) {
 const T=THREE, scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const canHDR=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
 const rt=(depth=false)=>new T.WebGLRenderTarget(2,2,{type:canHDR?T.HalfFloatType:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:depth,stencilBuffer:false});
 const full=rt(true),small=rt(),blur=rt(),texel=new T.Vector2(),sT=new T.Vector2();
 if(canHDR)full.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
 const uni={uDepth:{value:full.depthTexture||null},uLens:{value:new T.Vector2()},uScene:{value:full.texture},uBloom:{value:small.texture},uCorona:{value:blur.texture},uPixel:{value:texel},uBPixel:{value:sT},uDensity:{value:1}};
 const mat=(code,tone=false)=>new T.ShaderMaterial({uniforms:uni,toneMapped:tone,depthTest:false,depthWrite:false,vertexShader:
 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader:
 'varying vec2 v;uniform sampler2D uScene,uBloom,uCorona,uDepth;uniform vec2 uPixel,uBPixel,uLens;uniform float uDensity;\n'+code});
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),null);plane.frustumCulled=false;scene.add(plane);
 const bright=mat(`
 vec3 spread(vec2 q){vec3 c=texture2D(uScene,q).rgb;return min(c,vec3(9.))*smoothstep(1.12,3.1,max(max(c.r,c.g),c.b));}
 void main(){vec2 d=uPixel*1.06;gl_FragColor=vec4(.25*(spread(v+d)+spread(v-d)+spread(v+vec2(-d.x,d.y))+spread(v+vec2(d.x,-d.y))),1.);}`);
 const halo=mat(`
 void main(){vec3 c=texture2D(uBloom,v).rgb*.162;
 for(int i=0;i<8;i++){
 float a=float(i)*.7853982;
 vec2 d=vec2(cos(a),sin(a))*uBPixel;
 c+=texture2D(uBloom,v+d*1.24).rgb*.071;
 c+=texture2D(uBloom,v+d*3.16).rgb*.03375;
 }
 gl_FragColor=vec4(c,1.);}`);
 const final=mat(`
 float luma(vec3 x){return dot(x,vec3(.2126,.7152,.0722));}
 vec3 get(vec2 delta){return texture2D(uScene,v+delta*uPixel).rgb;}
 void main(){
 vec3 c=get(vec2(0.));vec3 n=get(vec2(0,1)),s=get(vec2(0,-1)),e=get(vec2(1,0)),w=get(vec2(-1,0));
 vec2 d=vec2(luma(n-s),luma(w-e));float g=length(d);
 vec3 low=(n+s+w+e)*.25;
 vec2 tangent=d/(g+.002);
 vec3 edge=(get(tangent*.68)+get(-tangent*.68))*.5;
 vec3 aa=mix(c,edge,smoothstep(.05,.44,g)*.68);
 aa+=clamp((aa-low)*.09,-.042,.042);
 // Thin-lens approximation: depth, never screen position, controls blur.
 float zhold=texture2D(uDepth,v).x;
 float z=.013*212./max(.013,212.-zhold*(212.-.013));
 float cf=abs(z-uLens.y)/(z+.0001);
 float coc=mix(smoothstep(.41,.88,cf)*1.85,smoothstep(.255,.72,cf)*2.75,uLens.x)*min(1.4,.0014/uPixel.y);
 if(coc>.14){
   vec3 accum=aa*1.6;
   float wt=1.6;
   for(int i=0;i<9;i++){
     float f=float(i);
     vec2 dd=vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.43)/9.)*coc;
     float sd=texture2D(uDepth,v+dd*uPixel).x;
     float vis=1.-.91*smoothstep(.0005,.0036,zhold-sd);
     vec3 c2=get(dd);
     float wgt=vis*(1.+min(1.25,luma(c2)*.47));
     accum+=c2*wgt;wt+=wgt;
   }
   aa=mix(aa,accum/wt,smoothstep(.01,.93,coc));
 }
 vec3 glow=texture2D(uCorona,v).rgb*.24;
 vec2 r=(v-.5)*vec2(.97,1.);
 float lens=1.-.32*dot(r,r);
 gl_FragColor=vec4(max(vec3(0.),(aa+glow)*lens),1.);
 #include <tonemapping_fragment>
 // Slight print-like colour response. Lighting remains physical and linear.
 vec3 printC=gl_FragColor.rgb;
 float l=luma(printC);
 printC=mix(vec3(l),printC,.871);
 printC+=vec3(.002,.002,.0023)*(1.-l);
 // A modest toe at the inspection distance separates the polished edge
 // from the dark kerf. Do not raise the entire exposure or blow the dust.
 printC*=mix(1.,.68+.373*smoothstep(.018,.39,l),uLens.x);
 gl_FragColor.rgb=printC;
 #include <colorspace_fragment>
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 gl_FragColor.rgb+=grain*.012;
 }`,true);
 function pass(shader,to){renderer.setRenderTarget(to);plane.material=shader;renderer.render(scene,camera)}
 function resize(w,h) {
    full.setSize(w,h);small.setSize(Math.ceil(w/4),Math.ceil(h/4));blur.setSize(small.width,small.height);
    texel.set(1/w,1/h);sT.set(1/small.width,1/small.height);
 }
 function draw(world,view,close,range) {
    uni.uLens.value.set(close,range*(1.-.13*close));
    renderer.info.reset();
    if(!canHDR){renderer.setRenderTarget(null);renderer.render(world,view);return}
    renderer.setRenderTarget(full);renderer.render(world,view);pass(bright,small);pass(halo,blur);pass(final,null);
 }
 renderer.info.autoReset=false;
 return {draw,resize,canHDR}
}

// One paused capture of the actual 3D rear housing and sky. Only the
// intentionally polished hydraulic rods use this local reflection.
function makeLinkProbe(renderer,scene,root){
  const T=THREE,parts=[];
  root.traverse(m=>{if(m.isMesh&&m.material.name==='Chrome piston')parts.push(m)});
  if(!parts.length||!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return null;
  const prior=renderer.getRenderTarget(),shadow=renderer.shadowMap.enabled;
  const cube=new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const camera=new T.CubeCamera(.11,88,cube);
  const seen=parts.map(m=>m.visible);
  const t=performance.now();
  // Capture is just in front of the casing and on the slider-height plane;
  // using one stationary probe is an explicit parallax approximation.
  camera.position.set(-.146,1.054,-.736);
  let target=null,pmrem=null;
  try{
    renderer.shadowMap.enabled=false;
    for(const m of parts)m.visible=false;
    camera.update(renderer,scene);
    pmrem=new T.PMREMGenerator(renderer);target=pmrem.fromCubemap(cube.texture);
    for(const m of parts){m.material.envMap=target.texture;m.material.envMapIntensity=.96;m.material.needsUpdate=true}
  }finally{
    for(let i=0;i<parts.length;i++)parts[i].visible=seen[i];
    renderer.shadowMap.enabled=shadow;renderer.setRenderTarget(prior);
    cube.dispose();pmrem?.dispose();
  }
  return {target,ms:performance.now()-t,size:64,parts:parts.length};
}

