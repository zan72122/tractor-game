/* Farm day · shared game layer for the field and the paddy.
   Progress store, small synthesized sounds, glowing touch cues, the finish rope
   with pinwheels / lanterns, egrets, frogs and light motes.
   Everything here is real 3-D geometry in metres; nothing is a picture. */
(function(){
'use strict';
const Farm=window.Farm={};
const clamp=Farm.clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=Farm.smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=Farm.mix=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
let seed=90210;
const rnd=Farm.rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
Farm.query=new URLSearchParams(location.search);

/* ---------- progress that survives the move between the two scenes ---------- */
const KEY='tractor-farm-day-v1';
const blank=()=>({field:{lanes:[0,0,0,0,0,0,0],hitched:0,done:0},paddy:{lanes:[0,0,0,0,0,0],hitched:0,done:0},days:0});
Farm.store={
  blank,
  load(){
    try{
      const v=JSON.parse(localStorage.getItem(KEY)||'null');
      if(v&&v.field&&v.paddy&&Array.isArray(v.field.lanes)&&Array.isArray(v.paddy.lanes))return v;
    }catch(e){}
    return blank();
  },
  save(s){try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}},
  reset(){const s=blank();try{const o=JSON.parse(localStorage.getItem(KEY)||'null');if(o&&o.days)s.days=o.days}catch(e){}this.save(s);return s}
};

/* ---------- tiny synthesized sounds (no samples) ---------- */
Farm.sfx=(function(){
  let ac=null,out=null,noiseBuf=null,on=true;
  function ensure(){
    if(ac)return true;
    const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;
    try{ac=new C({latencyHint:'interactive'})}catch(e){return false}
    out=ac.createGain();out.gain.value=.55;
    const lim=ac.createDynamicsCompressor();lim.threshold.value=-14;lim.ratio.value=6;
    out.connect(lim);lim.connect(ac.destination);
    noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
    const d=noiseBuf.getChannelData(0);let s=4711;
    for(let i=0;i<d.length;i++){s=Math.imul(s,1664525)+1013904223|0;d[i]=(s>>>0)/2147483648-1}
    return true;
  }
  function unlock(){if(!ensure())return;if(ac.state!=='running'&&!document.hidden)ac.resume().catch(()=>{})}
  function tone(f,dur,type='sine',vol=.2,when=0,slide=0,attack=.006){
    if(!on||!ensure()||ac.state!=='running')return;
    const t=ac.currentTime+when,o=ac.createOscillator(),g=ac.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,slide),t+dur);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);
    g.gain.exponentialRampToValueAtTime(.0008,t+dur);
    o.connect(g);g.connect(out);o.start(t);o.stop(t+dur+.03);
  }
  function hiss(dur,f=1200,q=1,vol=.2,when=0,slide=0,type='bandpass'){
    if(!on||!ensure()||ac.state!=='running')return;
    const t=ac.currentTime+when,b=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();
    b.buffer=noiseBuf;b.loop=true;fl.type=type;fl.frequency.setValueAtTime(f,t);fl.Q.value=q;
    if(slide)fl.frequency.exponentialRampToValueAtTime(Math.max(30,slide),t+dur);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);
    g.gain.exponentialRampToValueAtTime(.0008,t+dur);
    b.connect(fl);fl.connect(g);g.connect(out);b.start(t,Math.random()*.5);b.stop(t+dur+.03);
  }
  const scale=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.5,1568];
  document.addEventListener('visibilitychange',()=>{if(!ac)return;if(document.hidden)ac.suspend().catch(()=>{});else if(on)ac.resume().catch(()=>{})});
  return {
    unlock,
    set(v){on=!!v;if(ac){if(on)unlock();}},
    get on(){return on},
    clack(){hiss(.06,2700,1.3,.5);tone(170,.1,'triangle',.4,0,90);tone(1020,.05,'square',.07,.014)},
    clunk(){tone(96,.2,'sine',.6,0,52);hiss(.09,700,.8,.35)},
    pop(){tone(430,.13,'sine',.3,0,900)},
    tick(){tone(1500,.04,'triangle',.12)},
    beep(){tone(1180,.13,'square',.055)},
    whoosh(){hiss(.5,500,.7,.22,0,2600)},
    chime(i=0){const f=scale[i%scale.length];tone(f,1.1,'sine',.2);tone(f*2,.7,'sine',.07,.01);tone(f*1.5,.9,'sine',.05,.09)},
    fanfare(){[0,2,3,5,3,5,7].forEach((n,i)=>{const f=scale[n];tone(f,.5,'triangle',.15,i*.16);tone(f*2,.45,'sine',.06,i*.16)});tone(scale[7]*.5,1.6,'sine',.12,1.15)},
    splash(v=1){hiss(.4,1500,.6,.24*v,0,420);hiss(.16,3200,.9,.12*v,.03)},
    plip(){tone(900,.09,'sine',.14,0,1700);hiss(.07,2400,1.2,.06)},
    croak(){for(let i=0;i<2;i++){tone(210,.13,'sawtooth',.07,i*.19,150);tone(420,.11,'square',.025,i*.19,330)}},
    egret(){tone(620,.16,'sawtooth',.05,0,380);hiss(.16,1700,2.2,.1);tone(560,.14,'sawtooth',.04,.2,330);hiss(.14,1500,2.2,.08,.2)},
    flap(){for(let i=0;i<3;i++)hiss(.09,520,.9,.13,i*.13,240)},
    boom(far=1){tone(74,.9,'sine',.5*far,0,34);hiss(.7,260,.5,.28*far,0,90)},
    crackle(){for(let i=0;i<14;i++)hiss(.035,3600+2400*Math.random(),2,.07,.25+Math.random()*.8)},
    rise(){tone(380,.7,'sine',.06,0,1500);hiss(.7,1800,3,.05,0,3800)}
  };
})();

