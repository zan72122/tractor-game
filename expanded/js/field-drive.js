// No samples. Muted until a user activates the speaker.
// Pulse train + crank harmonics, a filtered gear whine, valve hiss and soil rasp.
function makeAudio(button) {
 let ac,voices,active=false,serial=0;
 const C=window.AudioContext||window.webkitAudioContext;
 if(!C){button.hidden=true;return ()=>{}}
 function open() {
   ac=new C({latencyHint:'interactive'});
   const s=ac.createGain();s.gain.value=0;
   const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3400;
   s.connect(lp);lp.connect(ac.destination);
   function channel(vol=0) {
     const g=ac.createGain();g.gain.value=vol;g.connect(s);return g
   }
   const engine=channel(.21),gear=channel(),pump=channel(),grit=channel();
   const phase=new Float32Array(15),cos=new Float32Array(15);
   [0,1,.33,.45,.32,.06,.08,.15,.09,.12,.05,.022,.03,.026,.014].forEach((n,i)=>{phase[i]=n*Math.cos(.73*i+.27);cos[i]=n*Math.sin(.73*i+.27)});
   function osc(f,wave,out) {
     const osc=ac.createOscillator();osc.frequency.value=f;
     if(typeof wave==='string')osc.type=wave;else osc.setPeriodicWave(wave);
     osc.connect(out);osc.start();return osc
   }
   const crank=osc(37,ac.createPeriodicWave(cos,phase),engine);
   const shaft=osc(100,'triangle',gear);
   let seed=49128;
   const rng=()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/2147483648-1};
   const n=ac.createBuffer(1,Math.floor(3.78*ac.sampleRate),ac.sampleRate);
   const d=n.getChannelData(0);let gritEnv=0;
   for(let i=0;i<d.length;i++){gritEnv=Math.max(gritEnv*.991,rng()>.996?rng()*.72+.27:0);d[i]=rng()*(.22+gritEnv)}
   function noise(f,q,g){
     const b=ac.createBufferSource(),filter=ac.createBiquadFilter();b.buffer=n;b.loop=true;
     filter.type='bandpass';filter.frequency.value=f;filter.Q.value=q;b.connect(filter);filter.connect(g);b.start();return filter
   }
   const valve=noise(950,.9,pump),mix=noise(725,.67,grit);
   voices={s,crank,gear,shaft,grit,pump,valve,mix,engine};
 }
 function level(param,v,k=.04) {
   const now=ac.currentTime;
   param.cancelScheduledValues(now);
   param.setTargetAtTime(v,now,k)
 }
 function audible(){
   if(!ac)return;
   const on=active&&!document.hidden;
   level(voices.s.gain,on?.29:0,on?.085:.025);
   const id=++serial;
   if(on){if(ac.state!=='running')ac.resume().catch(()=>{});}
   else setTimeout(()=>{if(serial===id)ac.suspend().catch(()=>{})},180);
 }
 button.onclick=()=>{
   if(!ac)open();
   active=!active;button.setAttribute('aria-pressed',active);audible();
   button.dispatchEvent(new CustomEvent('farm-sound',{detail:active}))
 };
 document.addEventListener('visibilitychange',audible);
 return function(t,lift,move,motor,angle,near) {
   if(!active||document.hidden)return;
   const a=voices,rpm=32+motor*15+1.05*Math.sin(4.8*t)+.73*Math.sin(11.6*t)+1.3*move, bite=Math.max(0,1-lift*4.9)*motor;
   level(a.crank.frequency,rpm);
   level(a.engine.gain,.21+.06*motor-.083*near);
   level(a.gear.gain,.025*motor);
   level(a.shaft.frequency,5.8*rpm+3*Math.sin(angle));
   level(a.pump.gain,.48*move,.03);
   level(a.valve.frequency,1080+145*Math.cos(5*lift));
   level(a.grit.gain,bite*(.45+.27*near)*(.81+.19*Math.cos(4*angle)),.025);
   level(a.mix.frequency,630+127*Math.sin(angle*6.1)+245*near);
 }
}

// All distances in metres. Returns a finite pose even during a pinch or
// simultaneous lift and lens switch; no change to the tractor simulation.
function tractorView(lift,peekNow,yaw,pitch,distance,cycle,aspect){
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const k=peekNow*peekNow*(3-2*peekNow);
  const wide=clamp(1.395/aspect,1,2.46),d=distance*wide;
  const h=.49*lift,z0=Math.sqrt(.86**2-(h-.245)**2)-Math.sqrt(.86**2-.245**2);
  const wx=0,wy=.929+.14*lift-.258*cycle,wz=-.44+.84*cycle;
  const angle=yaw+.109*cycle,R=(5.005-.545*cycle)*d,incl=clamp(.077+pitch+.368*cycle,-.31,1.17);
  const A=R*Math.cos(incl);
  const farX=wx+Math.sin(angle)*A,farZ=wz+Math.cos(angle)*A,farY=Math.max(.118,wy+R*Math.sin(incl));
  const mx=-.38,my=.083+h+clamp(pitch,-.21,.53)*.099,mz=.039+z0;
  // Keep the virtual lens behind the swept cutting radius and in the
  // open slot below the lifted apron, also on the zoom and azimuth limits.
  const angle2=clamp(-.795+yaw*(yaw<0?.32:1.04),-1.055,.16);
  const incl2=clamp(.258+pitch*.53,.081,.494);
  const nearR=clamp(.62*d,.46,1.16);
  const nearX=mx+Math.sin(angle2)*Math.cos(incl2)*nearR;
  const nearZ=mz+Math.max(.344,Math.cos(angle2)*Math.cos(incl2)*nearR);
  const nearY=h+clamp(my-h+Math.sin(incl2)*nearR,.093,.255);
  let x=mix(farX,Math.max(-.908,nearX),k),y=mix(farY,nearY,k),z=mix(farZ,nearZ,k);
  if(k>0){
    // Float downward outside the rear edge before slipping under it.
    const rear=clamp((1.08+z0-z)/.322,0,1),limit=rear*rear*(3-2*rear);
    y=mix(y,Math.min(y,.255+h),limit*k*clamp((k-.48)/.32,0,1));
    if(k>.74&&z-z0<.77){z=Math.max(z,.383+z0);y=Math.min(y,h+.255)}
  }
  return {x,y,z,aimX:mix(wx,mx,k),aimY:mix(wy,my,k),aimZ:mix(wz,mz,k),
    fov:mix(28.25+7.25*cycle,44.5+clamp((d-1)*23,-9.5,4.5),k)};
}

