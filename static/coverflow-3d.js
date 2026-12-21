/* Progressive WebGL jackets; the original DOM carousel owns every interaction. */
(function () {
  'use strict';
  const style = document.createElement('style');
  // CSS size must stay in layout pixels; the drawing buffer scales with DPR.
  // An absolutely positioned canvas otherwise keeps its larger intrinsic size.
  // The projected side cards sit behind the container's plane. Let their
  // explicit pointer-events values decide hit testing through that plane.
  style.textContent = '#cf-frame,#fs-cf-frame{position:relative}.aura-cf-webgl{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0}[id$="cf-cards-container"]{pointer-events:none}.aura-cf-ready>[id$="cards-container"]{z-index:1}.aura-cf-ready [data-idx]{background:transparent!important;box-shadow:none!important;border-color:transparent!important}.aura-cf-ready [data-idx]>img{opacity:0}.aura-cf-ready [data-idx]:focus-visible{outline:3px solid rgb(var(--t-accent));outline-offset:4px}';
  document.head.appendChild(style);

  function create(frame, readState) {
    if (!window.THREE || !frame) return null;
    const T = window.THREE;
    let renderer = null, scene, camera, geometry, frontGeometry;
    let disposed = false, failed = false, pending = 0;
    const jackets = new Map();
    const textures = new Map();
    const ancestors = [];
    for (let p = frame; p && p !== document.body; p = p.parentElement) ancestors.push(p);

    function visible() {
      if (document.hidden || !frame.getClientRects().length) return false;
      const rect = frame.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return false;
      const modal = document.getElementById('fullscreen-lyrics-modal');
      if (modal && !modal.classList.contains('hidden') && !modal.contains(frame)) return false;
      return true;
    }
    function release() {
      frame.classList.remove('aura-cf-ready');
      jackets.forEach(j => { scene.remove(j.group); j.edge.dispose(); j.face.dispose(); j.reflection.dispose(); });
      jackets.clear();
      textures.forEach(entry => { entry.disposed = true; entry.texture.dispose(); });
      textures.clear();
      if (geometry) geometry.dispose();
      if (frontGeometry) frontGeometry.dispose();
      if (renderer) {
        renderer.domElement.removeEventListener('webglcontextlost', contextLost);
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      }
      renderer = null;
    }
    function init() {
      try {
        renderer = new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
        renderer.outputEncoding = T.sRGBEncoding;
        renderer.domElement.className = 'aura-cf-webgl';
        renderer.domElement.setAttribute('aria-hidden','true');
        renderer.domElement.addEventListener('webglcontextlost', contextLost);
        frame.prepend(renderer.domElement);
        scene = new T.Scene();
        camera = new T.PerspectiveCamera(40,1,1,30000);
        scene.add(new T.HemisphereLight(0xfffff3,0x74854d,1.15));
        const key = new T.DirectionalLight(0xffffff,0.65);
        key.position.set(-2,3,5); scene.add(key);
        geometry = new T.BoxGeometry(1,1,0.035);
        frontGeometry = new T.PlaneGeometry(1,1);
        return true;
      } catch (_) { failed = true; release(); return false; }
    }
    function contextLost(event) {
      event.preventDefault(); failed = true; release();
    }
    function fallback(track) {
      const canvas = document.createElement('canvas'); canvas.width=canvas.height=512;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#e8ecda';ctx.fillRect(0,0,512,512);
      ctx.strokeStyle='#819851';ctx.lineWidth=2;
      for(let r=55;r<230;r+=15){ctx.beginPath();ctx.arc(256,225,r,0,Math.PI*2);ctx.stroke();}
      ctx.fillStyle='#526728';ctx.beginPath();ctx.arc(256,225,65,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fbfcf5';ctx.font='bold 19px Comfortaa, sans-serif';ctx.textAlign='center';ctx.fillText('AURA',256,232);
      const texture = new T.CanvasTexture(canvas);texture.encoding=T.sRGBEncoding;return texture;
    }
    function getTexture(track) {
      const key=String(track.filename);
      if(textures.has(key))return textures.get(key).texture;
      const entry={texture:fallback(track),disposed:false};textures.set(key,entry);
      // A detached image avoids TextureLoader's console noise on missing artwork.
      const image = new Image();
      image.onload=()=>{
        if(disposed || entry.disposed)return;
        const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
        const ctx=canvas.getContext('2d');const scale=Math.max(512/image.width,512/image.height);
        ctx.drawImage(image,(512-image.width*scale)/2,(512-image.height*scale)/2,image.width*scale,image.height*scale);
        entry.texture.image=canvas;entry.texture.needsUpdate=true; schedule();
      };
      image.src='/api/artwork/'+encodeURIComponent(key).replace(/'/g,'%27');
      return entry.texture;
    }
    function draw() {
      pending=0;
      if(disposed || failed)return;
      if(!visible()){if(renderer)release();return;}
      const state=readState();
      if(!state || !state.tracks.length){if(renderer)release();return;}
      if(!renderer && !init())return;
      const w=frame.clientWidth,h=frame.clientHeight,size=state.width;
      if(!w || !h || !size)return;
      renderer.setSize(w,h,false);
      camera.position.z=size*3;
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(h/(2*camera.position.z)));
      camera.aspect=w/h;camera.updateProjectionMatrix();
      const keep=new Set(),keepTextures=new Set();
      const count=state.tracks.length;
      state.tracks.forEach((track,index)=>{
        let offset=index-state.pos;
        if(count>1){offset=((offset%count)+count)%count;if(offset>count/2)offset-=count;}
        const distance=Math.abs(offset);if(distance>4.5)return;
        keep.add(index);keepTextures.add(String(track.filename));
        let jacket=jackets.get(index);
        const texture=getTexture(track);
        if(!jacket){
          const group=new T.Group();
          const edge=new T.MeshStandardMaterial({color:0xe4e8d7,roughness:0.72,transparent:true});
          const face=new T.MeshStandardMaterial({map:texture,roughness:0.5,metalness:0.06,transparent:true});
          const reflection=new T.MeshBasicMaterial({map:texture,transparent:true,opacity:0.13,depthWrite:false});
          group.add(new T.Mesh(geometry,edge));
          const cover=new T.Mesh(frontGeometry,face);cover.position.z=0.018;group.add(cover);
          const mirror=new T.Mesh(frontGeometry,reflection);mirror.position.set(0,-1.035,0.017);mirror.scale.y=-1;group.add(mirror);
          jacket={group,edge,face,reflection};jackets.set(index,jacket);scene.add(group);
        }
        jacket.face.map=texture;jacket.reflection.map=texture;
        const ramp=Math.pow(distance,0.56);
        jacket.group.position.set(offset*size*1.05,0,-0.6*size*ramp);
        jacket.group.rotation.y=-T.MathUtils.degToRad(Math.min(44*ramp,82)*Math.sign(offset));
        jacket.group.scale.setScalar(size);
        const edge=count>1?Math.min(1,Math.max(0,count/2-distance)):1;
        jacket.face.opacity=Math.max(0,1-0.1*distance)*edge;
        jacket.edge.opacity=jacket.face.opacity;
        jacket.reflection.opacity=0.10*jacket.face.opacity;
      });
      jackets.forEach((j,index)=>{if(!keep.has(index)){scene.remove(j.group);j.edge.dispose();j.face.dispose();j.reflection.dispose();jackets.delete(index);}});
      textures.forEach((entry,key)=>{if(!keepTextures.has(key)){entry.disposed=true;entry.texture.dispose();textures.delete(key);}});
      renderer.render(scene,camera);
      if(!frame.classList.contains('aura-cf-ready'))frame.classList.add('aura-cf-ready');
    }
    function schedule(){if(!disposed && !pending)pending=requestAnimationFrame(draw);}
    const visibilityObserver=new MutationObserver(schedule);
    ancestors.forEach(el=>visibilityObserver.observe(el,{attributes:true,attributeFilter:['class','style','hidden']}));
    const modal=document.getElementById('fullscreen-lyrics-modal');
    if(modal && !ancestors.includes(modal))visibilityObserver.observe(modal,{attributes:true,attributeFilter:['class']});
    const intersection=new IntersectionObserver(schedule);intersection.observe(frame);
    const resize=new ResizeObserver(schedule);resize.observe(frame);
    document.addEventListener('visibilitychange',schedule);
    return {paint:schedule,dispose(){disposed=true;cancelAnimationFrame(pending);visibilityObserver.disconnect();intersection.disconnect();resize.disconnect();document.removeEventListener('visibilitychange',schedule);release();}};
  }
  window.AuraCoverflow={create};
})();