/* A button that acts only after it has been held down (used for "new day"). */
Farm.holdButton=function(el,ms,fn){
  let timer=0;
  const stop=()=>{clearTimeout(timer);timer=0;el.classList.remove('holding')};
  el.style.setProperty('--hold',ms+'ms');
  el.addEventListener('pointerdown',e=>{e.preventDefault();el.classList.add('holding');timer=setTimeout(()=>{stop();fn()},ms)});
  for(const n of ['pointerup','pointercancel','pointerleave'])el.addEventListener(n,stop);
};

/* ---------- glowing rings that show where to touch (camera-facing tori) ---------- */
Farm.makeCues=function(T,scene){
  const group=new T.Group();group.name='Touch cues';scene.add(group);
  const ringGeo=new T.TorusGeometry(1,.085,8,40),dotGeo=new T.SphereGeometry(.2,14,10);
  const list=[],p=new T.Vector3();
  function add(id,radius=.11){
    const mat=new T.MeshBasicMaterial({color:new T.Color(2.6,1.9,.55),transparent:true,opacity:.95,depthTest:false,depthWrite:false,toneMapped:false});
    const mat2=mat.clone();
    const ring=new T.Mesh(ringGeo,mat),wave=new T.Mesh(ringGeo,mat2),dot=new T.Mesh(dotGeo,mat);
    const g=new T.Group();g.add(ring,wave,dot);g.visible=false;g.renderOrder=900;
    g.traverse(o=>{o.layers.set(1);o.renderOrder=900;o.frustumCulled=false});
    group.add(g);
    const cue={id,g,wave,mat2,r:radius,pos:new T.Vector3(),on:false,sx:0,sy:0,seen:false};
    list.push(cue);return cue;
  }
  function update(t,camera,w,h){
    for(const c of list){
      c.g.visible=c.on;if(!c.on)continue;
      c.g.position.copy(c.pos);c.g.quaternion.copy(camera.quaternion);
      const dist=camera.position.distanceTo(c.pos);
      // Never smaller than a fingertip on screen.
      const r=Math.max(c.r,dist*.022*Math.tan(camera.fov*Math.PI/360)/.32);
      const beat=.5+.5*Math.sin(t*5.2);
      c.g.scale.setScalar(r*(.92+.14*beat));
      const u=(t*.9)%1;c.wave.scale.setScalar(1+1.5*u);c.mat2.opacity=.8*(1-u);
      p.copy(c.pos).project(camera);
      c.seen=p.z<1&&Math.abs(p.x)<1.05&&Math.abs(p.y)<1.05;
      c.sx=(p.x*.5+.5)*w;c.sy=(.5-p.y*.5)*h;
    }
  }
  function pick(x,y,reach=74){
    let best=null,bd=reach;
    for(const c of list){if(!c.on||!c.seen)continue;const d=Math.hypot(c.sx-x,c.sy-y);if(d<bd){bd=d;best=c}}
    return best;
  }
  return {add,update,pick,list,group};
};

