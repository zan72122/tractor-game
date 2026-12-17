/* Scene A, second pass. Every abrasion field is fixed to part UVs.
 * Tine U: cutting bevel to spine; V: bolted end to tip.
 * Dirty semidry soil is a dielectric, never bare silver under a brown tint. */
function applyMachineMaterials(T,M){
  const clean=(m,color,k,q,env=1)=>{
    if(!m)return;
    m.map=m.roughnessMap=m.metalnessMap=m.bumpMap=m.normalMap=null;
    m.color.setHex(color); m.metalness=k; m.roughness=q;
    m.envMapIntensity=env; m.needsUpdate=true;
  };
  clean(M.chrome,0xe6ebed,1,.045,1.14);
  clean(M.chainBolt,0xbec0bc,.91,.285,1.14);
  clean(M.topLink,0x76756b,.74,.37);
  clean(M.wearEdge,0xbfb9ae,.91,.29,1.04);
  clean(M.tread,0x2e2d2a,0,.84,.84);
  clean(M.rubber,0x262523,0,.88,.82);
  clean(M.mud,0x836240,0,.92,.78);
  clean(M.yellow,0xe39d2c,0,.48,.87);
  const F=machineField();
  machineTine(T,M.blade,F);
  machinePanel(T,M.apron,F,true);
  machinePanel(T,M.hood,F,false);
  machineWeld(T,M.weld,F);
  machineAxle(T,M,F);
}

