/* Scene B • 早苗前の谷 – all geometry in metres, Y up, tractor faces -Z.
 * Far radiance: a single enclosing sphere; terrain & all solid scenery use real XYZ.
 * Lighting below is static: this single scene has one fixed sunset. */
function makeField(THREE, scene) {
  const sun=new THREE.Vector3(.038,.126,-1).normalize();
  const field=new THREE.Group(); field.name='VALLEY · 山里'; scene.add(field);
  const τ=2*Math.PI, sat=x=>Math.max(0,Math.min(1,x)), mix=(x,y,t)=>x+t*(y-x);
  const sm=x=>(x=sat(x),x*x*(3-2*x));
  let seed=481517;
  function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const span=(a,b)=>a+rnd()*(b-a);
  function hash(x,z){
    let h=Math.imul(x,0x27d4eb2d)^Math.imul(z,0x27d4eb4d);
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function noise(x,z,wrap=65535){
    const i=Math.floor(x),j=Math.floor(z), u=sm(x-i), v=sm(z-j);
    return mix(mix(hash(i&wrap,j&wrap),hash((i+1)&wrap,j&wrap),u),
               mix(hash(i&wrap,(j+1)&wrap),hash((i+1)&wrap,(j+1)&wrap),u),v);
  }
  // Tileable density + derivative. All sky lookups are directional, including
  // upside-down reflection cameras. The sphere follows no camera translation.
  function skyNoise(){
    const n=256,data=new Uint8Array(n*n*4), raw=new Float32Array(n*n);
    // Cache the periodic lattice once per octave. Keep the intermediate
    // field at float64 until quantization so it stays byte-identical to
    // directly sampling the same six-octave value field per texel.
    const sum=new Float64Array(n*n),lattice=new Float64Array(128*128);
    const rows=new Float64Array(128*n),curves=new Float64Array(n);
    for(let k=4,amp=.49;k<=128;k*=2,amp*=.56){
      for(let i=0;i<n;i++)curves[i]=sm(i*k/n%1);
      for(let j=0;j<k;j++){
        const index=j*k;
        for(let i=0;i<k;i++)lattice[index+i]=hash((i+13)&(k-1),(j+27)&(k-1));
        for(let x=0;x<n;x++){
          const i=(x*k)>>>8;
          rows[j*n+x]=mix(lattice[index+i],lattice[index+((i+1)&(k-1))],curves[x]);
        }
      }
      for(let z=0;z<n;z++){
        const j=(z*k)>>>8,a=j*n,b=((j+1)&(k-1))*n,ratio=curves[z];
        for(let x=0;x<n;x++)sum[z*n+x]+=amp*mix(rows[a+x],rows[b+x],ratio);
      }
    }
    for(let i=0;i<sum.length;i++)raw[i]=sat(sum[i]);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const j=z*n+x,i=j*4;
      data[i]=255*raw[j];
      data[i+1]=255*sat(.5+(raw[((z+2)&255)*n+x]-raw[((z-2)&255)*n+x])*1.45);
      data[i+2]=255*hash(x,z+863); data[i+3]=255;
    }
    const tex=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.magFilter=THREE.LinearFilter;
    tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.needsUpdate=true;
    return tex;
  }
  const skyMat=new THREE.ShaderMaterial({
    name:'低い西日 / HDR',side:THREE.BackSide,depthWrite:false,
    uniforms:{uSun:{value:sun.clone()},uTime:{value:0},uVeil:{value:skyNoise()},uNight:{value:0}},
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      uniform vec3 uSun; uniform float uTime,uNight; uniform sampler2D uVeil;
 varying vec3 vRay;
      void main(){
        vec3 d=normalize(vRay);
        float h=max(d.y,0.), sep=length(d-uSun);
        float glare=exp(-2.6*sep*sep),haze=exp(-2.35*max(0.,h-.21));
        vec3 c=mix(vec3(.142,.296,.503),vec3(.713,.497,.509),haze);
        c+=vec3(.318,-.145,-.347)*exp(-5.4*h);
        c+=vec3(1.09,.035,-.185)*glare;
        c+=smoothstep(.24,.72,sep)*smoothstep(.017,.15,h)*vec3(-.191,.054,.079);
        vec2 uv=d.xz/((h+.24)*3.6)+vec2(-.0014,.00035)*uTime;
        vec3 n=texture2D(uVeil,uv).rgb;
        vec2 nc=texture2D(uVeil,uv*vec2(2.6,5.2)+.21*n.r).rg;
        float clouds=smoothstep(.26,.77,n.r*.74+nc.x*.26);
        // Wind-stretched filaments illuminated from below. Sky coordinates
        // are angular, never screen coordinates, including mirror rays.
        float az=atan(d.x,-d.z);
        vec2 w=vec2(.95492966*az-.00185*uTime,h*7.27+n.r*.143-nc.x*.055);
        vec3 cirrus=texture2D(uVeil,w).rgb;
        float curl=(cirrus.r-.47)*.63+(cirrus.g-.5)*.71;
        float foil=smoothstep(.031,.123,h)*(1.-smoothstep(.23,.6,h));
        // The finest lit moisture filament: mild, angular and wind-borne.
        float gauze=texture2D(uVeil,w*vec2(3.03,1.91)+vec2(.0,n.g*.223)).b-.5;
        // A low amber path gives way to higher, cooler wisps.
        float pointing=1.-smoothstep(.04,.63,sep);
        float vapour=(.32*curl+.25*gauze+.19*(nc.x-.46)+.18*(cirrus.r-.48));
        vec2 streakUV=w*vec2(.531,1.93)+vec2(.174*n.r,.024*n.g-.065*cirrus.r);
        vec3 veilA=texture2D(uVeil,streakUV).rgb;
        float trail=(veilA.x-.476)*.42+(veilA.y-.512)*.17;
        float thin=smoothstep(.075,.31,h)*(1.-smoothstep(.37,.77,h));
        float suspended=max(.0,.51+vapour+.72*trail);
        c*=1.+(.104*curl+.138*trail)*thin;
        c+=vec3(.153,.106,.068)*curl*foil;
        c+=vec3(.075,.082,.139)*(1.-pointing)*(.34+suspended)*thin;
        c+=vec3(.41,.069,-.074)*pointing*exp(-3.1*h)*(.88+.41*trail);
        c+=vec3(.24,.13,.052)*pointing*foil*max(.0,suspended-.51);
        c+=vec3(.025,.018,.015)*gauze*foil;
        c+=vec3(.108,.064,.037)*smoothstep(.56,.72,cirrus.r)*foil*smoothstep(.34,.66,n.r);
        vec3 cloud=mix(vec3(.66,.58,.58),vec3(1.29,1.13,1.18),.7*n.g+.3*nc.y);
        c*=mix(vec3(1.),cloud,clouds*.72*smoothstep(.025,.087,h));
        c+=vec3(1.88,.53,.013)*exp(-21.*sep)+vec3(1.78,.88,.197)*exp(-697.*sep*sep);
        c+=vec3(.00024,.000141,.000034)/(sep*sep+.00008);
        float corona=exp(-65.*abs(sep-.011));
        c+=vec3(2.64,1.54,.56)*corona;
        c+=vec3(57.,37.,17.)*(1.-smoothstep(.0061,.0146,sep))
           +vec3(5.1,1.78,.34)*exp(-1205.*sep*sep);
        if(uNight>0.){
          // Night: deep blue dome, a band of afterglow where the sun went down, stars as points on the sphere.
          vec3 dome=mix(vec3(.034,.050,.105),vec3(.006,.010,.030),smoothstep(0.,.55,h));
          float toSun=length(normalize(d.xz+vec2(1e-5))-normalize(uSun.xz));
          dome+=vec3(.46,.135,.04)*exp(-8.*h)*exp(-1.9*toSun)*(1.-.45*uNight);
          vec3 sg=d*420.,cell=floor(sg),fr=fract(sg)-.5;
          float hs=fract(sin(dot(cell,vec3(127.1,311.7,74.7)))*43758.5453);
          float tw=.72+.28*sin(uTime*(1.5+3.*hs)+hs*40.);
          float star=step(.9945,hs)*(1.-smoothstep(.0,.46,length(fr)))*tw*smoothstep(.03,.2,h);
          dome+=vec3(2.6,2.5,2.2)*star*(.3+5.*pow(fract(hs*71.3),2.))*(1.-.85*clouds);
          dome=mix(dome,vec3(.03,.036,.06),.5*clouds*smoothstep(.025,.087,h));
          c=mix(c,dome,uNight);
        }
        c=mix((vec3(.095,.069,.043)+vec3(.39,.16,.034)*exp(14.*min(0.,d.y)))*(1.-.9*uNight),c,smoothstep(-.15,.014,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(8,32,16),skyMat);
  sky.name='茜空';sky.frustumCulled=false;sky.renderOrder=98;scene.add(sky);

  // Shared static batch: vertices carry the preintegrated diffuse term; camera-
  // dependent valley haze remains under the same tone mapping as the vehicle.
  const pos=[],clr=[],idx=[], categories=[], material=new THREE.ShaderMaterial({
    name:'里山の拡散反射',vertexColors:true, side:THREE.DoubleSide,
    uniforms:{uSun:{value:sun},uGrove:{value:skyMat.uniforms.uVeil.value},uTint:{value:new THREE.Vector3(1,1,1)},uGlow:{value:1}},
    vertexShader:`
      attribute float region; varying vec2 vMap; varying vec3 vLit; varying vec3 vPos; varying vec3 vWorld;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        vMap=vec2(region,position.x-position.z);vLit=color;vPos=position;vWorld=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform vec3 uSun,uTint; uniform float uGlow; uniform sampler2D uGrove; varying vec2 vMap;
 varying vec3 vLit; varying vec3 vPos; varying vec3 vWorld;
      void main(){
        vec3 p=vWorld-cameraPosition,d=normalize(p);
        float r=length(p),a=length(d-uSun);
        float mist=1.-exp(-.0049*max(0.,r-23.));
        float north=mix(.35,1.,smoothstep(-.19,.32,d.x)*smoothstep(0.,.73,-d.z));
        vec3 fog=mix(vec3(.115,.104,.101),vec3(.274,.294,.358),smoothstep(102.,201.,r));
        fog+=vec3(.024,.054,.107)*north*smoothstep(64.,97.,r)*(1.-smoothstep(128.,185.,r));
        float az=atan(vPos.x,-vPos.z);
        vec2 st=vec2(az*132.1,(vPos.y-1.22)/length(vPos.xz)*133.);
        vec3 groves=texture2D(uGrove,st*.094).rgb-.5;
        vec3 leaf=texture2D(uGrove,st*.0239).rgb-.5;
        float wood=smoothstep(.25,.85,vMap.x)*(1.-smoothstep(2.05,2.65,vMap.x))*(1.-smoothstep(137.,190.,r));
        float mottled=groves.r*.58+groves.b*.65+leaf.g*.81+leaf.r*.49;
        vec2 branch=texture2D(uGrove,vec2(vPos.x+.35*vPos.z,vPos.y-.23*vPos.z)*vec2(.282,.196)+leaf.rr*.11).rg-.5;
        float dappling=clamp(branch.x*.72+branch.y*.61+leaf.x*.19,-.27,.29);
        float forest=1.-smoothstep(132.,198.,r);
        vec3 c=vLit*(1.+wood*(.74*mottled+dappling))+wood*(mottled*.017+dappling*.021);
        c+=wood*forest*vec3(.037,.039,.021)*smoothstep(.074,.29,dappling);
        c=mix(c,vec3(.052,.057,.044),wood*(.16+.12*forest));
        if(vMap.x>2.5){
          float y=vPos.y,u=vMap.y+y*.64;
          vec3 fine=texture2D(uGrove,vec2(u*.25,y*.116)).rgb;
          vec3 clump=texture2D(uGrove,vec2(u/24.,y*.26)).rgb;
          float g=smoothstep(.05,.196,y)*smoothstep(.22,.69,clump.x*.79+clump.y*.21);
          float t=(clump.y-.5)*1.19+(fine.y-.5)*.78+(fine.z-.5)*.75;
          vec3 straw=mix(vec3(.061,.079,.019),vec3(.264,.149,.041),fine.y);
          vec3 moist=mix(vec3(.084,.047,.019),vec3(.037,.024,.02),clump.r);
          c=(c*.47+mix(moist,straw,g))*(.96+t*.82);
          c+=vec3(.031,.025,.017)*smoothstep(0.,.147,y);
          c+=vec3(.023,.018,.01)*smoothstep(21.,40.,r);
          float stem=smoothstep(3.1,3.7,vMap.x);
          c+=stem*mix(vec3(.015,.018,.001),vec3(.42,.245,.036),smoothstep(.215,.32,y))*fine.r;
          c+=vec3(.178,.098,.028)*smoothstep(.63,.85,fine.z)*g;
          // Clumps of cut straw, with shallow wet footprints along the toe.
          float strawRank=texture2D(uGrove,vec2(u*1.33-.53*y,y*.22+.33*clump.r)).r;
          float grit=texture2D(uGrove,vec2(u*.116,y*.904)).b;
          float notch=smoothstep(.25,.68,strawRank*.86+grit*.14);
          float root=1.-smoothstep(.004,.087,y+.013*(strawRank-.52));
          c*=mix(.72,1.135,notch)*(1.-.364*root);
          c+=vec3(.051,.037,.022)*clamp(stem,0.,1.)*smoothstep(.5,.84,clump.r);
          c=mix(c,c*vec3(.74,.72,.65),.74*stem);
        }
        // Furrows in the far watershed stay anchored to the hills. The
        // changing slope of the mesh filters the lateral light through haze.
        float distant=step(1.55,vMap.x)*(1.-step(2.5,vMap.x))*smoothstep(142.,200.,r);
        if(distant>.001){
          vec2 gorge=vec2(.0173*vPos.x-.009*vPos.z,.0071*vPos.z-.0043*vPos.y);
          vec3 folds=texture2D(uGrove,gorge+.064*groves.xy).rgb-.5;
          float gullies=texture2D(uGrove,vec2(.052*vPos.x,.021*vPos.z)+.172*folds.xy).r-.48;
          float spur=clamp(.42*folds.x+.19*folds.y+.19*gullies+.068*mottled,-.24,.19);
          fog*=1.+distant*(spur-.071);
          c+=distant*vec3(.096,.083,.068)*max(0.,spur);
        }
        c=mix(max(c,vec3(.009)),fog,mist)*uTint;
        vec2 off=d.xy-uSun.xy;
        float ray=atan(off.y,off.x);
        float plume=texture2D(uGrove,vec2(ray*1.11,.15)).r-.5;
        float lobe=(1.+1.15*plume)*exp(-39.*a);
        c+=uGlow*smoothstep(25.,86.,r)*vec3(.193,.051,.01)*exp(-10.5*a);
 c+=uGlow*vec3(3.08,.79,.065)*lobe*smoothstep(40.,92.,r);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mul=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
  let category=0; // 0 houses, 1 crowns, 2 slopes, 3 earth, 4 sedges
  function point(a,c,k=1){
    categories.push(category);pos.push(a[0],a[1],a[2]);clr.push(c[0]*k,c[1]*k,c[2]*k);
    return pos.length/3-1;
  }
  function quad(a,b,c,d,col,k=1,base=1){
    const i=point(a,col,k*base);point(b,col,k*base);point(c,col,k);point(d,col,k);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  function tri(a,b,c,col,k=1){
    const i=point(a,col,k);point(b,col,k); point(c,col,k);
    idx.push(i,i+1,i+2);
  }
  // Preserve a single landscape draw but submit only the needed interval
  // of angularly clustered triangles. The AABBs include all three vertices
  // of every triangle even when a road crosses many sectors. Frustum planes
  // are rebuilt per render camera (main / water mirror, incl. oblique near).
  function clusterStatic(mesh){
    const g=mesh.geometry,N=72,R=16,corners=[];
    const p=g.attributes.position.array,e=g.index.array;
    // Stable two-pass binning. Compute bounds in the same traversal and
    // never construct a temporary Vector3 for a triangle or its corners.
    const slot=new Uint8Array(e.length/3),starts=new Uint32Array(N);
    const ext=new Float64Array(N*R*6),order=new e.constructor(e.length);
    for(let i=0;i<ext.length;i+=6){
      ext[i]=ext[i+1]=ext[i+2]=Infinity;ext[i+3]=ext[i+4]=ext[i+5]=-Infinity;
    }
    for(let i=0,k=0;i<e.length;i+=3,k++){
      const a=e[i]*3,b=e[i+1]*3,c=e[i+2]*3;
      const x=p[a]+p[b]+p[c],z=p[a+2]+p[b+2]+p[c+2];
      const id=Math.min(N-1,Math.floor(N*(.5+Math.atan2(x,-z)/τ)));
      slot[k]=id;starts[id]+=3;
      const band=Math.min(R-1,Math.floor(Math.sqrt(x*x+z*z)/54)),q=6*(id*R+band);
      ext[q]  =Math.min(ext[q],p[a],p[b],p[c]);
      ext[q+1]=Math.min(ext[q+1],p[a+1],p[b+1],p[c+1]);
      ext[q+2]=Math.min(ext[q+2],p[a+2],p[b+2],p[c+2]);
      ext[q+3]=Math.max(ext[q+3],p[a],p[b],p[c]);
      ext[q+4]=Math.max(ext[q+4],p[a+1],p[b+1],p[c+1]);
      ext[q+5]=Math.max(ext[q+5],p[a+2],p[b+2],p[c+2]);
    }
    for(let n=0,head=0;n<N;n++){
      const count=starts[n],start=head;starts[n]=head;head+=count;
      if(!count)continue;
      const boxes=[];
      for(let j=0;j<R;j++){
        const q=(n*R+j)*6;
        if(ext[q]===Infinity)continue;
        boxes.push(new THREE.Box3(new THREE.Vector3().fromArray(ext,q),
          new THREE.Vector3().fromArray(ext,q+3)).expandByScalar(.06));
      }
      corners.push({boxes,start,end:head});
    }
    for(let k=0,i=0;k<slot.length;k++,i+=3){
      const j=slot[k],u=starts[j];starts[j]=u+3;
      order[u]=e[i];order[u+1]=e[i+1];order[u+2]=e[i+2];
    }
    e.set(order);
    const fr=new THREE.Frustum(),proj=new THREE.Matrix4();
    mesh.userData.cullTerrain=true;
    mesh.onBeforeRender=function(renderer,scene,camera){
      if(!mesh.userData.cullTerrain){g.setDrawRange(0,e.length);return}
      proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      proj.multiply(mesh.matrixWorld);fr.setFromProjectionMatrix(proj);
      let lo=e.length,hi=0;
      for(let j=0;j<corners.length;j++){
        const k=corners[j];
        for(let u=0;u<k.boxes.length;u++)if(fr.intersectsBox(k.boxes[u])){
          lo=Math.min(lo,k.start);hi=k.end;break;
        }
      }
      g.setDrawRange(lo,Math.max(0,hi-lo));
    };
  }
  function flush(name){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(clr,3));
    g.setAttribute('region',new THREE.Uint8BufferAttribute(categories,1));
    g.setIndex(idx);
    // Fixed conservative bounds for the 256 m range. Azimuth-sector
    // bounds below are tighter; the main camera always sits inside this.
    if(name==='山並み・集落')g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),265);
    else g.computeBoundingSphere();
    const ob=new THREE.Mesh(g,material); ob.name=name;
    field.add(ob);categories.length=pos.length=clr.length=idx.length=0;return ob;
  }
  // A connected radial landform with three watersheds and descending
  // shoulders. No horizon silhouettes, cutouts, backdrop images or billboards.
  const sectors=448, profiles=[95,102,111,118,123,130,138,147,155,164,171,181,192,206,218,231,247,256];
  function elevation(a,r){
    const v=Math.sin(a),w=Math.cos(a);
    const mask=sm((r-101)/19)*sm((256-r)/21);
    const range=(rc,width)=>Math.exp(-Math.pow((r-rc)/width,2));
    const valley=Math.exp(-Math.pow((v+.13)*2.8,2))*Math.max(0,w);
    let h=1.7+1.5*noise(v*4,w*4);
    h+=range(125+6*v,12)*(2.3-1.9*valley+1.9*noise(22*v,22*w));
    h+=range(161-5*v,17)*(6.7-3.65*valley+3.1*noise(11*v+20,11*w));
    h+=range(213+8*v,21)*(10.56-7*valley+4.42*noise(5*v+18,5*w));
    h+=3.9*noise(r*v*.022-14,-r*w*.022)-1.95;
    h+=2.8*noise(r*v*.074+8,-r*w*.074)-1.1;
    h+=.66*(noise(r*v*.165,-r*w*.165)-.5);
    // A sunlit spur frames the valley on the left. Keep the disk on its crest.
    // Follow the new solar azimuth across the western watershed.
    h+=sm((-v+.264)/.233)*Math.max(0,w)*range(130,16)*12.66;
    // Behind the village a high saddle and a lower crossing watershed
    // give genuinely different silhouettes from the two sides of the field.
    if(w>0){
      const lobe=(center,width)=>{const d=(v-center)/width;return Math.exp(-d*d)};
      h+=range(217,24)*(4.74*lobe(.319,.077)-1.71*lobe(.447,.061)+3.87*lobe(.533,.069)+3.91*lobe(.717,.092));
      h+=range(156,18)*(2.4*lobe(.291,.094)-2.22*lobe(.435,.081)+1.91*lobe(.491,.046));
      h+=range(135,16)*(1.82*lobe(.573,.062)-.62*lobe(.448,.047));
      h+=range(126,16)*(2.36*lobe(-.147,.069)+1.59*lobe(-.29,.041));
    }
    if(w>0&&Math.abs(v-sun.x)<.108)h=mix(h,Math.min(h,r*(.119+.0026*noise(70*v,w*6))+1.1),sm(1-Math.abs(v-sun.x+.023)/.108));
    return .04+mask*h*(1.+.097*sm((r-153)/58));
  }
  function hills(){
    for(let j=0;j<profiles.length;j++)for(let i=0;i<sectors;i++){
      const u=i*τ/sectors,a=u-.56*Math.sin(u),r=profiles[j]+span(-1.6,1.6);
      const x=r*Math.sin(a),z=-r*Math.cos(a),h=elevation(a,r)+span(-.157,.157)*sm((r-96)/15);
      const n=noise(x*.12,z*.12),albedo=mul([.079,.077,.05],.7+.55*n);
      const t=sm((r-140)/65);
      albedo[0]*=1-.16*t;albedo[1]*=1-.16*t;albedo[2]*=1+1.4*t;
      const a0=point([x,h,z],albedo);
      if(j>0){
        const b0=(i+1)%sectors+j*sectors;
        idx.push(a0-sectors,b0-sectors,b0,a0-sectors,b0,a0);
      }
    }
  }
  category=2;hills();category=0;

  // A pitched, partly hipped roof, projecting eaves, plaster, timber,
  // window recesses and ridge. A block too distant for separate kawara
  // still has the grey ridged profile of a tile roof.
  const village=[];
  function dwelling(x,y,z,w,d,h,a,kind){
    const scale=.58+.25*hash(x,4);
    w*=scale;d*=scale;h*=scale;
    const cs=Math.cos(a),sn=Math.sin(a),P=(u,v,t)=>[x+u*cs+t*sn,y+v,z-u*sn+t*cs];
    const wall=mul(kind?[.61,.49,.32]:[.87,.77,.64],span(.65,1.13));
    const base=[.061,.041,.031], glass=[.058,.083,.091],tile=mul([.131,.147,.191],span(.61,1.75));
    function block(c,r,b,t,o,z1,m,top=1){
      const A=P(c,b,z1),B=P(r,b,z1),C=P(r,t,z1),D=P(c,t,z1);
      const E=P(c,b,o),F=P(r,b,o),G=P(r,t,o),H=P(c,t,o);
      quad(A,B,C,D,m,1,.73);quad(B,F,G,C,m);quad(F,E,H,G,m);quad(E,A,D,H,m);
      quad(D,C,G,H,m,top);
    }
    block(-w,w,-.16,h,-d,d,wall,.58);
    block(-w-.02,w+.02,-.12,.31,-d-.018,d+.018,base);
    const bays=Math.max(3,Math.round(w*1.65)),unit=2*w/bays;
    for(let i=0;i<bays;i++){
      if(i===0&&kind)continue;
      const l=-w+i*unit+.13,rr=-w+(i+1)*unit-.13,b=.37,t=h-.28;
      block(l,rr,b,t,d-.01,d+.05,glass);
      quad(P(l,b,d+.057),P(l+.06,b,d+.057),P(l+.06,t,d+.057),P(l,t,d+.057),base);
      if(rnd()<.35)quad(P(l,b,d+.058),P(rr,b,d+.058),P(rr,b+.18,d+.058),P(l,b+.18,d+.058),[.36,.246,.16]);
    }
    block(-w-.08,w+.08,h-.22,h-.09,-d-.072,d+.072,base);
    if(z< -65&&x>0){
      const post=[.21,.17,.118];
      block(-w-.047,-w+.033,.21,h-.109,d+.009,d+.084,post);
      block(w-.033,w+.047,.21,h-.109,d+.009,d+.084,post);
      block(-w-.038,w+.038,.328,.371,d+.045,d+.12,post);
    }
    const W=w+.34,D=d+.34,T=h+span(.46,.85),L=W*(kind?.87:.60);
    const A=P(-W,h,D),B=P(W,h,D),C=P(W,h,-D),G=P(-W,h,-D),E=P(-L,T,0),F=P(L,T,0);
    quad(A,B,F,E,tile);quad(C,G,E,F,tile);tri(B,C,F,tile);tri(G,A,E,tile);
    for(const sign of [-1,1]){
      const y0=h-.135;
      block(-W,W,y0,h,-.048+D*sign,.048+D*sign,base);
    }
    block(-L-.06,L+.06,T-.04,T+.082,-.088,.088,tile,1.85);
    if(h>1.12){
      const D1=h-.26, D0=.29, dx=d*.31;
      for(const sg of [-1,1]){
        const xx=w*sg;
        block(xx-.028,xx+.028,D0,D1,-dx,dx,glass);
        if(x>-24&&x<62)block(xx-.028,xx+.028,D0,D1,dx+.08,d-.12,glass);
      }
    }
    if(x===-23||x===47||x===-35||x===30||x===59){
      // Two rows of windows, shaded by a lower hipped porch roof.
      block(-w-.086,w+.086,.81,.94,-d-.035,d+.21,base);
      quad(P(-w-.2,.86,d+.51),P(w+.2,.86,d+.51),P(w,1.16,d),P(-w,1.16,d),tile);
      for (let i=-1;i<=1;i++)block(i*w*.92-.029,i*w*.92+.029,.185,.88,d+.38,d+.43,base);
    }
    const roofsides=kind?4:3;
    for(let j=1;j<roofsides;j++){
      const u=j/roofsides,l=mix(-W,-L,u),v=mix(h,T,u),t=D*(1-u);
      quad(P(l,v+.008,t),P(-l,v+.008,t),P(-l,v+.035,t-.02),P(l,v+.035,t-.02),tile,1.7);
    }
    village.push([x,z,w,d]);
  }
  {
    const locations=[[-44,82],[-38,85],[-30,82],[-23,87],[-17,87],[-5,91],[13,95],
      [24,89],[30,80],[34,91],[47,78],[59,83],[72,89],[80,86]];
    for(const [x,z] of locations) dwelling(x,.1,-z,span(2,3.1),span(1.3,2.1),span(1.41,2.25),(Math.trunc(x)%3===0?1.48:0)+span(-.65,.48),rnd()<.47);
    for(const x of [-41,-35,-29,-12,-8,3,17,26,32,37,58,64]){
      const c=hash(x,0);
      dwelling(x,.18+hash(x,-56)*.33,-95+6*hash(x,21),1.42+c*.51,1.49,1.44+c*.78,c<.5?.12:1.4,c<.65);
    }
    for(let i=0;i<16;i++){
      const a=τ*(i-.9)/18;
      if(Math.cos(a)>.67)continue;
      dwelling(85*Math.sin(a),.08,-85*Math.cos(a),span(1.8,3),1.83,1.98,-a+span(-.31,.31),i%2);
    }
  }

  // Mixed crowns are spatial volumes, not textured cards. The base of
  // each cluster penetrates the terrain, as in an unbroken coppice.
  function crown(x,y,z,r,h,c,q=5,needle=false){
    const turn=rnd()*τ,offset=span(-.26,.26)*r,b=pos.length/3;
    point([x,y,z],c,.31);
    for(let j=0;j<q;j++){
      const u=j*τ/q+turn,v=r*span(.88,1.12);
      point([x+Math.sin(u)*v,y+h*span(.17,.32),z+Math.cos(u)*v],c,span(.40,.86));
    }
    for(let j=0;j<q;j++){
      const u=(j+.3)*τ/q+turn,v=r*(needle?.51:.84)*span(.75,1.13);
      point([x+Math.sin(u)*v+offset*.67,y+h*span(.71,.89),z+Math.cos(u)*v],c,span(.75,1.21));
    }
    const cap=point([x+offset,y+h*(needle?1:.964),z-.1*r],c,1.29);
    for(let j=0;j<q;j++){
      const i=b+j+1,k=b+(j+1)%q+1;
      idx.push(b,k,i, i,k,k+q, i,k+q,i+q, i+q,k+q,cap);
    }
    // A few intertwined, asymmetric clumps break the faceted shell.
    // These are closed volumes: the lower pole sits within the parent.
    if(!needle && r>.97 && z< -56 && z>-103 && x>-43 && x<74 && q>=5){
      for(let j=0;j<3;j++){
        const key=b+j*927, rr=r*(.26+.17*hash(key,2));
        const ang=j*τ/3+turn,xx=x+offset*.7+Math.sin(ang)*r*.639;
        const zz=z+Math.cos(ang)*r*.62, yy=y+h*(.77+.127*hash(key,1));
        const bh=rr*(.48+.48*hash(key,6));
        const ct=mul(c,.86+.57*hash(key,9)),base=point([xx,yy-bh,zz],ct,.47);
        point([xx+rr,yy,zz],ct,.74);point([xx,yy,zz-rr],ct,.9);
        point([xx-rr,yy,zz],ct,1.05);point([xx,yy,zz+rr],ct,.81);
        point([xx+rr*.28,yy+bh,zz-rr*.21],ct,1.18);
        for(let i=0;i<4;i++){
          const l=base+1+i,m=base+1+(i+1)%4;
          idx.push(l,m,base+5,m,l,base);
        }
      }
    }
  }
  // The road follows rice basins; gaps between roof groups leave
  // views through to the lower wooded ridge on the far side.
  {
    const saved=seed;
    seed=99241;
    for(const [x,z,h,r,face] of [[2,79.2,1.75,1.84,-.47],[9,79.8,1.39,2.21,.11],
      [43.6,84.6,1.83,1.54,-.32],[54.2,80.1,1.64,2.43,-.38],[60.8,77.4,1.99,2.12,.53],
      [66.2,77.8,1.62,2.16,-.42],[70.5,78.7,1.46,1.64,.26],[78,79.91,2.21,2.25,-.39]]){
       dwelling(x,.219,-z,r,1.53,h,face,x>54&&x<68);
    }
    seed=saved;
  }
  const greens=[[.049,.067,.029],[.072,.086,.042],[.107,.114,.031],[.05,.072,.043],[.14,.101,.044]];
  function trees(){
    for(let i=0;i<706;i++){
      const a=i<535?span(-.96,1.21):rnd()*τ,r=span(92,120);
      const x=r*Math.sin(a),z=-r*Math.cos(a),h=elevation(a,r);
      const w=span(.59,1.68),needle=rnd()<.18;
      const col=mul(greens[(rnd()*greens.length)|0],span(.65,1.42));
      const ht=needle?span(2,3.4):w*span(1.35,1.63);
      const y=h-.89;
      if(Math.abs(x/r-sun.x)<.055&&z<0&&y+ht>.099*r+1.15)continue;
      crown(x,y,z,needle?.53:w,ht,col,5,needle);
      if(i<408&&!needle)crown(x+.74*w,y-.12,z+w*.42,w*.67,ht*.78,col,4);
    }
    for(let i=0;i<94;i++){
      const x=span(-76,87),z=-span(75,85);
      if(village.some(v=>Math.abs(x-v[0])<v[2]+.55))continue;
      const w=span(.52,1.25);
      crown(x,-.18,z,w,span(.87,1.44)*w,greens[i%5],6);
    }
  }
  category=1;trees();
  // Roadside groves interrupt the building line and hide parts of the
  // stepped roofs. Groups, not uniformly spaced garden ornaments.
  for(const [cx,cz,hx] of [[-18,79,2.15],[-10,81,2.26],[-2,86,2.8],[21,78,1.65],
          [28,77,1.56],[39,78,2.71],[43,81,2.32],[52,75,2.05],[63,81,1.38]]){
    for(let i=0;i<13;i++){
      const x=span(-2.6,2.6),r=span(.4,1.22),z=span(-1.68,1.68);
      const H=hx*span(.74,1.26)*Math.max(.32,1-.24*Math.abs(x));
      crown(cx+x,.115,-cz+z,r,H,mul([.044,.058,.047],span(.67,1.61)),5);
    }
  }

  // Merged hedgerow behind the roofs. Vary the tree line in broad masses
  // instead of treating each crown as a distinct solitary rock.
  {
    const saved=seed;
    seed=31027;
    for(const [x0,x1,z,y0,dH] of [[-40,-27,-87,1.25,2.2],[-26,-13,-92,1.62,2.51],
         [17,23,-90,1.24,2.8],[24,33,-89,1.0,1.84],[36,55,-92,1.65,2.74],
         [56,70,-99,1.38,2.35],[61,78,-82,.95,1.44]]){
      for(let x=x0;x<x1;x+=span(.49,1.22)){
        const f=sm(Math.min(x-x0,x1-x)/3.8);
        const r=span(.81,1.46),H=y0+dH*(.28+.84*f)*(.55+.78*noise(.27*x,z))+span(-.3,.3);
        const col=mul(greens[rnd()<.68?0:(rnd()*5)|0],span(.53,1.36));
        crown(x,0,z+span(-1.48,1.48),r,H,col,6);
        if(f>.45)crown(x+.42,.26,z+span(.9,2.2),span(.57,.87),H*span(.6,.93),col,5);
      }
    }
    seed=saved;
  }

  category=0;

  // Occlusion bake in the generated local landscape. The upper envelope
  // of the actual triangles is rasterized once at 0.625 m; eight horizons
  // determine cosine-weighted diffuse sky visibility at each vertex. The
  // nearest blocking albedo contributes a single, bounded bounced-light term.
  function bake(){
    const W=512,S=1.6,N=W*W,H=new Float32Array(N),tag=new Int32Array(N);
    // Area normals are transient, needed once. Use the same float positions
    // as the GPU. Sum cross-products before normalizing: tessellating a
    // ground triangle more finely must not amplify the sun contribution.
    const vertex=new Float32Array(pos),normals=new Float32Array(pos.length);
    for(let j=0;j<idx.length;j+=3){
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const ux=vertex[c]-vertex[b],uy=vertex[c+1]-vertex[b+1],uz=vertex[c+2]-vertex[b+2];
      const vx=vertex[a]-vertex[b],vy=vertex[a+1]-vertex[b+1],vz=vertex[a+2]-vertex[b+2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      normals[a]+=nx;normals[b]+=nx;normals[c]+=nx;
      normals[a+1]+=ny;normals[b+1]+=ny;normals[c+1]+=ny;
      normals[a+2]+=nz;normals[b+2]+=nz;normals[c+2]+=nz;
    }
    for(let j=0;j<normals.length;j+=3){
      const x=normals[j],y=normals[j+1],z=normals[j+2];
      const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
      normals[j]=x*inv;normals[j+1]=y*inv;normals[j+2]=z*inv;
    }
    for(let j=0;j<idx.length;j+=3){
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const ax=pos[a]*S+256,az=pos[a+2]*S+256;
      const bx=pos[b]*S+256,bz=pos[b+2]*S+256,cx=pos[c]*S+256,cz=pos[c+2]*S+256;
      const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
      if(Math.abs(det)<.01)continue;
      const x0=Math.max(1,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(510,Math.max(ax,bx,cx));
      const z0=Math.max(1,Math.ceil(Math.min(az,bz,cz))),z1=Math.min(510,Math.max(az,bz,cz));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
        const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det,v=((z-az)*(bx-ax)-(x-ax)*(bz-az))/det;
        if(u<0||v<0||u+v>1)continue;
        const y=(1-u-v)*pos[a+1]+u*pos[b+1]+v*pos[c+1],n=z*W+x;
        if(y>H[n]){H[n]=y;tag[n]=a}
      }
    }
    const albedo=Float32Array.from(clr),dirs=[1,W+1,W,W-1,-1,-W-1,-W,-W+1];
    for(let j=0;j<pos.length;j+=3){
      const x=Math.round(pos[j]*S)+256,z=Math.round(pos[j+2]*S)+256,y=pos[j+1]+.18;
      const ny=normals[j+1],up=.5+.5*ny;
      let av=0,br=0,bg=0,bb=0;
      if(x>11&&z>11&&x<501&&z<501){
        for(let k=0;k<8;k++){
          let max=0,id=0;
          const d=dirs[k],base=x+z*W;
          for(let step=1;step<=8;step*=2){
            const n=base+step*d,m=(H[n]-y)/step;
            if(m>max){max=m; id=tag[n]}
          }
          const m=max*S*(k&1?.7071:1),a=m*m/(1+m*m);
          av+=a; br+=a*albedo[id];bg+=a*albedo[id+1];bb+=a*albedo[id+2];
        }
      }
      const oc=1-.63*av/8;
      const ndl=Math.max(0,sun.x*normals[j]+sun.y*ny+sun.z*normals[j+2]);
      const lit=ndl*oc*oc;
      clr[j]  *= (.23+.53*up)*oc+br*.049+(1-up)*.17+lit*1.8;
      clr[j+1]*= (.17+.53*up)*oc+bg*.038+(1-up)*.108+lit*.99;
      clr[j+2]*= (.135+.52*up)*oc+bb*.028+(1-up)*.071+lit*.414;
    }
  }

  // Neighbouring paddies are separate shallow horizontal basins, with level
  // drops contained under trapezoidal intervening banks. Their surface BRDF
  // is cheaper than the playable field: approximate distant-sky Fresnel only.
  const farther=new THREE.ShaderMaterial({
    name:'隣田 / 低角度反射',side:THREE.DoubleSide,
    uniforms:{uSun:{value:sun},uTime:{value:0},uNoise:{value:skyMat.uniforms.uVeil.value},uTint:{value:new THREE.Vector3(1,1,1)},uGlow:{value:1}},
    vertexShader:`
      varying vec3 w,o;
 void main(){ o=position;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader:`
      varying vec3 w,o; uniform vec3 uSun,uTint;uniform float uTime,uGlow; uniform sampler2D uNoise;
      void main(){
        vec3 d=normalize(w-cameraPosition);
        vec2 lines=texture2D(uNoise,o.xz*vec2(.055,.39)+vec2(.017,.003)*uTime).rg-.5;
        vec3 nr=normalize(vec3(.092*lines.x,1.,.19*lines.y));
        float t=length(reflect(d,nr)-uSun);
        float warm=exp(-5.3*t), core=exp(-38.2*t);
        vec3 c=mix(vec3(.111,.082,.06),vec3(.215,.182,.187),.5+.72*lines.x);
        c=c*uTint+vec3(.010,.016,.036)*(1.-uGlow)+uGlow*(vec3(1.46,.58,.146)*warm+vec3(6.64,3.72,.76)*core);
 gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const gridx=[-140,-66,-34,-16,16,36,63,140],gridz=[-140,-73,-48,-34,-24,24,37,69,140];
  function basins(){
    
    for(let i=0;i<gridx.length-1;i++)for(let j=0;j<gridz.length-1;j++){
      if(i===3&&j===4)continue;
      const x=gridx[i],X=gridx[i+1],z=gridz[j],Z=gridz[j+1];
      const y=.085*Math.max(0,3-j)-.018;
      quad([x,y,Z],[X,y,Z],[X,y,z],[x,y,z],[1,1,1]);
    }
    flush('水張りした隣田').material=farther;
  }
  // Keep the main landscape in one AO bake even though the distant
  // water has a different Fresnel law.

  // MAFF earthen bank: 0.30 m crown, 0.30 m height and 1:1 sides.
  // Dipped shoulders, a damp toe, dry crest and pale, irregular stubble.
  function bank(axis,at,lo,hi,base,step=1.8,green=false){
    category=3;
    const prof=[[-.45,-.082],[-.318,.05],[-.15,.198],[.15,.198],[.318,.05],[.45,-.082]];
    const palette=[[.097,.058,.027],[.18,.093,.038],green?[.28,.25,.06]:[.31,.19,.066],[.137,.087,.038],[.084,.047,.027]];
    const n=Math.ceil((hi-lo)/step);
    for(let i=0;i<=n;i++){
      const v=mix(lo,hi,i/n),w=(i&&i!==n)?span(-.035,.035):0,k=(i&&i!==n)?span(-.022,.022):0;
      for(let j=0;j<prof.length;j++){
        const u=at+prof[j][0]+w,y=base+prof[j][1]+k;
        let col=palette[Math.min(4,j)];
        const a=point(axis?[v,y,u]:[u,y,v],col,i&&i!==n?span(.69,1.19):.94),b=prof.length;
        if(i&&j){
          if(axis)idx.push(a-b-1,a-b,a,a-b-1,a,a-1);
          else idx.push(a-b-1,a-1,a,a-b-1,a,a-b);
        }
      }
    }
  }
  for(let i=1;i<gridz.length-1;i++){
    const z=gridz[i];
    bank(1,z,-106,106,.085*Math.max(0,3-i),Math.abs(z)===24?.62:1.54,i%2===0);
  }
  for(let i=1;i<gridx.length-1;i++){
    const x=gridx[i];
    if(Math.abs(x)===16)continue;
    bank(0,x,-76,83,.065,1.86,true);
  }
  // Low road behind the paddies: compacted top and damp stone retaining face.
  function road(x,z,w,d,y){
    quad([x,-.15,z],[x+w,-.15,z],[x+w-.26,y,z-.3],[x+.26,y,z-.3],[.23,.20,.176]);
    quad([x+.26,y,z-.3],[x+w-.26,y,z-.3],[x+w-.26,y,z-d],[x+.26,y,z-d],[.32,.276,.237]);
  }
  category=0;road(-112,-73,224,28,.227);

  // Actual thin utility poles, cross-arms, insulators, suspended wire
  // segments following a shallow catenary along the road to the village.
  function beam(a,b,t,col,sides=4) {
    const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),axis=q.clone().sub(p).normalize();
    const up=Math.abs(axis.y)>.91?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);
    const e0=new THREE.Vector3().crossVectors(axis,up).normalize();
    const e1=new THREE.Vector3().crossVectors(axis,e0);
    const base=pos.length/3;
    for(let i=0;i<sides;i++){
      const u=t*Math.cos(i*τ/sides),v=t*Math.sin(i*τ/sides);
      point(p.clone().addScaledVector(e0,u).addScaledVector(e1,v).toArray(),col,.81);
      point(q.clone().addScaledVector(e0,u).addScaledVector(e1,v).toArray(),col);
    }
    for(let i=0;i<sides;i++){
      const l=base+2*i,r=base+2*((i+1)%sides);
      idx.push(l,r,r+1,l,r+1,l+1);
    }
  }
  function telephone(){
    const stone=[.31,.265,.223],line=[.072,.074,.071],cap=[.37,.36,.314];
    const poles=[-71,-54,-37,-25,-9,7,23,38,52,69,89];
    let pair;
    for(const x of poles){
      const z=-76+.018*x+span(-.24,.24),h=span(2.5,3.22);
      beam([x,.17,z],[x,h,z],.055,stone,5);
      beam([x-.39,h-.17,z],[x+.39,h-.17,z],.029,line);
      for(let k=-1;k<2;k+=2)beam([x+k*.29,h-.176,z],[x+k*.29,h-.08,z],.038,cap);
      const b=[x+.29,h-.08,z];
      if(pair){
        let prev=pair;
        for(let i=1;i<=8;i++){
          const t=i/8,p=[mix(pair[0],b[0],t),mix(pair[1],b[1],t)-1.71*t*(1-t),mix(pair[2],b[2],t)];
          beam(prev,p,.014,[.097,.089,.074],3); prev=p;
        }
      }
      pair=b;
    }
  }
  telephone();

  // Coarse dry cut grass and green regrowth. Closed-section bent sedges,
  // swept onto the sunny and partly submerged shoulders, not grass cards.
  function sedges(axis,at,a,b,rate){
    category=4;const count=Math.round((b-a)*rate);
    for(let i=0;i<count;i++){
      const v=span(a,b),u=at+span(-.236,.235),xx=axis?v:u,zz=axis?u:v;
      const th=span(-.34,.28),h=span(.061,.186),lean=span(.048,.13);
      const y=.18-Math.max(0,Math.abs(u-at)-.126);
      const c=rnd()>.32?[.445,.299,.082]:[.178,.203,.033];
      const pieces=rnd()<.42?3:2;
      for(let j=0;j<pieces;j++){
        const x=xx+span(-.052,.052),z=zz+span(-.062,.062),r=span(.008,.024);
        const x1=x+lean*(.3+rnd()),z1=z+th*.24+span(-.04,.068),ht=y+h*span(.73,1.18);
        const k=point([x-r,y,z-r],c,.42);
        point([x+r,y,z-r],c,.38);point([x,y,z+r],c,.54);
        point([x1,ht,z1],c,span(1.13,2.01));
        idx.push(k,k+2,k+3, k+2,k+1,k+3, k+1,k,k+3, k,k+1,k+2);
      }
    }
  }
  sedges(1,-24,-21,23,7.1);
  for(let j=0;j<11;j++){
    const x=span(-15.6,16.8);
    sedges(1,-24,x,x+.65,13.25);
  }
  sedges(1,-34,-22,35,2.05);

  // Wind-shaped wooded ridges. Each small crown is a tapering solid
  // rooted on an interpolated edge of the actual ridgeline triangles.
  function ridge(){
    category=1;
    for(let i=0;i<sectors;i++){
      const a=i*τ/sectors-.56*Math.sin(i*τ/sectors),s=Math.sin(a);
      if(Math.cos(a)<.62)continue;
      let best=-1,k=0;
      for(let j=3;j<=15;j++){
        const l=3*(j*sectors+i),score=(pos[l+1]-1.2)/(profiles[j]+7.5);
        if(score>best){best=score;k=j}
      }
      if(k>11&&s>.12&&i%3===1)continue;
      const root=3*(k*sectors+i),nx=3*(k*sectors+(i+1)%sectors);
      const n=s<0?5:3;
      for(let j=0;j<n;j++){
        const t=(j+.5+hash(i,j+30)*.78)/n;
        const x=mix(pos[root],pos[nx],t),y=mix(pos[root+1],pos[nx+1],t),z=mix(pos[root+2],pos[nx+2],t);
        const base=y-.192, leaf=hash(i,j+84),size=k>11?.6:1;
        const h=size*(.053+leaf*leaf*.315),r=(.124+.152*hash(i+6,j+9));
        const c=leaf>.56?[.066,.097,.032]:[.037,.054,.045];
        const b=point([x-r,base,z-r],c,.47);
        point([x+r,base,z-r],c,.47);point([x+.18*r,base,z+r],c,.69);
        point([x+.27*r,y+h,z+.021],c,1.23);
        idx.push(b,b+2,b+3,b+2,b+1,b+3,b+1,b,b+3,b,b+1,b+2);
      }
    }
    category=0;
  }
  ridge();

  // One oblique field corner outside the working path. The ground under
  // the tractor is still the water module's continuous advancing strip.
  // The secondary inlet is a single closed run between existing banks.
  function cutCorner(){
    const offsets=[-.46,-.357,-.213,-.15,.15,.22,.356,.46];
    const colors=[[.070,.042,.025],[.124,.064,.027],[.216,.115,.043],
                  [.215,.198,.064],[.198,.179,.048],[.246,.13,.034],[.11,.070,.042],[.063,.037,.021]];
    const curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(8,0,-24.18),new THREE.Vector3(9.16,0,-18.42),
 new THREE.Vector3(10.61,0,-12.3),new THREE.Vector3(12.86,0,-8.53),
 new THREE.Vector3(16.34,0,-7.18)
 ].map(v=>v.set(16.34-(16.34-v.x)*.6,0,-24.18+(v.z+24.18)*.4)));
    const R=88,B=offsets.length;
    category=3;
    for(let i=0;i<=R;i++){
      const p=curve.getPoint(i/R),t=curve.getTangent(i/R),q=span(-.034,.034);
      for(let j=0;j<B;j++){
        const m=offsets[j]+q,y=.212-Math.max(0,Math.abs(offsets[j])-.15);
        const v=point([p.x+m*t.z,y+span(-.014,.014),p.z-m*t.x],colors[j],span(.63,1.26));
        if(i&&j)idx.push(v-B-1,v-1,v,v-B-1,v,v-B);
      }
    }
    category=4;
    for(let i=0;i<245;i++){
      const u=span(.003,.986),p=curve.getPoint(u),t=curve.getTangent(u);
      const e=span(-.232,.146),x=p.x+e*t.z,z=p.z-e*t.x;
      const y=.182-Math.max(0,Math.abs(e)-.15);
      const clump=noise(u*11,.6),light=.27+1.38*clump;
      for(let j=0;j<(clump>.56?4:2);j++){
        const X=x+span(-.05,.05),Z=z+span(-.05,.05);
        const H=span(.038,.196)*(.36+clump*1.18),r=span(.008,.022);
        const k=span(.026,.183),l=span(-.045,.054);
        const c=rnd()>.54?[.206,.192,.033]:[.452,.257,.037];
        const b=point([X-r,y,Z-r],c,.4);point([X+r,y,Z],c,.44);point([X,y,Z+r],c,.46);
        point([X-k*t.z+l*t.x,y+H,Z+k*t.x+l*t.z],c,light*1.62);
        idx.push(b,b+2,b+3,b+2,b+1,b+3,b+1,b,b+3,b,b+1,b+2);
      }
    }
    category=0;
  }
  cutCorner();
  bake();clusterStatic(flush('山並み・集落'));basins();
  const walls=[];
  for(let i=0;i<3;i++){
    for(const x of [-16.19,16.19]){
      bank(0,x,-12.001,12.001,0,.44,true);sedges(0,x,-12,12,1.65);
    }
    const wall=flush('畦'+i);walls.push(wall);
  }
  return {sky, valley:field, mats:{sky:skyMat,land:material,far:farther}, update(s){
 skyMat.uniforms.uTime.value=farther.uniforms.uTime.value=s.t;
 skyMat.uniforms.uNight.value=s.night||0;
 if(s.landTint){material.uniforms.uTint.value.copy(s.landTint);farther.uniforms.uTint.value.copy(s.landTint)}
 material.uniforms.uGlow.value=farther.uniforms.uGlow.value=s.glow??1;
    if(s.sun)skyMat.uniforms.uSun.value.copy(s.sun);
    const d=(s.distance||0);
    for(let i=0;i<3;i++)walls[i].position.z=((24*i+d+12)%72+72)%72-36;
  }};
}