/* ---------- light motes: sparks, dust in sunlight, fireflies, fireworks ---------- */
Farm.makeMotes=function(T,scene,max=600,layer=0){
  const geo=new T.OctahedronGeometry(1,0);
  const mat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const mesh=new T.InstancedMesh(geo,mat,max);mesh.name='Light motes';mesh.frustumCulled=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(max*3),3);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.layers.set(layer);mesh.renderOrder=700;scene.add(mesh);
  const pool=[];
  function spawn(o){
    if(pool.length>=max)return null;
    const m={x:0,y:0,z:0,vx:0,vy:0,vz:0,g:0,drag:0,life:1,age:0,size:.02,r:1,gr:1,b:1,twinkle:0,rate:3,phase:Math.random()*TAU,fadeIn:.05,floor:-1e9,wander:0,ox:0,oz:0,grow:0};
    Object.assign(m,o);pool.push(m);return m;
  }
  function burst(x,y,z,n,o={}){
    const speed=o.speed??1,up=o.up??0;
    for(let i=0;i<n;i++){
      const a=Math.random()*TAU,c=Math.random()*2-1,q=Math.sqrt(1-c*c),v=speed*(o.shell?(.86+.14*Math.random()):Math.pow(Math.random(),.5));
      spawn(Object.assign({x,y,z,vx:Math.cos(a)*q*v,vy:c*v+up,vz:Math.sin(a)*q*v},o.each||{},{life:(o.life??1)*(.6+.4*Math.random())}));
    }
  }
  const a=mesh.instanceMatrix.array,c=mesh.instanceColor.array;
  function update(dt,t,ox=0,oz=0){
    let n=0;
    for(let i=0;i<pool.length;){
      const m=pool[i];m.age+=dt;
      if(m.age>=m.life){pool[i]=pool[pool.length-1];pool.pop();continue}
      const k=Math.exp(-m.drag*dt);
      m.vx*=k;m.vy=m.vy*k-m.g*dt;m.vz*=k;
      if(m.wander){m.vx+=m.wander*Math.sin(t*1.3+m.phase*3)*dt;m.vz+=m.wander*Math.cos(t*1.1+m.phase*5)*dt;m.vy+=m.wander*.5*Math.sin(t*.9+m.phase)*dt}
      m.x+=m.vx*dt;m.y+=m.vy*dt;m.z+=m.vz*dt;
      if(m.y<m.floor){m.y=m.floor;m.vy=Math.abs(m.vy)*.3}
      const u=m.age/m.life,fade=Math.min(1,m.age/m.fadeIn)*(1-u*u*u);
      const tw=m.twinkle?(1-m.twinkle)+m.twinkle*Math.max(0,Math.sin(t*m.rate+m.phase)):1;
      const s=m.size*(1+m.grow*u),e=fade*tw,p=n*16;
      a[p]=s;a[p+1]=0;a[p+2]=0;a[p+3]=0;a[p+4]=0;a[p+5]=s;a[p+6]=0;a[p+7]=0;a[p+8]=0;a[p+9]=0;a[p+10]=s;a[p+11]=0;
      a[p+12]=m.x+(m.field?ox:0);a[p+13]=m.y;a[p+14]=m.z+(m.field?oz:0);a[p+15]=1;
      c[n*3]=m.r*e;c[n*3+1]=m.gr*e;c[n*3+2]=m.b*e;
      n++;i++;
    }
    mesh.count=n;
    if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true}
  }
  return {mesh,spawn,burst,update,get count(){return pool.length},clear(){pool.length=0}};
};

