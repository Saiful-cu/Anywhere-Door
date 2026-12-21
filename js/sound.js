/* The Wander Door: door sounds and a few seconds of each place */
/* ---------- sound: everything is synthesised, so nothing to download ---------- */
let ac=null,amb=null,nb=null;
function actx(){if(muted||!gestured)return null;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();return ac}catch(e){return null}}
function noise(a){if(!nb){nb=a.createBuffer(1,a.sampleRate*2,a.sampleRate);const d=nb.getChannelData(0);for(let k=0;k<d.length;k++)d[k]=Math.random()*2-1}const s=a.createBufferSource();s.buffer=nb;s.loop=true;s.loopStart=Math.random();return s}
function env(g,t,peak,att,dec){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+att+dec)}
function knock(times=3){
  const a=actx();if(!a)return;const t0=a.currentTime+.02;
  for(let k=0;k<times;k++){const t=t0+k*.17;
    const o=a.createOscillator(),g=a.createGain();o.frequency.setValueAtTime(170,t);o.frequency.exponentialRampToValueAtTime(65,t+.1);env(g,t,.7,.004,.14);o.connect(g).connect(a.destination);o.start(t);o.stop(t+.2);
    const n=noise(a),f=a.createBiquadFilter(),gn=a.createGain();f.type='bandpass';f.frequency.value=1200;env(gn,t,.3,.002,.04);n.connect(f).connect(gn).connect(a.destination);n.start(t);n.stop(t+.08)}
}
function creak(){
  const a=actx();if(!a)return;const t=a.currentTime+.05,o=a.createOscillator(),l=a.createOscillator(),lg=a.createGain(),f=a.createBiquadFilter(),g=a.createGain();
  o.type='sawtooth';o.frequency.setValueAtTime(70,t);o.frequency.linearRampToValueAtTime(115,t+.5);o.frequency.linearRampToValueAtTime(85,t+1);
  l.frequency.value=11;lg.gain.value=18;l.connect(lg).connect(o.frequency);f.type='bandpass';f.frequency.value=950;f.Q.value=7;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.2,t+.15);g.gain.setValueAtTime(.2,t+.75);g.gain.exponentialRampToValueAtTime(.0001,t+1.05);
  o.connect(f).connect(g).connect(a.destination);[o,l].forEach(x=>{x.start(t);x.stop(t+1.1)});
}
function jingle(big){
  const a=actx();if(!a)return;const t=a.currentTime+.05,notes=big?[523,659,784,1047,784,1047]:[659,784,1047];
  notes.forEach((f,k)=>{const o=a.createOscillator(),g=a.createGain(),at=t+k*.11;o.type='triangle';o.frequency.value=f;env(g,at,.16,.01,.35);o.connect(g).connect(a.destination);o.start(at);o.stop(at+.4)});
}
// a rare door opens with a bell instead of a creak: two strikes, bell-like partials
function chime(){
  const a=actx();if(!a)return;const t0=a.currentTime+.03;
  [0,.42].forEach((d,s)=>[[1,.22],[2,.1],[2.76,.08],[5.4,.04]].forEach(([r,v])=>{const o=a.createOscillator(),g=a.createGain(),t=t0+d,f=(s?784:1047)*r;
    o.frequency.value=f;env(g,t,v,.004,1.8/r**.4);o.connect(g).connect(a.destination);o.start(t);o.stop(t+2.2)}));
}
function pop(){const a=actx();if(!a)return;const t=a.currentTime+.02,o=a.createOscillator(),g=a.createGain();o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(880,t+.08);env(g,t,.12,.005,.15);o.connect(g).connect(a.destination);o.start(t);o.stop(t+.2)}
function stopAmb(){if(!amb||!ac)return;const{m,nodes}=amb,t=ac.currentTime;amb=null;try{m.gain.cancelScheduledValues(t);m.gain.setValueAtTime(m.gain.value,t);m.gain.linearRampToValueAtTime(0,t+.3)}catch(e){}nodes.forEach(n=>{try{n.stop(t+.35)}catch(e){}})}
// a few seconds of the place: waves, traffic, wind, birds or crickets
function ambience(i){
  stopAmb();const a=actx();if(!a)return;
  const type=PL[i].type,night=phase(i).key==='night',t=a.currentTime+.05,D=6,m=a.createGain(),nodes=[],R=Math.random;
  m.gain.setValueAtTime(.0001,t);m.gain.exponentialRampToValueAtTime(.9,t+1);m.gain.setValueAtTime(.9,t+D-2);m.gain.exponentialRampToValueAtTime(.0001,t+D);m.connect(a.destination);
  const run=n=>{nodes.push(n);n.start(t);n.stop(t+D+.1);return n};
  const lfo=(freq,depth,param,base)=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=freq;g.gain.value=depth;param.value=base;o.connect(g).connect(param);run(o)};
  const bed=(ft,freq,q,vol)=>{const n=run(noise(a)),f=a.createBiquadFilter(),g=a.createGain();f.type=ft;f.frequency.value=freq;f.Q.value=q;g.gain.value=vol;n.connect(f).connect(g).connect(m);return{f,g}};
  const tone=(at,f0,f1,dur,vol,wave='sine')=>{const o=a.createOscillator(),g=a.createGain();o.type=wave;o.frequency.setValueAtTime(f0,at);o.frequency.exponentialRampToValueAtTime(f1,at+dur);env(g,at,vol,.01,dur);o.connect(g).connect(m);nodes.push(o);o.start(at);o.stop(at+dur+.05)};
  const wind=v=>{const w=bed('bandpass',800,2,v);lfo(.17,350,w.f.frequency,800);lfo(.11,v*.5,w.g.gain,v)};
  const birds=n=>{for(let k=0;k<n;k++){const at=t+.4+R()*4.5,f=2600+R()*1600;tone(at,f,f*1.4,.07+R()*.08,.05);tone(at+.12,f*1.2,f*.9,.06,.04)}};
  const crickets=()=>{const c=bed('bandpass',4600,14,.05);lfo(26,.05,c.g.gain,.05)};
  if(type==='beach'||type==='island'){const w=bed('lowpass',650,.7,.3);lfo(.16,.26,w.g.gain,.3);const s=bed('highpass',3200,.5,.04);lfo(.16,.035,s.g.gain,.04);if(!night)birds(2)}
  else if(type==='city'){bed('lowpass',260,.7,.55);bed('bandpass',1100,.8,.04);if(!night)for(let k=0;k<2;k++){const at=t+1+R()*3.5;tone(at,400,400,.28,.035,'square');tone(at,500,500,.28,.025,'square')}}
  else if(type==='forest'){bed('lowpass',1800,.5,.07);night?crickets():birds(9)}
  else if(type==='savanna'){wind(.12);night?crickets():birds(4)}
  else wind(type==='desert'?.3:.4);
  amb={m,nodes};
}
const muteBtn=$('mute');
function muteDraw(){muteBtn.classList.toggle('off',muted);const l=muted?'Sound is off. Turn it on':'Sound is on. Turn it off';muteBtn.setAttribute('aria-label',l);muteBtn.title=l}
muteBtn.addEventListener('click',()=>{muted=!muted;store('wander-muted',muted?'1':'0');if(muted)stopAmb();muteDraw()});
