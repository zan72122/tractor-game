/* Farm day · the paddy at sunset. Built on Scene B (tractor, wing harrow, water and sky are the original modules).
   Game layer: couple the harrow, open its wings, level six lanes; a lantern lights for every finished lane.
   When the whole paddy is level the sun goes down, the water is let in and becomes a mirror for the night. */
;(async function paddy(){
 'use strict';
 const T=THREE,F=window.Farm,$=id=>document.getElementById(id);
 const dom=document.body,canvas=$('game');
 const clamp=F.clamp,ease=F.smooth,mix=F.mix,pi=Math.PI;
 // ---- the plot: six lanes side by side, all driven toward the sun (-Z)
 const LANES=6,PITCH=5.24,END=12,GAP=2.6,BLADE=2.26,SPEED=1.25,ROPE=-(END+3.4),BACK=5.4;
 const laneX=i=>((LANES-1)/2-i)*PITCH;          // first lane by the right-hand levee, where the camera looks; finished water stays in view
 let save=F.store.load();
 if(F.query.has('new'))save=F.store.reset();
 // arriving from the field: the day carries over even where nothing can be stored
 if(F.query.has('day')&&!save.field.done){save.field.done=1;save.field.hitched=1;save.field.lanes=save.field.lanes.map(()=>1);F.store.save(save)}
 if(!save.field.done&&!F.query.has('stay')){location.replace('index.html');return}
 let canceled=false;
 function fault(error){console.error(error);dom.classList.add('fault');canceled=true}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fault('WebGL context lost')});
 canvas.addEventListener('webglcontextrestored',()=>location.reload(),{once:true});
 try{
 const scene=new T.Scene();
 const camera=new T.PerspectiveCamera(37,innerWidth/innerHeight,.034,460);
 camera.layers.enable(1);
 const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',stencil:false,depth:true,preserveDrawingBuffer:false});
 const SUN0=new T.Vector3(.038,.126,-1);
 const s={t:0,dt:0,distance:0,speed:0,lift:0,fold:1,rpm:0,sun:SUN0.clone().normalize(),quality:1,ptoTurns:0,
   px:laneX(0),doneBits:0,plot:[BLADE-END,BLADE],flood:0,night:0,glow:1,nightTint:new T.Vector3(1,1,1),landTint:new T.Vector3(1,1,1),noTrack:false,lively:false};
 const ws={};                                     // what the water is told (no contact while the harrow stands apart)
 const field=makeField(T,scene);
 const lowSun=new T.DirectionalLight(0xffa844,7.65);
 lowSun.target.position.set(0,1,.15);
 lowSun.position.copy(lowSun.target.position).addScaledVector(s.sun,13);
 scene.add(lowSun.target);
 lowSun.castShadow=true;
 const cast=lowSun.shadow, lens=cast.camera;
 cast.mapSize.set(1024,1024);
 Object.assign(lens,{left:-3.05,right:3.05,bottom:-1.67,top:2.22,near:8.4,far:17.75});
 lens.updateProjectionMatrix();
 cast.normalBias=.0045;cast.bias=-.00035;cast.radius=1.1;
 const skylight=new T.HemisphereLight(0xffefe2,0xe29b66,1.14);
 const waterBounce=new T.DirectionalLight(0xffe7da,1.29);
 waterBounce.position.set(2,3,4);
 const lanternLight=new T.PointLight(0xff9a48,0,0,2);lanternLight.position.set(0,3.1,-3.2);
 scene.add(lowSun,skylight,waterBounce,lanternLight);
 const skyDay=[skylight.color.clone(),skylight.groundColor.clone()],skyNight=[new T.Color(.30,.42,.80),new T.Color(.16,.2,.36)];
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.02;
 renderer.info.autoReset=false;
 const machine=makeMachine(T,scene),water=await makeWater(T,scene,renderer,camera);
 const sunset=makeSunset(T,renderer,scene,field);
 const part=n=>machine.root.getObjectByName(n);
 const harrow=machine.harrow,lower=part('lower links'),upper=part('top link'),ptoA=part('yellow guard'),ptoB=part('receiving sleeve'),feeds=part('hydraulic service loops');

 // ---- things that live in field metres: rope with lanterns, egrets, frogs
 const plot=new T.Group();plot.name='Plot';scene.add(plot);
 const rope=F.makeRope(T,{half:16.45,height:4.75,sag:1.25,kind:'lantern',markers:Array.from({length:LANES},(_,i)=>laneX(i))});
 rope.group.position.set(0,0,ROPE);plot.add(rope.group);
 const toMachine=(x,z,out)=>out.set(x-s.px,0,z+s.distance);
 const V1=new T.Vector3(),V2=new T.Vector3(),V3=new T.Vector3();
 const ripple=(x,z,v)=>water.splash(x-s.px,z+s.distance,Math.min(.85,v));
 function danger(x,z,pad=0){const dx=x-s.px,dz=z+s.distance;return Math.abs(dx)<3.5+pad&&dz>-4.6-pad&&dz<3.6+pad}
 function wetSpot(any){
   const done=[];for(let i=0;i<LANES;i++)if(save.paddy.lanes[i])done.push(i);
   for(let n=0;n<10;n++){
     let x,z;
     if(any||s.flood>.5){x=(Math.random()-.5)*30;z=mix(BLADE-END-5,BLADE+7,Math.random())}
     else if(done.length){x=laneX(done[Math.floor(Math.random()*done.length)])+(Math.random()-.5)*4.2;z=mix(BLADE-END+.6,BLADE-.6,Math.random())}
     else return null;
     if(!danger(x,z,.8))return {x,z};
   }
   return null;
 }
 const egrets=F.makeEgrets(T,{count:6,ground:()=>-.05,area:()=>wetSpot(false),danger:(x,z)=>danger(x,z),env:.55,shadow:.2,
   onLand:b=>{ripple(b.x,b.z,.6);F.sfx.plip()},onStep:b=>ripple(b.x,b.z,.22),onPeck:b=>{ripple(b.x+.2*Math.sin(b.yaw),b.z+.2*Math.cos(b.yaw),.4);if(Math.random()<.4)F.sfx.plip()}});
 plot.add(egrets.group);
 const frogs=F.makeFrogs(T,{count:7,scale:1.9,waterY:.004,bounds:{x0:-15.5,x1:15.5,z0:BLADE-END-9,z1:BLADE+9},
   danger:(x,z)=>danger(x,z,-.4)?{x:x-s.px||.3,z:z+s.distance-1}:null,
   onCroak:f=>{ripple(f.x,f.z,.5);croakAt(f)},onSplash:(x,z,v)=>{ripple(x,z,.8*v);F.sfx.plip()}});
 plot.add(frogs.group);
 function croakAt(f){toMachine(f.x,f.z,V1);if(V1.distanceTo(camera.position)<30)F.sfx.croak()}
 const cues=F.makeCues(T,scene),cueOf={};for(const id of ['pinL','pinR','top','pto','hose'])cueOf[id]=cues.add(id,.085);
 const motes=F.makeMotes(T,scene,1500);
 // linch pins for the lower links (own plain steel, the machine's baked materials stay untouched)
 const pinMat=new T.MeshStandardMaterial({color:0xc9c2b4,roughness:.32,metalness:.9});
 const pins=[-1,1].map(d=>{
   const g=new T.Group();
   const pin=new T.Mesh(new T.CylinderGeometry(.0075,.0075,.115,8),pinMat);
   const ring=new T.Mesh(new T.TorusGeometry(.021,.0042,6,16),pinMat);ring.position.y=.07;
   const head=new T.Mesh(new T.CylinderGeometry(.013,.013,.012,10),pinMat);head.position.y=.052;
   g.add(pin,ring,head);g.userData={d};harrow.add(g);return g;
 });
 // materials whose sky reflection has to dim with the evening
 const dimmed=[];
 function collect(root){root.traverse(o=>{const m=o.material;if(m&&m.isMeshStandardMaterial&&!dimmed.includes(m)){m.userData.env0=m.envMapIntensity;dimmed.push(m)}})}
 collect(machine.root);collect(plot);

 // ---- controls
 const go=$('go'),leverEl=$('lever'),handle=leverEl.querySelector('.ball'),foldEl=$('fold'),viewEl=$('view'),soundEl=$('sound'),newday=$('newday'),fade=$('fade');
 const wingL=foldEl.querySelector('.fl'),wingR=foldEl.querySelector('.fr');
 const setClass=(el,name,on)=>{if(el.classList.contains(name)!==on)el.classList.toggle(name,on)};
 const voice=makeAudio(soundEl);
 let soundOn=false,audioAsked=false;
 soundEl.addEventListener('farm-sound',e=>{soundOn=e.detail;F.sfx.set(soundOn)});
 window.addEventListener('pointerup',e=>{
   if(audioAsked)return;audioAsked=true;if(e.target===soundEl||soundEl.contains(e.target))return;
   F.sfx.unlock();if(!soundOn)soundEl.click();
 },true);
 F.holdButton(newday,1100,()=>{const n=F.store.reset();n.days=(save.days||0)+(save.paddy.done?1:0);F.store.save(n);fade.classList.add('on');setTimeout(()=>{location.href='index.html'},500)});
 const intent={drive:0,spread:false,targetLift:1};
 // ---- game state
 let phase='boot',phaseT=0,lane=0,free=true,backing=false,yaw=0,shake=0,userOver=false,detail=null,linkLift=0;
 const latch={pinL:0,pinR:0,top:0,pto:0,hose:0},goal={pinL:0,pinR:0,top:0,pto:0,hose:0},stageOf={pinL:0,pinR:0,top:1,pto:1,hose:2};
 let beepT=0,birdT=0,frogT=2,flyT=0,showT=0,showN=0,partyStep=0,backFrom=0,sunY=SUN0.y,wind=.5,lanternGlow=0;
 const rockets=[];
 const bits=()=>save.paddy.lanes.reduce((a,v,i)=>a|(v?1<<(LANES-1-i):0),0),doneCount=()=>save.paddy.lanes.reduce((a,b)=>a+(b?1:0),0);
 const persist=()=>F.store.save(save);
 const working=()=>phase==='lane'||phase==='laneEnd';
 function want(dir){if(leverEl.dataset.want!==dir){if(dir)leverEl.dataset.want=dir;else delete leverEl.dataset.want}}
 function goMode(mode,pressed){if(go.dataset.mode!==mode)go.dataset.mode=mode;go.setAttribute('aria-pressed',String(!!pressed))}
 function setDrive(v){intent.drive=v?1:0;if(working())goMode('go',intent.drive)}
 function pressGo(){
   if(phase==='approach'){backing=!backing;goMode('back',backing);return}
   if(working())setDrive(1-intent.drive);
 }
 go.addEventListener('click',pressGo);
 function changeFold(spread){
   if(!(phase==='spread'||working()))return;
   intent.spread=spread;foldEl.setAttribute('aria-pressed',String(!spread));F.sfx.tick();
 }
 foldEl.addEventListener('click',()=>changeFold(!intent.spread));
 function setLift(v){
   if(!working())return;
   intent.targetLift=clamp(v);
   if(intent.targetLift<.96&&!intent.spread)changeFold(true);
 }
 const settleLift=()=>{if(working())intent.targetLift=intent.targetLift<.5?0:1};
 let stick=null;
 leverEl.addEventListener('pointerdown',e=>{
   if(stick||!working())return;
   e.preventDefault();leverEl.setPointerCapture(e.pointerId);
   const r=leverEl.getBoundingClientRect();
   stick={id:e.pointerId,start:e.clientY,bottom:r.y+.76*r.height,span:r.height*.52,active:false};
 });
 leverEl.addEventListener('pointermove',e=>{
   if(!stick||stick.id!==e.pointerId)return;
   if(Math.abs(e.clientY-stick.start)>3||stick.active){stick.active=true;setLift((stick.bottom-e.clientY)/stick.span)}
 });
 leverEl.addEventListener('pointerup',e=>{
   if(stick&&stick.id===e.pointerId){
     if(!stick.active)setLift(intent.targetLift>.5?0:1);
     settleLift();stick=null;
   }
 });
 const clearStick=()=>{stick=null;settleLift()};
 leverEl.addEventListener('pointercancel',clearStick);
 leverEl.addEventListener('lostpointercapture',()=>{stick=null});
 viewEl.addEventListener('click',()=>{userOver=!userOver;viewEl.setAttribute('aria-pressed',String(userOver));detail=null;orbit.yaw=orbit.tilt=0;orbit.zoom=1});

 // ---- cameras: one orbit card, eased toward the shot the moment asks for
 const orbit={yaw:0,tilt:0,zoom:1};
 let card=null,shotName='';
 const look=new T.Vector3();
 function shot(){
   const a=camera.aspect,wide=clamp(1.34/a,1,2.1);
   const main={x:-.221,y:.446,z:2,yaw:-clamp(.371+(a-1.333)*.044,.347,.402),tilt:.082,r:6.89-.62*clamp(a-1.333,0,.36),fov:2*Math.atan(.308/Math.min(1.008,a/1.34))*180/pi,name:'main'};
   if(phase==='approach'||phase==='latch'){
     const g=Math.max(0,s.distance);
     return {x:0,y:.74,z:1.1+.5*g,yaw:.16+.1*Math.min(1,g),tilt:.86-.2*Math.min(1,g),r:(4.3+1.15*g)*wide,fov:40,name:'hitch'};
   }
   if(phase==='dusk'||phase==='night'){
     const u=ease(clamp((phaseT-1.5)/5));
     if(phase==='dusk'&&u<1e-4)return {...main,name:'dusk0'};
     return {x:7.5,y:1.9,z:-3,yaw:-.2,tilt:-.045,r:21*wide,fov:55,name:'night'};
   }
   if(phase==='back'||(userOver&&working()))
     return {x:-s.px*.92,y:0,z:s.distance+BLADE-END*.5-1.2,yaw:.0,tilt:.95,r:30*wide,fov:46,name:'over'};
   if(phase==='spread'||phase==='raise')return {x:0,y:.9,z:1.9,yaw:-.3,tilt:.3,r:7.4*wide,fov:42,name:'spread'};
   if(detail&&working()){
     const p=detail;return {x:clamp(p.x,-2.34,2.34),y:.13,z:2.23,yaw:clamp(p.x*.259,-.66,.66),tilt:.137,r:1.695,fov:45,name:'detail'};
   }
   return main;
 }
 function updateCamera(dt,dragging){
   const next=shot();
   if(next.name!==shotName){shotName=next.name;orbit.yaw=orbit.tilt=0;orbit.zoom=1}
   const free3=next.name==='night';
   next.yaw=clamp(next.yaw+orbit.yaw,-1.31,1.31);next.tilt=clamp(next.tilt+orbit.tilt,free3?-.12:-.24,1.23);next.r=clamp(next.r*orbit.zoom,1.04,44);
   if(!card)card={...next};
   const p=1-Math.exp(-dt*(dragging?22:next.name==='over'||next.name==='night'?2.4:5.2));
   for(const key of ['x','y','z','yaw','tilt','r','fov'])card[key]=mix(card[key],next[key],p);
   const span=card.r*Math.cos(card.tilt),up=s.lift*(next.name==='detail'?.525:next.name==='main'?.176:0);
   const rolling=Math.min(1,Math.abs(s.speed)*1.36);
   const sh=rolling*(.0024*Math.cos(s.t*11.7)+.00125*Math.sin(s.t*7.37))+shake*.012*Math.sin(s.t*83);
   look.set(card.x,card.y+up+sh,card.z);
   camera.position.set(look.x+Math.sin(card.yaw)*span,Math.max(.082,look.y+Math.sin(card.tilt)*card.r+sh),
     Math.max(card.tilt>.67?2.06:2.68,look.z+Math.cos(card.yaw)*span));
   camera.lookAt(look);camera.fov=card.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }

 // ---- touching the world
 const rays=new T.Raycaster(),uv=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),0),point=new T.Vector3();
 function project(nx,ny){const b=canvas.getBoundingClientRect();uv.set((nx-b.left)/b.width*2-1,1-2*(ny-b.top)/b.height);rays.setFromCamera(uv,camera)}
 function pick(x,y){
   project(x,y);
   const hit=rays.intersectObject(machine.root,true)[0];
   if(hit){let p=hit.object,h=false;while(p){if(p.userData.harrow)h=true;p=p.parent}return {kind:h?'tool':'cab',point:hit.point.clone()}}
   if(rays.ray.intersectPlane(plane,point)&&Math.abs(point.x+s.px)<15.8&&Math.abs(point.z)<22)return {kind:'water',point:point.clone()};
   return {kind:'background',dir:rays.ray.direction.clone()};
 }
 const fingers=new Map();let drag=null,zoom=null;
 const spacing=()=>{const [u,v]=[...fingers.values()];return Math.max(20,Math.hypot(u.x-v.x,u.y-v.y))};
 function resetTouch(){drag=null;zoom=null;fingers.clear();stick=null}
 canvas.addEventListener('pointerdown',e=>{
   if(fingers.size>=2)return;
   e.preventDefault();canvas.setPointerCapture(e.pointerId);
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(fingers.size===2){drag=null;zoom={start:spacing(),z:orbit.zoom};return}
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,mode:'',lift:s.lift,target:pick(e.clientX,e.clientY),yaw:orbit.yaw,tilt:orbit.tilt,t:performance.now(),d:s.distance};
 });
 canvas.addEventListener('pointermove',e=>{
   if(!fingers.has(e.pointerId))return;
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(zoom&&fingers.size===2){orbit.zoom=clamp(zoom.z*zoom.start/spacing(),.3,1.7);return}
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.mode&&Math.hypot(dx,dy)>5){
     const vertical=Math.abs(dy)>.79*Math.abs(dx);
     drag.mode=phase==='approach'&&drag.target.kind==='cab'&&vertical?'pull':drag.target.kind==='tool'&&vertical&&working()?'lift':'orbit';
   }
   if(drag.mode==='pull')s.distance=clamp(drag.d-dy*.008,0,GAP+.5);          // roll the tractor back by hand
   if(drag.mode==='lift')setLift(drag.lift-dy/clamp(innerHeight*.245,70,185));
   if(drag.mode==='orbit'){orbit.yaw=clamp(drag.yaw-dx*3.6/innerWidth,-1.4,1.4);orbit.tilt=clamp(drag.tilt-dy*2.1/innerHeight,-.9,1.1)}
 });
 canvas.addEventListener('pointerup',e=>{
   if(!fingers.delete(e.pointerId))return;
   if(drag&&drag.id===e.pointerId){
     if(!drag.mode&&performance.now()-drag.t<500)tap(e.clientX,e.clientY,drag.target);
     if(drag.mode==='lift')settleLift();
   }
   drag=null;zoom=null;
 });
 canvas.addEventListener('pointercancel',resetTouch);
 canvas.addEventListener('lostpointercapture',e=>{if(!fingers.has(e.pointerId))return;fingers.delete(e.pointerId);drag=null;zoom=null});
 window.addEventListener('blur',resetTouch);
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{e.preventDefault();orbit.zoom=clamp(orbit.zoom*Math.exp(e.deltaY*.0012),.3,1.7)},{passive:false});
 function sparkle(p,n=16,k=1){motes.burst(p.x,p.y,p.z,n,{speed:1.2*k,up:.5,life:.6,each:{g:3.5,drag:2.2,size:.011*k,r:3.4,gr:2.5,b:.9}})}
 function touchCue(id){
   if(phase==='latch'&&goal[id]===0&&cueOf[id].on){goal[id]=1;F.sfx.tick();return true}
   return false;
 }
 function tap(x,y,hit){
   const box=canvas.getBoundingClientRect(),cx=x-box.left,cy=y-box.top;
   const cue=cues.pick(cx,cy);
   if(cue&&touchCue(cue.id))return;
   const bird=egrets.nearest(cx,cy,camera,box.width,box.height);
   if(bird){egrets.startle(bird);ripple(bird.x,bird.z,.8);return}
   const frog=frogs.nearest(cx,cy,camera,box.width,box.height);
   if(frog){frogs.hop(frog,2);F.sfx.croak();return}
   for(let i=0;i<LANES;i++){
     rope.markerWorld(i,V1).project(camera);
     if(V1.z<1&&Math.hypot((V1.x*.5+.5)*box.width-cx,(.5-V1.y*.5)*box.height-cy)<54){rope.kick(i);F.sfx.chime(i);return}
   }
   if(hit.kind==='water'){water.splash(hit.point.x,hit.point.z,1.04);F.sfx.splash(.7);return}
   if(phase==='night'&&hit.kind==='background'&&hit.dir.y>.02){
     // a firework where the finger points, out beyond the far levee
     const d=hit.dir,k=46/Math.max(.25,Math.hypot(d.x,d.z));
     launch(camera.position.x+d.x*k,camera.position.z+d.z*k,clamp(camera.position.y+d.y*k,9,30));return;
   }
   if(hit.kind==='tool'&&working()){detail=detail?null:hit.point;return}
   if(hit.kind==='cab')pressGo();
   else detail=null;
 }

 // ---- fireworks and fireflies (points of light with real positions; the paddy mirrors them)
 const hueRGB=(h,k)=>{const c=new T.Color().setHSL(h,1,.56);return [c.r*k,c.g*k,c.b*k]};
 function launch(x,z,h,hue=Math.random()){rockets.push({x,z,y:.6,h,hue,v:17+h*.55});F.sfx.rise()}
 function burst(r){
   const [cr,cg,cb]=hueRGB(r.hue,7.5),[er,eg,eb]=hueRGB((r.hue+.08+.3*Math.random())%1,6);
   const big=.9+.5*Math.random();
   motes.burst(r.x,r.y,r.z,170,{speed:9.5*big,shell:true,life:2.2,each:{g:1.7,drag:1.55,size:.16,r:cr,gr:cg,b:cb,twinkle:.35,rate:22}});
   motes.burst(r.x,r.y,r.z,46,{speed:5.2*big,shell:true,life:1.7,each:{g:1.5,drag:1.6,size:.12,r:er,gr:eg,b:eb}});
   motes.burst(r.x,r.y,r.z,18,{speed:2.4,life:.5,each:{size:.3,r:7,gr:6,b:4.5,drag:3}});
   F.sfx.boom(.8);if(Math.random()<.5)F.sfx.crackle();
 }
 function fireworks(dt){
   for(let i=rockets.length-1;i>=0;i--){
     const r=rockets[i];r.v-=7.5*dt;r.y+=Math.max(4,r.v)*dt;
     motes.spawn({x:r.x+(Math.random()-.5)*.08,y:r.y,z:r.z,vy:-1.5,life:.45,size:.07,r:5,gr:3.2,b:1.2,drag:1});
     if(r.y>=r.h){burst(r);rockets.splice(i,1)}
   }
 }
 function fireflies(dt){
   if(s.night<.35)return;
   flyT-=dt;
   if(flyT<=0&&motes.count<1250){
     flyT=.09;
     const near=Math.random()<.6;
     motes.spawn({x:near?camera.position.x-7+Math.random()*16:-5+Math.random()*34,y:.25+Math.random()*1.5,z:near?camera.position.z-3-Math.random()*13:-20+Math.random()*30,
       vx:(Math.random()-.5)*.3,vy:(Math.random()-.5)*.12,vz:(Math.random()-.5)*.3,life:5+4*Math.random(),size:.026+.014*Math.random(),r:1.5,gr:2.9,b:.45,twinkle:.92,rate:1.6+2*Math.random(),wander:.45,fadeIn:1,drag:.4});
   }
 }

 // ---- phases
 function enter(p){
   phase=p;phaseT=0;
   const work=p==='lane'||p==='laneEnd';
   setClass(leverEl,'off',!work);setClass(foldEl,'off',!(work||p==='spread'));setClass(go,'off',!(work||p==='approach'));
   setClass(go,'cue',p==='approach');setClass(foldEl,'cue',p==='spread');setClass(viewEl,'off',!work);
   setClass(go,'gone',p==='dusk'||p==='night');setClass(leverEl,'gone',p==='dusk'||p==='night');setClass(foldEl,'gone',p==='dusk'||p==='night');
   setClass(newday,'cue',p==='night');
   want('');s.noTrack=false;
   if(p==='approach'){
     free=true;for(const k in latch)latch[k]=goal[k]=0;
     s.distance=GAP;s.speed=0;s.lift=linkLift=0;s.fold=1;intent.spread=false;intent.targetLift=1;intent.drive=0;backing=false;goMode('back',false);
   }else if(p==='latch'){
     goMode('back',false);
   }else if(p==='raise'){
     goMode('go',false);
   }else if(p==='spread'){
     foldEl.setAttribute('aria-pressed','true');
   }else if(p==='lane'){
     detail=null;setDrive(1);intent.targetLift=1;
   }else if(p==='back'){
     setDrive(0);detail=null;backFrom=s.px;s.noTrack=true;
   }else if(p==='dusk'){
     setDrive(0);detail=null;userOver=false;partyStep=0;F.sfx.fanfare();
   }
 }
 function finishLane(){
   save.paddy.lanes[lane]=1;s.doneBits=bits();water.clearRows();
   rope.setLit(lane,1);rope.kick(lane);F.sfx.chime(lane);
   rope.markerWorld(lane,V1);sparkle(V1,30,3);
   birdT=.5;
   if(doneCount()>=LANES){save.paddy.done=1;persist();enter('dusk')}else{persist();enter('back')}
 }
 const smoother=(delta,dt,k,limit)=>Math.sign(delta)*Math.min(Math.abs(delta),Math.abs(delta)*(1-Math.exp(-dt*k))+.012*dt,limit*dt);
 let shadowRefresh=true;
 // 90 Hz dynamics, as in the original
 function advance(dt){
   const oldLift=s.lift,oldFold=s.fold,oldYaw=yaw;
   s.t+=dt;phaseT+=dt;
   if(phase==='approach'){
     const target=backing?-.62*clamp(s.distance*3+.25,.25,1):0;
     s.speed+=smoother(target-s.speed,dt,6,2.2);
     s.distance=Math.max(0,s.distance+s.speed*dt);
     if(backing){beepT-=dt;if(beepT<=0){F.sfx.beep();beepT=.5}}
     if(s.distance<=.004){s.distance=0;s.speed=0;backing=false;F.sfx.clunk();shake=1;enter('latch')}
   }else if(phase==='latch'){
     let all=true;for(const k in latch)if(latch[k]!==1)all=false;
     if(all){free=false;save.paddy.hitched=1;persist();F.sfx.chime(2);F.sfx.chime(4);shadowRefresh=true;enter('raise')}
   }else if(phase==='raise'){
     if(s.lift>.966&&phaseT>.5)enter('spread');
   }else if(phase==='spread'){
     if(intent.spread&&s.fold===0)enter('lane');
   }else if(phase==='lane'){
     const gate=intent.drive&&intent.spread&&s.fold===0&&s.lift<.096;
     s.speed+=smoother((gate?SPEED*clamp((END-s.distance)/.5,.16,1):0)-s.speed,dt,5.3,1.6);
     s.distance+=s.speed*dt;
     if(s.distance>=END){s.distance=END;s.speed=0;enter('laneEnd')}
   }else if(phase==='laneEnd'){
     s.speed=0;
     if(s.lift>.85)finishLane();
   }else if(phase==='back'){
     // reverse along an S to the head of the next lane (the tractor stays the centre; the paddy slides under it)
     const u=clamp((phaseT-.5)/BACK),e=ease(u),d0=s.distance,x0=s.px;
     s.distance=END*(1-e);s.px=backFrom-PITCH*ease(clamp((u-.06)/.88));
     s.speed=(s.distance-d0)/dt;
     const dx=s.px-x0,dz=d0-s.distance;
     yaw+=((Math.hypot(dx,dz)>1e-6?Math.atan2(dx,dz):0)-yaw)*Math.min(1,dt*7);
     if(u>0&&u<1){beepT-=dt;if(beepT<=0){F.sfx.beep();beepT=.45}}
     if(u>=1){s.distance=0;s.speed=0;yaw=0;lane++;s.px=laneX(lane);water.clearRows();shadowRefresh=true;enter('lane')}
   }else s.speed+=smoother(-s.speed,dt,6,3);
   // implement hydraulics and PTO (the original interlocks)
   const hitched=!free;
   const plannedLift=!hitched?linkLift:(!working()||!intent.spread||s.fold>0)?1:intent.targetLift;
   s.lift+=smoother(plannedLift-s.lift,dt,8.5,1.10);
   const permitFold=hitched&&!intent.spread&&s.lift>.966&&s.rpm===0;
   s.fold+=smoother(((permitFold||!hitched)?1:intent.spread?0:s.fold)-s.fold,dt,6.2,.68);
   const needPTO=hitched&&phase==='lane'&&(Math.abs(s.speed)>.025||!!intent.drive)&&intent.spread&&s.lift<.52&&s.fold===0;
   s.rpm+=smoother((needPTO?195:0)-s.rpm,dt,needPTO?6:9,510);
   if(!needPTO&&s.rpm<1)s.rpm=0;
   s.ptoTurns+=s.rpm*dt/60;
   Object.assign(ws,s);if(free)ws.lift=1;
   water.traceStep(ws);
   if(oldLift!==s.lift||oldFold!==s.fold||oldYaw!==yaw)shadowRefresh=true;
   if(hitched&&oldLift>=.096&&s.lift<.096){for(let i=-2;i<3;i++)water.splash(i*.915,2.26,.65);F.sfx.splash(1)}
   if(oldFold>0&&s.fold===0)F.sfx.clack();
 }
 function evening(dt){
   // the sun goes down behind the ridge, the water is let in, the lanterns take over
   if(phase==='dusk'){
     while(partyStep<LANES&&phaseT>.9+partyStep*.3){rope.kick(partyStep);F.sfx.chime(partyStep);rope.markerWorld(partyStep,V1);sparkle(V1,24,3);partyStep++}
     sunY=mix(SUN0.y,-.10,ease(clamp((phaseT-2)/9)));
     s.flood=ease(clamp((phaseT-3)/6));
     if(phaseT>12.5){enter('night');showT=.3;showN=0}
   }
   const dayPart=ease(clamp((sunY+.015)/.075));
   s.night=1-ease(clamp((sunY+.085)/.125));
   s.sun.set(SUN0.x,sunY,SUN0.z).normalize();
   lowSun.position.copy(lowSun.target.position).addScaledVector(s.sun,13);
   lowSun.intensity=7.65*dayPart;
   const n=s.night;
   skylight.intensity=mix(1.14,.34,n);skylight.color.copy(skyDay[0]).lerp(skyNight[0],n);skylight.groundColor.copy(skyDay[1]).lerp(skyNight[1],n);
   waterBounce.intensity=mix(1.29,.12,n);
   s.glow=dayPart;s.nightTint.set(mix(1,.085,n),mix(1,.115,n),mix(1,.19,n));s.landTint.set(mix(1,.05,n),mix(1,.066,n),mix(1,.115,n));
   const env=mix(1,.07,n);for(const m of dimmed)m.envMapIntensity=m.userData.env0*env;
   lanternGlow+=((doneCount()/LANES)-lanternGlow)*Math.min(1,dt*2);
   lanternLight.intensity=lanternGlow*(4+34*n);
   lanternLight.position.set(clamp(-s.px,-9,9)*.25,3.0,ROPE+s.distance);
   if(phase==='night'){
     showT-=dt;
     if(showT<=0){
       const opening=showN<9;showN++;
       showT=opening?.55+.5*Math.random():2.2+2.6*Math.random();
       launch(-8+Math.random()*34,-34-Math.random()*12,13+Math.random()*9);
       if(opening&&showN%3===0)launch(-4+Math.random()*26,-36-Math.random()*8,16+Math.random()*8);
     }
   }
   fireworks(dt);fireflies(dt);
 }
 // the coupling pieces follow their latches; the harrow stands on the bed until everything is made
 const STOW=-1.18;
 function poseHitch(dt){
   const sp=dt*3.2;
   let stage=3;for(const k in latch)if(goal[k]===0)stage=Math.min(stage,stageOf[k]);
   for(const k in latch){
     const before=latch[k];latch[k]+=clamp(goal[k]-latch[k],-sp,sp);
     if(before!==latch[k]){shadowRefresh=true;if(latch[k]===goal[k]){F.sfx.clack();shake=Math.max(shake,.6);sparkle(cueOf[k].pos,14)}}
   }
   const g=free?s.distance:0;
   if(free){
     harrow.position.set(0,0,1.84+g);
     upper.rotation.x=mix(STOW,lower.rotation.x,ease(latch.top));
     ptoB.position.set(0,.476,harrow.position.z-.305);
     ptoA.position.set(0,.627-.14*(1-ease(latch.pto)),.469+g*(1-ease(latch.pto)));
     ptoA.rotation.x=-Math.atan2(ptoB.position.y-ptoA.position.y,ptoB.position.z-ptoA.position.z);ptoB.rotation.x=ptoA.rotation.x+pi;
     const e=ease(latch.hose),sy=mix(.42,1,e),sz=mix(.13,1,e);
     feeds.scale.set(1,sy,sz);feeds.position.set(0,.514*(1-sy),1.722*(1-sz)+g);
   }else if(feeds.scale.z!==1||ptoA.position.y!==.627){
     feeds.scale.set(1,1,1);feeds.position.set(0,0,0);ptoA.position.set(0,.627,.469);
   }
   for(const p of pins){
     const d=p.userData.d,k=free?ease(d<0?latch.pinL:latch.pinR):1;
     p.position.set(d*(.497+.05*(1-k)),.474+.135*(1-k),-.195);p.rotation.z=-d*.75*(1-k);
   }
   const hz=harrow.position.z,on=phase==='latch';
   cueOf.pinL.pos.set(-.5,.58,hz-.195);cueOf.pinR.pos.set(.5,.58,hz-.195);
   cueOf.top.pos.set(0,1.07,hz-.282);cueOf.pto.pos.set(0,.56,hz-.84);cueOf.hose.pos.set(.0,1.2,.62);
   for(const k in cueOf)cueOf[k].on=on&&goal[k]===0&&stageOf[k]===stage;
 }
 function life(dt){
   wind=.5+.28*Math.sin(s.t*.31)+.2*Math.sin(s.t*.83+1);
   plot.position.set(-s.px,0,s.distance);
   field.valley.position.x=-s.px;
   machine.root.rotation.y=yaw;
   rope.update(s.t,dt,wind);egrets.update(dt,s.t);frogs.update(dt,s.t);
   // egrets come to the levelled water; frogs sit wherever it is quiet
   if(birdT>0){birdT-=dt;if(birdT<=0){const p=wetSpot(phase==='dusk'||phase==='night');if(p&&egrets.active()<Math.min(5,1+doneCount()))egrets.land(p.x,p.z)}}
   else if((phase==='dusk'||phase==='night')&&egrets.active()<5)birdT=1.2;
   else if(phase==='lane'&&doneCount()>0&&egrets.active()<1)birdT=2;
   frogT-=dt;
   if(frogT<=0){frogT=3+3*Math.random();const p=wetSpot(true);if(p)frogs.place(p.x,p.z)}
   shake=Math.max(0,shake-dt*4);
   // what the buttons should say
   if(phase==='lane'){
     want(intent.targetLift>.5&&s.lift>.3&&s.fold===0&&intent.spread?'down':'');
     setClass(go,'cue',!intent.drive);setClass(foldEl,'cue',!intent.spread);
   }else if(phase==='laneEnd')want(intent.targetLift<.5?'up':'');
 }
 let shownLift=-1,shownFold=-1;
 function showUI(){
   if(shownLift!==s.lift){shownLift=s.lift;handle.style.top=(76-s.lift*52)+'%'}
   if(shownFold!==s.fold){shownFold=s.fold;wingL.style.transform='rotate('+(s.fold*90)+'deg)';wingR.style.transform='rotate('+(-s.fold*90)+'deg)'}
 }

 let frames=0,first=0,last=0,carry=0,shadowTime=0,shadowFrame=-9,shadeCount=0;
 let sampleTime=0,sampleFrames=0,fps=0,slow=0,fast=0,manual=false;
 const shadows=renderer.shadowMap;
 shadows.enabled=true;shadows.type=T.PCFSoftShadowMap;shadows.autoUpdate=false;
 function resize(){
   const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
   const cap=s.quality ? 1420000:635000;
   const ratio=Math.min(1.65,devicePixelRatio||1,Math.sqrt(cap/(w*h)));
   const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
   renderer.setSize(cw,ch,false);sunset.resize(cw,ch,s.quality);camera.aspect=w/h;
   shadowRefresh=true;
 }
 resize();
 window.addEventListener('resize',resize);
 function meter(now){
   if(!sampleTime)sampleTime=now;
   if(now-sampleTime>=1800){
     fps=(frames-sampleFrames)*1000/(now-sampleTime);
     sampleFrames=frames;sampleTime=now;
     slow=fps<24?slow+1:0;fast=fps>49?fast+1:0;
     if((s.quality&&slow>=2)||(!s.quality&&fast>=5)){s.quality=1-s.quality;slow=0;fast=0;resize()}
   }
 }
 function resetClock(){last=carry=sampleTime=0;sampleFrames=frames}
 document.addEventListener('visibilitychange',()=>{resetClock();resetTouch()});
 function step(delta){
   carry+=Math.max(0,delta);s.dt=0;
   while(carry>=1/90){advance(1/90);carry-=1/90;s.dt+=1/90}
   const dt=s.dt;
   evening(dt);life(dt);
   s.renderFrame=frames;s.sunStrength=lowSun.intensity/7.65;
   s.lively=s.night>.02&&(motes.count>0||rockets.length>0);
   field.update(s);
   const lift=s.lift,fold=s.fold;if(free)s.fold=1;
   machine.update(s);s.lift=lift;s.fold=fold;
   poseHitch(dt);
   Object.assign(ws,s);if(free)ws.lift=1;
   water.update(ws);
   updateCamera(dt,!!drag||!!zoom);
   cues.update(s.t,camera,innerWidth,innerHeight);
   motes.update(dt,s.t);
   showUI();
   voice(s.t,1,clamp(Math.abs(s.speed)*.5),clamp(s.rpm/195+Math.abs(s.speed)*.25),s.ptoTurns*2*pi,0);
 }
 function draw(){
   scene.updateMatrixWorld();
   renderer.info.reset();
   shadows.needsUpdate=shadowRefresh||(Math.abs(s.speed)>.01&&s.t-shadowTime>(s.quality ? .065:.15)&&(s.quality||frames-shadowFrame>=4));
   if(shadows.needsUpdate){shadowRefresh=false;shadowTime=s.t;shadowFrame=frames;shadeCount++}
   water.reflect(ws);
   sunset.draw(camera);
   frames++;
   if(!first){first=performance.now();dom.classList.add('ready')}
 }
 function animate(now){
   if(canceled)return;
   if(document.hidden||manual){requestAnimationFrame(animate);return}
   try{
     const delta=last?Math.min(.18,(now-last)*.001):0;last=now;
     step(delta);draw();meter(performance.now());
     requestAnimationFrame(animate);
   }catch(e){fault(e)}
 }
 // ---- where the day stands
 s.doneBits=bits();
 for(let i=0;i<LANES;i++)rope.setLit(i,!!save.paddy.lanes[i]);
 if(save.paddy.done||doneCount()>=LANES){
   lane=LANES-1;s.px=laneX(lane);s.distance=END;free=false;s.fold=0;s.lift=1;intent.spread=true;for(const k in latch)latch[k]=goal[k]=1;
   sunY=-.10;s.flood=1;lanternGlow=1;enter('night');showT=1.5;showN=4;
 }else if(save.paddy.hitched){
   lane=Math.max(0,save.paddy.lanes.findIndex(v=>!v));s.px=laneX(lane);free=false;s.fold=0;s.lift=1;intent.spread=true;for(const k in latch)latch[k]=goal[k]=1;
   enter('lane');
 }else{lane=0;s.px=laneX(0);enter('approach')}
 step(0);
 const state=()=>({phase,phaseT,lane,lanes:save.paddy.lanes.slice(),free,latch:{...latch},lift:s.lift,fold:s.fold,rpm:s.rpm,distance:s.distance,px:s.px,speed:s.speed,night:s.night,flood:s.flood,sunY,
   birds:egrets.active(),frogs:frogs.frogs.filter(f=>f.state!=='away').length,motes:motes.count,shot:shotName,
   cues:cues.list.filter(c=>c.on).map(c=>({id:c.id,x:Math.round(c.sx),y:Math.round(c.sy),seen:c.seen})),
   frames,fps,quality:s.quality,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,canvas:[canvas.width,canvas.height],
   lighting:{...sunset.status},water:water.stats()});
 window.farm={state,
   frame(n=0){manual=true;for(let i=0;i<Math.min(n,7200);i++)step(1/60);draw();return state()},
   resume(){manual=false;resetClock()},
   press:pressGo,lever(v){setLift(v?1:0)},cue:touchCue,fold:()=>changeFold(!intent.spread),over(v){userOver=!!v},
   orbit(y,t,z){orbit.yaw=y;orbit.tilt=t;if(z)orbit.zoom=z},launch,tap(x,y){tap(x,y,pick(x,y))}};
 requestAnimationFrame(animate);
 }catch(e){fault(e)}
})();