/* ---------- the finish line: a rope across the plot with pennants and one marker per lane ---------- */
Farm.makeRope=function(T,opt){
  const half=opt.half,H=opt.height||3.9,sag=opt.sag||.55,kind=opt.kind||'pinwheel';
  const group=new T.Group();group.name='Finish rope';
  const std=(c,r=.7,m=0,extra={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:r,metalness:m},extra));
  const ropeY=x=>H-sag*(1-(x/half)*(x/half));
  // bamboo poles with nodes
  const bamboo=std(0xb9b56a,.55);const node=std(0x8c8a4c,.6);
  for(const s of [-1,1]){
    const pole=new T.Mesh(new T.CylinderGeometry(.032,.046,H+.75,10),bamboo);pole.position.set(s*half,(H+.75)/2-.35,0);group.add(pole);
    for(let j=1;j<8;j++){const n=new T.Mesh(new T.TorusGeometry(.04-.0016*j,.006,5,10),node);n.rotation.x=Math.PI/2;n.position.set(s*half,j*.55-.2,0);group.add(n)}
    const stay=new T.Mesh(new T.CylinderGeometry(.006,.006,2.4,5),std(0x6a5a42,.8));
    stay.position.set(s*(half+.55),1.02,0);stay.rotation.z=s*.5;group.add(stay);
  }
  const pts=[];for(let i=0;i<=40;i++){const x=-half+2*half*i/40;pts.push(new T.Vector3(x,ropeY(x),0))}
  const rope=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),80,.011,6,false),std(0xd9c9a2,.85));group.add(rope);
  // pennants: real cloth triangles hinged on the rope
  const pg=new T.BufferGeometry();
  pg.setAttribute('position',new T.Float32BufferAttribute([-.11,0,0,.11,0,0,0,-.3,0, .11,0,0,-.11,0,0,0,-.3,0],3));
  pg.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,.3,1, 0,0,-1,0,0,-1,0,.3,-1],3));
  const slots=[];const gapX=opt.markers.map(x=>x);
  for(let x=-half+.5;x<half-.3;x+=.36){if(gapX.some(g=>Math.abs(g-x)<.3))continue;slots.push(x)}
  const cloth=std(0xffffff,.8,0,{side:T.DoubleSide});
  const pennants=new T.InstancedMesh(pg,cloth,slots.length);pennants.frustumCulled=false;
  const colors=kind==='lantern'?[0xd8402f,0xf3ead7]:[0xd8402f,0xf3ead7,0xe8b52e,0x2f6fb8,0xf3ead7,0x3d9a5c];
  const col=new T.Color();slots.forEach((x,i)=>pennants.setColorAt(i,col.setHex(colors[i%colors.length])));
  pennants.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(pennants);
  const dummy=new T.Object3D();
  // markers
  const markers=[];
  function pinwheel(i,hue){
    const g=new T.Group(),wheel=new T.Group();
    const stick=new T.Mesh(new T.CylinderGeometry(.008,.008,.5,6),std(0x7a6a4a,.8));stick.position.y=-.25;g.add(stick);
    const pos=[],colr=[],c1=new T.Color().setHSL(hue,.92,.5),c2=new T.Color().setHSL((hue+.07)%1,.8,.72),R=.3;
    for(let k=0;k<6;k++){
      const a=k*TAU/6,a1=a+TAU/6*.98,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(a1),sb=Math.sin(a1);
      // each vane: centre → outer corner → curled tip brought forward to the hub
      const P0=[0,0,0],P1=[R*ca,R*sa,0],P2=[R*.62*cb,R*.62*sb,.1],P3=[.035*cb,.035*sb,.12];
      for(const tri of [[P0,P1,P2],[P0,P2,P3]])for(const q of tri){pos.push(...q);const c=q===P1||q===P0?c1:c2;colr.push(c.r,c.g,c.b)}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(colr,3));geo.computeVertexNormals();
    wheel.add(new T.Mesh(geo,std(0xffffff,.62,0,{vertexColors:true,side:T.DoubleSide})));
    const hub=new T.Mesh(new T.SphereGeometry(.03,10,8),std(0xf4d35e,.4,.3));hub.position.z=.13;wheel.add(hub);
    wheel.position.set(0,-.5,.03);g.add(wheel);
    return {g,wheel,spin:0,angle:Math.random()*TAU,lit:0,kick:0};
  }
  function lantern(i){
    const g=new T.Group();
    const cord=new T.Mesh(new T.CylinderGeometry(.004,.004,.34,5),std(0x3a2c22,.8));cord.position.y=-.17;g.add(cord);
    const prof=[];for(let j=0;j<=14;j++){const u=j/14,y=-.19+.38*u,r=.035+.125*Math.pow(Math.sin(Math.PI*u),.62);prof.push(new T.Vector2(r*(1+.035*Math.cos(u*TAU*7)),y))}
    const paper=new T.MeshStandardMaterial({color:0xf2e2c4,roughness:.85,emissive:new T.Color(1,.42,.1),emissiveIntensity:0});
    const body=new T.Mesh(new T.LatheGeometry(prof,22),paper);body.position.y=-.55;g.add(body);
    const capM=std(0x1d1714,.5);
    for(const y of [-.35,-.75]){const cap=new T.Mesh(new T.CylinderGeometry(.045,.045,.03,14),capM);cap.position.y=y;g.add(cap)}
    const tassel=new T.Mesh(new T.ConeGeometry(.02,.12,6),std(0xc6382c,.8));tassel.position.y=-.83;tassel.rotation.x=Math.PI;g.add(tassel);
    return {g,paper,lit:0,glow:0,spin:0,angle:0,kick:0};
  }
  opt.markers.forEach((x,i)=>{
    const m=kind==='lantern'?lantern(i):pinwheel(i,(i*.143+.02)%1);
    m.x=x;m.g.position.set(x,ropeY(x),0);group.add(m.g);markers.push(m);
  });
  function setLit(i,v){if(markers[i])markers[i].lit=v?1:0}
  function kick(i){if(markers[i])markers[i].kick=1}
  function update(t,dt,wind=.5){
    slots.forEach((x,i)=>{
      const gust=wind*(.55+.45*Math.sin(t*2.3+x*1.7)+.25*Math.sin(t*5.1+x*4.3));
      dummy.position.set(x,ropeY(x)-.012,0);dummy.rotation.set(.18+.75*gust+.12*Math.sin(t*9+x*7)*wind,0,.06*Math.sin(t*3+x));
      dummy.updateMatrix();pennants.setMatrixAt(i,dummy.matrix);
    });
    pennants.instanceMatrix.needsUpdate=true;
    for(const m of markers){
      m.kick=Math.max(0,m.kick-dt*.7);
      if(kind==='lantern'){
        m.glow+=(m.lit-m.glow)*Math.min(1,dt*2.5);
        const flick=.9+.1*Math.sin(t*7+m.x*3)+.05*Math.sin(t*23+m.x);
        m.paper.emissiveIntensity=m.glow*(3.3*flick)+m.kick*2;
        m.g.rotation.z=.07*Math.sin(t*1.3+m.x)*(.4+wind)+.3*m.kick*Math.sin(t*14);
        m.g.rotation.x=.05*Math.sin(t*1.7+m.x*2)*(.4+wind);
      }else{
        const gust=.7+.3*Math.sin(t*1.9+m.x*1.3);
        const target=m.lit?(8.5*gust*(.6+.8*wind)):.25*wind*Math.max(0,Math.sin(t*.7+m.x));
        m.spin+=(target+26*m.kick-m.spin)*Math.min(1,dt*(m.lit?1.6:3));
        m.angle+=m.spin*dt;m.wheel.rotation.z=m.angle;
        m.g.rotation.x=.1*Math.sin(t*1.6+m.x)*(.3+wind);
      }
    }
  }
  const w=new T.Vector3();
  function markerWorld(i,out){const m=markers[i];w.set(0,kind==='lantern'?-.55:-.5,0);return (out||new T.Vector3()).copy(w).applyMatrix4(m.g.matrixWorld)}
  update(0,0,.4);
  return {group,markers,setLit,kick,update,markerWorld,ropeY};
};

