/* GSAP transitions for the existing player. Playback and rendering own their state. */
(() => {
  const { gsap, Flip, ScrollTrigger, SplitText, Draggable, InertiaPlugin } = window;
  if (!gsap || !Flip || !ScrollTrigger || !SplitText || !Draggable || !InertiaPlugin) return;
  gsap.registerPlugin(Flip, ScrollTrigger, SplitText, Draggable, InertiaPlugin);

  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = () => !preference.matches && !document.hidden;
  const onScreen = element => {
    if (!element || !element.getClientRects().length) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
  };
  let filterTween;
  let artworkTween;

  function filterRows(rows, apply) {
    filterTween?.progress(1);
    const visible = canAnimate() ? Array.from(rows).filter(onScreen).slice(0, 20) : [];
    const previous = visible.length ? Flip.getState(visible) : null;
    apply();
    const remaining = visible.filter(row => !row.hidden);
    if (previous && remaining.length) {
      filterTween = Flip.from(previous, { targets: remaining, duration: .29, ease: 'power2.out' });
    }
  }

  function changeArtwork(index, source) {
    if (!canAnimate()) return;
    const album = document.getElementById('hero-album');
    if (onScreen(album)) {
      gsap.fromTo(album, { y: 10, rotation: -3, opacity: .65 }, {
        y: 0, rotation: 0, opacity: 1, duration: .48, ease: 'power3.out',
        clearProps: 'transform,opacity', overwrite: true
      });
    }
    const from = source?.querySelector('.experience-pick-art img') || source?.querySelector('img');
    const to = document.querySelector('.experience-dock-art');
    if (index < 0 || !from?.naturalWidth || !onScreen(from) || !onScreen(to)) return;
    artworkTween?.progress(1);
    const ghost = from.cloneNode();
    ghost.removeAttribute('id');
    ghost.removeAttribute('loading');
    ghost.alt = '';
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { position: 'fixed', zIndex: 49, pointerEvents: 'none',
      margin: '0', objectFit: 'cover', borderRadius: '10px' });
    const place = element => {
      const { left, top, width, height } = element.getBoundingClientRect();
      Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    };
    place(from);
    document.body.append(ghost);
    const start = Flip.getState(ghost);
    place(to);
    artworkTween = Flip.from(start, { duration: .42, scale: true, ease: 'power3.inOut',
      onComplete: () => ghost.remove() });
  }

  function bindDrag(frame, read, begin, move, finish, select) {
    const proxy = document.createElement('div');
    const glide = { position: 0 };
    let startPosition = 0;
    let scale = 1;
    let tween;
    const stop = () => { tween?.kill(); tween = null; };
    InertiaPlugin.track(glide, 'position');
    Draggable.create(proxy, {
      type: 'x', trigger: frame, allowNativeTouchScrolling: true,
      onClick(event) {
        const card = event?.target?.closest('[data-idx]');
        if (card && frame.contains(card)) select(Number(card.dataset.idx));
      },
      onDragStart() {
        stop();
        begin();
        startPosition = read().position;
        scale = read().pitch || 1;
        glide.position = startPosition;
      },
      onDrag() {
        glide.position = startPosition - (this.x - this.startX) / scale;
        move(glide.position);
      },
      onDragEnd(event) {
        if (!canAnimate() || /cancel$/.test(event?.type || '')) {
          finish(Math.round(glide.position));
          return;
        }
        const velocity = InertiaPlugin.getVelocity(glide, 'position');
        const end = Math.round(glide.position + gsap.utils.clamp(-1.8, 1.8, velocity * .16));
        tween = gsap.to(glide, { inertia: { position: { velocity, end },
          duration: { min: .23, max: .46 } },
          onUpdate: () => move(glide.position), onComplete: () => finish(end) });
      }
    });
    return stop;
  }

  window.AuraMotion = { filterRows, changeArtwork, bindDrag,
    refresh: () => { if (canAnimate()) ScrollTrigger.refresh(true); } };
  document.addEventListener('DOMContentLoaded', () => {
    const media = gsap.matchMedia();
    let introduced = false;
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const hero = document.getElementById('experience-hero');
      if (!hero) return;
      document.documentElement.classList.add('aura-gsap');
      let split;
      const sectionTweens = [];
      if (!introduced) {
        introduced = true;
        split = SplitText.create(hero.querySelector('h2'), { type: 'words', mask: 'words' });
        gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: () => split.revert() })
          .from(split.words, { yPercent: 108, duration: .56, stagger: .055 }, 0)
          .from(hero.querySelectorAll('.experience-hero-copy > p, .experience-hero-actions'),
            { y: 14, opacity: 0, duration: .42, stagger: .08 }, .19)
          .from(hero.querySelectorAll('.experience-album, .experience-yellow-tile, .experience-green-tile'),
            { y: 24, opacity: 0, duration: .62, stagger: .07, clearProps: 'transform,opacity' }, .12);
      }
      gsap.utils.toArray('#experience-picks, #download-queue, #stage-engine').forEach(section => {
        const reveal = () => {
          const targets = section.id === 'experience-picks'
            ? section.querySelectorAll('.experience-section-heading, .experience-pick, .experience-picks-empty')
            : [section];
          sectionTweens.push(gsap.from(targets, { opacity: .45, y: 16, duration: .44,
            stagger: .06, ease: 'power2.out', clearProps: 'opacity,transform' }));
        };
        ScrollTrigger.create({ trigger: section, start: 'top 96%', once: true, onEnter: reveal });
      });
      return () => {
        split?.revert();
        document.documentElement.classList.remove('aura-gsap');
        filterTween?.progress(1);
        artworkTween?.progress(1);
        sectionTweens.forEach(tween => tween.progress(1));
        gsap.killTweensOf(document.getElementById('hero-album'));
        gsap.set(document.getElementById('hero-album'), { clearProps: 'transform,opacity' });
      };
    });
  });
})();
