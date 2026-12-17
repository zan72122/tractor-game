/* Farm day · the field. Built on Scene A (rotary and soil are the original modules).
   Game layer: seven lanes to till, the rotary is coupled and uncoupled by hand,
   a pinwheel starts turning for every finished lane, egrets follow the work. */
;(() => {
 'use strict';
 const T=THREE,F=window.Farm,$=s=>document.getElementById(s),canvas=$('farm'),rail=$('rail'),pi=Math.PI;
 const clamp=F.clamp,ease=F.smooth,mix=F.mix,smooth=(t,rate)=>1-Math.exp(-rate*t);
 // ---- the plot: lanes run along -Z, side by side
 const LANES=7,PITCH=2,LEN=10,END=LEN+.1,PARK=.2,GAP=2.4,SPEED=3.1,ROTOR=1.75,NEAR=.44,FAR=NEAR-END,ROPE=-END-.95;
 const laneX=i=>(i-(LANES-1)/2)*PITCH;
 const arcZ=l=>Math.sqrt(.86**2-(.49*l-.245)**2)-Math.sqrt(.86**2-.245**2);
 let save=F.store.load();
 if(F.query.has('new'))save=F.store.reset();
 if(save.field.done&&!save.paddy.done&&!F.query.has('stay')){location.replace('paddy.html');return}
 if(save.field.done&&save.paddy.done&&!F.query.has('stay')){location.replace('paddy.html');return}

 // ---- controls (icons only)
 const svg=path=>'<svg viewBox="0 0 48 48" aria-hidden="true">'+path+'</svg>';
 const icon=(id,label,graphic,pressed=false)=>{
  const el=document.createElement('button');el.setAttribute('aria-label',label);el.id=id;el.innerHTML=svg(graphic);if(pressed)el.setAttribute('aria-pressed','false');rail.append(el);return el
 };
 const liftBar=document.createElement('div');liftBar.id='lift';liftBar.className='lift';
 liftBar.setAttribute('role','slider');liftBar.setAttribute('aria-label','上げ下げ');liftBar.setAttribute('aria-valuemin','0');liftBar.setAttribute('aria-valuemax','100');
 const arrow=svg('<path d="M9 31l15-14 15 14" stroke-width="5"/>');
 liftBar.innerHTML=arrow+'<i>'+svg('<path d="M7 19h32l4 13H5Z" fill="currentColor" fill-opacity=".1"/><path d="M13 19l9-9h4l9 9M10 24h28"/><path d="M12 32q-3 4 2 6M22 32q-3 4 2 6M32 32q-3 4 2 6"/>')+'</i>'+arrow;
 rail.append(liftBar);
 const liftHandle=liftBar.querySelector('i');
 const pto=icon('pto','動かす・止める','<g class="spin"><path d="M13 9a18 18 0 1 1-6 9"/><path d="M7 10l7-2-1 7" fill="currentColor"/></g><path class="play" d="M19 15v18l14-9z" fill="currentColor"/><path class="stop" d="M19 17v14M29 17v14" stroke-width="5"/>'+
   '<g class="back"><path d="M10 16l14 13 14-13M10 27l14 13 14-13" stroke-width="5"/></g><g class="fwd"><path d="M10 31l14-13 14 13M10 20l14-13 14 13" stroke-width="5"/></g>',true);
 const peek=icon('peek','爪をのぞく／戻る','<circle cx="20" cy="20" r="14"/><path d="M30 31l11 11" stroke-width="5"/><path d="M16 11q-5 15 8 15l4-4q-10 0-7-11Z" stroke-width="2" fill="currentColor"/>',true);
 const overview=icon('overview','畑ぜんたいを見る','<path d="M5 14l19-8 19 8-19 8z" fill="currentColor" fill-opacity=".18"/><path d="M5 14l19-8 19 8-19 8zM5 24l19 8 19-8M5 34l19 8 19-8"/>',true);
 const sound=icon('sound','音を出す／消す','<path d="M6 19h8l10-8v26l-10-8H6z" fill="currentColor"/><path class="on" d="M30 18q6 6 0 12m5-18q12 12 0 24"/><path class="off" d="M31 19l10 10m0-10L31 29"/>',true);
 const newday=icon('newday','あたらしい一日（長押し）','<circle cx="24" cy="26" r="7" fill="currentColor"/><path d="M24 8v6M9 26h5M34 26h5M13 15l4 4M35 15l-4 4"/><path d="M6 38h36"/>');
 const fade=$('fade');
 const voice=makeAudio(sound);
 let soundOn=false,audioAsked=false;
 sound.addEventListener('farm-sound',e=>{soundOn=e.detail;F.sfx.set(soundOn)});
 function firstTouch(e){
   if(audioAsked)return;audioAsked=true;
   if(e&&e.target===sound)return;                       // the speaker button toggles itself
   F.sfx.unlock();if(!soundOn)sound.click();
 }
 window.addEventListener('pointerup',firstTouch,true);
 F.holdButton(newday,1100,()=>{F.store.reset();location.href='index.html'});

 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.013,212);
 camera.layers.enable(1);
 let renderer,illum,lens,model,soil,field,viewportW=0,viewportH=0,linkProbe=null;
 let adapter=null,baseY=0,baseZ=0,scenery=null,rig=null;
 let lift=PARK,targetLift=PARK,angle=0,travel=0,ptoNow=0,motor=0,peekNow=0,targetPeek=0,frames=0,time=0,last=0;
 let yaw=0,pitch=0,distance=1,cycle=0,ty=0,tp=0,td=1,simTime=0,renderMs=0;
 const aim=new T.Vector3(),eye=new T.Vector3(),pointers=new Map();
 let contextLost=false,manualClock=false,shadowDirty=true,shadowCount=0,rearLock=false;
 const workLights=new Set();
 let shadowPose={angle:NaN,lift:NaN,peek:NaN,key:NaN};
 let timing=[],speedLevel=0,changes=0,sceneWidth=0,sceneHeight=0;
 const scaleTable=[1,.855,.725,.64];

 // ---- game state
 let phase='boot',phaseT=0,lane=0,rootX=0,rootYaw=0,steer=0,travelRef=0,backing=false,driving=false,vel=0,shake=0,userOver=false,warm=0,leaving=0;
 const latch={pinL:0,pinR:0,top:0,pto:0},latchGoal={pinL:0,pinR:0,top:0,pto:0};
 const cam={hitch:0,over:0,party:0,leave:0,ahead:0},camGoal={hitch:0,over:0,party:0,leave:0,ahead:0};
 let fieldGroup,rope,egrets,cues,motes,cueOf={},beepT=0,dustT=0,birdT=0,wind=.5,partyStep=0;
 const done=()=>save.field.lanes.map(v=>!!v),doneCount=()=>save.field.lanes.reduce((a,b)=>a+(b?1:0),0);
 const hitched=()=>!rig.free;

 function resizeTargets(){
    const s=lens.canHDR?scaleTable[speedLevel]:1;
    sceneWidth=Math.min(canvas.width,Math.max(2,Math.round(canvas.width*s)));
    sceneHeight=Math.min(canvas.height,Math.max(2,Math.round(canvas.height*s)));
    lens.resize(sceneWidth,sceneHeight);
    const shadow=illum.sun.shadow,size=[1536,1280,1024,896][speedLevel];
    if(shadow.mapSize.x!==size){
      if(shadow.map){shadow.map.dispose();shadow.map=null}
      shadow.mapSize.set(size,size);shadowDirty=true
    }
 }
 function budget(ms){
    if(!lens.canHDR||frames<4||ms<=0||ms>1800)return;
    timing.push(ms);
    if(timing.length<18)return;
    timing.sort((a,b)=>a-b);
    const med=.5*(timing[8]+timing[9]);timing=[];
    let next=speedLevel;
    if(med>41)next=Math.min(3,next+(med>76?2:1));
    else if(med<22)next=Math.max(0,next-1);
    if(next!==speedLevel){speedLevel=next;changes++;resizeTargets()}
 }
 const spinner=pto.querySelector('.spin');
 let shownLift=-1,shownAngle=-1;
 function updateUI(){
    if(lift!==shownLift){shownLift=lift;
    liftHandle.style.top=(18+64*(1-lift))+'%';liftBar.setAttribute('aria-valuenow',Math.round(lift*100));
    }
    if(shownAngle!==angle){shownAngle=angle;spinner.style.transform='rotate('+(angle%(2*pi))+'rad)'}
 }
 const setClass=(el,name,on)=>{if(el.classList.contains(name)!==on)el.classList.toggle(name,on)};
 function want(dir){if(liftBar.dataset.want!==dir){if(dir)liftBar.dataset.want=dir;else delete liftBar.dataset.want}setClass(liftBar,'cue',!!dir)}
 function setMotor(v){motor=v?1:0;rearLock=false;rail.dataset.motor=motor;if(pto.dataset.mode==='go')pto.setAttribute('aria-pressed',!!motor)}
 function ptoMode(mode,pressed){if(pto.dataset.mode!==mode)pto.dataset.mode=mode;pto.setAttribute('aria-pressed',!!pressed)}
 function pressPto(){
   if(phase==='approach'){backing=!backing;ptoMode('back',backing);return}
   if(phase==='leave'){driving=true;ptoMode('fwd',true);return}
   if(phase==='lane'||phase==='laneEnd')setMotor(1-motor);
 }
 pto.onclick=pressPto;
 function view(close){
   if(close&&!(phase==='lane'||phase==='laneEnd'))return;
   targetPeek=close;peek.setAttribute('aria-pressed',!!close);ty=tp=0;td=1;
 }
 peek.onclick=()=>view(1-targetPeek);
 overview.onclick=()=>{userOver=!userOver;overview.setAttribute('aria-pressed',userOver);if(userOver)view(0);ty=tp=0;td=1};
 const leverLive=()=>phase==='lane'||phase==='laneEnd';
 function slider(e){
   const r=liftBar.getBoundingClientRect();targetLift=1-clamp(((e.clientY-r.top)/r.height-.18)/.64);
 }
 const settleLift=()=>{if(leverLive())targetLift=targetLift<.5?0:1};
 liftBar.onpointerdown=e=>{if(!leverLive())return;liftBar.setPointerCapture(e.pointerId);slider(e)};
 liftBar.onpointermove=e=>{if(leverLive()&&liftBar.hasPointerCapture(e.pointerId))slider(e)};
 liftBar.onpointerup=liftBar.onpointercancel=settleLift;
 function resize(){
   viewportW=innerWidth;viewportH=innerHeight;
   camera.aspect=viewportW/viewportH;
   const d=Math.min(devicePixelRatio||1,Math.sqrt(1750000/(viewportW*viewportH)),1.65);
   const w=Math.max(2,Math.round(viewportW*d)),h=Math.max(2,Math.round(viewportH*d));
   renderer.setSize(w,h,false);timing=[];resizeTargets();shadowDirty=true;camera.updateProjectionMatrix();
 }

 // ---- cameras. Everything is in the soil frame: x=0 is the live lane, z=0 the rear axle line.
 const P=new T.Vector3(),Q=new T.Vector3(),A=new T.Vector3(),B=new T.Vector3();
 function orbit(e,a,dyaw,dpitch){
   P.copy(e).sub(a);const r=P.length(),h=Math.hypot(P.x,P.z);
   const az=Math.atan2(P.x,P.z)+dyaw,el=clamp(Math.atan2(P.y,h)+dpitch,.06,1.45);
   e.set(a.x+Math.sin(az)*Math.cos(el)*r,a.y+Math.sin(el)*r,a.z+Math.cos(az)*Math.cos(el)*r);
 }
 function updateCamera(dt){
   let f=smooth(dt,9);yaw+=(ty-yaw)*f;pitch+=(tp-pitch)*f;distance+=(td-distance)*f;
   const trackView=travel>.001?Math.max(.718,ptoNow):ptoNow;
   cycle+=((rearLock?0:trackView)-cycle)*smooth(dt,1.65);
   const chase=cam.hitch<.999&&cam.over<.999&&cam.party<.999&&cam.leave<.999&&cam.ahead<.5;
   const v=tractorView(lift,peekNow,chase?yaw:0,chase?pitch:0,distance,hitched()?cycle:0,camera.aspect);
   aim.set(v.aimX+rootX,v.aimY,v.aimZ);eye.set(v.x+rootX,v.y,v.z);let fov=v.fov;
   const blend=(k,e,a,fv)=>{if(k<=0)return;const q=ease(k);eye.lerp(e,q);aim.lerp(a,q);fov=mix(fov,fv,q)};
   const wide=clamp(1.36/camera.aspect,1,2.2);
   if(cam.ahead>0){
     // implement up: look along the lane to the rope and this lane's pinwheel
     A.set(rootX,1.55,-5.2);Q.set(rootX+1.9,3.3,6.2*wide);orbit(Q,A,yaw*.7,pitch*.5);
     blend(cam.ahead,Q,A,40);
   }
   if(cam.hitch>0){
     const g=clamp(travel-travelRef,0,4);
     A.set(0,.62,.3+.5*g);Q.set(1.25+.6*g,2.0+.5*g,(3.3+1.15*g)*wide);orbit(Q,A,yaw*.9,pitch*.6);
     blend(cam.hitch,Q,A,37);
   }
   const lx=-laneX(lane);
   if(cam.over>0){
     A.set(lx,0,travel-LEN*.5-.3);Q.set(lx+1.2,17*wide,travel+5.5*wide);orbit(Q,A,yaw*.6,-pitch*.4);
     blend(cam.over,Q,A,40);
   }
   if(cam.party>0){
     // glide from above the near headland down into the plot, ending under the pinwheels
     const u=ease(clamp((phaseT-1.2)/8)),sw=Math.sin(time*.23);
     A.set(lx+.6*sw,mix(.4,2.0,u),travel+mix(-5.5,ROPE,u));
     Q.set(lx+mix(2.4,1.2,u)+1.1*sw,mix(8.2,2.1,u),travel+mix(6.5*wide,-3.4,u));
     blend(cam.party,Q,A,mix(40,52,u));
   }
   if(cam.leave>0){
     const g=clamp(travel-travelRef,0,12);
     A.set(-.2,.85,rig.z-.42*g);Q.set(2.3,1.35,rig.z+2.9*wide);
     blend(cam.leave,Q,A,42);
   }
   if(shake>0){eye.x+=shake*.03*Math.sin(time*71);eye.y+=shake*.03*Math.sin(time*93+1)}
   camera.position.copy(eye);camera.fov=fov;camera.updateProjectionMatrix();camera.lookAt(aim);
 }
 function point(e){return {x:e.clientX,y:e.clientY}}
 const ray=new T.Raycaster(),screenPoint=new T.Vector2();
 let gesture=null,ptoGuard;
 function pick(p){
   const box=canvas.getBoundingClientRect();
   screenPoint.set((p.x-box.left)*2/box.width-1,1-(p.y-box.top)*2/box.height);
   ray.setFromCamera(screenPoint,camera);
   let o=ray.intersectObject(model.root,true)[0]?.object;
   while(o) {
     if(o===ptoGuard)return 'pto';
     if(o===model.impl||/^(Lift lower|Lift piston|Lift barrel|Three point top link)/.test(o.name))return 'implement';
     if(o===model.machine||/tyre/.test(o.name))return 'tractor';
     o=o.parent
   }
   return 'orbit'
 }
 const gap=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
 canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));
    if(pointers.size===2){gesture={type:'pinch',gap:Math.max(2,gap()),d:td};return}
    if(pointers.size>1)return;
    let p=point(e),part=targetPeek?'peek':pick(p);gesture={part,...p,yaw:ty,pitch:tp,l:targetLift,type:'hold',start:performance.now(),
     hood:part==='implement',travel};
 };
 canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId)||!gesture)return;pointers.set(e.pointerId,point(e));let g=gesture;
    if(g.type==='pinch'){if(pointers.size===2)td=clamp(g.d*g.gap/Math.max(1,gap()),targetPeek?.62:.55,1.7);return}
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.type==='hold'&&Math.hypot(dx,dy)>6){
      const vertical=Math.abs(dy)>Math.abs(dx)*1.15;
      if((phase==='approach'||phase==='leave')&&g.part!=='orbit'&&vertical)g.type='pull';
      else g.type=(g.hood&&vertical&&leverLive())?'lift':'orbit';
    }
    if(g.type==='pull'){
      // Roll the tractor by hand: down the screen is toward the rotary.
      const want=g.travel-dy*.0075;
      if(phase==='approach')adapter.nudge(clamp(want,0,GAP+.6)-travel),travel=clamp(want,0,GAP+.6);
      else if(latchAll(0)){const t=Math.max(travelRef,want);adapter.nudge(t-travel);travel=t}
    }
    if(g.type==='lift'){targetLift=clamp(g.l-dy/(innerHeight*.3))}
    if(g.type==='orbit'){
      const side=targetPeek?.76:1.31;
      ty=clamp(g.yaw-dx*.0045,-side,side);
      tp=clamp(g.pitch+dy*.004,targetPeek?-.22:-.31,targetPeek?.53:1.01);
    }
 };
 canvas.onpointerup=e=>{
    if(gesture&&gesture.type==='hold'&&performance.now()-gesture.start<450)tap(gesture);
    if(gesture&&gesture.type==='lift')settleLift();
    pointers.delete(e.pointerId);if(!pointers.size)gesture=null
 };
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);if(!pointers.size)gesture=null};
 canvas.addEventListener('wheel',e=>{e.preventDefault();td=clamp(td*Math.exp(e.deltaY*.0012),targetPeek?.62:.55,1.7)},{passive:false});

 // ---- touching things
 const W3=new T.Vector3();
 function sparkle(p,n=16,scale=1){
   motes.burst(p.x,p.y,p.z,n,{speed:1.2*scale,up:.5,life:.6,each:{g:3.5,drag:2.2,size:.011*scale,r:3.4,gr:2.5,b:.9}});
 }
 function tap(g){
   const box=canvas.getBoundingClientRect(),x=g.x-box.left,y=g.y-box.top;
   const cue=cues.pick(x,y);
   if(cue){touchCue(cue.id);return}
   const bird=egrets.nearest(x,y,camera,box.width,box.height);
   if(bird){egrets.startle(bird);return}
   for(let i=0;i<LANES;i++){
     rope.markerWorld(i,W3).project(camera);
     if(W3.z<1&&Math.hypot((W3.x*.5+.5)*box.width-x,(.5-W3.y*.5)*box.height-y)<58){rope.kick(i);F.sfx.whoosh();return}
   }
   if(phase==='party'&&phaseT>9.5){enter('unlatch');return}
   if(targetPeek)view(0);
   else if(g.hood&&leverLive())view(1);
   else if(g.part==='pto'||g.part==='tractor')pressPto();
 }
 function latchAll(v){return latch.pinL===v&&latch.pinR===v&&latch.top===v&&latch.pto===v}
 function touchCue(id){
   if(phase==='latch'&&latchGoal[id]===0){latchGoal[id]=1;F.sfx.tick()}
   else if(phase==='unlatch'&&rig.free&&latchGoal[id]===1){latchGoal[id]=0;F.sfx.tick()}
 }

 // ---- phases
 function enter(p){
   phase=p;phaseT=0;
   const work=p==='lane'||p==='laneEnd';
   setClass(liftBar,'off',!work);setClass(peek,'off',!work);
   setClass(pto,'cue',false);want('');
   for(const k in camGoal)camGoal[k]=0;
   if(p==='approach'){
     rig.free=true;for(const k in latch)latch[k]=latchGoal[k]=0;
     travelRef=0;adapter.nudge(GAP-travel);travel=GAP;lift=targetLift=PARK;setMotor(0);
     camGoal.hitch=1;cam.hitch=1;ptoMode('back',false);setClass(pto,'cue',true);backing=false;
   }else if(p==='latch'){
     camGoal.hitch=1;ptoMode('back',false);setClass(pto,'off',true);
   }else if(p==='raise'){
     setClass(pto,'off',true);ptoMode('go',false);targetLift=1;
   }else if(p==='lane'){
     setClass(pto,'off',false);ptoMode('go',true);setMotor(1);
   }else if(p==='laneEnd'){
     ptoMode('go',!!motor);
   }else if(p==='back'){
     setMotor(0);view(0);camGoal.over=1;vel=0;setClass(pto,'off',true);
   }else if(p==='shift'){
     camGoal.over=1;setClass(pto,'off',true);
   }else if(p==='party'){
     setMotor(0);view(0);camGoal.party=1;setClass(pto,'off',true);
     F.sfx.fanfare();partyStep=0;for(let i=0;i<LANES;i++)rope.setLit(i,1);
   }else if(p==='unlatch'){
     setMotor(0);view(0);camGoal.hitch=1;targetLift=PARK;setClass(pto,'off',true);ptoMode('fwd',false);
     for(const k in latch)latch[k]=latchGoal[k]=1;
   }else if(p==='leave'){
     camGoal.hitch=1;setClass(pto,'off',false);ptoMode('fwd',false);setClass(pto,'cue',true);driving=false;vel=0;
   }
 }
 function persist(){F.store.save(save)}
 function finishLane(){
   save.field.lanes[lane]=1;persist();
   rope.setLit(lane,1);rope.kick(lane);F.sfx.chime(lane);
   rope.markerWorld(lane,W3);sparkle(W3,26,2.2);
   birdT=.6;
   if(doneCount()>=LANES)enter('party');else enter('back');
 }
 function nextLane(){
   lane=Math.min(LANES-1,lane+1);
   rootX=0;rootYaw=0;steer=0;
   soil.setLane(laneX(lane),done(),NEAR,FAR);
   shadowDirty=true;
 }
 function egretSpot(){
   const lanesDone=[];for(let i=0;i<LANES;i++)if(save.field.lanes[i])lanesDone.push(i);
   const live=(phase==='lane'||phase==='laneEnd')&&travel>3.5;
   for(let n=0;n<8;n++){
     let x,s;
     if(live&&(Math.random()<.45||!lanesDone.length)){x=laneX(lane)+(Math.random()-.5)*1.5;s=mix(-travel+2.1,NEAR-.4,Math.random())}
     else if(lanesDone.length){const i=lanesDone[Math.floor(Math.random()*lanesDone.length)];x=laneX(i)+(Math.random()-.5)*1.5;s=mix(FAR+.5,NEAR-.5,Math.random())}
     else return null;
     if(!danger(x,s,.6))return {x,z:s};
   }
   return null;
 }
 function danger(x,s,pad=0){
   const X=laneX(lane)+rootX,z=s+travel;
   if(Math.abs(x-X)<1.75+pad&&z>-4.7-pad&&z<1.5+pad)return true;
   if(rig.free&&Math.abs(x-laneX(lane))<1.6+pad&&Math.abs(z-rig.z)<1+pad)return true;
   return false;
 }
 function gameStep(dt){
   phaseT+=dt;
   const tune=adapter.tune;tune.speed=SPEED;tune.rotor=ROTOR;tune.gate=0;
   if(phase==='approach'){
     if(backing){
       const step=Math.min(travel,dt*.62*clamp(travel*4+.25,.25,1));
       adapter.nudge(-step);travel-=step;
       beepT-=dt;if(beepT<=0){F.sfx.beep();beepT=.5}
     }
     if(travel<=.004){adapter.nudge(-travel);travel=0;backing=false;F.sfx.clunk();shake=1;enter('latch')}
   }else if(phase==='latch'){
     if(latchAll(1)){
       rig.free=false;rig.liftL=rig.liftR=null;save.field.hitched=1;persist();
       F.sfx.chime(2);F.sfx.chime(4);enter('raise');
     }
   }else if(phase==='raise'){
     if(lift>.9&&phaseT>.6)enter('lane');
   }else if(phase==='lane'){
     const down=lift<.14;
     tune.gate=down?clamp((END-travel)/.3,.18,1):0;
     want(targetLift>.5&&lift>.3?'down':'');
     setClass(pto,'cue',!motor);
     if(travel>=END)enter('laneEnd');
   }else if(phase==='laneEnd'){
     want(targetLift<.5?'up':'');
     if(lift>.85)finishLane();
   }else if(phase==='back'){
     const goal=-2.7,dist=travel-goal;
     if(phaseT>.7){
       const vmax=6.2,want=-Math.min(vmax,Math.sqrt(Math.max(0,dist)*7)+.12);
       vel+=clamp(want-vel,-9*dt,9*dt);
       const step=Math.max(vel*dt,-dist);adapter.nudge(step);travel+=step;
       beepT-=dt;if(beepT<=0){F.sfx.beep();beepT=.42}
       if(dist<.01){vel=0;enter('shift')}
     }
   }else if(phase==='shift'){
     const dur=2.5,u=clamp(phaseT/dur),e=ease(u),z=-2.7*(1-e),step=z-travel;
     adapter.nudge(step);travel=z;
     const s=ease(clamp((u-.05)/.9)),ds=(ease(clamp((u+.02-.05)/.9))-ease(clamp((u-.02-.05)/.9)))/.04;
     rootX=PITCH*s;rootYaw=-Math.atan2(PITCH*ds,2.7*6*u*(1-u)+.6)*.9;steer=rootYaw*1.5;
     if(u>=1){nextLane();enter('lane')}
   }else if(phase==='party'){
     // every pinwheel in turn: a kick, a note, a puff of sparks
     while(partyStep<LANES*2&&phaseT>1.1+partyStep*.24){
       const i=partyStep<LANES?partyStep:LANES*2-1-partyStep;rope.kick(i);F.sfx.chime(i+(partyStep<LANES?0:1));
       rope.markerWorld(i,W3);sparkle(W3,22,2.4);partyStep++;
     }
     dustT-=dt;
     if(dustT<=0){dustT=.035;
       motes.spawn({field:true,x:(Math.random()-.5)*15,y:.1+Math.random()*.6,z:mix(ROPE,NEAR,Math.random()),vy:.3+.4*Math.random(),life:3.5+2.5*Math.random(),size:.018+.022*Math.random(),r:2.9,gr:2.0,b:.6,twinkle:.8,rate:5+4*Math.random(),wander:.6,fadeIn:.5});
     }
     if(phaseT>.5&&egrets.active()<7){birdT-=dt;if(birdT<=0){birdT=.5;const p=egretSpot();if(p)egrets.land(p.x,p.z)}}
     if(phaseT>13)enter('unlatch');
   }else if(phase==='unlatch'){
     if(!rig.free&&Math.abs(lift-PARK)<.004&&phaseT>.8){
       rig.free=true;travelRef=travel;rig.liftL=rig.liftR=PARK;
     }
     if(rig.free&&latchAll(0)){F.sfx.chime(1);enter('leave')}
   }else if(phase==='leave'){
     if(driving){
       camGoal.hitch=0;camGoal.leave=1;
       vel+=clamp(1.7-vel,-2*dt,1.1*dt);adapter.nudge(vel*dt);travel+=vel*dt;
       if(travel-travelRef>8.5&&!leaving){
         leaving=1;save.field.done=1;persist();fade.classList.add('on');
       }
       // the road to the paddy is taken by the running clock, so a stepped test never leaves by accident
       if(leaving===1&&travel-travelRef>10.6&&!manualClock){leaving=2;location.href='paddy.html?day'}
     }
   }
   // --- hitch pieces follow their latches
   const speed=dt*3.4;
   for(const k in latch){
     const before=latch[k];
     latch[k]+=clamp(latchGoal[k]-latch[k],-speed,speed);
     if(before!==latch[k]&&latch[k]===latchGoal[k]){
       F.sfx.clack();shake=Math.max(shake,.6);if(cueOf[k])sparkle(cueOf[k].pos,14);
     }
   }
   if(rig.free||phase==='latch'){
     rig.pinL=clamp(latch.pinL*2-1);rig.pinR=clamp(latch.pinR*2-1);rig.top=latch.top;rig.pto=latch.pto;
     rig.liftL=PARK-.15*(1-clamp(latch.pinL*2));rig.liftR=PARK-.15*(1-clamp(latch.pinR*2));
     rig.y=.2+.49*PARK;rig.z=arcZ(PARK)+Math.max(0,travel-travelRef);
   }else{rig.pinL=rig.pinR=rig.top=rig.pto=1}
   // birds arrive while there is worked ground and room
   if(birdT>0&&phase!=='party'){birdT-=dt;if(birdT<=0){const p=egretSpot();if(p&&egrets.active()<Math.min(5,1+doneCount()))egrets.land(p.x,p.z)}}
   if((phase==='lane')&&travel>4&&egrets.active()<1&&birdT<=0)birdT=1.5;
   // cameras
   camGoal.ahead=(phase==='raise'||phase==='laneEnd'||(phase==='lane'&&targetLift>.5))&&!targetPeek?1:0;
   camGoal.over=Math.max(camGoal.over,userOver&&(phase==='lane'||phase==='laneEnd')?1:0);
   if(!(userOver&&(phase==='lane'||phase==='laneEnd'))&&phase!=='back'&&phase!=='shift')camGoal.over=0;
   for(const k in cam)cam[k]+=clamp(camGoal[k]-cam[k],-dt*(k==='ahead'?1.5:1.1),dt*(k==='ahead'?1.5:1.1));
   shake=Math.max(0,shake-dt*4);
   warm+=(doneCount()/LANES-warm)*Math.min(1,dt*.8);
 }
 const sunBase=new T.Color(0xffe1b4),sunWarm=new T.Color(1,.72,.42),fogBase=new T.Color(0xd1dfed),fogWarm=new T.Color(.93,.82,.70);
 function placeWorld(){
   const lx=-laneX(lane);
   scenery.position.x=lx;
   fieldGroup.position.set(lx,0,travel);
   model.root.position.x=rootX;model.root.rotation.y=rootYaw;
   model.wheels[2][0].rotation.y=model.wheels[3][0].rotation.y=steer;
   illum.sun.target.position.x=rootX;illum.sun.position.x=illum.sun.userData.x0+rootX;
   const k=warm*warm;
   illum.sun.color.copy(sunBase).lerp(sunWarm,.75*k);scene.fog.color.copy(fogBase).lerp(fogWarm,.6*k);
   renderer.toneMappingExposure*=1-.05*k;
   // touch cues sit on the real parts
   const on=(phase==='latch')||(phase==='unlatch'&&rig.free);
   const I=model.impl.position;
   cueOf.pinL.pos.set(-.556+rootX,I.y+.44,I.z-.14+baseZ);cueOf.pinR.pos.set(.556+rootX,I.y+.44,I.z-.14+baseZ);
   cueOf.top.pos.set(rootX,I.y+.87,I.z-.30+baseZ);
   model.parts.pto.localToWorld(cueOf.pto.pos.set(0,0,.25));
   const wantOn=phase==='latch'?0:1;
   for(const k2 in cueOf)cueOf[k2].on=on&&latchGoal[k2]===wantOn;
   // wider shadow frustum while the rotary stands apart
   const far=rig.free?1:0;
   if(shadowPose.key!==far){
     shadowPose.key=far;
     Object.assign(illum.sun.shadow.camera,far?{left:-3.7,right:3.7,bottom:-3.6,top:5.2}:{left:-3,right:3,bottom:-2.6,top:2.9});
     illum.sun.shadow.camera.updateProjectionMatrix();shadowDirty=true;
   }
 }
 function update(dt) {
   time+=dt;
   wind=.5+.28*Math.sin(time*.31)+.2*Math.sin(time*.83+1);
   gameStep(dt);
   const l=targetLift-lift;
   lift+=clamp(l*smooth(dt,15),-dt*1.16,dt*1.16); if(Math.abs(l)<.0005)lift=targetLift;
   const pk=targetPeek-peekNow;
   peekNow+=clamp(pk*smooth(dt,13),-dt*1.55,dt*1.55);
   if(Math.abs(pk)<.001)peekNow=targetPeek;
   const scaled=dt*(1-.42*peekNow);simTime+=scaled;
   const coupled=hitched();
   const d=adapter.sample(scaled,coupled?motor:0,coupled?lift:1);
   const moved=d.travel!==travel||rootX!==0;
   angle=d.angle;travel=d.travel;ptoNow=d.ptoNow;
   model.root.position.y=baseY+d.rootYOffset;model.root.position.z=baseZ+d.rootZOffset;
   if(d.shadowDirty||(moved&&rig.free)||rootX!==0)shadowDirty=true;
   model.update(lift,angle,simTime,travel,peekNow,ptoNow);
   for(const m of workLights)m.emissiveIntensity=.84+2.68*ptoNow;
   soil.update(scaled,coupled?d.contactLift:1,angle,travel,coupled?ptoNow:0,peekNow);
   field.update(scaled,travel,time);
   illum.expose(peekNow);placeWorld();
   rope.update(time,dt,wind);egrets.update(dt,time);
   updateCamera(dt);
   cues.update(time,camera,viewportW,viewportH);
   motes.update(dt,time,-laneX(lane),travel);
   updateUI();voice(time,lift,clamp(Math.abs(l)*10+(backing||phase==='back'||driving?.5:0)),Math.max(ptoNow,phase==='back'?.5:0),angle,peekNow);
 }
 function draw(){
   const a=performance.now();
   const updateShadow=shadowDirty||angle!==shadowPose.angle||lift!==shadowPose.lift||peekNow!==shadowPose.peek;
   if(updateShadow) {
     renderer.shadowMap.needsUpdate=true;
     shadowDirty=false;shadowPose.angle=angle;shadowPose.lift=lift;shadowPose.peek=peekNow;
     ++shadowCount;
   }
   camera.updateMatrixWorld();soil.clip?.(camera);
   lens.draw(scene,camera,peekNow,eye.distanceTo(aim));renderMs=performance.now()-a;++frames;
 }
 function animate(now) {
   if(manualClock||document.hidden||contextLost){last=0;requestAnimationFrame(animate);return}
   if(last)budget(now-last);
   let delta=last?clamp((now-last)/1000,0,.18):1/60;last=now;
   update(delta);draw();requestAnimationFrame(animate);
 }
 function state(){return {phase,phaseT,lane,lanes:save.field.lanes.slice(),hitched:hitched(),latch:{...latch},lift,targetLift,angle,travel,pto:ptoNow,motor,peek:peekNow,frames,time,renderMs,
   drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,renderScale:scaleTable[speedLevel],renderTarget:[sceneWidth,sceneHeight],quality:lens.canHDR?'HDR16':'SDR',
   birds:egrets.active(),motes:motes.count,cam:{...cam},cues:cues.list.filter(c=>c.on).map(c=>({id:c.id,x:Math.round(c.sx),y:Math.round(c.sy),seen:c.seen})),soil:{area:soil.state().area}}}
 async function start(){
   renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
   illum=makeLight(renderer,scene);lens=makeLens(renderer);renderer.shadowMap.autoUpdate=false;resize();
   illum.sun.userData.x0=illum.sun.position.x;
   field=buildField(scene);scenery=scene.getObjectByName('畔の向こう');
   model=buildModel(scene);rig=model.rig;
   ptoGuard=model.root.getObjectByName('Yellow PTO protective tube');
   model.wheels[2][0].rotation.order=model.wheels[3][0].rotation.order='YXZ';
   model.root.traverse(o=>{if(o.isMesh&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true;if(o.material.name==="Work lamp")workLights.add(o.material)}});
   soil=await buildSoil(scene);
   adapter=makeR2DriveAdapter(soil);baseY=model.root.position.y;baseZ=model.root.position.z;
   // game objects in field metres
   fieldGroup=new T.Group();fieldGroup.name='Plot';scene.add(fieldGroup);
   rope=F.makeRope(T,{half:8.3,height:4.15,sag:.6,kind:'pinwheel',markers:Array.from({length:LANES},(_,i)=>laneX(i))});
   rope.group.position.set(0,0,ROPE);fieldGroup.add(rope.group);
   rope.group.traverse(o=>{if(o.isMesh)o.castShadow=false});
   egrets=F.makeEgrets(T,{count:7,ground:(x,s)=>soil.elevation(x-laneX(lane),s)-.03,area:egretSpot,danger:(x,s)=>danger(x,s)});
   fieldGroup.add(egrets.group);
   cues=F.makeCues(T,scene);for(const id of ['pinL','pinR','top','pto'])cueOf[id]=cues.add(id,.1);
   motes=F.makeMotes(T,scene,500);
   // where the day stands
   lane=Math.max(0,save.field.lanes.findIndex(v=>!v));
   const all=doneCount()>=LANES;if(all)lane=LANES-1;
   for(let i=0;i<LANES;i++)rope.setLit(i,!!save.field.lanes[i]);
   soil.setLane(laneX(lane),done(),NEAR,FAR);
   if(all){adapter.nudge(END);travel=END;rig.free=false;lift=targetLift=1;enter('party')}
   else if(save.field.hitched){rig.free=false;lift=targetLift=1;enter('lane')}
   else enter('approach');
   if(!doneCount()){egrets.land(laneX(5)+.4,-6.2);egrets.land(laneX(3)-.3,-8.4)}
   update(1/60);
   try{linkProbe=makeLinkProbe(renderer,scene,model.root)}catch(e){console.warn('Local reflections unavailable:',e?.message||e)}
   window.farm={state,
     frame(steps=0){manualClock=true;for(let i=0;i<Math.min(steps,7200);i++)update(1/60);draw();return state()},
     resume(){last=0;manualClock=false},
     press:pressPto,lever(v){if(leverLive()){targetLift=v?1:0}},cue:touchCue,
     orbit(y,p,d){ty=y;tp=p;if(d)td=d},over(v){userOver=!!v},
     hit:(x,y)=>pick({x,y})};
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;document.body.classList.add('error')});
   canvas.addEventListener('webglcontextrestored',()=>{
      try{
       const b=new T.PMREMGenerator(renderer);
       illum.probe.dispose();illum.probe=b.fromEquirectangular(illum.tex);scene.environment=illum.probe.texture;b.dispose();renderer.shadowMap.autoUpdate=false;
       try{linkProbe?.target?.dispose();linkProbe=makeLinkProbe(renderer,scene,model.root)}catch(e){console.warn('Local reflections unavailable:',e?.message||e)}
       resize();draw();contextLost=false;document.body.classList.remove('error')
      }catch(e){console.warn(e)}
   });
   window.addEventListener('resize',resize);animate(performance.now());
   document.body.classList.remove('boot');
 }
 start().catch(e=>{console.error(e);document.body.className='error'});
})();