/* ---------- egrets: fly in, land on worked ground, walk, peck, flee the machine ---------- */
Farm.makeEgrets=function(T,opt){
  const group=new T.Group();group.name='Egrets';
  const white=new T.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:0,vertexColors:true,envMapIntensity:opt.env??.9});
  const shadowMat=new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:opt.shadow??.32,depthWrite:false,vertexColors:true});
  function tinted(g,r,gr,b){const n=g.attributes.position.count,c=new Float32Array(n*3);for(let i=0;i<n;i++){c[i*3]=r;c[i*3+1]=gr;c[i*3+2]=b}g.setAttribute('color',new T.BufferAttribute(c,3));return g}
  function merge(list){
    let n=0,ni=0;for(const g of list){n+=g.attributes.position.count;ni+=g.index.count}
    const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3),I=new Uint16Array(ni);let o=0,oi=0;
    for(const g of list){
      P.set(g.attributes.position.array,o*3);N.set(g.attributes.normal.array,o*3);C.set(g.attributes.color.array,o*3);
      for(let i=0;i<g.index.count;i++)I[oi+i]=g.index.array[i]+o;
      o+=g.attributes.position.count;oi+=g.index.count;
    }
    const m=new T.BufferGeometry();m.setAttribute('position',new T.BufferAttribute(P,3));m.setAttribute('normal',new T.BufferAttribute(N,3));m.setAttribute('color',new T.BufferAttribute(C,3));m.setIndex(new T.BufferAttribute(I,1));return m;
  }
  const part=(g,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0)=>{g=g.clone();g.scale(sx,sy,sz);if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);g.translate(x,y,z);return g};
  const sph=new T.SphereGeometry(1,16,12),cylU=new T.CylinderGeometry(1,1,1,8).translate(0,.5,0),cone=new T.ConeGeometry(1,1,8).translate(0,.5,0);
  const W=[1,1,1],DK=[.1,.1,.11],YL=[1,.72,.12];
  // Bird faces +Z. Parts are modelled around their own joint.
  const torsoG=merge([
    tinted(part(sph,.105,.1,.2,0,0,0,-.3),...W),
    tinted(part(sph,.07,.06,.13,0,.05,.13,-.75),...W),
    tinted(part(cone,.07,.2,.03,0,-.01,-.15,-1.75),.95,.95,.95)]);
  const neckG=tinted(new T.CylinderGeometry(.022,.03,.21,8).translate(0,.105,0),...W);
  const neck2G=tinted(new T.CylinderGeometry(.018,.022,.2,8).translate(0,.1,0),...W);
  const headG=merge([
    tinted(part(sph,.03,.03,.05,0,0,.018),...W),
    tinted(part(cone,.014,.125,.012,0,0,.05,Math.PI/2),...YL),
    tinted(part(sph,.006,.006,.006,.024,.008,.035),...DK),tinted(part(sph,.006,.006,.006,-.024,.008,.035),...DK)]);
  const thighG=tinted(new T.CylinderGeometry(.011,.017,.2,6).translate(0,-.1,0),.2,.2,.2);
  const shankG=merge([
    tinted(new T.CylinderGeometry(.008,.01,.26,6).translate(0,-.13,0),...DK),
    tinted(part(sph,.03,.006,.05,0,-.26,.03),.75,.68,.2)]);
  const wingG=(()=>{const g=new T.SphereGeometry(1,14,8);g.scale(.3,.016,.13);g.translate(.3,0,-.02);
    const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);p.setZ(i,p.getZ(i)-.1*x*x/.36);p.setY(i,p.getY(i)+.02*Math.sin(x*5))}
    g.computeVertexNormals();return tinted(g,...W)})();
  const wingL=wingG.clone();wingL.scale(-1,1,1);{const ix=wingL.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+1];ix[i+1]=t}wingL.computeVertexNormals()}
  const blobG=(()=>{const g=new T.CircleGeometry(1,18);const n=g.attributes.position.count,c=new Float32Array(n*3);for(let i=0;i<n;i++){const k=i?0:1;c[i*3]=c[i*3+1]=c[i*3+2]=k}g.setAttribute('color',new T.BufferAttribute(c,3));g.rotateX(-Math.PI/2);return g})();
  // The blob darkens with vertex colour as alpha is uniform: use multiply-like subtractive look.
  shadowMat.blending=T.CustomBlending;shadowMat.blendEquation=T.AddEquation;shadowMat.blendSrc=T.ZeroFactor;shadowMat.blendDst=T.OneMinusSrcColorFactor;
  shadowMat.color.setScalar(opt.shadow??.32);
  const birds=[];
  function make(){
    const root=new T.Group(),body=new T.Group();root.add(body);
    const M=(g,par,x,y,z)=>{const m=new T.Mesh(g,white);m.position.set(x,y,z);par.add(m);return m};
    M(torsoG,body,0,0,0);
    const neck=new T.Group();neck.position.set(0,.085,.16);body.add(neck);M(neckG,neck,0,0,0);
    const neck2=new T.Group();neck2.position.set(0,.2,0);neck.add(neck2);M(neck2G,neck2,0,0,0);
    const head=new T.Group();head.position.set(0,.2,0);neck2.add(head);M(headG,head,0,0,0);
    const legs=[-1,1].map(s=>{const hip=new T.Group();hip.position.set(s*.045,-.07,-.01);body.add(hip);M(thighG,hip,0,0,0);
      const knee=new T.Group();knee.position.set(0,-.2,0);hip.add(knee);M(shankG,knee,0,0,0);return {hip,knee}});
    const wings=[-1,1].map(s=>{const w=new T.Group();w.position.set(s*.07,.06,.05);body.add(w);M(s>0?wingG:wingL,w,0,0,0);return w});
    const blob=new T.Mesh(blobG,shadowMat);blob.renderOrder=5;root.add(blob);
    root.visible=false;group.add(root);
    const b={root,body,neck,neck2,head,legs,wings,blob,state:'away',x:0,y:0,z:0,h:0,yaw:0,t:0,phase:Math.random()*TAU,
      tx:0,tz:0,from:new T.Vector3(),ctrl:new T.Vector3(),to:new T.Vector3(),dur:1,next:'idle',pecks:0,walk:0,open:0,flapT:0,pose:{}};
    birds.push(b);return b;
  }
  const count=opt.count||8;for(let i=0;i<count;i++)make();
  const groundY=opt.ground||(()=>0),standH=.46;
  const v=new T.Vector3();
  function flyTo(b,x,z,next='idle',fromFar=false){
    b.to.set(x,groundY(x,z)+standH,z);
    if(fromFar){
      const side=Math.random()<.5?-1:1;
      b.from.set(x+side*(22+10*Math.random()),9+5*Math.random(),z-18-14*Math.random());
      b.root.visible=true;
    }else b.from.set(b.x,b.y,b.z);
    const d=b.from.distanceTo(b.to);
    b.ctrl.copy(b.from).lerp(b.to,.55);b.ctrl.y=Math.max(b.from.y,b.to.y)+Math.min(3.2,.9+d*.16);
    b.dur=Math.max(.9,d/(fromFar?7.5:5.2));b.t=0;b.state='fly';b.next=next;
  }
  function land(x,z){const b=birds.find(q=>q.state==='away');if(!b)return null;flyTo(b,x,z,'idle',true);return b}
  function leave(b){
    b.to.set(b.x+(Math.random()<.5?-30:30),12,b.z-30);b.from.set(b.x,b.y,b.z);
    b.ctrl.copy(b.from).lerp(b.to,.4);b.ctrl.y=7;b.dur=5;b.t=0;b.state='fly';b.next='away';
  }
  function startle(b){
    if(b.state==='fly'||b.state==='away')return;
    b.state='hop';b.t=0;b.vy=2.6;Farm.sfx.egret();Farm.sfx.flap();
  }
  function setPose(b,dt,P){
    const k=Math.min(1,dt*(P.rate||9)),q=b.pose;
    for(const key in P){if(key==='rate')continue;q[key]=q[key]===undefined?P[key]:q[key]+(P[key]-q[key])*k}
    b.body.rotation.x=q.pitch;b.neck.rotation.x=q.n1;b.neck2.rotation.x=q.n2;b.head.rotation.x=q.hd;
    b.legs[0].hip.rotation.x=q.hl;b.legs[0].knee.rotation.x=q.kl;b.legs[1].hip.rotation.x=q.hr;b.legs[1].knee.rotation.x=q.kr;
  }
  function update(dt,t){
    for(const b of birds){
      if(b.state==='away'){b.root.visible=false;continue}
      b.t+=dt;let open=0,flap=0;
      if(b.state==='fly'){
        const u=Math.min(1,b.t/b.dur),e=u*u*(3-2*u),a=1-e;
        const px=b.x,pz=b.z;
        b.x=a*a*b.from.x+2*a*e*b.ctrl.x+e*e*b.to.x;b.y=a*a*b.from.y+2*a*e*b.ctrl.y+e*e*b.to.y;b.z=a*a*b.from.z+2*a*e*b.ctrl.z+e*e*b.to.z;
        if(Math.hypot(b.x-px,b.z-pz)>1e-4)b.yaw=Math.atan2(b.x-px,b.z-pz);
        const landing=smooth((u-.8)/.2);
        open=1;flap=1-.35*smooth((u-.25)/.3)*(1-landing);
        setPose(b,dt,{pitch:mix(.25,-.45,landing),n1:mix(-1.05,.25,landing),n2:mix(1.5,.1,landing),hd:mix(-.3,.1,landing),hl:mix(1.45,.1,landing),kl:mix(.1,.25,landing),hr:mix(1.45,.1,landing),kr:mix(.1,.25,landing),rate:6});
        if(u>=1){
          if(b.next==='away'){b.state='away';b.root.visible=false;continue}
          b.state='idle';b.t=0;b.wait=.6+Math.random();b.y=b.to.y;
          if(opt.onLand)opt.onLand(b);
        }
      }else{
        const gy=groundY(b.x,b.z)+standH;
        if(b.state==='hop'){
          b.vy-=7*dt;b.y+=b.vy*dt;open=1;flap=1;
          setPose(b,dt,{pitch:-.2,n1:.5,n2:-.4,hd:0,hl:.5,kl:.3,hr:.5,kr:.3,rate:12});
          if(b.y<=gy&&b.vy<0){b.y=gy;b.state='idle';b.t=0;b.wait=.5;if(opt.onLand)opt.onLand(b)}
        }else{
          b.y+=(gy-b.y)*Math.min(1,dt*10);
          const danger=opt.danger?opt.danger(b.x,b.z):0;
          if(danger){
            const p=opt.area?opt.area(b):null;
            if(p){flyTo(b,p.x,p.z);Farm.sfx.flap();continue}
            leave(b);Farm.sfx.flap();continue;
          }
          if(b.state==='idle'){
            setPose(b,dt,{pitch:0,n1:.42+.04*Math.sin(t*1.3+b.phase),n2:-.3,hd:-.1+.12*Math.sin(t*.7+b.phase*2),hl:0,kl:0,hr:0,kr:0,rate:6});
            if(b.t>b.wait){
              const p=opt.area?opt.area(b):null;
              if(p&&Math.hypot(p.x-b.x,p.z-b.z)>6){flyTo(b,p.x,p.z)}
              else if(p){b.tx=p.x;b.tz=p.z;b.state='walk';b.t=0}
              else{b.t=0;b.wait=1+Math.random()*2}
            }
          }else if(b.state==='walk'){
            const dx=b.tx-b.x,dz=b.tz-b.z,d=Math.hypot(dx,dz);
            const want=Math.atan2(dx,dz);let dy=want-b.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));b.yaw+=dy*Math.min(1,dt*5);
            const sp=.42;b.x+=Math.sin(b.yaw)*sp*dt;b.z+=Math.cos(b.yaw)*sp*dt;b.walk+=dt*5.2;
            const s=Math.sin(b.walk),c=Math.cos(b.walk);
            setPose(b,dt,{pitch:.06,n1:.5+.16*Math.sin(b.walk*2),n2:-.36-.1*Math.sin(b.walk*2),hd:-.08,hl:.5*s,kl:Math.max(0,-.9*c)*(s>0?0:1)+.05,hr:-.5*s,kr:Math.max(0,.9*c)*(s<0?0:1)+.05,rate:14});
            if(opt.onStep&&Math.floor(b.walk/Math.PI)!==Math.floor((b.walk-dt*5.2)/Math.PI))opt.onStep(b);
            if(d<.12||b.t>9){b.state='peck';b.t=0;b.pecks=1+Math.floor(Math.random()*3)}
          }else if(b.state==='peck'){
            const cyc=b.t%.9,down=cyc<.34?smooth(cyc/.22):1-smooth((cyc-.34)/.3);
            setPose(b,dt,{pitch:.62*down,n1:.42+.95*down,n2:-.3+.75*down,hd:-.1+.5*down,hl:-.3*down,kl:.25*down,hr:-.3*down,kr:.25*down,rate:22});
            if(cyc<.34&&cyc+dt>=.34&&opt.onPeck)opt.onPeck(b);
            if(b.t>.9*b.pecks){b.state='idle';b.t=0;b.wait=.8+2.4*Math.random()}
          }
        }
      }
      // wings
      b.open+=(open-b.open)*Math.min(1,dt*8);
      b.flapT+=dt*(17+3*flap);
      const fl=b.open*(.25+.75*flap)*Math.sin(b.flapT)*.82+b.open*.1;
      for(let i=0;i<2;i++){const s=i?1:-1,w=b.wings[i];
        w.rotation.set(0,s*mix(-1.42,-.08,b.open),s*mix(-.2,fl,b.open));
        w.scale.setScalar(mix(.62,1.25,b.open))}
      b.root.position.set(b.x,b.y,b.z);b.root.rotation.y=b.yaw;
      const lift=Math.max(0,b.y-groundY(b.x,b.z)-standH);
      b.blob.position.y=-(b.y-groundY(b.x,b.z))+.012;b.blob.scale.setScalar(.2+.1*Math.min(4,lift));
      b.blob.visible=lift<6;
    }
  }
  function nearest(x,y,camera,w,h,reach=70){
    let best=null,bd=reach;
    for(const b of birds){
      if(b.state==='away')continue;
      v.set(0,.12,0).applyMatrix4(b.body.matrixWorld).project(camera);if(v.z>1)continue;
      const d=Math.hypot((v.x*.5+.5)*w-x,(.5-v.y*.5)*h-y);if(d<bd){bd=d;best=b}
    }
    return best;
  }
  return {group,birds,land,leave,startle,update,nearest,flyTo,active:()=>birds.filter(b=>b.state!=='away').length};
};