// Fixed internal step: decorative drive / compliant contact dynamics.
// Angles in radians, time in seconds, distance and sink in metres.
// Torque is a dimensionless visual model, not a tractor performance model.
function makeR2Drive(contact=()=>0){
 const h=1/120,tau=2*Math.PI,max=(a,b)=>Math.max(a,b);
 const sat=(x)=>Math.max(0,Math.min(1,x));
 let debt=0,angle=0,travel=0,spin=0,engagement=0,load=0,force=0,sink=0,accel=0,ticks=0;
 // Expansion: the game layer scales ground speed and rotor speed, holds the
 // tractor at a lane end (gate) and repositions it between lanes (nudge).
 const tune={speed:1,rotor:1,gate:1};
 function advance(dt,on,lift) {
  if(!Number.isFinite(dt)||dt<0||dt>.181||!Number.isFinite(lift))throw new RangeError('drive step');
  debt+=dt;
  while(debt+1e-12>=h){
   debt-=h;ticks++;
   engagement+=(on-engagement)*(on?.04083:.06167);
   if(Math.abs(on-engagement)<.00045)engagement=on;
   // Contact response is sampled at the actual rotor phase and presented
   // depth. A raised rotor has zero raw torque from the bed.
   const pressure=engagement*sat(contact(lift-sink/.49,angle,travel));
   const prev=spin;
   load+=(pressure-load)*.135;
   force=2.8*engagement*(1-spin)-.86*load-1.3*spin*(1-engagement);
   spin=sat(spin+h*force);
   if(!on&&spin<.0015){spin=0;if(!engagement)load=0;}
   accel=(spin-prev)/h;
   angle+=tau*h*spin*tune.rotor;
   travel+=.275*tune.speed*tune.gate*h*engagement*(1-.16*load);
   const coupling=spin*engagement;
   // A parked footprint stays slightly loaded, with additional compliance
   // for moving lugs. Keep root displacement tiny compared with the tread.
   let compression=.008+.016*load+.0035*coupling*(.5+.5*Math.sin(15*travel/.708));
   sink+=(compression-sink)*.115;
  }
 }
 const state=()=>({angle,travel,spin,engagement,load,force,sink,accel,ticks,substepSeconds:h});
 return {advance,state,tune,nudge(d){travel+=d}};
}

// Scene A, R2: pure-data drive sampler. Does not touch the DOM, meshes or game loop.
// Requires src/drive.js in the same JS scope and the R2 soil.resistance function.
function makeR2DriveAdapter(soil) {
  if (!soil || typeof soil.resistance !== 'function')
    throw new TypeError('R2 soil.resistance is required');
  if (typeof makeR2Drive !== 'function')
    throw new TypeError('R2 makeR2Drive is required');

  // The R2 model and soil use the same link arc. Return offsets from REST,
  // never deltas to accumulate. The loaded frame drops together with its wheels.
  const reach = lift => Math.sqrt(.86 ** 2 - (.49 * lift - .245) ** 2);
  const engine = makeR2Drive((effectiveLift, phase, metres) =>
    soil.resistance(effectiveLift, phase, metres));
  let lastSink = 0, lastZ = 0;

  function sample(seconds, motor, lift) {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > .181)
      throw new RangeError('sample: seconds must be in [0,.181]');
    if (!(motor === 0 || motor === 1 || motor === true || motor === false))
      throw new TypeError('sample: motor must be 0/1 or a boolean');
    if (!Number.isFinite(lift) || lift < 0 || lift > 1)
      throw new RangeError('sample: normalized lift must be in [0,1]');

    // The engine already subtracts sink/.49 before each 1/120 s load query.
    // Pass the unshifted lift here. Never clamp the computed soil contact lift.
    engine.advance(seconds, Number(motor), lift);
    const s = engine.state();
    const contactLift = lift - s.sink / .49;
    const rootZOffset = reach(contactLift) - reach(lift);
    const shadowDirty = lastSink !== s.sink || lastZ !== rootZOffset;
    lastSink = s.sink;
    lastZ = rootZOffset;
    return { ...s, ptoNow: s.spin, contactLift, rootYOffset: -s.sink,
             rootZOffset, shadowDirty };
  }
  return { sample, tune: engine.tune, nudge: engine.nudge };
}