// Albedo is sRGB; mechanical properties and normals must remain linear.
// Clamp work-piece textures. A radial wrap on a blade would incorrectly
// transfer the polished bevel to the spine, and the heel to the tip.
function machineMap(T,pixels,w,h,tile,srgb){
  const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat);
  if(tile&1) tex.wrapS=T.RepeatWrapping;
  if(tile&2) tex.wrapT=T.RepeatWrapping;
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}
function machineSurface(T,m,w,h,tile,sample,bump,env,aniso=0){
  if(!m)return;
  const color=new Uint8ClampedArray(4*w*h),props=new Uint8ClampedArray(color.length);
  const direct=aniso>0&&m.isMeshPhysicalMaterial?new Uint8ClampedArray(color.length):null;
  let offset=0;
  function write(r,g,b,height,rough,metal,scratch=0,slope=0){
    const i=offset;
    color[i]=r;color[i+1]=g;color[i+2]=b;color[i+3]=255;
    props[i]=height*255;props[i+1]=rough*255;props[i+2]=metal*255;props[i+3]=255;
    if(direct){
      direct[i]=127.5+127.5*slope;
      direct[i+1]=255;
      direct[i+2]=scratch*255;
      direct[i+3]=255;
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++,offset+=4)
    sample((x+.5)/w,(y+.5)/h,write,x,y);
  m.color.setHex(0xffffff);
  m.map=machineMap(T,new Uint8Array(color.buffer),w,h,tile,true);
  m.bumpMap=m.roughnessMap=m.metalnessMap=machineMap(T,new Uint8Array(props.buffer),w,h,tile,false);
  m.bumpScale=bump;m.roughness=m.metalness=1;
  m.normalMap=null;
  if(direct){
    m.anisotropy=aniso;
    m.anisotropyMap=machineMap(T,new Uint8Array(direct.buffer),w,h,tile,false);
  }
  m.envMapIntensity=env;m.needsUpdate=true;
}

// Correlated deposition fields. The hash is used as interpolation knots,
// not as black pixels, freckles, or decal instances.
function machineField(){
  const knots=new Float32Array(512*512);
  for(let i=0;i<knots.length;i++){
    let x=i+904751;
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    knots[i]=((x^(x>>>16))>>>0)/4294967295;
  }
  return function field(u,v,w,h=w,seed=0){
    let x=(u-Math.floor(u))*w,y=(v-Math.floor(v))*h;
    let i=x|0,j=y|0,a=x-i,b=y-j;
    a=a*a*(3-2*a);b=b*b*(3-2*b);
    const i1=((i+1===w?0:i+1)+seed)&511;
    const j1=(((j+1===h?0:j+1)+seed*31)&511)<<9;
    i=(i+seed)&511;j=((j+seed*31)&511)<<9;
    return (1-b)*(knots[j+i]*(1-a)+knots[j+i1]*a)+b*(knots[j1+i]*(1-a)+knots[j1+i1]*a);
  }
}
function machineRamp(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// A marks the polished land; D is dry deposit. The three weights sum to 1.
// Along the outer spine the dark heat-treated coating remains to the very end.
function machineTine(T,m,F){
  const R=machineRamp;
  machineSurface(T,m,320,768,0,(u,v,put,x,y)=>{
    const warp=.011*Math.sin(7.91*v)+.0019*Math.sin(21.5*v);
    const run=u+warp+.027*(1-v)*(1-v);
    const mm=F(u,v,11,43,46),flake=F(u,v,47,159,28),pit=F(u,v,139,383,17);
    const rub=F(run,v,183,6,81), grind=F(run+.004*v,v,94,5,112);
    const scuff=R(.66,.90,rub)*(.37+.63*grind);
    const pressure=R(.74,.992,v);
    const blade=.079+.138*pressure+.437*R(.905,1,v)+.052*(mm-.5)+.053*(rub-.5);
    const A=R(.74,.765,v)*R(-.018,.018,blade-u);
    const F0=F(u+.022*mm,v,4,14,33);
    const foot=1-R(.51,.77,v);
    const stain=.45*F0+.26*mm+.2*flake+.09*pit;
    const D=(1-A)*foot*R(.528,.646,stain+.056*(1-v)-.071*R(.50,.75,v));
    const K=1-A-D;
    const scale=35+6*mm+4*pit+11*grind+19*scuff;
    const metal=182+37*rub+13*grind+14*scuff;
    const dry=121+26*mm+25*flake+28*pit;
    put(scale*K+metal*.972*A+dry*D, (scale+3)*K+metal*.987*A+dry*.754*D,
        (scale+8)*K+metal*A+dry*.475*D,
        .35+.075*pit+.07*mm+.31*D-.076*scuff*(.3+.7*pressure),
        (.535+.098*mm+.044*grind)*K+(.157+.083*rub)*A+(.857+.085*pit)*D,
        .115*K+A,A*(.66+.34*rub),.058*Math.cos(7.91*v));
  },.00056,1.035,.63);
}

// The outer shell uses the developed length along a circular profile.
// The trailing leveller is hinged: its height coordinate is local, so the
// deposit stays attached when the apron opens, without a world-space slide.
function machinePanel(T,m,F,apron){
  if(!m)return;
  const R=machineRamp;
  const H=apron?256:512;
  machineSurface(T,m,1024,H,0,(u,v,put)=>{
    const h=apron?v:Math.max(0,Math.cos(2.992*v-1.72));
    const fringe=Math.pow(Math.abs(2*u-1),6);
    const macro=F(u,v,19,apron?3:9,66);
    const sand=F(u,v,367,apron?59:189,83);
    const patches=F(u,v,101,apron?14:51,20);
    const fling=F(u+.0031*v+.002*Math.sin(9*v+83*u),v,217,apron?5:14,11);
    const dirt=.38*macro+.28*patches+.23*sand+.11*fling;
    const rise=.178*(macro-.5)+.249*(patches-.5)+.18*(sand-.50)+.33*R(.52,.92,fling);
    const base=apron?.105:.055;
    const dust=(1-R(.06,.77,h))*(.66+.34*dirt);
    const mud=R(-.044,.05,base+.073*fringe+rise-h);
    const edge=Math.min(u,1-u,v*(apron?.28:.49),(1-v)*(apron?.28:.49));
    const chips=(1-R(.001,.0045,edge))*R(.39,.681,patches*.6+macro*.21+sand*.19);
    const S=chips*(1-.86*mud);
    const D=(1-S)*(.55*dust+(1-.55*dust)*mud);
    const K=1-S-D;
    const earth=116+37*sand+25*patches+25*fling;
    const red=188+12*macro+12*sand;
    put(red*K+earth*D+196*S,(29+12*sand)*K+earth*.756*D+195*S,
        (23+8*patches)*K+earth*.51*D+189*S,.37+.041*sand+.19*D+.125*mud-.097*S,
        (.30+.09*patches)*K+(.855+.09*sand)*D+.28*S,.13*K+.98*S);
  },apron?.0016:.00085,.93);
}

// Central metric derivatives in the weld's unrolled UV frame. Normal-map
// vectors, not a row of reflectors. First/last U columns use a wrapped tap.
function machineNormals(T,m,dx,dy,relief,tile){
  const {width:w,height:h,data:p}=m.bumpMap.image;
  const n=new Uint8ClampedArray(p.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(x+w*y),x0=x?x-1:(tile&1?w-1:0),x1=x<w-1?x+1:(tile&1?0:w-1);
    const y0=y?y-1:(tile&2?h-1:0),y1=y<h-1?y+1:(tile&2?0:h-1);
    const X=(p[(y*w+x0)*4]-p[(y*w+x1)*4])*relief/(510*dx);
    const Y=(p[(y0*w+x)*4]-p[(y1*w+x)*4])*relief/(510*dy);
    const f=127.5/Math.hypot(1,X,Y);
    n[i]=127.5+f*X;n[i+1]=127.5+f*Y;n[i+2]=127.5+f;n[i+3]=255;
  }
  m.normalMap=machineMap(T,new Uint8Array(n.buffer),w,h,tile,false);
  m.normalScale.set(1,1);m.bumpMap=null;
}
function machineWeld(T,m,F){
  if(!m)return;
  const R=machineRamp;
  machineSurface(T,m,1024,64,1,(u,v,put)=>{
    const side=2*v-1;
    const scale=38*u+.095*Math.sin(31.4159265359*u)+.58*side*side+.13*F(u,v,16,2,29);
    const p=scale-Math.floor(scale);
    const toe=R(.46,.94,Math.abs(side));
    const lobe=R(.085,.785,p)*(1-R(.785,.997,p));
    const heat=F(u,v,49,4,73);
    const steel=81+15*heat+15*lobe-28*toe;
    put(steel+.09*steel*toe,steel*.96,steel*.907+.075*steel*(1-toe),
        .34+.38*lobe*(1-.7*toe)+.047*heat-.103*toe,
        .445-.098*lobe+.131*toe,.75-.29*toe);
  },0,.81);
  machineNormals(T,m,.377/1024,.015/64,.00255,1);
}

// Cylinders: U follows travel around the barrel; V along the shaft.
// Fine bands have the same origin in albedo, roughness and relief.
function machineAxle(T,M,F){
  const R=machineRamp;
  machineSurface(T,M.shaft,384,384,3,(u,v,put)=>{
    const lobe=F(u,v,8,9,17), flank=F(u,v,16,43,35), grit=F(u,v,91,87,66);
    const grit2=F(u,v,193,177,75);
    const run=F(u,v+.002*flank,5,210,105), cut=R(.687,.90,run)*(.35+.65*flank);
    const earth=R(.533,.68,.4*lobe+.22*flank+.24*grit+.14*grit2);
    const tool=R(.76,.87,cut);
    const D=earth*(1-.67*tool);
    const dry=131+42*grit+16*grit2;
    const base=52+14*flank+11*grit+6*grit2+32*cut+24*tool;
    put(base*(1-D)+dry*D, (base+1)*(1-D)+dry*.71*D, (base+6)*(1-D)+dry*.405*D,
        .314+.083*grit2+.045*flank+.278*D-.095*cut,
        (.404-.126*cut+.069*lobe)*(1-D)+.91*D,
        (.52+.29*tool)*(1-D));
  },.00057,.89);
  machineSurface(T,M.bolt,128,128,3,(u,v,put)=>{
    const zinc=F(u,v,14,15,25), scrape=F(u,v,83,62,82);
    const dark=R(.58,.82,zinc)*.4, steel=(159+43*scrape)*(1-dark);
    put(steel,steel*.973,steel*.918,.38+.118*scrape,
        .263+.082*scrape+.28*dark,.907-.29*dark);
  },.00039,1.02);
}

/* Tractor and implement: right handed metres, forward -Z, Y up.
   Geometry is parameter-built; no references are projected or embedded. */
function buildModel(scene) {
  const T=THREE, P=Math.PI, TAU=P*2, C=Math.cos, S=Math.sin, abs=Math.abs, V=(a,b,c)=>new T.Vector3(a,b,c), v=a=>V(...a), Y=V(0,1,0), Z=V(0,0,1);
  let seed=71321; const ran=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const grp=(parent,name,x=0,y=0,z=0)=>{let o=new T.Group();o.position.set(x,y,z);o.name=name;parent.add(o);return o};
  const root=grp(scene,'A · tractor'), machine=grp(root,'Frame'), impl=grp(root,'Rotary'), shaft=grp(impl,'Tine shaft'), flap=grp(impl,'Rear apron',0,.108,.35), wheels=[], links=[], motions=[];
  const mat=(name,color,metalness=.1,roughness=.55,opt={})=>new T.MeshStandardMaterial({name,color,metalness,roughness,...opt});
  const red=mat('Weathered vermilion',0xcd271e,.22,.48), darkRed=mat('Oxide primer',0x8c160f,.34,.56), blue=mat('Cobalt enamel',0x075bcf,.3,.34), iron=mat('Graphite iron',0x393a3c,.57,.42), rubber=mat('Tyre casing',0x1b1a18,.05,.88), steel=mat('Zinc',0x9b9a94,.8,.32), chrome=mat('Chrome piston',0xc8cfd2,1,.039), orange=mat('Amber',0xe96d07,.16,.23,{emissive:0xff5000,emissiveIntensity:.18}), yellow=mat('PTO guard',0xe3a234,.08,.49), black=mat('Polymer',0x161719,.07,.68), lens=mat('Ruby',0xab0d10,.27,.23,{emissive:0xfe2100,emissiveIntensity:.36}), lamp=mat('Work lamp',0xecead6,.34,.29,{emissive:0xffeac1,emissiveIntensity:.5}), glass=mat('Cab glass',0x81b1c8,.2,.115,{transparent:true,depthWrite:false,opacity:.067,side:T.FrontSide}), mud=mat('Earth',0x684928,0,.98);
  // Forge/paint procedural textures: RGB in display colour, surface R/G/B
  // stores a shared relief, roughness and metalness field (linear quantities).
  const sat=x=>Math.max(0,Math.min(1,x)), soft=x=>x*x*(3-2*x);
  const cell=(x,y)=>{let a=Math.imul(x,501125321)^Math.imul(y,1136930381);
    a=Math.imul(a^a>>>16,0x45d9f3b);a=Math.imul(a^a>>>16,0x45d9f3b);return((a^a>>>16)>>>0)/4294967295};
  // Noise lattice cached at full precision. Periods used here fit within 512².
  const lattice=new Float64Array(512*512);
  for(let j=0;j<512;j++)for(let i=0;i<512;i++)lattice[(j<<9)+i]=cell(i,j);
  function noise(u,v,r,s=r){
    let X=u*r,Y=v*s,x=Math.floor(X),y=Math.floor(Y),a=soft(X-x),b=soft(Y-y);
    let i=x<0?x+r:x>=r?x-r:x,j=y<0?y+s:y>=s?y-s:y,k=i+1===r?0:i+1,l=(j+1===s?0:j+1)<<9;
    j<<=9;
    return (1-b)*((1-a)*lattice[j+i]+a*lattice[j+k])+b*((1-a)*lattice[l+i]+a*lattice[l+k]);
  }
  function furnace(m,N,fn,bump=.00045,H=N){
    let rgb=new Uint8Array(N*H*4), aux=new Uint8Array(N*H*4);
    let cursor=0;
    function put(r,g,b,h,q,k){
      rgb[cursor]=Math.min(255,Math.max(0,r));rgb[cursor+1]=Math.min(255,Math.max(0,g));rgb[cursor+2]=Math.min(255,Math.max(0,b));
      aux[cursor]=255*sat(h);aux[cursor+1]=255*sat(q);aux[cursor+2]=255*sat(k);rgb[cursor+3]=aux[cursor+3]=255;
    }
    function write(i,j,r,g,b,h,q,k){cursor=4*((j%H+H)%H*N+(i%N+N)%N);put(r,g,b,h,q,k)}
    for(let j=0;j<H;j++)for(let i=0;i<N;i++,cursor+=4)fn(i/N,j/H,put,cell(i+413,j+732));
    function prepare(bytes,srgb){
      let t=new T.DataTexture(bytes,N,H,T.RGBAFormat);
      t.wrapT=t.wrapS=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;
      if(srgb)t.colorSpace=T.SRGBColorSpace;
      t.needsUpdate=true;return t
    }
    m.map=prepare(rgb,true);m.bumpMap=m.roughnessMap=m.metalnessMap=prepare(aux,false);
    m.bumpScale=bump;m.roughness=m.metalness=1;m.color.set(0xffffff);m.needsUpdate=true;
    return {rgb,aux,write,N,H,m};
  }
  const cache=new Map(), boxG=new T.BoxGeometry(1,1,1);
  function geom(key,gen){if(!cache.has(key))cache.set(key,gen());return cache.get(key)}
  function add(o,g,m,x,y,z,sc,rot){let a=new T.Mesh(g,m);a.position.set(x,y,z);if(sc)a.scale.set(...sc);if(rot)a.rotation.set(...rot);o.add(a);return a}
  const box=(o,m,x,y,z,w,h,d,r)=>add(o,boxG,m,x,y,z,[w,h,d],r);
  // Convex fillets, with a true corner normal rather than a painted line.
  function softBox(o,m,x,y,z,w,h,d,r=.01,rot){
    r=Math.min(r,w*.495,h*.495,d*.495);
    const g=geom('fillet '+[w,h,d,r].join(),()=>{
      const g=new T.BoxGeometry(1,1,1,3,3,3),pos=g.attributes.position,nrm=g.attributes.normal,A=[w,h,d];
      for(let i=0;i<pos.count;i++){
        const p=[pos.getX(i),pos.getY(i),pos.getZ(i)],n=p.map(t=>Math.abs(t)>.49?Math.sign(t):0);
        const inv=1/Math.hypot(...n);
        nrm.setXYZ(i,...n.map(k=>k*inv));
        pos.setXYZ(i,...p.map((k,j)=>Math.sign(k)*(A[j]*.5-r)+r*n[j]*inv));
      }
      return g
    });
    return add(o,g,m,x,y,z,null,rot)
  }
  function ball(o,m,x,y,z,w,h=w,d=w,n=12,r){return add(o,geom('b'+n,()=>new T.SphereGeometry(1,n,Math.max(5,n>>1))),m,x,y,z,[w,h,d],r)}
  function cyl(o,m,x,y,z,rad,h,dir='x',n=16,r2=rad){let k='c'+n+':'+(r2/rad).toFixed(4);
    return add(o,geom(k,()=>new T.CylinderGeometry(r2/rad,1,1,n)),m,x,y,z,[rad,h,rad],dir==='x'?[0,0,-P/2]:dir==='z'?[P/2,0,0]:null)}
  function pipe(o,m,A,B,r,n=10,r2=r){const a=v(A),b=v(B),mid=a.clone().lerp(b,.5);let f=cyl(o,m,...mid.toArray(),r,a.distanceTo(b),'y',n,r2);f.quaternion.setFromUnitVectors(Y,b.sub(a).normalize());return f}
  function tube(o,m,points,r,n=8,steps=18){return add(o,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)),steps,r,n,false),m,0,0,0)}
  function hoop(o,m,x,y,z,R,r,dir='x',n=32,k=8){return add(o,geom([R,r,n,k].join(),()=>new T.TorusGeometry(R,r,k,n)),m,x,y,z,null,dir==='x'?[0,P/2,0]:dir==='y'?[P/2,0,0]:null)}
  const topLinkMat=mat('Top link · oiled phosphate steel',0x6e7475,.92,.30);
  const chainBoltMat=mat('Chain case · zinc hex fastener',0xbec3c8,.91,.32);
  const hoodMat=mat('Hood · weathered red enamel',0xc82c21,.30,.34);
  const edgeMat=mat('Hood · scraped folded edge',0xb3aba1,.93,.31);
  const sides=[-1,1], ax=-1.4;
  function turned(profile,n,uvScale=1){
    const pts=[],idx=[],uv=[];
    let dist=0;
    for(let row=0;row<profile.length;row++){
      let [x,r]=profile[row];
      if(row)dist+=Math.hypot(x-profile[row-1][0],r-profile[row-1][1]);
      for(let i=0;i<=n;i++){
        let a=TAU*i/n;pts.push(x,r*C(a),r*S(a));uv.push(dist*uvScale,i/n*Math.max(1,Math.round(uvScale*TAU*.59)));
        if(row&&i<n){let p=row*(n+1)+i,q=p-(n+1);idx.push(q,q+1,p,p,q+1,p+1)}
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
  }
  rubber.metalness=0;rubber.roughness=.89;
  const halfCase=[[0,.651],[.072,.649],[.145,.643],[.19,.618],[.218,.578],[.226,.545],[.225,.469],[.206,.395],[.179,.351],[.172,.325],[.155,.301]];
  const casing=turned([...halfCase.slice(1).reverse().map(([x,r])=>[-x,r]),...halfCase],56,2.66);
  const dish=turned([[-.16,.31],[-.148,.326],[-.115,.326],[-.085,.308],[.09,.308],[.146,.335],[.187,.334],[.187,.312],[.106,.287],[.103,.246],[.137,.216],[.15,.176],[.15,.075],[.123,.055]],36);
  const tread=mat('Worn rubber ribs',0x242322,0,.87,{vertexColors:true});
  function lug(o,sign,theta,i){
    const rows=[[-.019,.643,.677,.49],[-.005,.641,.704,.85],[.015,.634,.708,1],[.077,.631,.708,1.12],[.152,.625,.702,1.08],[.205,.585,.679,.94],[.226,.554,.65,.875],[.233,.55,.62,.65]];
    // Finite top chamfer and strongly sloped shoulders on both seams.
    const edge=[[-1.26,0],[-1.104,.57],[-.967,.84],[-.845,.952],[-.694,1],[.578,1],[.729,.96],[.892,.851],[1.071,.62],[1.22,0]],k=edge.length;
    const pt=[],idx=[],uv=[],rgb=[];let col=.87+cell(i,550*sign)*.16;
    for(let j=0;j<rows.length;j++){
      let [x,r0,r1,f]=rows[j],mid=x*1.015+.082*S(x*8);
      for(let a=0;a<k;a++){
        const [b,t]=edge[a],r=r0+t*(r1-r0),u=mid+.069*b*f;
        let v=x*sign*(1+(1-t)*.08);
        pt.push(v,C(theta+u)*r,S(theta+u)*r);uv.push(v*2.1+cell(i,sign),u*1.52+.12*t+cell(21,sign*i));
        let bright=col*(.58+t*.42);rgb.push(bright,bright,bright);
        const q=j*k+a,z=j*k+(a+1)%k;
        if(j<rows.length-1)if(sign>0)idx.push(q,z,q+k,q+k,z,z+k);else idx.push(q,q+k,z,q+k,z+k,z)
      }
    }
    let t=(rows.length-1)*k;for(let j=1;j<k-1;j++){
      if(sign>0)idx.push(0,j+1,j,t,t+j,t+j+1);
      else idx.push(0,j,j+1,t,t+j+1,t+j)
    }
    const g=new T.BufferGeometry();for(let [key,a,k] of [['position',pt,3],['color',rgb,3],['uv',uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(a,k));
    g.setIndex(idx);g.computeVertexNormals();return add(o,g,tread,0,0,0)
  }
  function radialCasing(x){
    x=Math.abs(x);
    // Outer casing is monotonic over the tread's width. Interpolate the
    // real crown so every patch boundary sits in the rubber, not in air.
    for(let j=1;j<=5;j++){
      const [a,y]=halfCase[j-1],[b,z]=halfCase[j];
      if(x<=b)return y+(z-y)*(x-a)/(b-a)
    }
    return .545-(x-.226)*3.26
  }
  function packedMud(o,side,sign,theta,i){
    const row=8,col=6,pts=[],uv=[],ix=[],rgb=[];
    const a=.011+.056*cell(i*side,113+11*sign),b=.193+.023*cell(i*side,179+14*sign);
    const h=(side<0?.019:.011)+.014*cell(i*side,30+sign),part=cell(i+70*sign,533*side);
    for(let j=0;j<=row;j++)for(let k=0;k<=col;k++){
      const u=j/row,v=k/col,x=a+(b-a)*u;
      const flank=x*1.015+.082*S(x*8)+.075+.013*S(u*17+part*2.6);
      const spread=(side<0?.091:.062)*(.66+.26*S(u*P)+.15*S(u*13+5*part));
      const ang=theta+flank+spread*v;
      const span=(S(P*u)*S(P*v))**.60,scar=.70+.19*cell(41*i+j*7+k,side*51+sign)+.16*S(u*17+v*23+part);
      const rr=radialCasing(x)-.0025+h*span*scar;
      pts.push(sign*x,C(ang)*rr,S(ang)*rr);uv.push(sign*x*7.2+part,ang*1.47);
      const tint=.78+.16*scar+.07*cell(j+5*i,k);
      rgb.push(tint,tint*.98,tint*.94);
      const q=j*(col+1)+k;
      if(j<row&&k<col){
        if(sign>0)ix.push(q,q+1,q+col+1,q+1,q+col+2,q+col+1);
        else ix.push(q,q+col+1,q+1,q+1,q+col+1,q+col+2)
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(ix);g.computeVertexNormals();add(o,g,mud,0,0,0);
  }
  // stationary: rear axle casting and cab
  softBox(machine,iron,0,.79,-2.04,.76,.65,2.04,.064);
  cyl(machine,iron,0,.704,ax,.16,1.668,'x',16);
  box(machine,black,0,1.265,-1.965,1.27,.24,1.425);
  softBox(machine,blue,0,2.443,-1.96,1.523,.148,1.683,.064);
  softBox(machine,black,0,2.375,-1.957,1.515,.043,1.671,.019);
  softBox(machine,iron,0,2.34,-1.958,1.432,.091,1.593,.029);
  box(machine,glass,0,1.915,-1.277,1.29,.99,.015,[-.07,0,0]);
  const mirrorMat=mat('Convex mirror',0xd0d6dd,.986,.047,{envMapIntensity:1.22});
  const mirrorLens=new T.BoxGeometry(.125,.218,.011,8,12,1),glassPosition=mirrorLens.attributes.position,glassNormal=mirrorLens.attributes.normal;
  for(let i=0;i<glassPosition.count;i++){
    if(glassPosition.getZ(i)>.001){
      const x=glassPosition.getX(i),y=glassPosition.getY(i),r=.0085;
      glassPosition.setZ(i,glassPosition.getZ(i)+r*(1-(x*x+y*y)/.016));
      if(glassNormal.getZ(i)>.97){
        let n=V(2*x*r/.016,2*y*r/.016,1).normalize();glassNormal.setXYZ(i,n.x,n.y,n.z)
      }
    }
  }
  const seat=mat('Charcoal upholstery',0x151312,.018,.82);
  softBox(machine,seat,0,1.627,-1.716,.527,.57,.162,.072,[.132,0,0]);
  softBox(machine,black,0,1.676,-1.656,.403,.398,.103,.05,[.132,0,0]);
  softBox(machine,seat,0,1.956,-1.666,.319,.157,.117,.051);
  for(let j=0;j<6;j++){
    let y=1.548+.052*j;
    softBox(machine,seat,0,y,-1.608+.132*(y-1.67),.333,.042,.032,.015,[.132,0,0]);
  }
  for(let s of sides){
    softBox(machine,seat,.236*s,1.668,-1.666,.086,.417,.133,.04,[.134,.088*s,-s*.031]);
    tube(machine,iron,[[.218*s,1.505,-1.611],[.218*s,1.736,-1.581],[.191*s,1.857,-1.569],[.035*s,1.875,-1.589],[0,1.875,-1.59]],.0041,5,12)
  }
  for(let s of sides){
    cyl(machine,steel,.072*s,1.875,-1.68,.009,.139,'y',8);
    softBox(machine,black,.319*s,1.552,-1.883,.077,.087,.424,.032,[-.038,0,0]);
    box(machine,iron,.304*s,1.494,-1.734,.041,.131,.057);
  }
  softBox(machine,black,0,1.367,-2.012,.511,.103,.521,.041);
  for(let s of sides){
    let wh=grp(root,'Rear tyre '+s,s*.82,.708,ax);wheels.push([wh,.708]);
    add(wh,casing,rubber,0,0,0);
    add(wh,dish,steel,0,0,0,null,[0,s<0?P:0,0]);
    cyl(wh,iron,0,0,0,.116,.349,'x',18);cyl(wh,steel,s*.179,0,0,.085,.048,'x',18);
    ringFasteners(wh,iron,.151*s,0,0,'x',.152,.019,8,s,.192);
    for(let r of [.374,.522])hoop(wh,rubber,s*(r>.5?.225:.195),0,0,r,.004,'x',48,4);
    hoop(wh,iron,s*.182,0,0,.321,.008,'x',36,4);
    pipe(wh,iron,[s*.145,.282,0],[s*.188,.269,0],.007,7);
    for(let i=0;i<15;i++)for(let sign of sides){
      let theta=(i+sign*s*.244+(s>0?.188:0))*TAU/15;
      lug(wh,sign,theta,i+19*s);
      // Clay is wedged against the trailing face in the valley. Its base
      // intersects the casing; the worn crown stays mostly unobstructed.
      if(cell(i*9+s*3,914+sign)> (s<0?.10:.37))packedMud(wh,s,sign,theta,i);

    }
    const fenderX=.815*s;
    // Wheel guard: a pressed arch over the tyre, rolled edges and lamp recess.
    const topStrip=Array.from({length:25},(_,i)=>{
      let a=i/24*1.95-1.10;
      return [.708+.818*C(a),ax+.834*S(a)];
    });
    sweepX(machine,blue,fenderX-.212,fenderX+.212,topStrip);
    sweepX(machine,black,fenderX-.212,fenderX+.212,topStrip.map(([y,z])=>[y-.013,z]),true);
    for(let q of sides){
      let p=fenderX+q*.207;
      yzCast(machine,blue,p,.011,[...topStrip,...topStrip.slice().reverse().map(([y,z])=>[y-.052,z])]);
    }
    let tail=.835*s;
    softBox(machine,blue,fenderX,1.426,-.991,.44,.207,.58,.062);
    softBox(machine,blue,fenderX,1.332,-.807,.446,.133,.155,.026,[-.093,0,0]);
    softBox(machine,blue,tail,1.49,-.939,.344,.152,.463,.069,[-.073,0,0]);
    softBox(machine,black,tail,1.46,-.704,.269,.131,.043,.021);
    softBox(machine,iron,tail,1.463,-.679,.248,.114,.017,.008);
    softBox(machine,lens,tail-s*.049,1.466,-.661,.136,.094,.032,.015);
    softBox(machine,orange,tail+s*.068,1.466,-.661,.094,.094,.032,.015);
    for(let q of sides)screw(machine,steel,[tail+q*.106,1.465,-.644],'z',.005);
    box(machine,black,fenderX,1.248,-.769,.392,.057,.043);
    softBox(machine,blue,.567*s,1.313,-1.331,.125,.295,.98,.049);
    softBox(machine,black,.556*s,1.362,-1.317,.101,.094,.872,.027);
    for(let z of [-1.258,-2.613])box(machine,black,s*.651,1.91,z,.089,1.034,.077,[z>-2?-.07:.07,0,s*.042]);
    box(machine,glass,s*.653,1.897,-1.937,.01,.944,1.312,[0,0,s*.042]);
    softBox(machine,black,s*.588,2.324,-1.129,.197,.127,.13,.041,[.19,0,0]);
    softBox(machine,iron,s*.588,2.318,-1.065,.177,.116,.039,.017,[.19,0,0]);
    softBox(machine,lamp,s*.588,2.315,-1.046,.145,.092,.028,.013,[.19,0,0]);
    pipe(machine,iron,[s*.651,2.145,-1.436],[s*.918,2.174,-1.42],.014);
    pipe(machine,iron,[s*.686,2.121,-1.462],[s*.816,2.158,-1.421],.009);
    softBox(machine,black,s*.933,2.119,-1.411,.152,.253,.067,.033,[.016,s*-.22,.018*s]);
    softBox(machine,iron,s*.926,2.117,-1.378,.133,.227,.021,.009,[.016,s*-.22,.018*s]);
    add(machine,mirrorLens,mirrorMat,s*.923,2.117,-1.365,null,[.016+s*.004,s*-.22,.018*s]);
  }
  // implement frame
  cyl(impl,red,0,.421,-.14,.06,2.165,'x',32);
  softBox(impl,red,0,.436,-.14,.199,.202,.248,.029);
  // Rolled hood, visible inner shell and folded outer lips.
  function sweepX(o,m,x0,x1,profile,flip=false){
    const pts=[],idx=[],uv=[];let dist=0,total=0;
    for(let j=1;j<profile.length;j++)total+=Math.hypot(profile[j][0]-profile[j-1][0],profile[j][1]-profile[j-1][1]);
    for(let i=0;i<profile.length;i++){
      const [y,z]=profile[i];pts.push(x0,y,z,x1,y,z);
      if(i){
        const [p,q]=profile[i-1];dist+=Math.hypot(p-y,q-z);let k=2*i;
        if(flip)idx.push(k-2,k-1,k,k-1,k+1,k);else idx.push(k-2,k,k-1,k-1,k,k+1)
      }
      const density=m===darkRed?2.63:.456,f=m===hoodMat?dist/Math.max(.001,total):dist*density;
      uv.push(.5+x0*density,f,.5+x1*density,f)
    }
    let g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();return add(o,g,m,0,0,0)
  }
  const arc=(R,a,b,n=28)=>Array.from({length:n+1},(_,i)=>[C(a+(b-a)*i/n)*R,S(a+(b-a)*i/n)*R]);
  // Rolled sheet transitions into a short pressed facet. The split contour is
  // an actual crease and does not rely on painted highlights.
  const shell=[...arc(.364,-1.72,.62,32),[.284,.229],[.281,.238],[.271,.247],[.260,.265],[.221,.298],[.164,.334],[.115,.347],[.108,.352]];
  const underside=shell.map(([y,z])=>{const f=1-.010/Math.hypot(y,z);return[y*f,z*f]});
  sweepX(impl,hoodMat,-1.080,1.080,shell);
  sweepX(impl,darkRed,-1.08,1.08,underside,true);
  for(let a of [-1.72,1.272])cyl(impl,darkRed,0,.361*C(a),.361*S(a),.009,2.106,'x',10);
  for(let x of [-1.037,-.75,-.361,.361,.75,1.037]){
    const r=abs(x)>.93?.010:.004;
    sweepX(impl,red,x-r,x+r,shell.map(([y,z])=>[1.019*y,1.019*z]));
    for(let a of [-.83,.85])screw(impl,steel,[x,.37*C(a),.37*S(a)],'y',.008)
  }
  // Segments of exposed steel stay on the pressed shoulder and rolled lip,
  // not distributed like black confetti across the intact paint.
  for(let i=0;i<23;i++){
    const x=-1.046+i*.0916+.012*cell(i,285), w=.014+.061*cell(i,884)**1.72;
    if(cell(i,339)>.44)sweepX(impl,edgeMat,x,Math.min(1.06,x+w),[[.2820,.2386],[.2791,.2415],[.2765,.2444]]);
    if(cell(i,236)>.75)sweepX(impl,edgeMat,x,Math.min(1.06,x+w*.49),[[.1102,.3495],[.1081,.3533]]);
  }
  const apronMat=mat('Earth-stained apron',0xb42013);
  box(flap,apronMat,0,-.141,.095,2.116,.34,.014,[-.594,0,0]);
  cyl(flap,darkRed,0,-.282,.19,.010,2.146,'x',16);
  box(flap,darkRed,0,-.274,.191,2.131,.022,.015,[-.594,0,0]);
  // Several worn lip sashes produce cold grey edges between muddy segments.
  for(let j=0;j<14;j++){
    const x=-.997+j*.154+.019*(cell(j,21)-.5),w=.017+.063*cell(j,318)**2;
    if(j%5!==1)box(flap,edgeMat,x,-.2805,.1987,w,.0042,.002,[-.594,0,0]);
  }
  for(let s of sides){
    const a=V(.354*s,.42,-.14),b=V(s*.055,.85,-.30),p=a.clone().lerp(b,.5);
    const leg=softBox(impl,red,...p.toArray(),.042,a.distanceTo(b),.059,.006);
    leg.quaternion.setFromUnitVectors(Y,b.sub(a).normalize());
  }
  // Shaft fitted with weathered steel after forge setup.
  // hardware
  function screw(o,m,A,axis='z',r=.012,side=1,washer=steel){
    let p=A.slice(),d='xyz'.indexOf(axis);p[d]+=r*.11*side;
    cyl(o,washer,...p,1.24*r,r*.23,axis,12);
    p[d]+=r*.41*side;const c=cyl(o,m,...p,r,r*.60,axis,6),theta=ran()*P;c.rotateY(theta);
    if(o===shaft){
      p[d]+=r*.384*side;const edge=cyl(o,m,...p,side<0?r*.849:r,r*.175,axis,6,side<0?r:r*.849);edge.rotateY(theta);
      if(r<.014){
        p[d]+=r*.15*side;cyl(o,screws,...p,r*.521,r*.229,axis,10);
        p[d]+=r*.097*side;cyl(o,iron,...p,r*.47,r*.098,axis,10);
      }
    }
    return c
  }
  function ringFasteners(o,m,x,y,z,axis,R,r,n,side=1,offset=0){
    for(let i=0;i<n;i++){let a=i*TAU/n+offset,r1=R*C(a),r2=R*S(a);
      screw(o,m,axis==='x'?[x,y+r1,z+r2]:axis==='z'?[x+r1,y+r2,z]:[x+r1,y,z+r2],axis,r,side)}
  }
  // Collapse exact duplicate positions only when normals and UV agree bit for bit.
  // Preserve seams, winding and every indexed triangle. Reuse across fasteners.
  const optimized=new WeakMap();
  function compact(g){
    if(g.type!=='CylinderGeometry'&&g.type!=='ExtrudeGeometry')return g;
    if(optimized.has(g))return optimized.get(g);
    const attrs=Object.entries(g.attributes),count=g.attributes.position.count;
    const bits=attrs.map(([name,a])=>[new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length),a.itemSize]);
    const table=new Map(),sel=[],lookup=new Uint32Array(count);
    for(let i=0;i<count;i++){
      let key='';
      for(let [a,n] of bits)for(let k=0;k<n;k++)key+=a[n*i+k]+',';
      let id=table.get(key);
      if(id===undefined){id=sel.length;table.set(key,id);sel.push(i)}
      lookup[i]=id;
    }
    const s=new T.BufferGeometry();
    for(let [name,a] of attrs){
      const n=a.itemSize,b=new Float32Array(n*sel.length);
      for(let i=0;i<sel.length;i++)for(let k=0;k<n;k++)b[n*i+k]=a.array[n*sel[i]+k];
      s.setAttribute(name,new T.BufferAttribute(b,n));
    }
    s.setIndex(g.index?Array.from(g.index.array,i=>lookup[i]):Array.from(lookup));
    optimized.set(g,s);return s
  }
  // Consolidate by material AND by rigid transform. No CPU mesh baking per frame.
  function pack(o){
    const map=new Map();let M=new T.Matrix3(),p=V(),n=V();
    o.children.slice().forEach(q=>{
      if(!q.isMesh||q.userData.dynamic)return;
      const m=q.material;if(!map.has(m))map.set(m,{pt:[],nm:[],uv:[],idx:[],co:[]});let {pt,nm,uv,idx,co}=map.get(m);
      const start=pt.length/3; q.updateMatrix(); M.getNormalMatrix(q.matrix);
      const g=compact(q.geometry),att=g.attributes,a=att.position,b=att.normal,u=att.uv,c=att.color;
      for(let i=0;i<a.count;i++){
        p.fromBufferAttribute(a,i).applyMatrix4(q.matrix); n.fromBufferAttribute(b,i).applyMatrix3(M).normalize();
        // A low-profile cab; preserve fender height and the thickness of the roof.
        if(o===machine&&p.y>1.56){
          if(p.y<2.14){n.y*=.58/.44;n.normalize()}
          p.y-=.14*sat((p.y-1.56)/.58);
        }
        pt.push(p.x,p.y,p.z);nm.push(n.x,n.y,n.z);
        if(q.geometry.type==='CylinderGeometry'){
          const circumference=Math.min(15,Math.max(.225,TAU*q.scale.x*(o===shaft?6.1:1.945)));
          const us=m===hubMat?Math.max(1,Math.round(circumference)):circumference;
          const vs=Math.min(18,Math.max(.045,q.scale.y*(o===shaft?6.1:1.945)));
          if(abs(b.getY(i))>.999){
            uv.push(u.getX(i)*us/P+q.position.x,u.getY(i)*us/P+q.position.y)
          }else uv.push(u.getX(i)*us+q.position.z,u.getY(i)*vs+q.position.x);
         }else if(q.geometry.type==='ExtrudeGeometry'){
          const k=o===shaft?5.95:m===red?1.36:2.65;
          uv.push((abs(n.x)>.84?p.z:p.x)*k,(abs(n.y)>.84?p.z:p.y)*k);
        }else if(q.geometry===boxG&&[red,darkRed,blue,iron,steel,rubber].includes(m)){
          let k=(m===red?1.39:m===rubber?4.3:3.32);
          if(abs(n.x)>.81)uv.push(p.z*k,p.y*k);else if(abs(n.y)>.81)uv.push(p.x*k,p.z*k);else uv.push(p.x*k,p.y*k)
        }else if(u)uv.push(u.getX(i)+(m===rubber&&o.position.x>0?.394:0),u.getY(i));else uv.push(p.x,p.y);
        if(c)co.push(c.getX(i),c.getY(i),c.getZ(i));else {
          const k=m===bladeMat?.89+.11*cell(Math.round(q.position.x*1000),Math.round(q.rotation.x*617)):1;
          co.push(k,k,k)
        }
      }
      let index=g.index?g.index.array:null;
      if(index)for(let i=0;i<index.length;i++)idx.push(start+index[i]);
      else for(let i=0;i<a.count;i++)idx.push(start+i);
      o.remove(q);
    });
    map.forEach(({pt,nm,uv,idx,co},m)=>{
      const g=new T.BufferGeometry();
      for(let [key,a,d] of [['position',pt,3],['normal',nm,3],['uv',uv,2],['color',co,3]])g.setAttribute(key,new T.Float32BufferAttribute(a,d));g.setIndex(idx);g.computeBoundingSphere();
      const f=add(o,g,m,0,0,0);f.name=o.name+' · '+m.name;f.castShadow=!m.transparent;f.receiveShadow=true;
    })
  }
  // 14 four-lug stations, rotated in a helix. Positive shaft phase cuts down
  // at the approach face, drives clods backwards at the bottom (-X rotation).
  const bladeMat=new T.MeshPhysicalMaterial({name:'Forged nata · honed edge',color:0x34383d,metalness:.13,roughness:.60,vertexColors:true,side:T.FrontSide});
  const hubMat=mat('Blackened cutter shaft',0x414044,.57,.52);
  const weld=mat('Rippled weld',0x353438,.78,.48);
  const screws=mat('Blade bolt',0xb4a99e,.77,.41);
  // Distress the blue body enamel and black axle casting only. Blade and
  // all red panels use the independent edge-and-mud material pipeline.
  function patina(tex,numSpots,numLines,width,mudDensity=1){
    const {write,N,H}=tex;let state=2654435761;
    const r=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    for(let j=0;j<numLines;j++){
      let x=r()*N,y=r()*H,d=(r()-.5)*.93;
      let len=width*(2+36*r()**2),w=(r()<.94?.6:1.7)*width;
      const raw=r()>.6;
      for(let i=0;i<len;i++){
        x+=C(d);y+=S(d);d+=(r()-.5)*.05;
        if(r()<.16)continue;
        let b=raw?122+r()*82:40+r()*43;
        for(let z=0;z<w;z++)write(Math.round(x-S(d)*z),Math.round(y+C(d)*z),b,b-2,b-5,raw?.31:.24,raw?.23:.55,raw?.9:.42)
      }
    }
    for(let j=0;j<numSpots;j++){
      const cx=r()*N,cy=r()*H,sz=width*(.25+2.37*r()**4+(r()<.05?4*r():0)),b=48+61*r();
      const mud=r()<mudDensity;
      const rx=.52+r()*.72,ry=.62+r()*.93;
      for(let sub=0,n=(r()>.65?7:1);sub<n;sub++){
        let rad=sub?sz*(.11+r()*.55):sz,x=Math.round(cx+(sub?(r()-.5)*(4+sz*6):0)),y=Math.round(cy+(sub?(r()-.5)*(4+sz*7):0));
        let k=Math.ceil(rad*1.8);
        for(let a=-k;a<=k;a++)for(let t=-k;t<=k;t++){
          let t2=(a*a/(rx*rx)+t*t/(ry*ry))/(rad*rad);
          if(t2>.6+r()*.68)continue;
          let base=b*(.75+r()*.56)*(t2>.74?.68:1);
          if(mud)write(x+a,y+t,base,base*.716,base*.456,.56+.36*r()-.13*t2,.89+.11*r(),.03);
          else write(x+a,y+t,base+22,base+12,base,.24+r()*.21,.32+r()*.3,.78)
        }
      }
    }
  }
  // One continuous forged 3D steel blank. U follows the real cross-section
  // from the inner bevel (0) to the spine (1); V follows base -> tip.
  // Main web is about 12.8mm thick; the inside edge ends under one millimeter.
  function nata(sign){
    const spine=[[.009,-.055,.015],[.009,-.105,.031],[.010,-.153,.058],[.012,-.198,.070],[.024,-.247,.057],[.043,-.273,.031],[.071,-.284,0]];
    const c=new T.CatmullRomCurve3(spine.map(([x,y,z])=>V(x*sign,y,z)));
    const cross=[[-1,-.061],[-.774,-.82],[-.715,-.99],[-.657,-1],[-.24,-1],[.66,-.96],[.921,-.82],[1,-.49],[1,.49],[.921,.82],[.66,.96],[-.24,1],[-.657,1],[-.715,.99],[-.774,.82],[-1,.061]];
    const n=22,k=cross.length,G=new T.BufferGeometry(),pt=[],uv=[],idx=[];
    function thickness(t){ return .0064*(1-.16*t-.59*t**9) }
    for(let i=0;i<=n;i++){
      const t=i/n,o=c.getPoint(t),a=c.getTangent(t);
      const twist = sign*(.12+.30*S(P*t)+.18*soft(sat(3*t-1.56)));
      const w=V(-twist,0,1);w.addScaledVector(a,-a.dot(w)).normalize();const h=a.clone().cross(w).normalize();
      // Widen the cutting shoulder a little, then hand-forge a thin rounded
      // final tip. No triangle can extend beyond the soil rotor envelope.
      const halfWidth=.024+.014*S(t*P*.82)**3+.004*soft(sat(4*t-2.68))-.011*t**12;
      for(let j=0;j<k;j++){
        const [x,y]=cross[j],q=o.clone().addScaledVector(w,halfWidth*x).addScaledVector(h,thickness(t)*y);
        q.x=Math.max(-.0862,Math.min(.0862,q.x));
        let rr=Math.hypot(q.y,q.z);if(rr>.29){q.y*=.29/rr;q.z*=.29/rr}
        pt.push(q.x,q.y,q.z);uv.push((x+1)*.5,t);
        if(i<n){const b=i*k+j,z=i*k+(j+1)%k;idx.push(b,z,b+k,b+k,z,z+k)}
      }
    }
    for(let j=1;j<k-1;j++)idx.push(0,j+1,j,n*k,n*k+j,n*k+j+1);
    G.setAttribute('position',new T.Float32BufferAttribute(pt,3));
    G.setAttribute('uv',new T.Float32BufferAttribute(uv,2));G.setIndex(idx);G.computeVertexNormals();return G;
  }
  const mainShaft=cyl(shaft,hubMat,0,0,0,.056,2.19,'x',40);
  // Cylinders share aspect-correct metric mapping in pack().
  function weldFillet(sign){
    // A dark meniscus joining the sleeve to the shaft. The ‘stacked dimes’
    // live in a swept tangent-space normal map, not white raised pellets.
    const n=60,rings=[[.027,.05575],[.0235,.0577],[.019,.0615],[.016,.0655],[.0146,.0682]];
    const pt=[],uv=[],idx=[];
    for(let j=0;j<rings.length;j++){
      const [x,r]=rings[j];
      for(let i=0;i<=n;i++){
        const a=TAU*i/n,warp=.00012*S(5*a+.4*j)+.00011*S(9*a-.2*j);
        pt.push(sign*(x+warp),C(a)*(r+warp),S(a)*(r+warp));uv.push(i/n,j/(rings.length-1));
        if(i<n&&j<rings.length-1){let q=j*(n+1)+i,u=q+n+1;
          if(sign===1)idx.push(q,u,q+1,q+1,u,u+1);else idx.push(q,q+1,u,q+1,u+1,u)
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pt,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();return g
  }
  const wbeads=sides.map(weldFillet);
  // At each station four separate rectangular flange clamps grip the steel
  // blanks. One hex through-bolt per clamp, with the nut on the reverse.
  const bracketOutline=new T.Shape();
  [[-.022,.036],[-.027,.030],[-.027,-.028],[-.023,-.034],[.022,-.034],[.028,-.029],[.028,.030],[.023,.036]].forEach(([x,y],i)=>i?bracketOutline.lineTo(x,y):bracketOutline.moveTo(x,y));
  bracketOutline.closePath();
  const bracket=new T.ExtrudeGeometry(bracketOutline,{depth:.019,bevelThickness:.0022,bevelSize:.0022,bevelSegments:2});
  bracket.translate(0,0,-.0095).rotateY(P/2);
  const blades=sides.map(nata);
  for(let i=0;i<14;i++){
    const x=(i-6.5)*.15,phase=i*P/6;
    cyl(shaft,hubMat,x,0,0,.068,.031,'x',24);
    for(let k=0;k<2;k++)add(shaft,wbeads[k],weld,x,0,0,null,[(i+k)*.4142,0,0]);
    for(let j=0;j<4;j++){
      const a=phase+j*P/2,b=j%2?0:1,sh=sides[b],e=-.085*C(a)+.027*S(a),f=.085*S(a)+.027*C(a);
      add(shaft,blades[b],bladeMat,x,0,0,null,[-a,0,0]);
      add(shaft,bracket,hubMat,x-.003*sh,e,f,null,[-a-.265,0,0]);
      cyl(shaft,iron,x,e,f,.0092,.046,'x',10);
      cyl(shaft,steel,x+.021*sh,e,f,.0216,.0053,'x',16);
      const twist=(.4+.43*cell(i+2,j+8))*P;
      cyl(shaft,screws,x+.0295*sh,e,f,.017,.011,'x',6).rotateY(twist);
      cyl(shaft,screws,x+.0365*sh,e,f,sh>0?.017:.0145,.0031,'x',6,sh>0?.0145:.017).rotateY(twist);
      cyl(shaft,steel,x-.016*sh,e,f,.0196,.0044,'x',14);
      cyl(shaft,iron,x-.023*sh,e,f,.016,.0102,'x',6).rotateY(twist+.24);
    }
  }
  // Pin-to-pin kinematics: lower arms and upper adjuster share a vertical arc.
  const reach=Math.sqrt(.86**2-.245**2);
  // Expansion: every link follows its own hitch point, so the rotary can be
  // parked on the ground, approached, and pinned on one side at a time.
  const rig={free:false,y:.2,z:0,liftL:null,liftR:null,top:1,pto:1,pinL:1,pinR:1};
  const hitchC=V(0,.2,0),hitchL=V(0,.2,0),hitchR=V(0,.2,0);
  const arcPoint=(lift,out)=>{const h=.49*lift;return out.set(0,.2+h,Math.sqrt(.86**2-(h-.245)**2)-reach)};
  function attached(o,base,target,start=0,end=1,isFixed=false,ref=hitchC){
    let a=v(base),b=v(target),d=b.clone(),e=V();
    let init=(e.copy(d).add(V(0,.2,0)).sub(a)).length();
    links.push({o,a,b,init,start,end});
    motions.push(()=>{
      d.copy(b).add(ref).sub(a);let len=d.length();
      o.position.copy(a).addScaledVector(d,start);
      o.quaternion.setFromUnitVectors(Z,d.multiplyScalar(1/len));
      if(!isFixed)o.scale.z=len/Math.max(.0001,init);
    });
  }
  const rod=(o,m,z0,z1,r,k=12,r2=r)=>cyl(o,m,0,0,(z0+z1)/2,r,z1-z0,'z',k,r2);
  function helixZ(o,m,start,end,r,wire,turns,steps=10,segments=7){
    class Coil extends T.Curve{
      getPoint(t,p=new T.Vector3()){
        const a=TAU*turns*t;return p.set(r*C(a),r*S(a),start+(end-start)*t)
      }
    }
    const g=new T.TubeGeometry(new Coil(),turns*steps,wire,segments,false);
    return add(o,g,m,0,0,0);
  }
  function eye(o,m,x,y,z,R,bore,width){
    const outline=new T.Shape();outline.absarc(0,0,R,0,TAU,false);
    const hole=new T.Path();hole.absarc(0,0,bore,0,TAU,true);outline.holes.push(hole);
    const g=new T.ExtrudeGeometry(outline,{depth:width,curveSegments:10,bevelEnabled:true,bevelSegments:1,bevelSize:.0022,bevelThickness:.0022});
    return add(o,g,m,x-width/2,y,z,null,[0,P/2,0]);
  }
  const pivot=(o,x,y,z,r=.034,w=.098)=>{
    cyl(o,iron,x,y,z,r,w,'x',14);
    for(let s of sides)screw(o,steel,[x+s*w/2,y,z],'x',r*.66,s)
  };
  for(let s of sides){
    const x=s*.476,base=[.298*s,.865,-.14-reach],tip=[x,.42,-.14];
    const l=grp(root,'Lift lower '+s);attached(l,base,tip,0,1,false,s<0?hitchL:hitchR);
    const len=Math.hypot(.86,abs(x)-.298);
    box(l,iron,0,0,len*.488,.048,.078,len*.912);
    for(let z of [0,len])pivot(l,0,0,z,.047,.07);
    for(let q of sides)box(l,steel,.024*q,.017,len*.55,.003,.006,len*.695);
    for(let z of [.091,len-.128])screw(l,steel,[0,.039,z],'y',.012);
    pack(l);
    for(let q of sides){
      box(impl,red,x+.05*q,.413,-.144,.018,.122,.137);
      box(machine,iron,.298*s+.052*q,.865,base[2]-.008,.035,.178,.192);
    }
    pivot(impl,x,.42,-.14,.026,.132);
  }
  const adjust=grp(root,'Three point top link'), upperBase=[0,1.295,-.30-reach], upperTip=[0,.85,-.30];
  attached(adjust,upperBase,upperTip,0,1,true);
  // A link of constant eye-to-eye length: barrel + both RH/LH stems,
  // not a telescoping visual tube. The axial opening passes the cross pin.
  for(let z of [0,.86]){
    const dir=z===0?1:-1;
    eye(adjust,topLinkMat,0,0,z,.047,.022,.067);
    rod(adjust,topLinkMat,dir>0?.023:.742,dir>0?.118:.837,.034,18,.025);
  }
  for(let s of sides){
    yzCast(machine,iron,s*.052,.023,[[1.207,-1.221],[1.297,-1.197],[1.348,-1.152],[1.34,-1.089],[1.291,-1.067],[1.233,-1.107]],.005);
    yzCast(impl,red,s*.052,.019,[[.767,-.368],[.849,-.362],[.899,-.333],[.884,-.266],[.806,-.235],[.772,-.268]],.004);
  }
  box(impl,darkRed,0,.793,-.307,.125,.046,.105);
  for(let [holder,P0] of [[machine,upperBase],[impl,upperTip]]){
    cyl(holder,steel,...P0,.0209,.150,'x',20);
    for(let side of sides){
      let p=[side*.073,P0[1],P0[2]];
      cyl(holder,steel,...p,.030,.008,'x',16);
      screw(holder,chainBoltMat,[side*.078,p[1],p[2]],'x',.025,side,steel);
    }
    hoop(holder,steel,.099,P0[1]+.002,P0[2]+.010,.0125,.0029,'x',12,5);
  }
  rod(adjust,topLinkMat,.088,.779,.024,18);
  for(let [a,b] of [[.105,.244],[.615,.754]]){
    rod(adjust,steel,a,b,.0239,18);
    helixZ(adjust,steel,a,b,.0251,.0019,17,7,5);
    const side=a<.3?b:a;rod(adjust,chainBoltMat,side-.016,side+.016,.041,6);
    rod(adjust,steel,side-.020,side-.016,.036,16);
  }
  rod(adjust,topLinkMat,.237,.623,.046,24);
  rod(adjust,steel,.248,.274,.048,18,.047);
  rod(adjust,steel,.587,.611,.047,18,.048);
  rod(adjust,topLinkMat,.322,.535,.047,8);
  cyl(adjust,black,0,.047,.432,.012,.002,'y',16);
  hoop(adjust,steel,0,.047,.432,.0135,.0025,'y',20,5);
  pack(adjust);
  const pto=grp(root,'Yellow PTO protective tube'),power=grp(pto,'Power transmission');
  const ptoA=[0,.831,-.712],ptoB=[0,.426,-.272],L=Math.hypot(.44,.205);
  attached(pto,ptoA,ptoB);
  rod(power,steel,-.015,L+.028,.034,18);
  for(let z of [0,L]){
    cyl(power,iron,0,0,z,.039,.143,'x',12);
    cyl(power,steel,0,0,z,.028,.146,'y',12);
    for(let s of sides)screw(power,steel,[s*.071,0,z],'x',.015,s);
  }
  pack(power);
  motions.push((lift,angle)=>{power.rotation.z=-2.5*angle});
  // Smooth telescopic nonturning twin shells. Each bell is one hollow,
  // continuously tapered, two-stage surface with a 3–4mm thick open rim.
  rod(pto,yellow,.096,L-.102,.046,28);
  rod(pto,yellow,.107,L*.55,.052,28);
  rod(pto,iron,L*.55,L*.55+.007,.052,24,.048);
  for(let d of [0,1]){
    const gain=d?1:1.12;
    const outer=[[-.029,.1065],[-.023,.110],[-.013,.109],[.017,.101],[.044,.090],[.058,.080],[.071,.074],[.091,.065],[.115,.052],[.124,.0508]];
    const inner=outer.slice().reverse().map(([z,r])=>[z,r-.004]);
    const profile=[...outer,...inner,outer[0]].map(([z,r])=>[z,r*gain]);
    const g=turned(profile,44,4.0).rotateY(-P/2);
    const guard=add(pto,g,yellow,0,0,d?L:0,null,[0,d?P:0,0]);
    guard.name=d?'Implement conical cup':'Tractor conical cup';
    const ringOffset=d?L-.092:.092;
    cyl(pto,yellow,0,0,ringOffset,.0678*gain,.006,'z',32,.0664*gain);
  }
  // A pair of small moulded longitudinal seams is bolder than concentric ribs.
  for(let a of [-.72,2.43]){
    const y=.0515*C(a),x=.0515*S(a);
    pipe(pto,yellow,[x,y,.116],[x,y,.241],.0017,7);
  }
  // A short restraint chain stays attached to the non-turning shroud.
  box(machine,iron,-.136,.838,-.769,.038,.049,.133);
  screw(machine,steel,[-.137,.831,-.706],'z',.012);
  rod(pto,iron,.177,.194,.055,14);
  box(pto,steel,-.048,-.014,.184,.019,.024,.019);
  const chain=new T.CatmullRomCurve3([V(-.131,0,-.014),V(-.143,-.068,.026),V(-.136,-.103,.101),V(-.095,-.076,.162),V(-.049,-.021,.184)]);
  for(let i=0;i<18;i++){
    let delta=chain.getTangentAt(i/17),p=chain.getPointAt(i/17);
    let link=hoop(pto,steel,p.x,p.y,p.z,.0062,.0016,'z',10,4);
    link.scale.y=1.86;link.quaternion.setFromUnitVectors(Y,delta);link.rotateY((i%2?1.46:.08)+.11*S(i*4));
  }
  pack(pto);
  for(let s of sides){
    // The lift pin follows a fixed point on the lower link; the rod slides inside the barrel.
    const base=[.423*s,1.285,-.804],pad=v(base);
    pivot(machine,...base,.045,.133);
    box(machine,iron,.423*s,1.234,-.924,.103,.21,.252);
    box(machine,black,.44*s,1.156,-1.00,.115,.118,.321);
    const barrel=grp(root,'Lift barrel '+s),piston=grp(root,'Lift piston '+s);
    const x=s*.474;
    const pin=V(),target=V(),dir=V();
    rod(piston,chrome,.036,.389,.017,14);
    rod(piston,steel,.017,.073,.028,12,.024);
    rod(barrel,iron,-.329,-.073,.033,16);
    rod(barrel,steel,-.341,-.308,.037,16);
    rod(barrel,steel,-.109,-.071,.036,16);
    rod(barrel,chrome,-.071,-.022,.017,12);
    rod(barrel,iron,-.052,-.026,.027,8);
    pivot(barrel,0,0,0,.036,.074);
    for(let z of [-.29,-.132]){
      cyl(barrel,steel,.036*s,0,z,.014,.028,'x',6);
      cyl(barrel,iron,.056*s,0,z,.012,.016,'x',10);
    }
    tube(barrel,black,[[s*.058,0,-.29],[s*.069,.023,-.298],[s*.072,.045,-.271],[s*.061,.042,-.154],[s*.060,0,-.132]],.006,6,16);
    pack(barrel);pack(piston);
    motions.push(()=>{
      pin.set(s*.298,.865,-.14-reach).lerp(target.set(.476*s,.42,-.14).add(s<0?hitchL:hitchR),.752);
      pin.x=x;barrel.position.copy(pin);piston.position.copy(pad);
      barrel.quaternion.setFromUnitVectors(Z,dir.copy(pin).sub(pad).normalize());piston.quaternion.copy(barrel.quaternion);
    });
  }
  function yzCast(o,m,x,width,pairs,bevel=.002){
    let shape=new T.Shape();pairs.forEach(([y,z],i)=>i?shape.lineTo(-z,y):shape.moveTo(-z,y));shape.closePath();
    let g=new T.ExtrudeGeometry(shape,{depth:width,curveSegments:12,bevelThickness:bevel,bevelEnabled:bevel>0,bevelSize:bevel,bevelSegments:2});
    return add(o,g,m,x-width/2,0,0,null,[0,P/2,0]);
  }
  for(let s of sides){
    let x=1.081*s;
    yzCast(impl,red,x,.013,[...arc(.37,-1.75,1.26),[-.046,.358],[-.061,.267],[-.037,.129],[-.089,.049],[-.089,-.043],[-.048,-.17],[-.118,-.353]]);
    cyl(impl,darkRed,x+.021*s,0,0,.116,.038,'x',24);
    cyl(impl,red,x+.047*s,0,0,.080,.034,'x',24);
    ringFasteners(impl,steel,x+.041*s,0,0,'x',.1,.011,7,s);
    cyl(impl,red,x,.42,-.14,.097,.05,'x',32);
    ringFasteners(impl,steel,x-.026*s,.42,-.14,'x',.078,.008,6,-s);
    for(let a of [-1.43,-.96,-.46,.01,.62,1.074])screw(impl,steel,[x+.007*s,.344*C(a),.344*S(a)],'x',.011,s);
  }
  function enamel(m,tone,N,spots,lines,spread,metal,rough){
    const tex=furnace(m,N,(u,v,put,grain)=>{
      let stain=noise(u,v,9,13)*.61+noise(u,v,52,42)*.27+grain*.12;
      let p=soft(sat((stain-.51)*3.3)),mottle=.88+noise(u,v,23,29)*.15+grain*.093-p*.16;
      put(tone[0]*mottle,tone[1]*mottle+13*p,tone[2]*mottle+8*p,.32+grain*.113+stain*.081,rough+grain*.114+.21*p,metal-.1*p)
    },.00048);
    patina(tex,spots,lines,spread,.82);return tex
  }
  enamel(blue,[8,87,188],256,395,41,.66,.37,.27);
  // Hinged levelling blade with two independent spring-loaded adjusters.
  for(let x of [-.878,0,.878]){
    box(impl,red,x,.137,.352,.078,.068,.012,[-.336,0,0]);
    box(flap,red,x,-.026,.027,.078,.054,.012,[-.594,0,0]);
    cyl(impl,steel,x,.108,.355,.008,.096,'x',10);
    for(let side of sides){
      cyl(impl,red,x+side*.028,.108,.355,.012,.029,'x',12);
      screw(impl,steel,[x+side*.025,.152,.354],'z',.009);
      screw(flap,steel,[x+side*.025,-.036,.037],'z',.008);
    }
    cyl(flap,darkRed,x,0,.005,.012,.025,'x',12);
  }
  for(let s of sides){
    let x=s*.633;
    const pa=V(x,.493,.043),pb=V(),pd=V(x,-.068,.152),tmp=V(),X=V(1,0,0);
    for(let u of sides){
      yzCast(impl,red,x+.025*u,.009,[[.395,-.143],[.472,-.161],[.52,.043],[.504,.063],[.458,.055],[.425,-.052]]);
      yzCast(flap,red,x+.026*u,.009,[[-.268,.182],[-.059,.036],[-.036,.077],[-.044,.157],[-.073,.172],[-.182,.148]]);
    }
    pivot(impl,...pa.toArray(),.022,.074);pivot(flap,...pd.toArray(),.02,.077);
    let adjuster=grp(impl,'Coil adjuster '+s),rodLength=tmp.copy(pd).add(flap.position).distanceTo(pa);
    // Thick 15-turn spring. Keep distinct washers and locknuts on the
    // threaded section; the central pin passes through the last eye.
    rod(adjuster,topLinkMat,.006,rodLength-.005,.0115,14);
    const start=.081,finish=rodLength-.139;
    for(let [z,d] of [[start,-1],[finish,1]]){
      rod(adjuster,steel,z-.007,z+.007,.029,18);
      rod(adjuster,chainBoltMat,z+d*.017-.008,z+d*.017+.008,.0185,6);
      rod(adjuster,topLinkMat,z+d*.030-.006,z+d*.030+.006,.0168,6);
    }
    helixZ(adjuster,steel,start+.007,finish-.007,.0212,.0052,15,10,8);
    for(let [a,b,turns] of [[.027,start-.022,7],[finish+.035,rodLength-.032,13]]){
      helixZ(adjuster,steel,a,b,.0119,.0016,turns,6,5);
    }
    box(adjuster,topLinkMat,0,0,.028,.022,.021,.053);
    box(adjuster,topLinkMat,0,0,rodLength-.020,.022,.021,.041);
    pack(adjuster);
    motions.push(()=>{
      pb.copy(pd).applyAxisAngle(X,flap.rotation.x).add(flap.position);
      adjuster.position.copy(pa);let d=tmp.copy(pb).sub(pa);
      adjuster.scale.z=d.length()/rodLength;adjuster.quaternion.setFromUnitVectors(Z,d.normalize());
    });
  }
  // Soil contamination grows sharply toward the lower edge where it is scraped.
  for(let j=0;j<239;j++){
    const x=(j%2?1:-1)*(1-(ran()**1.5))*1.05;
    let peak=soft(sat(1.50*S(22*x+.4)+S(39*x+2.4)+.23)),b=.002+(.008+.012*peak+.009*x*x)*ran();
    add(flap,geom('crumb',()=>new T.IcosahedronGeometry(1,0)),mud,x,-.276+ran()*.013,.199-ran()*.007,[b*(.67+ran()*.63),b*.91,b*.77],[TAU*ran(),TAU*ran(),TAU*ran()]);
  }
  for(let s of sides){
    yzCast(flap,red,1.061*s,.01,[[.012,.005],[-.266,.172],[-.29,.176],[-.288,.206],[-.223,.192],[-.04,.073],[-.009,.029]],.002);
    screw(flap,steel,[s*1.068,-.247,.175],'x',.009,s);
  }
  const casting=mat('Anthracite transmission casting',0x34363b,.42,.50);
  enamel(casting,[58,61,64],256,467,41,.67,.44,.39);
  function castFace(o,m,x,y,z,w,h,depth,b){
    const a=w*.5,c=h*.5,outline=new T.Shape();
    [[a-b,c],[-a+b,c],[-a,c-b],[-a,-c+b],[-a+b,-c],[a-b,-c],[a,-c+b],[a,c-b]].forEach(([x,y],i)=>i?outline.lineTo(x,y):outline.moveTo(x,y));
    outline.closePath();
    const g=new T.ExtrudeGeometry(outline,{depth,bevelSegments:2,bevelSize:.005,bevelThickness:.005,bevelEnabled:true});
    return add(o,g,m,x,y,z-depth)
  }
  // Back-end differential, cast inspection cover, bosses and oil lines.
  softBox(machine,casting,0,.872,-1.142,.72,.72,.482,.068);
  castFace(machine,black,0,1.006,-.862,.50,.512,.176,.109);
  castFace(machine,casting,0,1.006,-.844,.49,.504,.038,.108);
  castFace(machine,iron,0,1.039,-.827,.431,.399,.043,.080);
  castFace(machine,casting,0,1.042,-.814,.406,.38,.055,.08);
  for(let s of sides){
    for(let [x,y] of [[.106,.779],[.208,.888],[.215,1.006],[.216,1.122],[.132,1.217]]){
      cyl(machine,casting,x*s,y,-.824,.025,.051,'z',10);
      screw(machine,steel,[s*x,y,-.797],'z',.013,1,iron);
    }
    for(let y of [.707,.766,.987,1.069]){
      softBox(machine,casting,s*.297,y,-.9,.134,.039,.141,.017);
      screw(machine,iron,[s*.317,y,-.827],'z',.014);
    }
    cyl(machine,casting,s*.358,1.088,-.93,.055,.15,'z',8);
    ringFasteners(machine,steel,s*.358,1.088,-.851,'z',.039,.005,4);
    cyl(machine,steel,s*.358,1.088,-.85,.018,.04,'z',8);
    cyl(machine,black,s*.358,1.088,-.827,.019,.018,'z',12);
    softBox(machine,casting,s*.253,1.239,-1.073,.215,.161,.342,.035);
    for(let j=0;j<5;j++)box(machine,black,s*.275,1.199+.019*j,-.90,.116,.007,.014);
  }
  cyl(machine,iron,0,.834,-.842,.148,.171,'z',14);
  cyl(machine,casting,0,.834,-.764,.127,.054,'z',28);
  ringFasteners(machine,steel,0,.834,-.734,'z',.112,.009,9,1,.147);
  cyl(machine,black,0,.834,-.747,.101,.061,'z',22);
  cyl(machine,casting,0,1.082,-.819,.106,.068,'z',12);
  cyl(machine,iron,0,1.082,-.773,.071,.029,'z',14);
  ringFasteners(machine,steel,0,1.082,-.781,'z',.088,.009,6,1,.42);
  screw(machine,steel,[0,1.082,-.758],'z',.027,1,black);
  const brass=mat('Oiled brass',0x92612b,.81,.29);
  for(let s of sides){
    const y=1.251+.024*s;
    box(machine,iron,.119*s,1.238,-.932,.065,.207,.057);
    tube(machine,black,[[.358*s,1.09,-.808],[.342*s,1.14,-.756],[.274*s,1.144,-.739],[.233*s,1.177,-.768],[.212*s,y,-.799],[.132*s,y,-.86],[.117*s,y-.012,-.905]],.011,7,22);
    tube(machine,iron,[[.398*s,1.223,-.928],[.446*s,1.17,-.871],[.45*s,1.024,-.909],[.393*s,.841,-.83],[.402*s,.733,-.839],[.333*s,.664,-.858]],.009,7,23);
    for(let [x,Y,Z] of [[.358,1.088,-.819],[.117,y-.009,-.878],[.334,.664,-.861]]){
      cyl(machine,brass,x*s,Y,Z,.019,.031,'z',6);
      cyl(machine,steel,x*s,Y,Z+.017,.014,.009,'z',12);
    }
    cyl(machine,steel,.263*s,1.149,-.743,.013,.018,'x',12);
    cyl(machine,iron,.138*s,1.282,-1.019,.055,.23,'x',10);
    screw(machine,steel,[.103*s,1.278,-.897],'z',.021);
    softBox(machine,iron,.432*s,1.245,-.851,.155,.175,.15,.019);
    screw(machine,steel,[.439*s,1.278,-.776],'z',.016);
    screw(machine,brass,[.434*s,1.213,-.776],'z',.017,1,iron);
  }
  // Cab glazing: rubber seals and pressed frames, no image or UV backdrop.
  softBox(machine,black,0,1.401,-1.227,1.169,.091,.079,.017,[-.044,0,0]);
  softBox(machine,casting,0,1.421,-1.174,1.126,.045,.029,.012);
  box(machine,black,0,2.286,-1.308,1.24,.07,.086);
  box(machine,glass,0,1.885,-2.605,1.233,.862,.008,[.07,0,0]);
  for(let s of sides){
    softBox(machine,casting,s*.606,1.894,-1.248,.079,.969,.106,.036,[-.072,0,.042*s]);
    pipe(machine,black,[s*.496,1.44,-1.218],[s*.562,1.53,-1.226],.019,8);
    pipe(machine,black,[s*.566,1.508,-1.222],[s*.554,2.282,-1.274],.019,8);
    pipe(machine,iron,[s*.563,1.535,-1.217],[s*.547,2.243,-1.268],.009,6);
    box(machine,black,s*.49,1.398,-1.178,.052,.192,.053);
    for(let y of [1.362,1.451])screw(machine,steel,[s*.491,y,-1.149],'z',.012);
    softBox(machine,black,s*.422,2.249,-1.254,.072,.114,.051,.019);
    cyl(machine,casting,s*.422,2.283,-1.23,.015,.107,'x',8);
    for(let y of [2.215,2.275])screw(machine,steel,[s*.423,y,-1.222],'z',.009);
    for(let y of [1.493,1.733])pipe(machine,black,[s*.665,y,-2.547],[s*.665,y,-1.31],.016,9);
    pipe(machine,black,[s*.683,1.505,-1.734],[s*.644,2.25,-1.898],.018,8);
  }
  const heater=mat('Defroster',0x504039,.16,.52,{depthWrite:false,transparent:true,opacity:.28});
  for(let j=0;j<6;j++){
    let y=1.554+j*.106;
    box(machine,heater,0,y,-1.255-.07*(y-1.915),1.127,.0051,.0015);
  }
  // Pivot, articulated arm, spring linkage and rear blade of the wiper.
  cyl(machine,black,.144,2.255,-1.25,.041,.113,'z',14);
  screw(machine,steel,[.144,2.255,-1.189],'z',.014);
  pipe(machine,iron,[.135,2.248,-1.192],[-.351,2.103,-1.189],.014,7);
  pipe(machine,black,[.135,2.236,-1.181],[-.337,2.097,-1.182],.008,6);
  pipe(machine,black,[-.471,2.037,-1.249],[.125,2.147,-1.248],.012,7);
  pipe(machine,casting,[-.439,2.052,-1.223],[-.126,2.11,-1.213],.007,6);
  screw(machine,steel,[-.339,2.093,-1.184],'z',.010);
  pipe(machine,casting,[-.34,2.092,-1.198],[-.34,2.059,-1.249],.009,7);
  for(let [x,y] of [[-.439,2.052],[-.126,2.11]])pipe(machine,black,[x,y,-1.216],[x,y+.002,-1.254],.006,6);
  softBox(machine,iron,0,1.466,-1.179,.196,.048,.052,.015);
  // Refraction and reflection profiles for moulded prismatic lenses.
  function prism(m,colour,brightness,cols,rows){
    const t=furnace(m,128,(u,v,put,g)=>{
      let a=TAU*cols*u,b=TAU*rows*v;
      let f=.25+.23*Math.pow(.5+.5*C(a),1.9)+.177*S(b+.2)+.127*g+.052*C(a*.51+b);
      let hawk=sat(1-3*((u-.47)**2+(v-.39)**2));
      let spot=sat(1-85*((u-.56)**2+(v-.32)**2))+.33*sat(1-21*abs(v-.54));
      const intensity=f+.29*hawk+spot*.71;
      put(colour[0]*intensity,colour[1]*intensity,colour[2]*intensity,.5+.17*S(a)+.13*S(b),.24-.17*f,.27)
    },.00034);
    m.emissiveMap=t.m.map;m.emissive.set(0xffffff);m.emissiveIntensity=brightness;
  }
  prism(lens,[238,25,16],.42,15,9);prism(orange,[250,123,10],.41,12,9);prism(lamp,[240,228,196],.96,15,5);
  for(let s of sides){
    for(let y of [2.271,2.358])box(machine,steel,.588*s,y,-1.027-(2.31-y)*.2,.154,.004,.007);
    for(let q of sides)screw(machine,steel,[s*.588+q*.084,2.316,-1.041],'z',.005);
    pipe(machine,black,[s*.56,2.35,-1.134],[s*.491,2.285,-1.231],.009,7);
  }
  // Bevel gear enclosure distributes torque from the PTO to the left chain case.
  castFace(impl,red,0,.436,-.017,.202,.196,.178,.042);
  castFace(impl,darkRed,0,.434,-.013,.181,.178,.017,.031);
  castFace(impl,red,0,.439,.006,.176,.166,.019,.034);
  softBox(impl,red,0,.352,-.005,.203,.034,.071,.006);
  softBox(impl,red,0,.516,-.126,.216,.029,.195,.013);
  for(let s of sides){
    for(let y of [.359,.493])screw(impl,steel,[.066*s,y,y<.4?.032:.01],'z',.011,1,darkRed);
    for(let z of [-.194,-.06])screw(impl,steel,[.07*s,.534,z],'y',.012,1,darkRed);
    for(let x of [.118,.157,.388,.666,.979]){
      cyl(impl,darkRed,s*x,.421,-.14,.073,.025,'x',20);
      cyl(impl,red,s*x,.421,-.14,.077,.016,'x',24);
      if(x<.15||x>.95)ringFasteners(impl,steel,s*(x+.01),.421,-.14,'x',.068,.009,5,s,.467)
    }
    for(let q of sides)yzCast(impl,red,s*.349+q*.028,.011,[[.315,-.187],[.479,-.154],[.447,-.079],[.327,.138],[.293,.182],[.341,.035]],.003);
    pivot(impl,s*.349,.4,-.047,.022,.083);
    cyl(impl,steel,s*.477,.42,-.083,.018,.091,'x',10);
    screw(impl,brass,[s*.477,.419,-.074],'z',.018);
  }
  screw(impl,brass,[0,.54,-.125],'y',.023);
  const chainEdge=r=>{
    let a=-.346;return [...arc(r,a-P/2,a+P/2,14).map(([y,z])=>[y+.42,z-.14]),...arc(r+.017,a+P/2,a+P*1.5,14).map(([y,z])=>[y+.011,z+.006])]
  };
  yzCast(impl,red,-1.143,.099,chainEdge(.113),.006);
  yzCast(impl,red,-1.229,.028,chainEdge(.098),.005);
  yzCast(impl,darkRed,-1.184,.012,chainEdge(.12),.004);
  yzCast(impl,red,-1.197,.012,chainEdge(.12),.006);
  yzCast(impl,red,-1.21,.017,chainEdge(.085),.006);
  const chainFasteners=[...chainEdge(.102).filter((_,i)=>i%3===1),[.257,.027],[.186,-.169],[.227,-.185],[.18,.057]];
  for(let [y,z] of chainFasteners){
    // The old outer heads were sunk into the cover at some positions.
    // Provide a solid raised pad and expose the junction/washer all around.
    cyl(impl,red,-1.223,y,z,.0205,.059,'x',14);
    cyl(impl,chainBoltMat,-1.255,y,z,.0165,.006,'x',18);
    const c=cyl(impl,chainBoltMat,-1.264,y,z,.0145,.015,'x',6);
    c.rotateY(.234+y*4+z*3);
    const crown=cyl(impl,chainBoltMat,-1.2725,y,z,.0127,.0032,'x',6,.0145);
    crown.rotateY(.234+y*4+z*3);
  }
  for(let [y,z] of [[.42,-.14],[.011,.006]]){
    cyl(impl,red,-1.223,y,z,.072,.025,'x',20);
    cyl(impl,darkRed,-1.237,y,z,.046,.017,'x',17);
    cyl(impl,red,-1.244,y,z,.039,.017,'x',17);
    screw(impl,steel,[-1.255,y,z],'x',.012,-1);
  }
  // Forward half remains a real volume at the oblique and overhead limits.
  softBox(machine,blue,0,1.089,-3.153,.889,.57,1.418,.149,[.078,0,0]);
  softBox(machine,blue,0,1.342,-3.139,.821,.141,1.319,.056,[-.088,0,0]);
  softBox(machine,iron,0,.733,-3.08,.674,.311,1.56,.081);
  softBox(machine,black,0,1.046,-3.797,.724,.445,.154,.059);
  cyl(machine,iron,0,.445,-3.152,.081,1.378,'x',12);
  const forwardScale=.64;
  const frontCasing=turned([...halfCase.slice(1).reverse().map(([x,r])=>[-x,r]),...halfCase],28,1.7);
  for(let s of sides){
    const wheel=grp(root,'Front tyre '+s,.711*s,.708*forwardScale,-3.152);
    wheel.scale.setScalar(forwardScale);wheels.push([wheel,.708*forwardScale]);
    add(wheel,frontCasing,rubber,0,0,0);
    cyl(wheel,steel,0,0,0,.331,.326,'x',28);
    cyl(wheel,iron,.151*s,0,0,.165,.101,'x',14);
    ringFasteners(wheel,steel,.203*s,0,0,'x',.111,.021,6,s);
    for(let j=0;j<12;j++)for(let d of sides)lug(wheel,d,(j+d*s*.25)*TAU/12,j+4*s);
    for(let j=0;j<7;j++)box(machine,black,s*.443,1.124,-3.493+j*.056,.016,.192,.032,[-.15,0,0]);
    softBox(machine,lamp,s*.298,1.253,-3.839,.175,.089,.075,.029);
    for(let j=0;j<2;j++){
      softBox(machine,iron,s*.666,.443+j*.216,-2.344,.216,.044,.505,.018);
      for(let k=0;k<4;k++)box(machine,black,s*.679,.461+j*.216,-2.514+.108*k,.169,.017,.055)
    }
    pipe(machine,iron,[s*.573,.44,-2.343],[s*.455,.964,-2.343],.026,8);
  }
  // Reference rear glazing is clear of a protruding front-side stack.
  pipe(machine,black,[0,1.112,-2.473],[0,1.683,-2.119],.046,11);
  let steering=hoop(machine,black,0,1.689,-2.113,.202,.017,'y',24,6);
  steering.rotation.x=-.953;
  for(let j=0;j<3;j++){
    let a=j*TAU/3;
    pipe(machine,iron,[0,1.689,-2.113],[.194*C(a),1.689+.116*S(a),-2.113-.161*S(a)],.017,7)
  }
  // Geometric UV keeps the steel, coating and mud masks on the physical
  // cutting edge. The offline build loads the procedural PBR material module.
  if(typeof applyMachineMaterials==='function')applyMachineMaterials(T,{
    blade:bladeMat,paint:red,interior:darkRed,apron:apronMat,
    shaft:hubMat,weld,bolt:screws,zinc:steel,chrome,yellow,rubber,tread,mud,
    topLink:topLinkMat,chainBolt:chainBoltMat,hood:hoodMat,wearEdge:edgeMat
  });
  // geometry extensions
  for(let node of [machine,impl,flap,shaft,...wheels.map(x=>x[0])])pack(node);
  // Expansion: linch pins that drop through the implement's lower hitch pins.
  const pins=sides.map(s=>{
    const g=grp(impl,'Linch pin '+s,s*.556,.42,-.14);
    cyl(g,steel,0,-.004,0,.0062,.086,'y',10);
    cyl(g,steel,0,.036,0,.0105,.012,'y',10);
    const ring=hoop(g,steel,0,.040,.026,.026,.0034,'x',20,6);ring.rotation.set(0,P/2,.5);
    pack(g);return g
  });
  const stow=V(0,.94,.34).normalize(),aim=V(),restA=V(),endB=V(),tA=v(ptoA),tUp=v(upperBase),q0=new T.Quaternion(),q1=new T.Quaternion();
  const ease=x=>{x=sat(x);return x*x*(3-2*x)};
  function update(lift=0,a=0,t=0,travel=0,peek=0,motor=0){
    const h=.49*lift, z=Math.sqrt(.86**2-(h-.245)**2)-Math.sqrt(.86**2-.245**2);
    arcPoint(rig.liftL==null?lift:rig.liftL,hitchL);arcPoint(rig.liftR==null?lift:rig.liftR,hitchR);
    hitchC.set(0,.2+h,z);
    impl.position.set(0,.2+h,z);
    shaft.rotation.x=-a;
    // 12 unique angular pitches. The apron unloads instantly when the player
    // peeks; its tiny working motion follows rotor speed AND penetration.
    const step=P/6,delta=a-step*Math.round(a/step);
    const penetration=sat((.29*C(delta)-impl.position.y)/.09);
    const load=peek>0||lift>=.2?0:sat(motor)*penetration;
    const flutter=.0135*load*(.52+.242*S(4*a+.26)+.162*S(12*a+.94)+.076*S(3*a+1.2));
    flap.rotation.x=-1.27*peek-flutter;
    for(let [w,r] of wheels)w.rotation.x=-travel/r;
    for(let f of motions)f(lift,a,t,travel,peek);
    // Parked or half-coupled implement: place it, stow the top link and rest the PTO shaft.
    if(rig.free)impl.position.set(0,rig.y,rig.z);
    if(rig.top<1){
      const k=ease(rig.top);
      aim.set(0,.85,-.30).add(impl.position).sub(tUp).normalize();
      q0.setFromUnitVectors(Z,stow);q1.setFromUnitVectors(Z,aim);
      adjust.position.copy(tUp);adjust.quaternion.copy(q0).slerp(q1,k);
    }else if(rig.free){
      aim.set(0,.85,-.30).add(impl.position).sub(tUp).normalize();
      adjust.position.copy(tUp);adjust.quaternion.setFromUnitVectors(Z,aim);
    }
    if(rig.pto<1||rig.free){
      const k=ease(rig.pto);
      endB.set(0,.426,-.272).add(impl.position);
      restA.set(0,endB.y-.165,endB.z-.455).lerp(tA,k);
      aim.copy(endB).sub(restA);const len=aim.length();
      pto.position.copy(restA);pto.quaternion.setFromUnitVectors(Z,aim.multiplyScalar(1/len));
      pto.scale.z=len/L;
    }
    for(let i=0;i<2;i++){
      const k=ease(i?rig.pinR:rig.pinL),g=pins[i];
      g.position.y=.42+.085*(1-k);g.rotation.z=(i?-1:1)*.9*(1-k);g.position.x=sides[i]*(.556+.03*(1-k));
    }
  }
  update();
  return {root,impl,shaft,flap,wheels,update,rig,machine,pins,
    parts:{lower:sides.map(s=>root.getObjectByName('Lift lower '+s)),top:adjust,pto,power},
    points:{lower:sides.map(s=>V(s*.476,.42,-.14)),top:V(0,.85,-.30),pto:V(0,.426,-.272),stub:v(ptoA),topBase:v(upperBase)}};
}

// Reusable, view-independent visibility from stationary geometry within each
// rigid assembly. Packed as unsigned linear coefficients, no external files.
function bakeMachineAmbient(root){
 const data=atob("");
 if(!data)return 0;
 let offset=0;
 root.traverse(parent=>{
   for(const m of parent.children){
     if(!m.isMesh||!m.geometry.attributes.color||m.material.transparent||!m.geometry.index||m.userData.dynamic)continue;
     const colors=m.geometry.attributes.color;
     for(let i=0;i<colors.count;i++){
       const v=data.charCodeAt(offset++)/255, j=i*3;
       if(!Number.isFinite(v))throw Error('Occlusion data mismatch');
       colors.array[j]*=v+.055*(1-v);
       colors.array[j+1]*=v;
       colors.array[j+2]*=v*.995;
     }
     m.material.vertexColors=true;colors.needsUpdate=true;
   }
 });
 if(offset!==data.length)throw Error('Stale illumination cache');
 return offset;
}