/* ---------- frogs for the paddy: sit in the shallows, croak rings, hop when touched ---------- */
Farm.makeFrogs=function(T,opt){
  const group=new T.Group();group.name='Frogs';
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.42,metalness:0,vertexColors:true});
  const sph=new T.SphereGeometry(1,12,9);
  function colored(g,c){const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c[0];a[i*3+1]=c[1];a[i*3+2]=c[2]}g.setAttribute('color',new T.BufferAttribute(a,3));return g}
  const P=(sx,sy,sz,x,y,z,c)=>{const g=sph.clone();g.scale(sx,sy,sz);g.translate(x,y,z);return colored(g,c)};
  const G=[.24,.5,.12],L=[.36,.62,.2],E=[.05,.05,.04],B=[.72,.74,.5];
  const parts=[P(.034,.024,.045,0,.02,0,G),P(.027,.02,.026,0,.03,.036,L),P(.03,.014,.036,0,.008,.004,B),
    P(.0095,.0095,.0095,.017,.047,.042,E),P(.0095,.0095,.0095,-.017,.047,.042,E),
    P(.014,.012,.032,.036,.008,-.028,G),P(.014,.012,.032,-.036,.008,-.028,G),P(.008,.008,.016,.022,.006,.045,L),P(.008,.008,.016,-.022,.006,.045,L)];
  let n=0,ni=0;for(const g of parts){n+=g.attributes.position.count;ni+=g.index.count}
  const Pp=new Float32Array(n*3),Nn=new Float32Array(n*3),Cc=new Float32Array(n*3),Ii=new Uint16Array(ni);let o=0,oi=0;
  for(const g of parts){Pp.set(g.attributes.position.array,o*3);Nn.set(g.attributes.normal.array,o*3);Cc.set(g.attributes.color.array,o*3);for(let i=0;i<g.index.count;i++)Ii[oi+i]=g.index.array[i]+o;o+=g.attributes.position.count;oi+=g.index.count}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(Pp,3));geo.setAttribute('normal',new T.BufferAttribute(Nn,3));geo.setAttribute('color',new T.BufferAttribute(Cc,3));geo.setIndex(new T.BufferAttribute(Ii,1));
  const frogs=[],scale=opt.scale||1.7,v=new T.Vector3();
  for(let i=0;i<(opt.count||6);i++){
    const m=new T.Mesh(geo,mat);m.scale.setScalar(scale);m.visible=false;group.add(m);
    frogs.push({m,x:0,z:0,y:0,yaw:Math.random()*TAU,state:'away',t:0,wait:2+4*Math.random(),vx:0,vz:0,vy:0,hops:0});
  }
  const water=opt.waterY??-.012;
  function place(x,z){const f=frogs.find(q=>q.state==='away');if(!f)return null;f.x=x;f.z=z;f.y=water;f.state='sit';f.t=0;f.m.visible=true;return f}
  function hop(f,hops=1,ax=null,az=null){
    if(f.state==='away')return;
    if(ax!==null)f.yaw=Math.atan2(ax,az);else f.yaw+=(Math.random()-.5)*2.2;
    const sp=1.5+.6*Math.random();f.vx=Math.sin(f.yaw)*sp;f.vz=Math.cos(f.yaw)*sp;f.vy=2.1;f.state='hop';f.hops=hops;
    if(opt.onSplash)opt.onSplash(f.x,f.z,.5);
  }
  function update(dt,t){
    for(const f of frogs){
      if(f.state==='away'){f.m.visible=false;continue}
      f.t+=dt;
      if(f.state==='sit'){
        const breathe=1+.06*Math.sin(t*4+f.x);f.m.scale.set(scale,scale*breathe,scale);
        f.y=water+.004*Math.sin(t*1.7+f.z);
        const away=opt.danger?opt.danger(f.x,f.z):null;
        if(away){hop(f,2,away.x,away.z)}
        else if(f.t>f.wait){
          f.t=0;f.wait=3+6*Math.random();
          if(Math.random()<.6){if(opt.onCroak)opt.onCroak(f)}else hop(f,1);
        }
      }else if(f.state==='hop'){
        f.vy-=9.8*dt;f.x+=f.vx*dt;f.z+=f.vz*dt;f.y+=f.vy*dt;
        if(opt.bounds){const b=opt.bounds;if(f.x<b.x0||f.x>b.x1){f.vx*=-1;f.x=clamp(f.x,b.x0,b.x1);f.yaw=Math.atan2(f.vx,f.vz)}if(f.z<b.z0||f.z>b.z1){f.vz*=-1;f.z=clamp(f.z,b.z0,b.z1);f.yaw=Math.atan2(f.vx,f.vz)}}
        f.m.rotation.x=-.5*clamp(f.vy/2.1,-1,1);
        if(f.y<=water&&f.vy<0){
          f.y=water;f.m.rotation.x=0;
          if(opt.onSplash)opt.onSplash(f.x,f.z,.7);
          if(--f.hops>0){f.vy=2.1}else{f.state='sit';f.t=0;f.wait=2+5*Math.random()}
        }
      }
      f.m.position.set(f.x,f.y,f.z);f.m.rotation.y=f.yaw;
    }
  }
  function nearest(x,y,camera,w,h,reach=64){
    let best=null,bd=reach;
    for(const f of frogs){if(f.state==='away')continue;v.set(f.x,f.y+.04,f.z).applyMatrix4(group.matrixWorld).project(camera);if(v.z>1)continue;
      const d=Math.hypot((v.x*.5+.5)*w-x,(.5-v.y*.5)*h-y);if(d<bd){bd=d;best=f}}
    return best;
  }
  return {group,frogs,place,hop,update,nearest};
};
})();
