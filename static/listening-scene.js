/* AuraDisc's optional product scenes. One renderer, driven by the listening controller. */
(function () {
  'use strict';
  function create(host, options) {
    options = options || {};
    const T = window.THREE;
    if (!host || !T) return null;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: !options.lite, powerPreference: 'low-power' });
    } catch (error) {
      if (options.onError) options.onError(error);
      return null;
    }
    const room = options.mode === 'room';
    let disposed = false, artworkGeneration = 0, filename = null;
    let speed = 0, pointerX = 0, pointerY = 0, armAngle = 0, angle = 'overview';
    const geometries = new Set(), materials = new Set(), textures = new Set();
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(35, 1, 0.1, 90);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lite ? 1 : 1.5));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .95;
    renderer.shadowMap.enabled = !options.lite;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;';
    host.appendChild(renderer.domElement);
    const root = new T.Group();
    scene.add(root);
    function geometry(g) { geometries.add(g); return g; }
    function material(color, metalness, roughness) {
      const m = new T.MeshStandardMaterial({ color: color, metalness: metalness || 0, roughness: roughness === undefined ? 0.5 : roughness });
      // r128 expects linear material colours. These palette values are sRGB;
      // without conversion the white/wood/dark surfaces all wash toward white.
      m.color.convertSRGBToLinear();
      materials.add(m); return m;
    }
    const cream = material(0xf8fbff, 0.12, 0.4);
    const blue = material(0x2469e8, 0.3, 0.35);
    const red = material(0xe74848, 0.2, .4);
    const speakerBlue = material(0xa8c9f5, .1, .6);
    const yellow = material(0xf2d16b, .05, .65);
    const dark = material(0x232d3b, 0.2, 0.58);
    const chrome = material(0xc7d0db, 0.8, 0.24);
    const wood = material(0x9b805c, 0.05, 0.8);
    // Real grain at the object scale: light oak, never a flat brown block.
    const grainCanvas = document.createElement('canvas'); grainCanvas.width = 512; grainCanvas.height = 128;
    const grainContext = grainCanvas.getContext('2d');
    if (grainContext) {
      grainContext.fillStyle = '#c8b79d'; grainContext.fillRect(0, 0, 512, 128);
      for (let y = 0; y < 128; y++) {
        grainContext.strokeStyle = y % 5 === 0 ? 'rgba(83,67,48,.18)' : 'rgba(255,244,222,.2)';
        grainContext.lineWidth = y % 5 === 0 ? 1 : .6; grainContext.beginPath();
        for (let x = 0; x <= 512; x += 8) {
          const drift = Math.sin(x * .018 + y * .13) * 2 + Math.sin(x * .045 + y * .2) * .6;
          if (x === 0) grainContext.moveTo(x, y + drift); else grainContext.lineTo(x, y + drift);
        }
        grainContext.stroke();
      }
    }
    const grainTexture = new T.CanvasTexture(grainCanvas); grainTexture.encoding = T.sRGBEncoding;
    grainTexture.wrapS = grainTexture.wrapT = T.RepeatWrapping; textures.add(grainTexture);
    wood.color.set(0xffffff); wood.map = grainTexture;
    const black = material(0x131b27, 0.18, 0.5);
    const lamp = material(0x67a4f3, 0.1, 0.5);
    lamp.emissive = new T.Color(0x2469e8).convertSRGBToLinear(); lamp.emissiveIntensity = .65;
    const powerMaterial = material(0xed4c4c, .1, .4);
    powerMaterial.emissive = new T.Color(0xe74848).convertSRGBToLinear(); powerMaterial.emissiveIntensity = .6;
    function mesh(g, m, parent, x, y, z) {
      const object = new T.Mesh(geometry(g), m);
      object.position.set(x || 0, y || 0, z || 0);
      object.castShadow = !options.lite; object.receiveShadow = !options.lite;
      (parent || root).add(object); return object;
    }
    function box(w, h, d, m, parent, x, y, z) { return mesh(new T.BoxGeometry(w, h, d), m, parent, x, y, z); }
    function rounded(w, h, d, radius, m, parent, x, y, z) {
      // Extrude a rounded footprint and bevel its top/bottom edges. The mesh's
      // local extrusion is rotated onto Y so cabinet dimensions remain explicit.
      const r = Math.min(radius, w / 3, d / 3), shape = new T.Shape();
      shape.moveTo(-w / 2 + r, -d / 2);
      shape.lineTo(w / 2 - r, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
      shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
      shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
      shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
      const bevel = Math.min(.035, h * .12);
      const g = new T.ExtrudeGeometry(shape, { depth: Math.max(.005, h - bevel * 2), bevelEnabled: !options.lite,
        bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: options.lite ? 3 : 6 });
      g.rotateX(-Math.PI / 2); g.translate(0, -h / 2 + bevel, 0); g.computeVertexNormals();
      return mesh(g, m, parent, x, y, z);
    }
    function cylinder(r, h, m, parent, x, y, z, segments) {
      return mesh(new T.CylinderGeometry(r, r, h, segments || (options.lite ? 48 : 80)), m, parent, x, y, z);
    }
    function disc(r, m, parent, x, y, z) {
      const object = mesh(new T.CircleGeometry(r, options.lite ? 48 : 80), m, parent, x, y, z);
      object.rotation.x = -Math.PI / 2; return object;
    }
    scene.add(new T.HemisphereLight(0xf8fbff, 0x6b7f9b, .62));
    const key = new T.DirectionalLight(0xfffaf3, 1.65); key.position.set(-3, 7, 4); scene.add(key);
    if (!options.lite) {
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -6, near: .5, far: 25 });
      key.shadow.bias = -.00025; key.shadow.normalBias = .025; key.shadow.radius = 3;
    }
    const fill = new T.DirectionalLight(0xe8f2ff, .42); fill.position.set(5, 3, 3); scene.add(fill);
    const rimLight = new T.DirectionalLight(0xfff7e8, 1.1); rimLight.position.set(1, 4, -5); scene.add(rimLight);

    // Cool-white plinth, warm neutral oak, aluminium rim, and charcoal vinyl.
    const deck = new T.Group(); root.add(deck);
    rounded(5.7, .28, 3.85, .22, wood, deck, 0, .1, 0);
    rounded(5.67, .045, 3.82, .21, chrome, deck, 0, .262, 0);
    rounded(5.62, .2, 3.77, .2, cream, deck, 0, .31, 0);
    [-2.2, 2.2].forEach(x => [-1.4, 1.4].forEach(z => cylinder(0.2, 0.2, dark, deck, x, -0.11, z, 24)));
    cylinder(1.57, 0.14, chrome, deck, -0.63, 0.46, 0);
    // Two rows of machined platter marks, submitted as one draw call.
    const strobeCount = options.lite ? 48 : 96;
    const strobeGeometry = geometry(new T.BoxGeometry(.035, .018, .018));
    const strobes = new T.InstancedMesh(strobeGeometry, dark, strobeCount * 2);
    const transform = new T.Object3D();
    for (let i = 0; i < strobeCount * 2; i++) {
      const row = i < strobeCount ? 0 : 1, a = (i % strobeCount) / strobeCount * Math.PI * 2 + row * .02;
      transform.position.set(-.63 + Math.sin(a) * 1.577, .435 + row * .045, Math.cos(a) * 1.577);
      transform.rotation.set(0, a, 0); transform.updateMatrix(); strobes.setMatrixAt(i, transform.matrix);
    }
    deck.add(strobes);
    cylinder(1.52, 0.06, dark, deck, -0.63, 0.55, 0);
    const record = new T.Group(); record.position.set(-0.63, 0.60, 0); deck.add(record);
    const grooveCanvas = document.createElement('canvas'); grooveCanvas.width = grooveCanvas.height = 512;
    const gx = grooveCanvas.getContext('2d');
    if (gx) {
      gx.fillStyle = '#1c2633'; gx.fillRect(0, 0, 512, 512);
      for (let r = 75; r < 256; r += 4) {
        gx.strokeStyle = r % 8 === 3 ? '#45586e' : '#111b28'; gx.lineWidth = 1.3;
        gx.beginPath(); gx.arc(256, 256, r, 0, Math.PI * 2); gx.stroke();
      }
      const sheen = gx.createLinearGradient(0, 50, 512, 460);
      sheen.addColorStop(0, 'rgba(185,211,244,0)'); sheen.addColorStop(.43, 'rgba(185,211,244,.02)');
      sheen.addColorStop(.52, 'rgba(185,211,244,.16)'); sheen.addColorStop(.62, 'rgba(185,211,244,0)');
      gx.fillStyle = sheen; gx.fillRect(0, 0, 512, 512);
    }
    const grooves = new T.CanvasTexture(grooveCanvas); grooves.encoding = T.sRGBEncoding; textures.add(grooves);
    const vinylMaterial = material(0xffffff, 0.28, .42); vinylMaterial.map = grooves;
    disc(1.49, vinylMaterial, record, 0, 0, 0);
    [1.47, 1.43, .59].forEach(r => {
      const ring = mesh(new T.TorusGeometry(r, .006, 4, options.lite ? 64 : 128), dark, record, 0, .003, 0);
      ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    });
    const labelCanvas = document.createElement('canvas'); labelCanvas.width = labelCanvas.height = 512;
    const labelTexture = new T.CanvasTexture(labelCanvas); labelTexture.encoding = T.sRGBEncoding; textures.add(labelTexture);
    const labelMaterial = material(0xffffff, 0.02, .8); labelMaterial.map = labelTexture;
    disc(.53, labelMaterial, record, 0, .007, 0);
    cylinder(.065, .09, chrome, deck, -.63, .66, 0, 24);
    const artworkMaterial = material(0xffffff, 0.02, .85);
    const wallArt = room ? mesh(new T.PlaneGeometry(2.2, 2.2), artworkMaterial, root, 0, 2.8, -3.55) : null;
    if (wallArt) {
      box(2.4, 2.4, .12, wood, root, 0, 2.8, -3.65);
      wallArt.material.map = labelTexture;
    }
    function drawLabel(track, image) {
      const ctx = labelCanvas.getContext('2d'); if (!ctx) return;
      ctx.fillStyle = '#e5efff'; ctx.fillRect(0, 0, 512, 512);
      if (image) {
        const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
        ctx.drawImage(image, ((image.naturalWidth || image.width) - side) / 2, ((image.naturalHeight || image.height) - side) / 2, side, side, 0, 0, 512, 512);
        ctx.fillStyle = 'rgba(19,27,39,.62)'; ctx.fillRect(0, 330, 512, 182);
      } else {
        ctx.strokeStyle = '#9ec3f2'; ctx.lineWidth = 2;
        [216, 225, 232].forEach(r => { ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke(); });
        ctx.fillStyle = '#2469e8'; ctx.textAlign = 'center'; ctx.font = 'bold 33px Comfortaa, sans-serif'; ctx.fillText('AURADISC', 256, 150);
        ctx.font = '16px Comfortaa, sans-serif'; ctx.fillText('ORIGINAL LOCAL RECORDINGS', 256, 184);
      }
      ctx.textAlign = 'center'; ctx.fillStyle = image ? '#ffffff' : '#232d3b';
      ctx.font = 'bold 23px Comfortaa, sans-serif';
      ctx.fillText(String(track && track.title || 'Your next favourite').slice(0, 29), 256, 379, 405);
      ctx.font = '18px Comfortaa, sans-serif'; ctx.fillText(String(track && track.artist || 'THE PERSONAL MUSIC RECEIVER').slice(0, 34), 256, 414, 400);
      ctx.beginPath(); ctx.arc(256, 256, 18, 0, Math.PI * 2); ctx.fillStyle = '#e74848'; ctx.fill();
      labelTexture.needsUpdate = true;
      if (wallArt) wallArt.material.needsUpdate = true;
      if (options.onInvalidate) options.onInvalidate();
    }
    drawLabel(null);

    // Tonearm: an articulated assembly, not a line painted over the scene.
    cylinder(.24, .18, chrome, deck, 1.95, .52, -1.05, 32);
    const arm = new T.Group(); arm.position.set(1.95, .74, -1.05); deck.add(arm);
    const armLift = new T.Group(); arm.add(armLift);
    cylinder(.13, .15, dark, armLift, 0, 0, 0, 24);
    const armVector = new T.Vector3(-.48, 0, 1.85);
    const rod = cylinder(.035, armVector.length(), chrome, armLift, -.24, .03, .925, 12);
    rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), armVector.normalize());
    box(.24, .12, .34, dark, armLift, -.48, -.03, 1.85);
    box(.15, .06, .22, red, armLift, -.48, -.12, 1.88);
    const counterweight = cylinder(.15, .35, chrome, armLift, .09, .03, -.32, 24); counterweight.rotation.x = Math.PI / 2;
    box(.09, .3, .1, chrome, deck, 1.96, .56, .8);
    cylinder(.19, .07, blue, deck, 1.9, .47, 1.25, 32);
    const power = cylinder(.045, .01, powerMaterial, deck, 2.28, .42, 1.25, 16);
    // Printed product markings on a small canvas plate.
    const badgeCanvas = document.createElement('canvas'); badgeCanvas.width = 512; badgeCanvas.height = 128;
    const bx = badgeCanvas.getContext('2d');
    if (bx) { bx.fillStyle = '#f8fbff'; bx.fillRect(0, 0, 512, 128); bx.fillStyle = '#2469e8'; bx.font = 'bold 32px Comfortaa, sans-serif'; bx.fillText('AURADISC', 16, 48); bx.font = '18px Comfortaa, sans-serif'; bx.fillText('DIRECT DRIVE · STEREO', 16, 85); }
    const badgeTexture = new T.CanvasTexture(badgeCanvas); badgeTexture.encoding = T.sRGBEncoding; textures.add(badgeTexture);
    const badgeMat = material(0xffffff, 0, .85); badgeMat.map = badgeTexture;
    const badge = mesh(new T.PlaneGeometry(1.15, .29), badgeMat, deck, 1.63, .417, -.1); badge.rotation.x = -Math.PI / 2;

    const cones = [];
    if (room) {
      rounded(13, .12, 10, .7, material(0xe9edf3, 0, .95), root, 0, -1.5, 0);
      box(13, 7, .12, material(0xe5effc, 0, 1), root, 0, 1.9, -3.8);
      const slats = new T.InstancedMesh(geometry(new T.BoxGeometry(.065, 5.4, .11)), wood, options.lite ? 22 : 44);
      for (let i = 0; i < slats.count; i++) {
        transform.position.set((i - (slats.count - 1) / 2) * (options.lite ? .28 : .14), 1.5, -3.65);
        transform.rotation.set(0, 0, 0); transform.scale.set(1, 1, 1); transform.updateMatrix(); slats.setMatrixAt(i, transform.matrix);
      }
      slats.castShadow = slats.receiveShadow = !options.lite; root.add(slats);
      // Woven rug grounds the studio and catches the turntable's contact shadows.
      const rugCanvas = document.createElement('canvas'); rugCanvas.width = rugCanvas.height = 128;
      const rx = rugCanvas.getContext('2d');
      if (rx) {
        rx.fillStyle = '#d4eadb'; rx.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 128; i += 4) { rx.fillStyle = i % 8 ? '#e2f1e6' : '#c1dccd'; rx.fillRect(i, 0, 1, 128); rx.fillRect(0, i, 128, 1); }
        rx.strokeStyle = '#9ac7ae'; rx.lineWidth = 6; rx.strokeRect(8, 8, 112, 112);
      }
      const rugTexture = new T.CanvasTexture(rugCanvas); rugTexture.encoding = T.sRGBEncoding; textures.add(rugTexture);
      const rugMaterial = material(0xffffff, 0, 1); rugMaterial.map = rugTexture;
      rounded(10.2, .025, 6.2, .3, rugMaterial, root, 0, -1.42, .3);
      rounded(6.9, .24, 4.25, .2, wood, root, 0, -.4, 0);
      [-2.8, 2.8].forEach(x => [-1.4, 1.4].forEach(z => cylinder(.085, 1, dark, root, x, -.95, z, 16)));
      [-4.2, 4.2].forEach(x => {
        rounded(1.35, 2.8, 1.3, .14, cream, root, x, .05, -.8);
        rounded(1.19, 2.64, .07, .03, speakerBlue, root, x, .05, -.12);
        [0.05, .95].forEach((y, index) => {
          const cone = cylinder(index ? .19 : .43, .12, black, root, x, y, -.03, 40); cone.rotation.x = Math.PI / 2; cones.push(cone);
          const rim = mesh(new T.TorusGeometry(index ? .22 : .47, .035, 8, 40), chrome, root, x, y, -.04);
          rim.rotation.z = .1;
          const dome = mesh(new T.SphereGeometry(index ? .1 : .2, 20, 12), dark, root, x, y, .06); dome.scale.z = .4; cones.push(dome);
        });
        // Brass feet and a small bass port distinguish real hi-fi cabinets.
        [-.4, .4].forEach(dx => cylinder(.065, .15, chrome, root, x + dx, -1.4, -.3, 12));
        const port = cylinder(.095, .08, black, root, x, -.87, -.03, 20); port.rotation.x = Math.PI / 2;
      });
      // Sculptural floor lamp and a compact stack of record sleeves.
      cylinder(.42, .08, dark, root, 5.35, -1.37, -2.25, 32);
      cylinder(.025, 4.05, chrome, root, 5.35, .68, -2.25, 12);
      const shade = mesh(new T.ConeGeometry(.62, .62, options.lite ? 24 : 40, 1, true), yellow, root, 5.35, 2.65, -2.25);
      shade.material.side = T.DoubleSide;
      const warm = new T.PointLight(0xffd795, .65, 5, 2); warm.position.set(5.35, 2.3, -2.25); root.add(warm);
      const sleeveColours = [blue, red, yellow];
      sleeveColours.forEach((m, i) => { const sleeve = box(.1, 1.5 + i * .08, 1.6, m, root, -2.45 + i * .12, -.8, -.7); sleeve.rotation.z = -.12; });
      rounded(3.2, .13, .65, .08, cream, root, 0, .65, -3.35);
    }
    // One instanced draw call forms the spectral halo. Its heights always come
    // from the measured FFT; silence leaves a quiet machined ring of ticks.
    const barCount = options.lite ? 48 : 96, haloRadius = room ? 2.95 : 3.65;
    const halo = new T.InstancedMesh(geometry(new T.BoxGeometry(.045, 1, .07)), lamp, barCount);
    const haloHeights = new Float32Array(barCount);
    halo.instanceMatrix.setUsage(T.DynamicDrawUsage); root.add(halo);
    const haloY = room ? -.21 : -.16;
    const haloRing = mesh(new T.TorusGeometry(haloRadius, .012, 6, options.lite ? 64 : 128), blue, root, 0, haloY, 0);
    haloRing.rotation.x = Math.PI / 2; haloRing.castShadow = false;
    const dustCount = options.lite ? 48 : 150;
    const dustPositions = new Float32Array(dustCount * 3), dustSeed = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = dustSeed[i * 3] = Math.sin(i * 12.9898) * 4.6;
      dustPositions[i * 3 + 1] = dustSeed[i * 3 + 1] = .4 + ((i * .61803398875) % 1) * 3.7;
      dustPositions[i * 3 + 2] = dustSeed[i * 3 + 2] = Math.cos(i * 7.233) * 3.3;
    }
    const dustGeometry = geometry(new T.BufferGeometry()); dustGeometry.setAttribute('position', new T.BufferAttribute(dustPositions, 3));
    const dustMaterial = new T.PointsMaterial({ color: 0x8cb9ef, size: options.lite ? .025 : .018, transparent: true, opacity: .4, depthWrite: false });
    materials.add(dustMaterial); const dust = new T.Points(dustGeometry, dustMaterial); root.add(dust);
    if (!room) {
      const platform = cylinder(4.1, .12, material(0xe9eff8, .12, .8), root, 0, -.34, 0, options.lite ? 64 : 128);
      platform.receiveShadow = !options.lite;
      const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
      const sx = shadowCanvas.getContext('2d');
      if (sx) { const gradient = sx.createRadialGradient(64, 64, 8, 64, 64, 64); gradient.addColorStop(0, 'rgba(35,45,59,.27)'); gradient.addColorStop(1, 'rgba(35,45,59,0)'); sx.fillStyle = gradient; sx.fillRect(0, 0, 128, 128); }
      const shadowTexture = new T.CanvasTexture(shadowCanvas); textures.add(shadowTexture);
      const shadowMat = new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }); materials.add(shadowMat);
      const shadow = mesh(new T.PlaneGeometry(8, 6), shadowMat, root, 0, -.27, 0); shadow.rotation.x = -Math.PI / 2;
      shadow.castShadow = shadow.receiveShadow = false;
    }

    function onPointer(event) {
      const bounds = host.getBoundingClientRect();
      pointerX = ((event.clientX - bounds.left) / Math.max(bounds.width, 1) - .5) * 2;
      pointerY = ((event.clientY - bounds.top) / Math.max(bounds.height, 1) - .5) * 2;
    }
    function clearPointer() { pointerX = pointerY = 0; }
    function contextLost(event) {
      event.preventDefault();
      if (options.onError) options.onError(new Error('The 3D view is unavailable.'));
    }
    host.addEventListener('pointermove', onPointer);
    host.addEventListener('pointerleave', clearPointer);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    let baseDistance = 1;
    let cameraTween;
    const cameraTarget = new T.Vector3();
    const cameraAim = new T.Vector3(0, room ? .7 : .1, 0);
    const poses = room ? {
      overview: [5.4, 4.8, 10.5, .7], detail: [3.6, 3.3, 5.8, .4], top: [.001, 12, .001, 0]
    } : {
      overview: [4.14, 5.15, 6.27, .1], detail: [2.8, 2.6, 3.9, .3], top: [.001, 8, .001, .1]
    };
    function setCameraTarget(px, py) {
      const pose = poses[angle];
      cameraTarget.set((pose[0] + px * .2) * baseDistance, (pose[1] - py * .18) * baseDistance, pose[2] * baseDistance);
      cameraAim.set(0, pose[3], 0);
    }
    function setAngle(nextAngle, animate = true) {
      if (disposed) return;
      cameraTween?.kill();
      const startAim = cameraAim.y;
      angle = Object.prototype.hasOwnProperty.call(poses, nextAngle) ? nextAngle : 'overview';
      pointerX = pointerY = 0;
      setCameraTarget(0, 0);
      if (animate && window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const from = camera.position.clone();
        const to = cameraTarget.clone();
        const endAim = cameraAim.y;
        const transition = { progress: 0 };
        cameraTween = gsap.to(transition, { progress: 1, duration: .68, ease: 'power3.inOut',
          onUpdate() {
            camera.position.lerpVectors(from, to, transition.progress);
            cameraAim.y = T.MathUtils.lerp(startAim, endAim, transition.progress);
            camera.lookAt(cameraAim);
            options.onInvalidate?.();
          },
          onComplete() { cameraTween = null; }
        });
      } else {
        cameraTween = null;
        camera.position.copy(cameraTarget);
        camera.lookAt(cameraAim);
      }
      if (options.onInvalidate) options.onInvalidate();
    }
    function resize() {
      if (disposed) return;
      cameraTween?.kill();
      cameraTween = null;
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      baseDistance = Math.max(1, (room ? 1.35 : 1.5) / camera.aspect);
      setCameraTarget(0, 0); camera.position.copy(cameraTarget); camera.lookAt(cameraAim);
      camera.updateProjectionMatrix();
    }
    resize();
    function setTrack(track) {
      if (disposed) return;
      const nextFile = track && track.filename || null;
      if (filename === nextFile && nextFile !== null) return;
      filename = nextFile;
      const generation = ++artworkGeneration;
      drawLabel(track);
      if (!nextFile) return;
      const image = new Image();
      image.onload = function () { if (!disposed && generation === artworkGeneration) drawLabel(track, image); };
      image.onerror = function () { /* The procedural label is already drawn. */ };
      image.src = '/api/artwork/' + encodeURIComponent(nextFile).replace(/'/g, '%27');
    }
    let dustPhase = 0, lastShadowArm = -100;
    function update(frame) {
      if (disposed) return;
      frame = frame || {};
      const dt = Math.min(.1, Math.max(0, Number(frame.delta) || 1 / 60));
      const ease = 1 - Math.exp(-dt * 5);
      const reduced = !!frame.reducedMotion;
      const mechanismEase = reduced ? 1 : ease;
      const bass = frame.playing ? Math.max(0, Math.min(1, Number(frame.bass) || 0)) : 0;
      const treble = frame.playing ? Math.max(0, Math.min(1, Number(frame.treble) || 0)) : 0;
      speed += ((frame.playing && !reduced ? 3.49 : 0) - speed) * mechanismEase;
      record.rotation.y = (record.rotation.y + speed * dt) % (Math.PI * 2);
      const progress = Math.max(0, Math.min(1, Number(frame.progress) || 0));
      armAngle += ((frame.playing ? -.44 - progress * .47 : .06) - armAngle) * mechanismEase;
      arm.rotation.y = armAngle;
      armLift.rotation.x += ((frame.playing ? 0 : -.1) - armLift.rotation.x) * mechanismEase;
      lamp.emissiveIntensity = frame.playing ? .45 + (reduced ? 0 : bass * .7 + treble * .25) : .18;
      power.scale.setScalar(frame.playing ? 1 : .8);
      cones.forEach((cone, i) => { cone.position.z = (i % 2 ? .06 : -.03) + (reduced ? 0 : bass * .07); });
      for (let i = 0; i < barCount; i++) {
        const bins = frame.bins;
        const around = i < barCount / 2 ? i / (barCount / 2) : (barCount - i - 1) / (barCount / 2);
        const value = !reduced && frame.playing && bins && bins.length ? bins[Math.min(bins.length - 1, Math.floor(Math.pow(around, 1.7) * Math.min(bins.length, 160)))] / 255 : 0;
        const h = .045 + value * (room ? .55 : .9);
        haloHeights[i] += (h - haloHeights[i]) * (reduced ? 1 : Math.min(1, dt * 12));
        const a = i / barCount * Math.PI * 2;
        transform.position.set(Math.sin(a) * haloRadius, haloY + haloHeights[i] / 2, Math.cos(a) * haloRadius);
        transform.rotation.set(0, a, 0); transform.scale.set(1, haloHeights[i], 1); transform.updateMatrix(); halo.setMatrixAt(i, transform.matrix);
      }
      halo.instanceMatrix.needsUpdate = true;
      if (frame.playing && !reduced) {
        dustPhase += dt;
        for (let i = 0; i < dustCount; i++) {
          dustPositions[i * 3] = dustSeed[i * 3] + Math.sin(dustPhase * .2 + i) * .12;
          dustPositions[i * 3 + 1] = dustSeed[i * 3 + 1] + Math.sin(dustPhase * .13 + i * .3) * .15;
        }
        dustGeometry.attributes.position.needsUpdate = true;
      }
      dust.visible = !reduced;
      const px = reduced ? 0 : pointerX, py = reduced ? 0 : pointerY;
      if (!cameraTween) {
        setCameraTarget(px, py);
        camera.position.lerp(cameraTarget, reduced ? 1 : Math.min(1, dt * 4));
        camera.lookAt(cameraAim);
      }
      if (Math.abs(armAngle - lastShadowArm) > .025) { renderer.shadowMap.needsUpdate = true; lastShadowArm = armAngle; }
      renderer.render(scene, camera);
    }
    function capture() {
      if (disposed) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    }
    function dispose() {
      if (disposed) return;
      disposed = true; artworkGeneration++;
      cameraTween?.kill();
      host.removeEventListener('pointermove', onPointer); host.removeEventListener('pointerleave', clearPointer);
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose());
      if (key.shadow.map) key.shadow.map.dispose();
      renderer.dispose();
      // Disposal releases GPU allocations; explicitly surrender the browser's scarce
      // context slot as well when switching repeatedly between room and vinyl.
      if (renderer.forceContextLoss) renderer.forceContextLoss();
      renderer.domElement.remove();
    }
    update({ delta: 1, playing: false });
    return { update: update, setTrack: setTrack, resize: resize, dispose: dispose, setAngle: setAngle, capture: capture };
  }
  window.AuraScene = { create: create };
})();
