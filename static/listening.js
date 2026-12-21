/* Offline optional listening views. One audio source, one active scene, one RAF. */
(() => {
  'use strict';
  const stage = document.getElementById('stage-engine');
  const player = document.getElementById('audio-player');
  if (!stage || !player || typeof App === 'undefined') return;
  const $ = id => document.getElementById(id);
  const read = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
  const modes = ['receiver', 'vinyl', 'room', 'visualizer'];
  const styles = ['bars', 'ribbon', 'orbit', 'terrain', 'rings'];
  let angle = 'overview';
  let view = read('auradisc-studio-view', 'vinyl');
  if (!modes.includes(view)) view = 'vinyl';
  let style = read('auradisc-listening-style', 'bars');
  if (!styles.includes(style)) style = 'bars';
  let lite = read('auradisc-listening-lite', '0') === '1';
  let atmosphere = read('auradisc-karaoke-atmosphere', '0') === '1';
  let fullscreen = false, immersive = false, inViewport = true;
  let scene = null, sceneHost = null, activeCanvas = null, raf = 0, lastTick = 0;
  let context = null, source = null, analyser = null, audioFailed = false;
  let trackKey = null, palette = [52, 120, 229], artworkRequest = 0;
  let unavailable = false;
  let trackLabels = '', controlLabels = '';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const bins = new Uint8Array(256), wave = new Uint8Array(512);
  wave.fill(128);
  const frame = { delta:0, time:0, playing:false, progress:0, bass:0, treble:0, bins, wave, reducedMotion:motion.matches };
  const toolbar = document.createElement('div');
  toolbar.className = 'listening-toolbar';
  toolbar.innerHTML = '<div class="listening-editorial"><span class="listening-eyebrow">MAKE IT YOURS</span><p class="listening-name">Your listening studio<span>.</span></p><p class="listening-intro">Switch the scene. Keep the music.</p></div><div class="listening-tabs" role="group" aria-label="Player view">' +
    [['receiver','Receiver','fa-layer-group'],['vinyl','Vinyl','fa-compact-disc'],['room','Listening room','fa-couch'],['visualizer','Visualizer','fa-wave-square']].map(([key,label,icon]) => `<button type="button" class="listening-button" data-listening-view="${key}" aria-pressed="false"><i class="fa-solid ${icon}" aria-hidden="true"></i>${label}</button>`).join('') + '</div>';
  stage.insertBefore(toolbar, $('coverflow-wrap'));
  function options(suffix, isFullscreen) {
    return `<div class="listening-options"><div class="listening-options-group"><label for="listening-style-${suffix}">Visuals</label><select class="listening-select" id="listening-style-${suffix}" aria-label="Visualizer style"><option value="bars">Vintage spectrum</option><option value="ribbon">Oscilloscope ribbon</option><option value="orbit">Particle orbit</option><option value="terrain">Frequency landscape</option><option value="rings">Resonance rings</option></select><div class="listening-angles" role="group" aria-label="Camera angle">${[['overview','Studio'],['detail','Detail'],['top','Overhead']].map(([key,label])=>`<button type="button" class="listening-button" data-listening-angle="${key}" aria-pressed="${key===angle}">${label}</button>`).join('')}</div><button type="button" class="listening-button listening-lite" aria-pressed="false" title="Reduce rendering resolution and scene detail">Low power</button></div><div class="listening-options-group"><button type="button" class="listening-button listening-save" title="Save this visual as a PNG"><i class="fa-solid fa-camera" aria-hidden="true"></i> Save visual</button>${isFullscreen ? '<select class="listening-select" id="listening-fs-mode" aria-label="Fullscreen scene"><option value="vinyl">Vinyl turntable</option><option value="room">Listening room</option><option value="visualizer">Visualizer</option></select>' : '<button type="button" class="listening-button listening-expand" id="listening-expand">Immersive view ↗</button>'}</div></div>`;
  }
  function hostMarkup(id) {
    return `<div class="listening-canvas-host" id="${id}" role="img" aria-label="Audio-reactive listening scene"><div class="listening-scene-label"><span class="listening-scene-number">01 /</span><span class="listening-scene-caption">THE ANALOG COLLECTION</span></div><div class="listening-overlay"><span class="listening-status">Ready when you are</span><span class="listening-scene-signature">AURA / STUDIO</span></div></div><div class="listening-instruments"><div class="listening-instrument-track"><div class="listening-art-placeholder"><i class="fa-solid fa-compact-disc" aria-hidden="true"></i><img class="listening-artwork" alt="" hidden></div><div><span class="listening-small-label">ON THE DECK</span><strong class="listening-track-title">Select a song</strong><span class="listening-track-artist">Your local listening collection</span></div></div><div class="listening-level"><span class="listening-small-label">SPECTRUM LEVEL</span><div class="listening-meter" aria-hidden="true"><span></span></div><span class="listening-signal-label">Awaiting audio</span></div><div class="listening-clock"><span class="listening-small-label">ELAPSED / REMAINING</span><span class="listening-clock-value">00:00 / −00:00</span><div class="listening-mini-progress" aria-hidden="true"><span></span></div></div></div>`;
  }
  const panel = document.createElement('div');
  panel.id = 'listening-panel'; panel.className = 'listening-panel'; panel.hidden = true;
  panel.innerHTML = hostMarkup('listening-stage-host') + options('stage',false) + '<p class="listening-note">Measured audio, moving light. Playback and your library stay right here.</p>';
  $('coverflow-wrap').after(panel);
  const explore=document.createElement('button');explore.type='button';explore.id='listening-explore';explore.className='listening-explore';
  explore.innerHTML='<span><span class="listening-small-label">STEP INSIDE YOUR MUSIC</span><strong>Explore the studio <span aria-hidden="true">↗</span></strong></span><span class="listening-explore-detail">Vinyl turntable · Listening room · Five visual worlds</span>';
  panel.after(explore);explore.addEventListener('click',()=>setView('vinyl'));
  const modal = $('fullscreen-lyrics-modal');
  const fullPanel = document.createElement('div');
  fullPanel.id = 'listening-fullscreen'; fullPanel.hidden = true;
  fullPanel.innerHTML = hostMarkup('listening-fullscreen-host') + options('full',true);
  modal.insertBefore(fullPanel, $('fs-bottom-bar'));
  const karaoke = document.createElement('canvas');
  karaoke.id = 'karaoke-atmosphere'; karaoke.hidden = true; karaoke.setAttribute('aria-hidden','true');
  modal.prepend(karaoke);
  const fsButton = document.createElement('button');
  fsButton.type='button'; fsButton.id='listening-fs-button'; fsButton.className='listening-button';
  fsButton.textContent='Listening'; fsButton.setAttribute('aria-pressed','false');
  $('fs-view-tabs').append(fsButton);
  const atmosphereButton = document.createElement('button');
  atmosphereButton.type='button'; atmosphereButton.id='karaoke-atmosphere-toggle'; atmosphereButton.className='listening-button';
  atmosphereButton.textContent='Atmosphere'; atmosphereButton.title='Toggle audio-reactive lyric background';
  $('fs-lyric-tools').before(atmosphereButton);
  document.querySelectorAll('.listening-save').forEach(button=>button.classList.add('listening-capture'));

  function unlockAudio() {
    // Analysis failures must never prevent a later gesture from resuming audio.
    if (audioFailed && !context) return;
    try {
      if (!context) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) { audioFailed = true; return; }
        context = new AudioContextClass();
      }
      const connect = () => {
        // Leave normal element playback untouched until the context can run.
        if(!source) {
          source = context.createMediaElementSource(player);
          source.connect(context.destination);
          try {
            analyser = context.createAnalyser(); analyser.fftSize=512; analyser.smoothingTimeConstant=.76;
            source.connect(analyser);
          } catch (_) { analyser=null; }
        }
        audioFailed=!analyser;
        refresh();
      };
      if (context.state === 'suspended' || context.state === 'interrupted') context.resume().then(connect).catch(() => { audioFailed=true; refresh(); });
      else if(context.state==='running')connect();
    } catch (_) { audioFailed = true; }
  }
  document.addEventListener('pointerdown', unlockAudio, {capture:true});
  document.addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) unlockAudio(); }, {capture:true});
  function updateMetrics(now) {
    frame.delta = lastTick ? Math.min((now-lastTick)/1000,.05) : 0;
    frame.time = now/1000; frame.playing = !player.paused && !player.ended && player.readyState>=2;
    frame.progress = Number.isFinite(player.duration) && player.duration>0 ? Math.max(0,Math.min(1,player.currentTime/player.duration)) : 0;
    frame.reducedMotion = motion.matches;
    const live = frame.playing && analyser && context?.state==='running';
    if (live) { analyser.getByteFrequencyData(bins); analyser.getByteTimeDomainData(wave); }
    else { bins.fill(0); wave.fill(128); }
    let low=0, high=0;
    for(let i=0;i<12;i++) low+=bins[i];
    for(let i=80;i<180;i++) high+=bins[i];
    frame.bass=low/(12*255); frame.treble=high/(100*255);
    const elapsed=Number.isFinite(player.currentTime)?player.currentTime:0;
    const remaining=Number.isFinite(player.duration)?Math.max(0,player.duration-elapsed):0;
    const clock=value=>`${Math.floor(value/60).toString().padStart(2,'0')}:${Math.floor(value%60).toString().padStart(2,'0')}`;
    const clockText=`${clock(elapsed)} / −${clock(remaining)}`;
    document.querySelectorAll('.listening-clock-value').forEach(el=>{if(el.textContent!==clockText)el.textContent=clockText;});
    document.querySelectorAll('.listening-mini-progress>span').forEach(el=>{el.style.transform=`scaleX(${frame.progress})`;});
    const level=frame.bass*.65+frame.treble*.35;
    document.querySelectorAll('.listening-meter>span').forEach(el=>{el.style.transform=`scaleX(${motion.matches?0:level})`;});
    const signal=live ? 'Live frequency energy' : frame.playing ? 'Analysis unavailable' : 'Awaiting audio';
    document.querySelectorAll('.listening-signal-label').forEach(el=>{if(el.textContent!==signal)el.textContent=signal;});
    lastTick=now;
    return frame;
  }
  function themeColor() {
    const raw=getComputedStyle(document.documentElement).getPropertyValue('--t-accent').trim().split(/\s+/).map(Number);
    return raw.length===3 && raw.every(Number.isFinite) ? raw : [107,142,35];
  }
  function syncTrack() {
    const track=App.currentTrack;
    const labels=JSON.stringify([track?.title,track?.artist]);
    if(labels!==trackLabels) {
      trackLabels=labels;
      document.querySelectorAll('.listening-track-title').forEach(el => { el.textContent=track?.title || 'Select a song'; });
      document.querySelectorAll('.listening-track-artist').forEach(el => { el.textContent=track?.artist || 'Your local listening collection'; });
    }
    const key=track?.filename || '';
    if (key===trackKey) return;
    trackKey=key;
    document.querySelectorAll('.listening-artwork').forEach(el=>{
      el.hidden=true;el.onload=()=>{el.hidden=false;};el.onerror=()=>{el.hidden=true;};
      if(key)el.src='/api/artwork/'+encodeURIComponent(key).replace(/'/g,'%27');else el.removeAttribute('src');
    });
    if(scene) scene.setTrack(track);
    palette=themeColor();
    const request=++artworkRequest;
    if(!key) return;
    const image=new Image();
    image.onload=() => {
      if(request!==artworkRequest) return;
      try {
        const sample=document.createElement('canvas'); sample.width=sample.height=8;
        const ctx=sample.getContext('2d'); ctx.drawImage(image,0,0,8,8);
        const pixels=ctx.getImageData(0,0,8,8).data; let r=0,g=0,b=0;
        for(let i=0;i<pixels.length;i+=4){r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];}
        palette=[r/64,g/64,b/64].map(v=>Math.round(v*.65+100));
      } catch (_) {} refresh();
    };
    image.src='/api/artwork/'+encodeURIComponent(key).replace(/'/g,'%27');
  }
  function syncLabels() {
    const status=motion.matches ? 'Reduced motion · still view' : audioFailed ? 'Audio visuals unavailable' : !App.currentTrack ? 'Choose a track below' : player.paused ? 'Paused · ready to listen' : analyser && context?.state==='running' ? 'Live audio frequencies' : 'Press play to listen';
    const labels=JSON.stringify([view,style,lite,atmosphere,immersive,status,$('listening-fs-mode').value]);
    if(labels===controlLabels)return;
    controlLabels=labels;
    document.querySelectorAll('[data-listening-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.listeningView===view)));
    document.querySelectorAll('.listening-lite').forEach(b=>b.setAttribute('aria-pressed',String(lite)));
    $('listening-style-stage').value=style; $('listening-style-full').value=style;
    ['stage','full'].forEach(suffix=>{
      const visible=suffix==='stage' ? view==='visualizer' : $('listening-fs-mode').value==='visualizer';
      $('listening-style-'+suffix).hidden=!visible;
      document.querySelector(`label[for="listening-style-${suffix}"]`).hidden=!visible;
      document.querySelector(`#listening-${suffix==='stage'?'panel':'fullscreen'} .listening-angles`).hidden=visible;
    });
    document.querySelectorAll('[data-listening-angle]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.listeningAngle===angle)));
    const captions={receiver:['00 /','THE RECORD COLLECTION'],vinyl:['01 /','THE ANALOG COLLECTION'],room:['02 /','YOUR PRIVATE LISTENING ROOM'],visualizer:['03 /','FREQUENCIES MADE VISIBLE']};
    const caption=captions[immersive?$('listening-fs-mode').value:view];
    document.querySelectorAll('.listening-scene-number').forEach(el=>el.textContent=caption[0]);
    document.querySelectorAll('.listening-scene-caption').forEach(el=>el.textContent=caption[1]);
    atmosphereButton.setAttribute('aria-pressed',String(atmosphere));
    fsButton.setAttribute('aria-pressed',String(immersive));
    document.querySelectorAll('.listening-status').forEach(el=>{if(el.textContent!==status) el.textContent=status;});
  }
  function destroyScene() {
    if(scene) scene.dispose();
    scene=null; sceneHost=null;
    document.querySelectorAll('.listening-canvas-host>canvas,.listening-fallback').forEach(el=>el.remove());
    activeCanvas=null; unavailable=false;
  }
  function fallback(host) {
    if(host.querySelector('.listening-fallback')) return;
    const el=document.createElement('div'); el.className='listening-fallback';
    el.innerHTML='<div class="listening-fallback-disc"></div><p>3D is unavailable on this device. Your music and all playback controls are ready to use.</p>';
    host.prepend(el);
  }
  function currentTarget() {
    if(fullscreen) {
      if(immersive) return {host:$('listening-fullscreen-host'),mode:$('listening-fs-mode').value};
      if(atmosphere && App.fsTab==='lyrics') return {host:modal, mode:'karaoke'};
      return null;
    }
    return view==='receiver' ? null : {host:$('listening-stage-host'),mode:view};
  }
  function fitCanvas(canvas,host) {
    const rect=host.getBoundingClientRect();
    const dpr=Math.min(devicePixelRatio||1,lite?1:1.5);
    const width=Math.max(1,Math.round(rect.width*dpr)),height=Math.max(1,Math.round(rect.height*dpr));
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    return {width,height,dpr};
  }
  function drawVisualizer(canvas,host,karaokeMode) {
    const ctx=canvas.getContext('2d'); if(!ctx)return;
    const {width:w,height:h}=fitCanvas(canvas,host);
    ctx.clearRect(0,0,w,h);
    const color=karaokeMode?palette:themeColor();
    const ink=`rgb(${color.join(',')})`;
    const faint=`rgba(${color.join(',')},.12)`;
    if(karaokeMode) {
      // Soft artwork-coloured light at the edges keeps the lyric column clear.
      const drift=motion.matches?0:Math.sin(frame.time*.12)*w*.035;
      [[w*.12+drift,h*.28],[w*.9-drift,h*.78]].forEach(([x,y])=>{
        const glow=ctx.createRadialGradient(x,y,0,x,y,Math.max(w,h)*.65);
        glow.addColorStop(0,`rgba(${color.join(',')},${.45+frame.bass*.3})`);
        glow.addColorStop(1,`rgba(${color.join(',')},0)`);
        ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      });
    }
    const live=frame.playing&&!motion.matches;
    const kind=karaokeMode?'orbit':style;
    const magnitude=i=>live?bins[Math.min(255,Math.max(0,Math.floor(i)))]/255:0;
    const fill=ctx.createLinearGradient(0,h*.12,0,h*.9);
    fill.addColorStop(0,`rgba(${color.join(',')},.92)`);fill.addColorStop(.6,`rgba(${color.join(',')},.55)`);fill.addColorStop(1,`rgba(${color.join(',')},.06)`);
    ctx.strokeStyle=ink;ctx.fillStyle=fill;ctx.lineWidth=Math.max(1,w/800);
    if(!karaokeMode){
      const light=ctx.createRadialGradient(w*.5,h*.44,5,w*.5,h*.44,w*.52);
      light.addColorStop(0,'rgba(255,255,255,.9)');light.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=light;ctx.fillRect(0,0,w,h);ctx.fillStyle=fill;
      ctx.strokeStyle=faint;
      for(let i=0;i<7;i++){ctx.beginPath();ctx.moveTo(w*.08,h*(.22+i*.095));ctx.lineTo(w*.92,h*(.22+i*.095));ctx.stroke();}
      ctx.font=`500 ${Math.max(9,w*.009)}px Comfortaa,sans-serif`;ctx.fillStyle=`rgba(${color.join(',')},.65)`;ctx.textAlign='left';
      ctx.fillText('FREQUENCY / STUDY '+String(styles.indexOf(kind)+1).padStart(2,'0'),w*.07,h*.13);
      ctx.textAlign='right';ctx.fillText(live?'LIVE SIGNAL':'STILL COMPOSITION',w*.93,h*.13);
      ctx.fillStyle=fill;
    }
    if(kind==='bars') {
      const count=lite?36:64,gap=w*.0035,barW=w*.78/count-gap;
      for(let i=0;i<count;i++){
        const energy=magnitude(Math.pow(i/(count-1),1.9)*220);
        // A static architectural outline remains when the measured signal is zero.
        const outline=(.08+.22*Math.pow(Math.sin(i/count*Math.PI),1.7))*h;
        const barH=Math.max(3,energy*h*.55),x=w*.11+i*(barW+gap);
        ctx.strokeStyle=faint;ctx.strokeRect(x,h*.76-outline,barW,outline);
        ctx.fillStyle=fill;ctx.fillRect(x,h*.76-barH,barW,barH);
        ctx.fillStyle=ink;ctx.fillRect(x,h*.76-barH-5,barW,2);
        ctx.globalAlpha=.12;ctx.fillRect(x,h*.76+9,barW,barH*.22);ctx.globalAlpha=1;
      }
      ctx.fillStyle=ink;ctx.textAlign='left';ctx.font=`500 ${Math.max(8,w*.008)}px Comfortaa,sans-serif`;
      ['20 Hz','100 Hz','1 kHz','10 kHz'].forEach((label,i)=>ctx.fillText(label,w*(.11+i*.255),h*.88));
    } else if(kind==='ribbon') {
      for(let line=8;line>=0;line--){
        ctx.strokeStyle=`rgba(${color.join(',')},${.08+(8-line)*.075})`;ctx.lineWidth=line===0?2.8:1;ctx.beginPath();
        for(let i=0;i<256;i++){
          const x=w*.1+i/255*w*.8;
          const sample=live?(wave[i*2]-128)/128:0;
          const staticCurve=Math.sin(i/255*Math.PI*2)*Math.sin(i/255*Math.PI)*h*.15;
          const y=h*.49+staticCurve+sample*h*.26+line*h*.014;
          if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }ctx.stroke();
      }
    } else if(kind==='terrain') {
      const rows=lite?16:26,cols=lite?44:70;
      for(let row=0;row<rows;row++){
        const z=row/(rows-1),spread=.22+z*.62,baseline=h*(.34+z*.47);
        ctx.beginPath();
        for(let col=0;col<cols;col++){
          const t=col/(cols-1),x=w*(.5-spread/2+t*spread);
          const landscape=Math.sin(t*Math.PI)*(.5+.5*Math.sin(t*8+z*4));
          const energy=magnitude(t*185+row*1.5);
          const y=baseline-(landscape*.12+energy*.22)*h*(.3+z*.7);
          if(!col)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
        ctx.strokeStyle=`rgba(${color.join(',')},${.12+z*.58})`;ctx.lineWidth=1+z*.6;ctx.stroke();
      }
    } else if(kind==='rings') {
      const count=lite?12:20,base=Math.min(w,h)*.12;
      for(let ring=count-1;ring>=0;ring--){
        ctx.strokeStyle=`rgba(${color.join(',')},${.15+(count-ring)/count*.5})`;ctx.lineWidth=ring%4===0?2:1;ctx.beginPath();
        for(let i=0;i<=160;i++){
          const a=i/160*Math.PI*2;
          const sample=live?(wave[Math.floor(i/160*511)]-128)/128:0;
          const r=base+ring*Math.min(w,h)*.013+sample*h*.045;
          const x=w*.5+Math.cos(a)*r*1.5,y=h*.5+Math.sin(a)*r*.8;
          if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }ctx.closePath();ctx.stroke();
      }
    } else {
      const count=lite?120:300,radius=Math.min(w,h)*.29;
      for(let ring=0;ring<4;ring++){
        ctx.strokeStyle=faint;ctx.beginPath();ctx.ellipse(w/2,h/2,radius*(1+ring*.14),radius*(.43+ring*.06),-.3,0,Math.PI*2);ctx.stroke();
      }
      ctx.fillStyle=ink;
      for(let i=0;i<count;i++){
        const a=i/count*Math.PI*2+(live?frame.time*.07:0),energy=magnitude(i%256),layer=i%3;
        const r=radius*(1+layer*.13+energy*.36),x=w/2+Math.cos(a)*r,y=h/2+Math.sin(a)*r*(.47+layer*.05);
        ctx.globalAlpha=.28+energy*.65;ctx.beginPath();ctx.arc(x,y,(1.1+energy*2)*(w/1000+.5),0,Math.PI*2);ctx.fill();
      }ctx.globalAlpha=1;
      if(!karaokeMode){ctx.fillStyle=ink;ctx.font=`700 ${Math.max(18,w*.035)}px Comfortaa,sans-serif`;ctx.textAlign='center';ctx.fillText('aura',w/2,h*.51);}
    }
    ctx.globalAlpha=1;
  }

  function ensureTarget(target) {
    const id=target ? target.host.id+':'+target.mode : '';
    if(id===sceneHost) return;
    destroyScene(); sceneHost=id;
    if(!target) return;
    if(target.mode==='vinyl'||target.mode==='room') {
      try {
        scene=window.AuraScene?.create(target.host,{mode:target.mode,lite,onInvalidate:refresh,onError:()=>{unavailable=true;fallback(target.host);}}) || null;
        if(scene){scene.setTrack(App.currentTrack);scene.setAngle?.(angle,false);}else {unavailable=true;fallback(target.host);}
      } catch(_){unavailable=true;fallback(target.host);}
    } else if(target.mode==='karaoke') activeCanvas=karaoke;
    else {
      activeCanvas=document.createElement('canvas');activeCanvas.setAttribute('aria-hidden','true');target.host.prepend(activeCanvas);
    }
  }
  function render(now) {
    raf=0;
    const target=currentTarget();
    ensureTarget(target);
    updateMetrics(now);syncTrack();syncLabels();
    if(!target)return;
    if(scene)scene.update(frame);
    else if(activeCanvas)drawVisualizer(activeCanvas,target.host,target.mode==='karaoke');
    document.querySelectorAll('.listening-capture').forEach(button=>button.disabled=!(scene?.capture||activeCanvas));
    const visible=!document.hidden && (fullscreen||inViewport);
    // Vinyl needs a few easing frames on pause; no infinite paused animation.
    const easing=target.mode==='vinyl'||target.mode==='room';
    if(!raf && visible && !motion.matches && !unavailable && (frame.playing || (easing && performance.now()<settleUntil))) raf=requestAnimationFrame(render);
  }
  let settleUntil=0;
  function refresh() {
    syncTrack();syncLabels();
    if(document.hidden || (!fullscreen&&!inViewport)) { if(raf)cancelAnimationFrame(raf);raf=0;lastTick=0;return; }
    if(!raf)raf=requestAnimationFrame(render);
  }
  function setView(next) {
    if(!modes.includes(next))return;
    view=next;save('auradisc-studio-view',view);
    $('coverflow-wrap').classList.toggle('hidden',view!=='receiver');
    panel.hidden=view==='receiver';
    explore.hidden=view!=='receiver';
    destroyScene();settleUntil=performance.now()+1400;refresh();
    if(view==='receiver' && window.CoverflowEngine){CoverflowEngine.measure();CoverflowEngine.paint();}
  }
  function onFullscreenChange(show,tab) {
    fullscreen=!!show;
    // A normal Lyrics / Now Playing tab always exits the separate listening view.
    immersive=false;
    fullPanel.hidden=true;fsButton.setAttribute('aria-pressed','false');
    karaoke.hidden=!(fullscreen&&atmosphere&&tab==='lyrics');
    modal.classList.toggle('karaoke-atmosphere-on',!karaoke.hidden);
    atmosphereButton.hidden=!fullscreen||tab!=='lyrics';
    destroyScene();settleUntil=performance.now()+1000;refresh();
  }
  function openListening() {
    if(!fullscreen)toggleFullscreenLyrics(true,'nowplaying');
    fullscreen=true;immersive=true;
    if(view!=='receiver')$('listening-fs-mode').value=view;
    ['fs-nowplaying','fs-lyrics-stream','fs-lang-group','fs-lyric-tools','fs-queue-toggle'].forEach(id=>$(id)?.classList.add('hidden'));
    document.querySelectorAll('.fs-tab-btn').forEach(b=>{b.className='fs-tab-btn listening-button';});
    atmosphereButton.hidden=true;karaoke.hidden=true;modal.classList.remove('karaoke-atmosphere-on');
    fullPanel.hidden=false;fsButton.setAttribute('aria-pressed','true');
    destroyScene();settleUntil=performance.now()+1400;refresh();
  }
  toolbar.addEventListener('click',e=>{const button=e.target.closest('[data-listening-view]');if(button)setView(button.dataset.listeningView);});
  $('listening-expand').addEventListener('click',openListening);fsButton.addEventListener('click',openListening);
  document.querySelectorAll('.listening-lite').forEach(button=>button.addEventListener('click',()=>{lite=!lite;save('auradisc-listening-lite',lite?'1':'0');destroyScene();refresh();}));
  ['stage','full'].forEach(suffix=>$('listening-style-'+suffix).addEventListener('change',e=>{style=e.target.value;save('auradisc-listening-style',style);refresh();}));
  $('listening-fs-mode').addEventListener('change',()=>{destroyScene();refresh();});
  document.querySelectorAll('[data-listening-angle]').forEach(button=>button.addEventListener('click',()=>{
    angle=button.dataset.listeningAngle;controlLabels='';scene?.setAngle?.(angle);settleUntil=performance.now()+1300;refresh();
  }));
  document.querySelectorAll('.listening-capture').forEach(button=>button.addEventListener('click',()=>{
    try{
      const url=scene?.capture ? scene.capture() : activeCanvas?.toDataURL('image/png');
      if(!url)throw new Error('Choose an available visual first.');
      const link=document.createElement('a');link.href=url;link.download='AuraDisc-Studio.png';link.click();
      if(typeof showNotice==='function')showNotice('Your studio visual was saved as a PNG.',false);
    }catch(_){if(typeof showNotice==='function')showNotice('This visual could not be saved. Try another view.');}
  }));
  atmosphereButton.addEventListener('click',()=>{atmosphere=!atmosphere;save('auradisc-karaoke-atmosphere',atmosphere?'1':'0');onFullscreenChange(fullscreen,App.fsTab);});
  ['play','pause','ended','loadedmetadata','emptied','seeked','error'].forEach(event=>player.addEventListener(event,()=>{settleUntil=performance.now()+1800;refresh();}));
  player.addEventListener('timeupdate',()=>{if(!raf)refresh();});
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('resize',()=>{scene?.resize();refresh();});
  motion.addEventListener('change',()=>{destroyScene();refresh();});
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{inViewport=entry.isIntersecting;refresh();},{threshold:0}).observe(stage);
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  window.addEventListener('pagehide',()=>{if(raf)cancelAnimationFrame(raf);raf=0;destroyScene();});
  window.addEventListener('pageshow',refresh);
  window.AuraListening={setView,onFullscreenChange,refresh,getFrame:()=>frame,unlockAudio};
  setView(view);
})();
