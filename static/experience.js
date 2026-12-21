/* A colorful front door and a persistent dock for the existing local player. */
(() => {
  'use strict';
  if(typeof App==='undefined')return;
  const $=id=>document.getElementById(id), player=$('audio-player'), vault=$('vault-rows');
  if(!player||!vault)return;
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const art=track=>'/api/artwork/'+encodeURIComponent(track.filename).replace(/'/g,'%27');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const normalize=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
  let filter='all',signature='',currentFilename=null,searchTimer=0,queuedRefresh=false,queueOpen=false,seekDragging=false,heroVisible=true;
  const hero=document.createElement('section');hero.id='experience-hero';hero.setAttribute('aria-label','Your personal music space');
  hero.innerHTML=`<div class="experience-hero-copy"><span class="experience-eyebrow"><span></span> YOUR PERSONAL MUSIC SPACE</span><h2>Find your<br>next <em>repeat.</em></h2><p>Your collection. Your own little listening world.<br>Press play and make yourself at home.</p><div class="experience-hero-actions"><button type="button" class="experience-primary" id="hero-play"><i class="fa-solid fa-play" aria-hidden="true"></i><span>Start listening</span></button><button type="button" class="experience-secondary" id="hero-library">Explore your library <span aria-hidden="true">↗</span></button></div><div class="experience-hero-foot"><span class="experience-mini-mark" aria-hidden="true">✳</span><span>Good music, kept close.<br><strong id="hero-library-caption">Your local collection awaits.</strong></span></div></div><div class="experience-art-scene" id="experience-art-scene"><div class="experience-blue-orbit" aria-hidden="true"></div><div class="experience-yellow-tile" aria-hidden="true"><span>ON<br>REPEAT</span><i class="fa-solid fa-arrow-trend-up"></i></div><div class="experience-green-tile" aria-hidden="true"><i class="fa-solid fa-music"></i><span>just<br>one more.</span></div><div class="experience-album" id="hero-album"><div class="experience-vinyl" aria-hidden="true"><span>AURA</span></div><div class="experience-sleeve"><div class="experience-sleeve-art"><i class="fa-solid fa-music" aria-hidden="true"></i><img id="hero-artwork" alt="" hidden></div><span class="experience-album-tag">FROM YOUR COLLECTION</span><strong id="hero-track-title">A little room for music.</strong><span id="hero-track-artist">Your next favorite is waiting.</span></div></div><span class="experience-art-caption">A SOUNDTRACK FOR YOUR EVERYDAY.</span><span class="experience-spark experience-spark-one" aria-hidden="true">✳</span><span class="experience-spark experience-spark-two" aria-hidden="true">+</span></div>`;
  $('main-stage').before(hero);
  const picks=document.createElement('section');picks.id='experience-picks';picks.setAttribute('aria-label','Quick picks');
  picks.innerHTML='<div class="experience-section-heading"><div><span class="experience-eyebrow">PICK A MOOD. PRESS PLAY.</span><h2>A little something for you<span>.</span></h2></div><button type="button" id="picks-library">View library <span aria-hidden="true">↗</span></button></div><div id="experience-pick-cards"></div>';
  hero.after(picks);
  $('main-stage').before($('download-queue'));
  const tools=document.createElement('div');tools.id='library-tools';
  tools.innerHTML='<div class="experience-library-search"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input id="library-search" type="search" aria-label="Search your library" placeholder="Find a track or artist in your library…" autocomplete="off"><span id="library-visible-count" role="status" aria-live="polite"></span></div><div class="experience-format-chips" role="group" aria-label="Filter library by audio format">'+[['all','All tracks'],['mp3','MP3'],['flac','FLAC'],['other','Other']].map(([value,label])=>`<button type="button" data-library-format="${value}" aria-pressed="${value==='all'}">${label}<span>0</span></button>`).join('')+'</div>';
  vault.before(tools);
  const empty=document.createElement('div');empty.id='library-filter-empty';empty.hidden=true;
  empty.innerHTML='<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><strong>No tracks match that combination.</strong><span>Try another title, artist, or format.</span><button type="button">Clear filters</button>';
  vault.after(empty);
  const dock=document.createElement('aside');dock.id='experience-dock';dock.setAttribute('aria-label','Music playback dock');
  dock.innerHTML=`<div class="experience-dock-track"><div class="experience-dock-art"><i class="fa-solid fa-compact-disc" aria-hidden="true"></i><img id="dock-artwork" alt="" hidden></div><div><strong id="dock-title">Make room for a favorite</strong><span id="dock-artist">Choose a song from your library</span></div><button type="button" id="dock-library" class="experience-icon-button" aria-label="Go to music library"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></button></div><div class="experience-dock-center"><div class="experience-dock-controls"><button type="button" id="dock-shuffle" class="experience-icon-button" aria-label="Toggle shuffle" aria-pressed="false"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button><button type="button" id="dock-prev" class="experience-icon-button" aria-label="Previous track"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button><button type="button" id="dock-play" aria-label="Play"><i class="fa-solid fa-play" aria-hidden="true"></i></button><button type="button" id="dock-next" class="experience-icon-button" aria-label="Next track"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button><button type="button" id="dock-lyrics" class="experience-icon-button" aria-label="Open fullscreen lyrics"><i class="fa-regular fa-closed-captioning" aria-hidden="true"></i></button></div><div class="experience-dock-progress"><span id="dock-elapsed">0:00</span><input type="range" id="dock-seek" min="0" max="1000" value="0" step="1" aria-label="Seek through current track"><span id="dock-duration">0:00</span></div></div><div class="experience-dock-extra"><i class="fa-solid fa-volume-high" aria-hidden="true"></i><input type="range" id="dock-volume" min="0" max="100" step="1" value="70" aria-label="Playback volume"><button type="button" id="dock-queue-toggle" class="experience-icon-button" aria-label="Show up next" aria-expanded="false" aria-controls="dock-queue"><i class="fa-solid fa-list-ul" aria-hidden="true"></i></button></div><div id="dock-queue" hidden><div class="experience-queue-heading"><strong>Up next</strong><button type="button" id="dock-queue-close" class="experience-icon-button" aria-label="Close up next"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div><div id="dock-queue-tracks"></div><span class="experience-queue-note">Library order · shuffle may change playback order</span></div>`;
  document.body.append(dock);document.body.classList.add('has-experience-dock');

  function trackImage(image,track){
    image.onload=()=>{image.hidden=false;};image.onerror=()=>{image.hidden=true;};image.hidden=true;
    if(track?.filename)image.src=art(track);else image.removeAttribute('src');
  }
  function fmt(seconds){const value=Number.isFinite(seconds)?Math.max(0,seconds):0;return `${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`;}
  function scrollLibrary(){ $('download-queue').scrollIntoView({behavior:motion.matches?'instant':'smooth',block:'start'});setTimeout(()=>$('library-search').focus({preventScroll:true}),motion.matches?0:350); }
  function filterLibrary(animated=false){
    const query=normalize($('library-search').value.trim());let visible=0;
    const tracks=App.library.map((t,i)=>({t,i})).filter(({t})=>!App.playlistFilter||App.playlistFilter.has(t.filename));
    const rows=vault.querySelectorAll('.vault-row');
    const counts={all:tracks.length,mp3:0,flac:0,other:0};
    tracks.forEach(({t})=>{const type=normalize(t.format);counts[type==='mp3'?'mp3':type==='flac'?'flac':'other']++;});
    const apply=()=>rows.forEach((row,index)=>{
      const track=tracks[index]?.t;
      const format=normalize(track?.format||row.querySelector('.vault-format')?.textContent);
      const type=format==='mp3'?'mp3':format==='flac'?'flac':'other';
      const haystack=track?normalize(`${track.title} ${track.artist} ${track.filename}`):normalize(row.textContent);
      const match=(!query||haystack.includes(query))&&(filter==='all'||type===filter);
      row.hidden=!match;if(match)visible++;
    });
    if(animated&&window.AuraMotion)AuraMotion.filterRows(rows,apply);else apply();
    document.querySelectorAll('[data-library-format]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.libraryFormat===filter));button.querySelector('span').textContent=String(counts[button.dataset.libraryFormat]);});
    $('library-visible-count').textContent=`${visible} / ${tracks.length}`;
    empty.hidden=visible>0||tracks.length===0;
    if(animated)window.AuraMotion?.refresh();
  }
  function updatePicks(){
    const next=JSON.stringify(App.library.map(t=>[t.filename,t.title,t.artist,t.format]));
    if(signature===next)return;signature=next;
    window.AuraMotion?.refresh();
    $('hero-library-caption').textContent=App.library.length?`${App.library.length} local ${App.library.length===1?'track':'tracks'}. All yours.`:'Your local collection awaits.';
    const box=$('experience-pick-cards');
    if(!App.library.length){box.innerHTML='<div class="experience-picks-empty"><i class="fa-solid fa-plus" aria-hidden="true"></i><div><strong>Your favorites belong here.</strong><span>Use the song search above to add your first track.</span></div><button type="button">Find a song ↗</button></div>';box.querySelector('button').onclick=()=>$('url-input').focus();return;}
    box.innerHTML=App.library.slice(0,4).map((track,index)=>`<button type="button" class="experience-pick" data-experience-index="${index}" aria-label="Play ${esc(track.title)} by ${esc(track.artist)}"><span class="experience-pick-art"><i class="fa-solid ${['fa-record-vinyl','fa-music','fa-headphones','fa-compact-disc'][index]}" aria-hidden="true"></i><img src="${art(track)}" alt="" loading="lazy"><span class="experience-pick-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span></span><span class="experience-pick-info"><span class="experience-pick-type">${esc(track.format||'LOCAL AUDIO')}</span><strong>${esc(track.title)}</strong><span>${esc(track.artist||'Unknown artist')}</span></span><span class="experience-pick-number">0${index+1}</span></button>`).join('');
    box.querySelectorAll('img').forEach(image=>{image.onerror=()=>{image.hidden=true;};});
    box.querySelectorAll('[data-experience-index]').forEach(button=>button.onclick=()=>{
      const index=Number(button.dataset.experienceIndex);
      window.AuraMotion?.changeArtwork(index,button);
      playTrack(index);
    });
  }
  function updateTrack(){
    const track=App.currentTrack||App.library[0]||null;
    const key=JSON.stringify([!!App.currentTrack,track?.filename,track?.title,track?.artist]);
    if(currentFilename===key)return;const previous=currentFilename;currentFilename=key;
    $('hero-track-title').textContent=track?.title||'A little room for music.';
    $('hero-track-artist').textContent=track?.artist||'Your next favorite is waiting.';
    $('dock-title').textContent=App.currentTrack?.title||'Make room for a favorite';
    $('dock-artist').textContent=App.currentTrack?.artist||'Choose a song from your library';
    trackImage($('hero-artwork'),track);trackImage($('dock-artwork'),App.currentTrack);
    if(previous!==null) {
      if(window.AuraMotion)AuraMotion.changeArtwork(App.currentIndex);
      else if(!motion.matches&&hero.animate)$('hero-album').animate([{transform:'translateY(12px) rotate(-3deg)',opacity:.6},{transform:'translateY(0) rotate(0)',opacity:1}],{duration:520,easing:'cubic-bezier(.2,.7,.2,1)'});
    }
  }
  function syncDock(){
    updateTrack();const playing=!player.paused&&!player.ended;
    hero.dataset.playing=String(playing&&heroVisible&&!document.hidden);
    $('dock-play').setAttribute('aria-label',playing?'Pause':'Play');$('dock-play').querySelector('i').className='fa-solid '+(playing?'fa-pause':'fa-play');
    $('hero-play').querySelector('span').textContent=!App.library.length?'Find a song':playing?'Pause for a moment':App.currentTrack?'Keep listening':'Start listening';
    $('hero-play').querySelector('i').className='fa-solid '+(playing?'fa-pause':'fa-play');
    $('dock-shuffle').setAttribute('aria-pressed',String(!!App.shuffle));
    $('dock-play').disabled=!App.library.length;
    $('dock-prev').disabled=App.currentIndex<=0;
    $('dock-next').disabled=!App.library.length||App.currentIndex>=App.library.length-1;
    $('dock-seek').disabled=!Number.isFinite(player.duration)||player.duration<=0;
    const progress=Number.isFinite(player.duration)&&player.duration>0?player.currentTime/player.duration:0;
    if(!seekDragging)$('dock-seek').value=String(Math.round(progress*1000));
    $('dock-seek').style.setProperty('--range-progress',`${progress*100}%`);
    $('dock-elapsed').textContent=fmt(player.currentTime);$('dock-duration').textContent=fmt(player.duration);
    $('dock-volume').value=String(Math.round(player.volume*100));$('dock-volume').style.setProperty('--range-progress',`${player.volume*100}%`);
    document.querySelectorAll('[data-experience-index]').forEach(button=>button.classList.toggle('is-playing',playing&&Number(button.dataset.experienceIndex)===App.currentIndex));
  }
  function renderUpNext(){
    const start=App.currentIndex<0?0:App.currentIndex+1;
    const upcoming=App.library.map((track,index)=>({track,index})).slice(start,start+8);
    $('dock-queue-tracks').innerHTML=upcoming.length?upcoming.map(({track,index})=>`<button type="button" data-queue-index="${index}"><span class="experience-queue-index">${String(index+1).padStart(2,'0')}</span><span><strong>${esc(track.title)}</strong><small>${esc(track.artist)}</small></span><i class="fa-solid fa-play" aria-hidden="true"></i></button>`).join(''):'<p class="experience-queue-empty">You’ve reached the end of your library.</p>';
    $('dock-queue-tracks').querySelectorAll('[data-queue-index]').forEach(button=>button.onclick=()=>{playTrack(Number(button.dataset.queueIndex));setQueue(false);});
  }
  function setQueue(open){queueOpen=open;$('dock-queue').hidden=!open;$('dock-queue-toggle').setAttribute('aria-expanded',String(open));if(open){renderUpNext();$('dock-queue-close').focus();}}
  function syncModal(){
    const open=Array.from(document.querySelectorAll('[role="dialog"],dialog')).some(el=>el.tagName==='DIALOG'?el.open:!el.classList.contains('hidden')&&!el.hidden);
    if(open&&dock.contains(document.activeElement))document.activeElement.blur();
    dock.hidden=open;dock.inert=open;
    if(open)setQueue(false);
  }
  function refresh(){queuedRefresh=false;updatePicks();filterLibrary();syncDock();if(queueOpen)renderUpNext();}
  function scheduleRefresh(){if(!queuedRefresh){queuedRefresh=true;queueMicrotask(refresh);}}
  $('hero-play').onclick=()=>{if(App.library.length)togglePlay();else $('url-input').focus();};$('hero-library').onclick=scrollLibrary;$('picks-library').onclick=scrollLibrary;$('dock-library').onclick=scrollLibrary;
  $('dock-play').onclick=()=>togglePlay();$('dock-prev').onclick=()=>$('btn-prev').click();$('dock-next').onclick=()=>$('btn-next').click();
  $('dock-shuffle').onclick=()=>{$('btn-shuffle').click();syncDock();};$('dock-lyrics').onclick=()=>toggleFullscreenLyrics(true,'lyrics');
  $('dock-seek').oninput=event=>{if(Number.isFinite(player.duration))player.currentTime=player.duration*Number(event.target.value)/1000;syncDock();};
  $('dock-seek').addEventListener('pointerdown',()=>{seekDragging=true;});
  const finishSeek=()=>{if(seekDragging){seekDragging=false;syncDock();}};
  window.addEventListener('pointerup',finishSeek);
  window.addEventListener('pointercancel',finishSeek);
  $('dock-volume').oninput=event=>setAppVolume(Number(event.target.value)/100);
  $('dock-queue-toggle').onclick=()=>setQueue(!queueOpen);$('dock-queue-close').onclick=()=>{setQueue(false);$('dock-queue-toggle').focus();};
  dock.addEventListener('keydown',event=>{if(event.key==='Escape'&&queueOpen){event.preventDefault();event.stopPropagation();setQueue(false);$('dock-queue-toggle').focus();}});
  document.addEventListener('pointerdown',event=>{if(queueOpen&&!dock.contains(event.target))setQueue(false);});
  $('library-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>filterLibrary(true),80);});
  tools.querySelectorAll('[data-library-format]').forEach(button=>button.onclick=()=>{filter=button.dataset.libraryFormat;filterLibrary(true);});
  empty.querySelector('button').onclick=()=>{$('library-search').value='';filter='all';filterLibrary(true);};
  ['play','pause','timeupdate','loadedmetadata','emptied','ended','error','volumechange','seeked'].forEach(event=>player.addEventListener(event,syncDock));
  new MutationObserver(scheduleRefresh).observe(vault,{childList:true});
  document.querySelectorAll('[role="dialog"],dialog').forEach(dialog=>new MutationObserver(syncModal).observe(dialog,{attributes:true,attributeFilter:['class','hidden','open']}));
  let tiltFrame=0,pointerX=0,pointerY=0;
  const scene=$('experience-art-scene');
  scene.addEventListener('pointermove',event=>{
    if(motion.matches||event.pointerType==='touch')return;
    const rect=scene.getBoundingClientRect();pointerX=((event.clientX-rect.left)/rect.width-.5)*7;pointerY=((event.clientY-rect.top)/rect.height-.5)*-5;
    if(!tiltFrame)tiltFrame=requestAnimationFrame(()=>{tiltFrame=0;scene.style.setProperty('--hero-rx',`${pointerY}deg`);scene.style.setProperty('--hero-ry',`${pointerX}deg`);});
  });
  scene.addEventListener('pointerleave',()=>{if(tiltFrame)cancelAnimationFrame(tiltFrame);tiltFrame=0;scene.style.setProperty('--hero-rx','0deg');scene.style.setProperty('--hero-ry','0deg');});
  motion.addEventListener('change',()=>{scene.style.setProperty('--hero-rx','0deg');scene.style.setProperty('--hero-ry','0deg');});
  new IntersectionObserver(([entry])=>{heroVisible=entry.isIntersecting;syncDock();}).observe(hero);
  document.addEventListener('visibilitychange',syncDock);
  window.AuraExperience={refresh,filterLibrary,scrollLibrary};refresh();syncModal();
})();
