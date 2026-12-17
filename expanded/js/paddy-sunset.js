/* Scene B • use the same analytic evening sky with its actual sun and veil.
   Linear lighting in, a single display transform out. No fetched cubemaps. */
function makeSunset(T,renderer,scene,field){
 const gl=renderer.getContext();
 const status={pmrem:false,probes:0,main:0,composites:0,bloom:0,direct:0,
  reasons:[],pmremSize:[],mainSize:[],bloomSize:[],format:'direct',
  webgl2:renderer.capabilities.isWebGL2};
 const support=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
 let probe;
 function environment(){
   if(!support){status.reasons.push('floating point render target unavailable');return}
   const globe=field.sky.clone();
   globe.position.set(0,0,0);
   const atmosphere=new T.Scene();
   atmosphere.add(globe);
   // The actual 3D village, levees and distant paddies form the horizon.
   // Sample once at a fender-height point. No machine or recursive reflection.
   const valley=field.valley.clone(true);valley.position.y-=1.28;
   atmosphere.add(valley);status.probeLandscape=valley.children.length;
   const generator=new T.PMREMGenerator(renderer);
   try{
     probe=generator.fromScene(atmosphere,0,.1,340);
     const prev=renderer.getRenderTarget();
     renderer.setRenderTarget(probe);
     const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
     renderer.setRenderTarget(prev);
     if(!ok||probe.texture.type!==T.HalfFloatType)throw Error('incomplete PMREM');
     scene.environment=probe.texture;
     status.probes++;
     status.pmrem=true;
     status.pmremSize=[probe.width,probe.height];
   }catch(error){status.reasons.push('PMREM '+error.message);probe?.dispose()}
   finally{generator.dispose();atmosphere.remove(globe,valley);renderer.setRenderTarget(null)}
 }
 environment();
 const v = `
 varying vec2 uvScreen;
 void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
 const post=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const tri=new T.BufferGeometry();
 tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 function shader(name,uniforms,fragment,display=false){
   return new T.ShaderMaterial({name,uniforms,vertexShader:v,
    fragmentShader:'varying vec2 uvScreen;\n'+fragment,toneMapped:display,
    depthTest:false,depthWrite:false,transparent:false,blending:T.NoBlending});
 }
 const material=shader('Sun and water • soft threshold',
  {source:{value:null},texel:{value:new T.Vector2()},cut:{value:1.09},knee:{value:.54}},
  `uniform sampler2D source;
   uniform vec2 texel;
   uniform float cut,knee;
   vec3 bright(vec2 p){
     vec3 c=max(texture2D(source,p).rgb,vec3(0.));
     float y=dot(c,vec3(.2126,.7152,.0722));
     float t=clamp(y-cut+knee,0.,2.*knee);
     float d=max(y-cut,t*t/(4.*knee));
     return min(vec3(22.),c*(d/max(.0001,y)));
   }
   void main(){
     vec2 a=texel*.5;
     gl_FragColor=vec4(.25*(bright(uvScreen+a)+bright(uvScreen-a)
      +bright(uvScreen+vec2(a.x,-a.y))+bright(uvScreen+vec2(-a.x,a.y))),1.);
   }`);
 const filter=shader('Bloom • 9-tap Gaussian using linear sampling',
   {source:{value:null},offsetUV:{value:new T.Vector2()}},
   `uniform sampler2D source;uniform vec2 offsetUV;
    void main(){
     vec2 p=uvScreen, a=offsetUV*1.384615, b=offsetUV*3.230769;
     vec3 f=texture2D(source,p).rgb*.227027;
     f+=.316216*(texture2D(source,p-a).rgb+texture2D(source,p+a).rgb);
     f+=.070270*(texture2D(source,p-b).rgb+texture2D(source,p+b).rgb);
     gl_FragColor=vec4(f,1.);
    }`);
 const display=shader('Display • add linear glare, ACES, sRGB',
   {source:{value:null},soft:{value:null},wide:{value:null},gain:{value:.134},pixel:{value:new T.Vector2()},aaStrength:{value:.54}},
   `uniform sampler2D source,soft,wide;uniform float gain;
    uniform vec2 pixel;
    uniform float aaStrength;
    float perceive(vec3 v){
      float y=max(.0,dot(v,vec3(.2126,.7152,.0722)));
      return y/(y+.22);
    }
    vec3 trimEdge(vec2 uv,vec3 origin){
       vec2 t=pixel*.69;
       float nw=perceive(texture2D(source,uv-t).rgb);
       float se=perceive(texture2D(source,uv+t).rgb);
       float ne=perceive(texture2D(source,uv+vec2(t.x,-t.y)).rgb);
       float sw=perceive(texture2D(source,uv+vec2(-t.x,t.y)).rgb);
       float lo=min(min(nw,se),min(ne,sw)),hi=max(max(nw,se),max(ne,sw));
       float weight=smoothstep(.074,.25,hi-lo);
       if(weight<.016)return origin;
       // Texture coordinates grow upward. Traverse the isophote
       // perpendicular to the two diagonal derivatives.
       vec2 dir=vec2(nw+ne-sw-se,ne+se-nw-sw);
       float major=max(abs(dir.x),abs(dir.y));
       dir*=pixel*(.86/max(.052,major));
       vec3 along=.5*(texture2D(source,uv+dir).rgb+texture2D(source,uv-dir).rgb);
       float limit=1.-smoothstep(.075,.45,abs(perceive(origin)-perceive(along)));
       // Keep fire glints, door gaskets and thin spring wires intact.
       limit*=1.-smoothstep(.02,.31,max(0.,perceive(origin)-hi));
       return mix(origin,along,aaStrength*weight*(.3+.7*limit));
    }
    void main(){
     vec3 c=texture2D(source,uvScreen).rgb;
     if(aaStrength>0.)c=trimEdge(uvScreen,c);
     else {
       // At lower resolutions take two additional samples only where a
       // visible discontinuity crosses a 2 x 2 fragment quad.
       float y=perceive(c);
       vec2 slope=vec2(dFdx(y),dFdy(y));
       float mag=dot(slope,slope);
       if(mag>.0052){
         vec2 ds=pixel*.58*slope*inversesqrt(max(.0001,mag));
         vec3 mid=.5*(texture2D(source,uvScreen-ds).rgb+texture2D(source,uvScreen+ds).rgb);
         float edge=smoothstep(.0052,.063,mag)*(1.-smoothstep(.19,.48,abs(perceive(mid)-y)));
         c=mix(c,mid,.32*edge);
       }
     }
     vec3 nearGlow=texture2D(soft,uvScreen).rgb;
     vec3 halo=texture2D(wide,uvScreen).rgb;
     // Local contrast on the fine highlights, a softer shoulder around
     // the solar disk. Warmth is taken from the brightest source channels.
     float energy=max(max(nearGlow.r,nearGlow.g),nearGlow.b);
     vec3 glow=mix(nearGlow,halo,.43+.20*smoothstep(.52,3.7,energy));
     glow*=mix(vec3(1.),vec3(1.04,.894,.69),smoothstep(.2,2.,halo.r));
     c+=vec3(.0022,.00158,.00115)*(1.-smoothstep(.035,.16,dot(c,vec3(.2126,.7152,.0722))));
     gl_FragColor=vec4(max(vec3(0.),c+gain*glow),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     // Stable, sub-code-value quantisation dither in final 8-bit space.
     float dx=fract(52.982*.99999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
     gl_FragColor.rgb=clamp(gl_FragColor.rgb+vec3(dx/255.),0.,1.);
    }`,true);
 display.extensions.derivatives=true;
 const plane=new T.Mesh(tri,material);
 plane.frustumCulled=false;post.add(plane);
 let main,soft,tmp,broad,temp,enabled=support;
 const targets=[];
 function release(){ for(const t of targets)t.dispose();targets.length=0 }
 function rt(w,h,name,depthBuffer=false){
   const t=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,format:T.RGBAFormat,
     minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,
     depthBuffer,stencilBuffer:false,colorSpace:T.LinearSRGBColorSpace});
   targets.push(t); t.texture.name=name;
   renderer.setRenderTarget(t);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
     throw Error(name+' framebuffer incomplete');
   return t;
 }
 function disable(err){
   renderer.setRenderTarget(null);release();
   enabled=false;status.reasons.push('composite '+err.message);status.format='direct';
 }
 function resize(w,h,fine){
   display.uniforms.aaStrength.value=fine?.66:0;
   status.edgeAA=true;status.aaMethod=fine?'diagonal':'derivative';
   if(!enabled||(main&&main.width===w&&main.height===h&&status.fine===fine))return;
   status.fine=fine;
   release();
   try{
     const divisor=fine?2:3;
     const x=Math.max(1,Math.ceil(w/divisor)),y=Math.max(1,Math.ceil(h/divisor));
     const u=Math.max(1,Math.ceil(w/8)),v=Math.max(1,Math.ceil(h/8));
     main=rt(w,h,'Linear scene',true);
     soft=rt(x,y,'Near halo');tmp=rt(x,y,'Bloom scratch');
     broad=rt(u,v,'Glare');temp=rt(u,v,'Glare scratch');
     status.mainSize=[w,h];status.bloomSize=[[x,y],[u,v]];
     status.format='RGBA16F';status.depth=main.depthBuffer;
     status.linear=main.texture.colorSpace===T.LinearSRGBColorSpace;
     status.hdrMiB=+((8*(w*h+2*x*y+2*u*v)+4*w*h)/1048576).toFixed(2);
     material.uniforms.texel.value.set(divisor/(2*w),divisor/(2*h));
     display.uniforms.pixel.value.set(1/w,1/h);
     display.uniforms.soft.value=soft.texture;
     display.uniforms.wide.value=broad.texture;
   }catch(e){disable(e)}finally{renderer.setRenderTarget(null)}
 }
 function pass(mat,source,target){
   plane.material=mat;mat.uniforms.source.value=source.texture;
   renderer.setRenderTarget(target);renderer.render(post,eye);
 }
 function blur(from,via,to,step){
   filter.uniforms.offsetUV.value.set(step/to.width,0);pass(filter,from,via);
   filter.uniforms.offsetUV.value.set(0,step/to.height);pass(filter,via,to);
 }
 function draw(camera){
   if(enabled){
     try{
       renderer.setRenderTarget(main);renderer.render(scene,camera);status.main++;
       pass(material,main,soft);
       blur(soft,tmp,soft,1.08);
       blur(soft,temp,broad,1.28);status.bloom++;
       pass(display,main,null);status.composites++;
       return;
     }catch(e){disable(e)}
   }
   renderer.setRenderTarget(null);renderer.render(scene,camera);status.direct++;
 }
 return {status,draw,resize};
}
