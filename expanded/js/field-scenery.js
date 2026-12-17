/* Scene A  ·  畔の向こう / only the rural surroundings of the play area.
   Mesh coordinates in metres. No reference photos or scenery cards. */
function buildField(scene) {
  const T=THREE, TAU=2*Math.PI;
  const root=new T.Group(); root.name='畔の向こう';scene.add(root);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const sin=Math.sin,cos=Math.cos, pow=Math.pow, V=T.Vector3;
  let seed=0x77295;
  function pick(){seed^=seed<<13; seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)*2.3283064365386963e-10}
  function noise(x,z){
    let k=Math.imul(x,0x6c1abc0d)^Math.imul(z,0x816df97b);
    k=Math.imul(k^(k>>>15),0x6121ad43);
    return ((k^(k>>>14))>>>0)*2.3283064365386963e-10;
  }
  // Single periodic, band-limited random field. No network or image decode.
  const n=256, pix=new Uint8Array(n*n*4);
  for(let z=0,k=0;z<n;z++)for(let x=0;x<n;x++) {
    pix[k++]=noise(x,z)*255;pix[k++]=noise(x+1815,z)*255;
    pix[k++]=noise(x,z+319)*255;pix[k++]=255;
  }
  const nt=new T.DataTexture(pix,n,n,T.RGBAFormat);
  nt.wrapS=nt.wrapT=T.RepeatWrapping;nt.generateMipmaps=true;
  nt.magFilter=T.LinearFilter;nt.minFilter=T.LinearMipmapLinearFilter;nt.needsUpdate=true;
  const light=new V(4.7,5.25,4.15).normalize(), wu={value:0}, scroll={value:0};
  const skyMat=new T.ShaderMaterial({
    uniforms:{noiseField:{value:nt},lightAxis:{value:light},phase:wu},
    side:T.BackSide,depthWrite:false,depthTest:true,
    vertexShader:`
      varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 dir;
      uniform sampler2D noiseField;
      uniform vec3 lightAxis;
      uniform float phase;
      void main(){
        vec3 d=normalize(dir);
        float y=max(0.,d.y), h=pow(1.-clamp(y,0.,1.),5.);
        float alignment=max(dot(lightAxis,d),0.);
        vec3 air=mix(vec3(.055,.224,.676),vec3(.636,1.07,2.21),pow(h,1.26));
        air+=vec3(1.,.882,.67)*(.275*pow(alignment,6.)+.31*pow(alignment,55.));
        vec2 q=(d.xz/(y+.085))*vec2(.00545,.0104)+vec2(.39+phase*.000123,.013);
        float v=texture2D(noiseField,q).r*.47+texture2D(noiseField,2.31*q).b*.26;
        v+=texture2D(noiseField,q*4.98).g*.15+texture2D(noiseField,q*11.2).r*.08+texture2D(noiseField,q*24.).b*.04;
        float density=smoothstep(.597,.758,v)*smoothstep(.06,.20,y);
        vec3 mist=mix(vec3(1.35,1.48,1.64),vec3(.76,.86,1.01),smoothstep(.572,.846,v));
        vec3 rgb=mix(air,mist,.84*density);
        rgb+=vec3(1.,.86,.67)*(2.6*pow(alignment,620.)+12.*smoothstep(.99994,.999994,alignment));
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const sky=new T.Mesh(new T.SphereGeometry(180,24,12),skyMat);sky.name='薄雲';sky.renderOrder=800;sky.frustumCulled=false;
  sky.onBeforeRender=function(renderer,scene,cam){sky.matrixWorld.copyPosition(cam.matrixWorld)};
  root.add(sky);
  const moving=[];
  // vertex irradiance with direct and sky/earth bounce. Draw the merged
  // buffers without shadow-map submission or runtime PMREM taps.
  const scenic=new T.ShaderMaterial({
    uniforms:{noiseField:{value:nt},phase:wu,road:scroll},
    side:T.DoubleSide, vertexColors:true,
    vertexShader:`
      varying vec3 reflected;
      varying vec3 micro;
      varying vec3 local;
      varying float dist;
      attribute float textureKind;
      uniform float phase,road;
      void main(){
        vec3 p=position;
        // Only free tips and leaves yield to gusts; the root and woody
        // structures stay fixed in the scene's own metre coordinates.
        if((textureKind>5.&&textureKind<8.) || (textureKind<0. && textureKind>-3.)) {
          float breeze=.53*sin(phase*1.74-position.z*1.16+position.x*.84)+.31*sin(phase*3.31+.51*position.z)+.16*sin(phase*.79);
          float sway=textureKind>5. ? .044*smoothstep(.098,.328,position.y) : .043*clamp(position.y-.23,0.,1.);
          p.x+=breeze*sway;
          p.z+=breeze*sway*.29;
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        reflected=color;
        dist=length(mv.xyz);local=position;
        float z=position.z-(textureKind>3. && textureKind<5.? road:0.);
        micro=vec3(position.x+.176*z,z+.783*position.y-.164*position.x,textureKind>5.?textureKind-5.:textureKind);
        if(textureKind>.01 && textureKind<.45) micro.xy=vec2(position.x+.93*position.z,position.y);
        if(textureKind>8.) micro=vec3(position.z+.04*position.x,position.y,textureKind-8.);
        if(textureKind< -4.) local.xy=vec2(atan(position.x,-position.z)*121.,position.y+.017*length(position.xz));
      }
    `,
    fragmentShader:`
      varying vec3 reflected;
      varying vec3 micro;
      varying vec3 local;
      varying float dist;
      uniform sampler2D noiseField;
      void main(){
        vec2 p=micro.xy;
        vec3 n=texture2D(noiseField,p*.0654).rgb;
        vec3 m=texture2D(noiseField,p*.01585).rgb;
        float canopy=.32*(n.r-.5)+.23*(n.g-.5)+.19*(m.g-.5)+.21*(m.b-.5);
        vec3 color=reflected*max(.32,1.+min(2.67,micro.z)*canopy);
        color+=color*micro.z*vec3(.19,.054,-.107)*(n.b-.5);
        if(micro.z<0.){
          // Local foliage albedo and sunlit leaf/stem tips on real volumes.
          float back=step(4.,-micro.z);float layers=micro.z+back*4.;
          vec2 q=vec2(mix(local.x*.82+sign(local.x)*local.z,local.x,back),local.y);
          q+=vec2(local.y*.18,0.);
          vec2 r=mix(vec2(local.x-.71*sign(local.x)*local.z,local.y),q,back);
          vec3 a=texture2D(noiseField,q*.00293).rgb;
          vec3 b=texture2D(noiseField,r*.00931+vec2(.317,.291)).rgb;
          vec3 c=texture2D(noiseField,q*.0235+vec2(.261,.061)).rgb;
          vec3 d=texture2D(noiseField,r*.081).rgb;
          vec3 f=texture2D(noiseField,q*.164).rgb;
          float knots=.33*a.x+.29*b.z+.19*c.y+.19*d.z;
          float leaves=.27*b.x+.24*c.x+.29*d.y+.2*f.b;
          float density=.16*b.y+.21*c.y+.29*d.r+.34*f.r;
          if(layers> -2.6 && density < mix(.23,.51,clamp((-layers-1.)*.91,0.,1.)))discard;
          float ambient=mix(.44,1.48,smoothstep(.336,.669,knots));
          float sunlit=smoothstep(.434,.671,leaves);
          float canopyLuma=mix(.14,1.52,smoothstep(.301,.705,density));
          color=reflected*vec3(1.039,.97,.93)*ambient*(.32+.55*canopyLuma+.31*sunlit);
          color+=vec3(.106,.083,.023)*sunlit*sunlit*canopyLuma*(1.14+.42*a.y);
          color+=vec3(.005,.012,.022)*(1.-smoothstep(.127,.54,knots));
          color*=vec3(1.,.96,.89)+vec3(.38,.17,-.16)*(c.r-.5);
        }
        if(micro.z>3.){
          // Match the diffuse colour and low blue sky bounce at the far
          // end of the shaded, C++-baked foreground soil.
          float bed=1.-smoothstep(7.95,8.24,abs(local.x));
          float reeded=smoothstep(19.,32.,abs(local.z));
          float cool=min(.12,.000196*dist*dist);
          color=mix(color,mix(color*vec3(1.13,1.25,1.31),vec3(.638,.739,.847),cool),bed);
          color=mix(color,color*vec3(.89,.81,.70),bed*reeded);
        }
        float haze=clamp(.00000335*dist*dist+.00023*dist,0.,.94);
        color=mix(color,vec3(.334,.469,.683),haze);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const colors=new Map(), tint=(hex,s=1)=>{
    if(!colors.has(hex)){const c=new T.Color(hex);colors.set(hex,[c.r,c.g,c.b])}
    const c=colors.get(hex);return [s*c[0],s*c[1],s*c[2]];
  };
  function sheet(label,hill=false) {
    const p=[], c=[], k=[], ix=[], spans=[];
    let start=0,beg=0;
    // One draw per merged chunk. Individual buildings, groves and poles
    // can be left out of its index list without splitting into new draws.
    function cut(){
      if(ix.length===start)return;
      const bounds=new T.Box3(),lo=bounds.min,hi=bounds.max;
      for(let i=beg;i<p.length;i+=3){
        const x=p[i],y=p[i+1],z=p[i+2];
        if(x<lo.x)lo.x=x;if(x>hi.x)hi.x=x;
        if(y<lo.y)lo.y=y;if(y>hi.y)hi.y=y;
        if(z<lo.z)lo.z=z;if(z>hi.z)hi.z=z;
      }
      bounds.expandByScalar(.079);
      spans.push({a:start,b:ix.length,bounds,shown:true});
      start=ix.length;beg=p.length;
    }
    function v(x,y,z,rgb,kind=1){let n=k.length;p.push(x,y,z);c.push(rgb[0],rgb[1],rgb[2]);k.push(hill&&kind<0?kind-4:kind);return n}
    function tri(a,b,c){ix.push(a,b,c)}
    function quad(a,b,c,d){tri(a,b,d);tri(b,c,d)}
    function finish(where=root) {
      if(!ix.length)return null;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('textureKind',new T.Float32BufferAttribute(k,1));
      g.setIndex(ix);g.computeBoundingSphere();
      if(spans.length){
        cut();const master=g.index.array.slice();
        for(const span of spans)span.ids=master.subarray(span.a,span.b);
        g.index.setUsage(T.DynamicDrawUsage);
        g.userData.spans=spans;
      }
      const object=new T.Mesh(g,scenic);
      object.renderOrder=100;object.name=label;where.add(object);
      return object;
    }
    return {v,tri,quad,finish,ix,cut}
  }
  // Broad-leaved crowns: irregular closed volumes, dark canopy bases and
  // asymmetric sun-facing lobes. Different seeds for each tree and shrub.
  function crown(g,x,y,z,r,h,hex,N=5,shade=1) {
    const a=pick()*TAU,offs=(pick()-.5)*r*.39;
    const top=g.v(x+offs,y+h,z+r*.07,tint(hex,shade*(.90+.54*pick())),-2.12);
    const foot=g.v(x,y,z,tint(hex,shade*.158),-1.94);
    let index=0;
    for(let i=0;i<N;i++) {
      const t=a+TAU*i/N, dx=cos(t), dz=sin(t);
      const br=light.x*dx+light.z*dz;
      const rs=(.64+pick()*.55)*r;
      const lo=g.v(x+dx*rs,y+h*(.20+.28*pick()),z+dz*rs,tint(hex,shade*(.29+.78*clamp(br))* (.81+pick()*.39)),-1.65);
      const hi=g.v(x+offs*.67+dx*rs*.78,y+h*(.67+.17*pick()),z+dz*rs*.78,tint(hex,shade*(.85+.68*br)*(.74+pick()*.57)),-1.88);
      if(!i)index=lo;
    }
    for(let i=0;i<N;i++){
      const lo=index+i*2,next=index+(i+1)%N*2;
      g.tri(foot,lo,next); g.quad(lo,lo+1,next+1,next);g.tri(top,next+1,lo+1);
    }
  }
  // Forest floor with rising ridges, not a painted panorama. Angular
  // position is measured about the playing field; 0 looks down the furrows.
  const wood=[0x4c5229,0x627638,0x424827,0x7e923b,0x8d9247,0x6c7431,0x946e3c,0x324734,0x25341d,0x45542a];
  function hills(a,r){
    const x=sin(a)*r,z=-cos(a)*r;
    const skyLine=.066+.093*clamp(-sin(a)*2.88)+.038*clamp(sin(a)*2.69)
        +.0085*sin(8*a+.1)+.003*sin(28*a+1.84)+.003*sin(56*a+.33);
    const rise=clamp((r-87)/41), abyss=clamp((162-r)/31);
    const strata=.08*sin(x*.032-z*.081)+.048*cos(z*.143+x*.075)+.018*cos(z*.27-x*.21);
    return -.15+(skyLine*r*(.896+strata)+.46*sin(x*.325+z*.021)+.22*sin(z*.486-x*.67))*Math.sqrt(rise)*abyss;
  }
  const paletteOf=(a,r)=>wood[(2+Math.floor(1.53*cos(sin(a)*r*.42)+1.98*sin(cos(a)*r*.277)+12*pick()))%wood.length]||wood[0];
  const slices=10;
  for(let sector=0;sector<slices;sector++){
    const g=sheet('稜線と雑木林 '+sector,true), angle=u=>((sector+u)/slices-.5)*TAU;
    const nr=13, na=66;
    for(let j=0;j<=nr;j++)for(let i=0;i<=na;i++){
      const a=angle(i/na),r=83+j*(79/nr),x=sin(a)*r,z=-cos(a)*r,y=hills(a,r);
      const s=g.v(x,y,z,tint(paletteOf(a,r),.41+.29*pick()),-3);
      if(i&&j)g.quad(s-1,s,s-na-1,s-na-2);
    }
    g.cut();
    for(let i=0;i<174;i++) {
      const a=angle(i<78?i/78:pick()),r=i<78?124+pick()*11:89+pick()*36,rx=(.53+pick()*.94)*(r/92),h=rx*(1.03+.53*pick());
      const y=hills(a,r);
      crown(g,sin(a)*r,y-.87,-cos(a)*r,rx,h,paletteOf(a,r),4,.39+.64*pick());
      if(i%13===12 && i<78)g.cut();
    }
    g.finish();
  }
  // Travelling margin: full-width convex bund, weighted, closed heads,
  // bent leaves, and neighbouring ridges. The tilled strip stays independent.
  const green=[0x657b29,0x819633,0x647826,0x9cab47,0x6d8235,0x939e32];
  const toss=arr=>arr[Math.floor(arr.length*pick())];
  function cabbage(g,x,y,z,r){
    const a=pick()*TAU;
    const base=g.v(x,y,z,tint(0x293017,.46),1);
    for(let i=0;i<6;i++){
      const t=a+TAU*i/6,c=cos(t),s=sin(t),hex=toss(green),r1=r*(.78+.28*pick());
      const edge=.37*r1, broad=(.43+.58*pick())*r1;
      const l=g.v(x+r1*.68*c-s*edge,y+r1*.67,z+r1*.68*s+c*edge,tint(hex,.73+ .43*pick()),1.35);
      const rgt=g.v(x+r1*.68*c+s*edge,y+r1*.57,z+r1*.68*s-c*edge,tint(hex,.66+.33*pick()),1.35);
      const m=g.v(x+r1*.43*c,y+.39*r1,z+r1*.43*s,tint(hex,.29),1.1);
      const end=g.v(x+r1*c,y+broad,z+r1*s,tint(hex,1.24+.24*pick()),6.4);
      g.tri(base,l,m);g.tri(base,m,rgt);g.tri(l,end,m);g.tri(rgt,m,end);
    }
    crown(g,x,y+r*.29,z,r*.43,r*.73,toss([0x9ba948,0xa6b447,0xabbf60]),4,1.22);
  }
  function sweepMargin(dir,j){
    const g=sheet(dir>0?'白菜畑と畔 '+j:'稲株と畔 '+j),dirt=dir>0?0x834d35:0xaf925c;
    const profile=[[7.79,-.046,0x654329],[8.03,.071,0x78572c],[8.18,.184,0x898038],
      [8.36,.178,0x86823a],[8.47,.073,0x656129],[8.54,-.01,0x4a411e]];
    for(let r=0;r<5;r++){
      profile.push([8.71+.68*r,.087,dir>0?0x654421:0xb39a5d],[8.85+.68*r,.106,dir>0?0x61401c:0xc7aa6b],[9.11+.68*r,-.018,dirt]);
    }
    profile.push([12.55,.066,0x99733f],[13,.13,0x869142],[13.72,.12,0x9c984d],[14.04,.037,0x654225]);
    for(let k=0;k<=24;k++){
      for(let i=0;i<profile.length;i++){
        const [x,h,c]=profile[i],z=k/2,seed=noise(k%24,i);
        const mx=(k===0||k===24)?0:pick()-.5;
        const n=g.v(dir*(x+.075*mx),h+.034*(seed-.5)+clamp((x-8.49)*4)*clamp((13.91-x)*.53)*.125,z,tint(c,.63+seed*.67),1.94);
        if(k&&i)g.quad(n-1,n,n-profile.length,n-profile.length-1);
      }
    }
    // Distant furrows use a second index buffer; positions, colour and
    // conservative bounds are shared. Keep the full row at both joins.
    const farIndex=[],w=profile.length;
    for(let k=2;k<=24;k+=2)for(let i=1;i<w;i++){
      const q=k*w+i;farIndex.push(q-1,q,q-1-2*w,q,q-2*w,q-1-2*w);
    }
    const tips=g.ix.length;
    // Wedges grow out of the bund and carry a sunlit tip.
    for(let q=0;q<212;q++){
      const x=dir*(8.055+.35*pick()),z=12*pick(),h=.077+.105*pick();
      const hex=toss([0x647a2d,0x7f8f33,0xb0a237,0x93933d,0xb4995a]);
      const a=g.v(x-.027,.098,z,tint(hex,.33),1.25),b=g.v(x+.046,.128,z+.027,tint(hex,.56),1.24);
      g.tri(a,b,g.v(x-.075*pick(),.173+h,z+.039*pick(),tint(hex,1.36),6.1));
      g.tri(b,g.v(x+.044,.115,z-.055,tint(hex,.53),1.22),g.v(x+.074*pick(),.158+h,z-.053*pick(),tint(hex,1.33),6.06));
    }
    for(let p=tips;p<g.ix.length;p+=12)farIndex.push(...g.ix.slice(p,p+3));
    const rows=g.ix.length;
    if(dir>0){
      for(let k=0;k<21;k++)for(let i=0;i<3;i++) {
        if(pick()<.056) continue;
        const x=8.76+.68*i+.09*(pick()-.5),z=(k+.5+.22*(pick()-.5))*12/21;
        const start=g.ix.length;
        cabbage(g,x,.202,z,.287+.11*pick());
        // Keep two opposing outer leaves and the real crown.
        farIndex.push(...g.ix.slice(start,start+12),...g.ix.slice(start+36,start+48),...g.ix.slice(start+72));
      }
    } else {
      for(let k=0;k<104;k++){
        const x=-8.7-3*pick(),z=12*pick(),h=.088+.12*pick(),hex=toss([0x998645,0x8e7639,0xc9a05a]);
        for(let l=0;l<3;l++){
          let a=g.v(x-.053,.149,z-.04,tint(hex,.36)),b=g.v(x+.035,.173,z+.034,tint(hex,.75));
          g.tri(a,b,g.v(x+(pick()-.5)*.24,.205+h*pick(),z+(pick()-.5)*.15,tint(hex,1.34)));
        }
      }
    }
    if(dir<0)for(let p=rows;p<g.ix.length;p+=18)farIndex.push(...g.ix.slice(p,p+3));
    const m=g.finish(),full=m.geometry,far=new T.BufferGeometry();
    for(const name of Object.keys(full.attributes))far.setAttribute(name,full.attributes[name]);
    far.setIndex(farIndex);
    full.computeBoundingBox();far.boundingBox=full.boundingBox;far.boundingSphere=full.boundingSphere;
    return {m,full,far};
  }
  // Texture and shape of the soil carry on into the neighbouring rows.
  const horizon=sheet('畑の土・農道');
  for(let j=0;j<=36;j++)for(let i=0;i<=44;i++) {
    const x=(i-22)*4.5,z=(j-18)*6, pasture=Math.abs(x)>16;
    const c=pasture?(Math.abs(x)>28?0x837733:Math.abs(x)>19?0x73803e:0x9d804c):0x775435;
    const a=horizon.v(x,-.046-(pasture?.05*pick():0),z,tint(c,.76+pick()*.41),3.94);
    if(j&&i) horizon.quad(a,a-1,a-46,a-45);
  }
  horizon.finish();
  for(const s of [-1,1]){
    const bases=[sweepMargin(s,0),sweepMargin(s,1)];
    for(let i=0;i<11;i++){
      const base=bases[i%2], m=i<2?base.m:base.m.clone();
      if(i>=2)root.add(m);
      const move=z=>{m.position.z=((i*12+z+66)%132+132)%132-66; m.geometry=Math.abs(m.position.z+6)<31?base.full:base.far;};
      move(0);moving.push(move);
    }
  }
  // Timber, plaster, the shutter recess and the underside of each eave
  // are closed solids. The ceramic ribs are 3D roof cross-sections.
  function rectangle(g,x,y,z,w,h,d,c,light=1){
    const x0=x-w*.5,x1=x+w*.5,y0=y-h*.5,y1=y+h*.5,z0=z-d*.5,z1=z+d*.5;
    const pts=[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]];
    const sides=[[0,1,2,3,.2],[4,5,6,7,1.27],[0,1,5,4,.42],[1,2,6,5,.93],[2,3,7,6,.85],[3,0,4,7,.5]];
    for(const f of sides){
      let col=tint(c,f[4]*light);
      const v=i=>g.v(...pts[f[i]],col,.39);g.quad(v(0),v(1),v(2),v(3));
    }
  }
  // Precompute terrain shading at the feet of buildings and trees. It is
  // baked into the vertices of the same terrain, not a floating shadow card.
  const shadeAt=[];
  function minka(g,x,z,w,b,h,pitch,house){
    shadeAt.push([x-.84,z-.753,.5*w+1.34,.5*b+1.32,.74]);
    const timber=0x4e3527, wall=0xd7c7ad, eave=0x38363c,roof=toss([0x677388,0x5c6573,0x666d77,0x545867]);
    const dep=b*.5,width=w*.5,tall=h+pitch;
    rectangle(g,x,h/2-.09,z,w,h+.18,b,wall);
    rectangle(g,x,.24,z,w+.12,.52,b+.14,0x787570);
    rectangle(g,x,h-.15,z,w+.08,.31,b+.09,timber,.82);
    for(const s of [-1,1]){
      rectangle(g,x,h-.043,z+s*(dep+.235),w+.69,.16,.37,0x514233,.68);
      g.tri(g.v(x+s*width,h,z-dep,tint(wall,.61)),g.v(x+s*width,tall,z,tint(wall,.82)),g.v(x+s*width,h,z+dep,tint(wall,.74)));
      const pane=(w-.52)/4;
      for(let i=0;i<4;i++){
        const dx=x-width+.26+(i+.5)*pane,winZ=z+s*(dep+.044);
        rectangle(g,dx,1.43,winZ,pane,1.99,.11,timber);
        rectangle(g,dx,1.45,winZ+s*.067,pane-.14,1.77,.08,(i+house)%3?0x405259:0x7d8784,.72+.27*pick());
        rectangle(g,dx,1.45,winZ+s*.114,.068,1.83,.051,0x322e2e);
        rectangle(g,dx,1.74,winZ+s*.105,pane-.034,.052,.045,0x423b30);
      }
      const cols=Math.max(14,Math.round((w+.87)/.29));
      for(let j=0;j<=cols*3;j++){
        const dx=x-(width+.44)+(w+.88)*(j/(3*cols)),rib=j%3===1?.043:0,edge=Math.abs((j/(3*cols)-.5)*2);
        const a=rib+.14*pow(edge,8),tone=(s===1?1.15:.62)*([.8,1.45,.49][j%3])*(.93+.14*pick());
        const q=g.v(dx,tall+a,z,tint(roof,tone),.83);
        const b=g.v(dx,h+a-.12,z+s*(dep+.56),tint(roof,tone*.91),.9);
        const l=g.v(dx,h+a-.235,z+s*(dep+.56),tint(eave,.67),.74);
        if(j){g.quad(q-3,b-3,b,q);g.quad(b-3,l-3,l,b)}
      }
      // Gable framing and the rail and mullions on a recessed side light.
      const xx=x+width*s;
      rectangle(g,xx,1.64,z-.43,.107,1.32,1.57,0x423327);
      rectangle(g,xx+s*.062,1.64,z-.43,.073,1.18,1.39,0x35424c);
      rectangle(g,xx+s*.118,1.64,z-.43,.049,1.21,.054,0x504332);
      rectangle(g,xx+s*.126,1.92,z-.43,.048,.055,1.41,0x44332b);
      rectangle(g,xx+s*.161,2.38,z-.43,.42,.076,1.88,0x696971);
      rectangle(g,xx+s*.09,h+.05,z,.22,.17,b+.83,0x534535);
      rectangle(g,xx+s*.026,h+pitch*.48,z,.116,pitch,.14,timber);
      // A deep, stepped shadow line below the roof rather than a uniform bright facade.
      rectangle(g,x,h-.32,z+s*(dep+.031),w+.04,.12,.155,0x6a5240,.54);
      rectangle(g,x,2.49,z+s*(dep+.186),w+.14,.103,.478,0x615451,.77);
      rectangle(g,x,.403,z+s*(dep+.186),w-.07,.15,.52,0x65534a,.84);
      rectangle(g,x+s*(width+.426),tall+.24,z,.16,.34,.24,0x575761);
    }
    rectangle(g,x,tall+.094,z,w+1,.213,.23,0x626673);
    rectangle(g,x,tall+.218,z,w+1.15,.051,.306,0x8e9298);
    for(const a of [-1,1]){
      rectangle(g,x+a*(width+.033),h*.52,z+dep,.175,h*.93,.162,timber);
      rectangle(g,x+a*(width-.44),1.45,z+dep+.183,.39,1.98,.114,0x5b4d3f,.81);
    }
    g.cut();
  }
  // Tapered 3-D rods; low-tension service wires sag between ceramic insulators.
  function rod(g,a,b,r,r1,c,facets=4){
    const p=new V(...a),q=new V(...b),dir=q.clone().sub(p).normalize();
    const u=new V(0,1,0);
    if(Math.abs(dir.y)>.94)u.set(0,0,1);
    u.cross(dir).normalize();const w=u.clone().cross(dir).normalize();
    let first;
    for(let i=0;i<facets;i++){
      const axis=u.clone().multiplyScalar(cos(i*TAU/facets)).addScaledVector(w,sin(i*TAU/facets));
      const tone=tint(c,.48+.7*clamp(light.dot(axis)));
      const n=g.v(p.x+r*axis.x,p.y+r*axis.y,p.z+r*axis.z,tone,.39);
      g.v(q.x+r1*axis.x,q.y+r1*axis.y,q.z+r1*axis.z,tone,.38);
      if(i)g.quad(n-2,n-1,n+1,n);else first=n;
      if(i===facets-1)g.quad(n,n+1,first+1,first);
    }
  }
  function pole(g,x,z,h){
    rod(g,[x,-.24,z],[x,h,z],.165,.088,0xa4a194,7);
    rectangle(g,x,h-.69,z,1.75,.091,.115,0x74747b);
    rectangle(g,x,h-1.75,z,1.45,.085,.121,0x82776d);
    rectangle(g,x+.24,h-1.3,z,.39,.53,.383,0x9a9fa7);
    for(const n of [-.75,0,.75]){
      const dx=x+n;
      rod(g,[dx,h-.68,z],[dx,h-.45,z],.042,.066,0xd9e0d5);
      const curve=t=>[dx,h-.45-1.89*t*(1-t),z-24*t];
      for(let i=0;i<6;i++)rod(g,curve(i/6),curve((i+1)/6),.023,.023,0x8b8c87,3);
    }
    g.cut();
  }
  function shrub(g,x,z,w,height){
    shadeAt.push([x-.31*height,z-.269*height,1.14*w,1.03*w,.57]);
    const dx=(pick()-.5)*w*.64,base=height*(.05+.14*pick());
    rod(g,[x,-.17,z],[x+dx,base+.51,z],w*.064,w*.046,0x67482b);
    const hex=toss(wood);
    for(let r=0;r<3;r++){
      const a=r*TAU/3+pick(),dy=height*(.31+.13*pick());
      rod(g,[x+dx*.35,.12*height,z],[x+dx+.65*w*sin(a),dy,z+.66*w*cos(a)],w*.039,w*.017,0x624836,3);
    }
    for(let t=0;t<7;t++){
      const t1=TAU*t/7+.77*pick();
      crown(g,x+dx+.56*w*cos(t1),base+.26*pick()*height,z+.55*w*sin(t1),w*(.44+.21*pick()),height*(.33+.21*pick()),hex,4,.51+.56*pick());
    }
    crown(g,x+dx,base+.23*height,z,w*.58,height*.51,hex,5);
    g.cut();
  }
  // The little retaining wall is masonry, including its upper return, not a decal.
  // Its breaks between plots form open paths to the houses.
  function bank(g,side,lane){
    const rolls=noise(19,lane+42);
    if(side>0){
      for(let i=0;i<64;i++){
        const z=-19+i*.75;
        if((z>-.92&&z<2.91)||(z>15.4&&z<18.8))continue;
        const u=noise(i+848,lane),w=noise(i+381,lane-32),x=14.58+.036*(u-.5);
        const high=.44+.073*w+.037*sin(z*1.5),sz=.71+.034*u;
        const stone=[0x888378,0x9e907c,0x706b62,0xb7a997,0x978679][Math.floor(u*5)];
        const toe=tint(stone,.19),shoulder=tint(stone,.56+.38*w),cap=tint(stone,1.08);
        for(let k=0;k<2;k++){
          const zz=z+.012+k*sz;
          const a=g.v(x-.062,.012,zz,toe,10.23);
          const b=g.v(x+.023,high-.059,zz+.021*(1-k*2),shoulder,10.73);
          const c=g.v(x+.076,high,zz+.035*(1-k*2),cap,10.63);
          const d=g.v(x+.363,high+.021*w,zz+.028*(1-k*2),cap,9.96);
          const e=g.v(x+.462,.018,zz,toe,9.42);
          g.quad(a,b,d,e); g.tri(b,c,d);
          if(k){
            g.quad(a-5,b-5,b,a);g.quad(b-5,c-5,c,b);g.quad(c-5,d-5,d,c);g.quad(d-5,e-5,e,d);
          }
        }
        if(w>.51) crown(g,x+.266,.34,z+.35,.28+.21*u,.167+.26*w,0x7e9339,3,.91);
        if(i%16===15)g.cut();
      }
    }else{
      // Low terrace and a second grass ridge separating the harvested plots.
      for(let rz=0;rz<3;rz++){
        const z=-17+14.31*rz+rolls*2,vs=5;
        for(let i=0;i<=21;i++){
          const x=-13.99-i*1.21,f=noise(411*rz+i,lane+15);
          const center=z+.42*sin(.34*x)+.056*(f-.5);
          for(let k=0;k<5;k++){
            const dz=[-.53,-.21,.12,.43,.58][k];
            const h=[.014,.396,.43,.228,.014][k];
            const c=[0x543a20,0x807337,0xb8ac43,0x9b8c33,0x61462d][k];
            const v=g.v(x,h+.076*f,center+dz,tint(c,.68+.49*f),2.7);
            if(i&&k)g.quad(v,v-1,v-vs-1,v-vs);
          }
        }
        // Keep row indices contiguous: add posts only after meshing each terrace.
        for(let i=0;i<=21;i++){
          const x=-13.99-i*1.21,f=noise(411*rz+i,lane+15);
          const center=z+.42*sin(.34*x)+.056*(f-.5);
          if(i>2&&i%2===0)rod(g,[x,.06,center],[x+.077*f,.86+.37*f,center+.082*f],.061,.057,0xcfb893,5);
          if(f>.46)crown(g,x,.197,center+.063,.61+.23*f,.36+.28*f,0x85933f,3,.74);
        }
      }
    }
  }
  for(const sign of [-1,1])for(let lane=0;lane<4;lane++){
    shadeAt.length=0;
    const g=sheet('屋敷林・瓦・電線 '+lane+'/'+sign);
    const step=lane*48-96;
    if(sign>0)for(let i=0;i<2;i++)pole(g,sign*14.24,24*i+1.18,5.11);
    if(sign>0){
      minka(g,21.91,-14.,6.39,5.12,3.11,1.47,0);
      minka(g,24.41,9,7.1,5.8,2.82,1.52,1);
      minka(g,32.55,-10,6.8,6,3.13,2.04,2);
    }else if(lane%2===0)minka(g,-44.73,17.5,7.52,5.8,3.18,1.77,0);
    for(let j=0;j<18;j++) {
      const z=-18.59+pick()*47,x=sign*(23+18*pick()),h=2.46+pick()*3.84;
      if((sign>0&&x<36)||(sign<0&&x< -39&&z>12))continue;
      shrub(g,x,z,h*(.23+pick()*.32),h);
    }
    if(sign>0)for(let j=0;j<11;j++){
      shrub(g,17.81+1.10*pick(),-17+11*pick(),1.07+pick()*.71,1.34+pick()*.98);
    }
    for(let j=0;j<14;j++) {
      const z=-17.8+pick()*46.5,x=sign*(15.78+pick()*1.92);
      if(sign>0) shrub(g,x,z,1.08+pick()*1.04,1.54+pick()*1.02);
      else if(j%2===0)shrub(g,sign*(17+6*pick()),z,.89+pick()*1.32,1.23+pick()*3.64);
    }
    // The lane rolls gently into a ditch before meeting the hamlet.
    const verge=[13.91,14.04,14.46,14.73,15.13,15.86,16.78,17.83,18.92,20.13,21.54,22.95,24.36,26.7,30,34,39,47.5,54];
    const vs=verge.length;
    for(let j=0;j<=32;j++)for(let i=0;i<vs;i++){
      const x=sign*verge[i],z=1.5*j-19,seed=noise(i,j%32+sign*107+521);
      let occl=1;
      for(const q of shadeAt){
        const dx=(x-q[0])/q[2],dz=(z-q[1])/q[3];
        occl*=1.-q[4]*clamp(1.42-dx*dx-dz*dz);
      }
      const swale=[-.017,.027,.033,.038,.063,.038];
      const c=i<4?0xb49866:i<8?0x7a8533:i<13?0x82823e:i<17?0x827837:0x604e26;
      const at=g.v(x,(swale[i]||.025)+.03*(seed-.44),z,tint(c,(.72+.59*seed)*occl),2.21);
      if(i&&j)g.quad(at,at-1,at-vs-1,at-vs);
    }
    // Use a separate seed so an extra tussock does not recolour the village.
    g.cut();
    const keep=seed;
    bank(g,sign,lane);
    seed=keep;
    const m=g.finish(),move=z=>{m.position.z=((step+z+120)%192+192)%192-120};
    move(0);moving.push(move);
  }
  // Three's bounding spheres over-admit long side pieces. A second
  // conservative test against the actual mesh AABBs avoids sending roofs
  // or leaves through the pipeline on an overhead/macro frame.
  const clip=new T.Frustum(),pv=new T.Matrix4(),box=new T.Box3();
  const candidates=root.children.filter(x=>x!==sky);
  candidates.forEach(o=>{if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()});
  const previous=scene.onBeforeRender;
  scene.onBeforeRender=function(renderer,world,camera,...tail){
    previous?.call(this,renderer,world,camera,...tail);
    clip.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const o of candidates){
      box.copy(o.geometry.boundingBox).expandByScalar(.079).applyMatrix4(o.matrixWorld);
      o.visible=clip.intersectsBox(box);
      const spans=o.geometry.userData.spans;
      if(!spans||!o.visible)continue;
      let dirty=false;
      for(const span of spans){
        box.copy(span.bounds).applyMatrix4(o.matrixWorld);
        const seen=clip.intersectsBox(box);
        if(seen!==span.shown){span.shown=seen;dirty=true}
      }
      if(dirty){
        const index=o.geometry.index;
        let end=0;
        for(const span of spans)if(span.shown){index.array.set(span.ids,end);end+=span.ids.length}
        o.geometry.setDrawRange(0,end);
        index.needsUpdate=true;
      }
      if(o.geometry.drawRange.count===0)o.visible=false;
    }
  };
  return {update(dt,travel,elapsed){wu.value=elapsed||0;scroll.value=travel||0; for(const move of moving)move(travel)}};
}

