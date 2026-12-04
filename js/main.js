(function () {
  'use strict';

  const CONFIG = window.PORTFOLIO_CONFIG || {};

  // Every load starts at the top; never restore a previous scroll position
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  document.addEventListener('DOMContentLoaded', () => window.scrollTo(0, 0));

  /* ============================================================
     0. HERO BANNER FIT & CONTINUOUS FLIP PRELOADER
     ============================================================ */
  const htmlEl = document.documentElement;
  const curtain = document.getElementById('curtainPreloader');
  const curtainBackdrop = document.getElementById('curtainBackdrop');
  const curtainLockup = document.getElementById('curtainLockup');
  const curtainLineFirst = document.getElementById('curtainLineFirst');
  const curtainLineLast = document.getElementById('curtainLineLast');
  const curtainRule = document.getElementById('curtainRule');
  const bannerText = document.getElementById('heroBannerText') || document.querySelector('.hero-banner-text');
  const heroWordFirst = document.getElementById('heroWordFirst');
  const heroWordLast = document.getElementById('heroWordLast');
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  let lenis = null;

  function fitBanner() {
    if (!bannerText) return;
    const band = bannerText.parentElement;
    if (!band) return;
    const styles = window.getComputedStyle(bannerText);
    const pad = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
    const avail = band.clientWidth - pad;
    if (avail <= 0) return;

    bannerText.style.fontSize = '100px';
    const measure = bannerText.getBoundingClientRect().width - pad;
    if (!measure) return;
    bannerText.style.fontSize = (100 * avail / measure).toFixed(2) + 'px';
  }

  fitBanner();

  function getWordRangeRect(wordEl) {
    if (!wordEl) return null;
    if (wordEl.firstChild && typeof document.createRange === 'function') {
      const range = document.createRange();
      range.selectNodeContents(wordEl);
      const rect = range.getBoundingClientRect();
      if (rect && rect.width > 0) return rect;
    }
    return wordEl.getBoundingClientRect();
  }

  function revealHeroImmediately() {
    htmlEl.classList.remove('curtain-pending', 'curtain-lock', 'curtain-reduced');
    if (bannerText) bannerText.classList.add('is-landed');
    document.body.classList.add('hero-ready');
    if (curtain) {
      curtain.setAttribute('aria-hidden', 'true');
      curtain.classList.add('is-done');
    }
  }

  function splitCurtainLetters() {
    if (!curtainLockup) return [];
    const existing = Array.from(curtainLockup.querySelectorAll('.curtain-letter'));
    if (existing.length > 0) return existing;
    const lines = Array.from(curtainLockup.querySelectorAll('.curtain-line'));
    const letters = [];
    lines.forEach((line) => {
      const text = (line.textContent || '').trim();
      line.textContent = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const wrap = document.createElement('span');
        wrap.className = 'curtain-letter-wrap';
        const inner = document.createElement('span');
        inner.className = 'curtain-letter';
        inner.textContent = ch === ' ' ? '\u00A0' : ch;
        wrap.appendChild(inner);
        line.appendChild(wrap);
        letters.push(inner);
      }
    });
    return letters;
  }

  // Align each preloader letter's gradient slice with the hero banner's horizontal gradient
  function syncCurtainGradient() {
    if (!curtainLineFirst || !curtainLineLast || !bannerText || !heroWordFirst || !heroWordLast) return;
    const heroRect = bannerText.getBoundingClientRect();
    const h1 = getWordRangeRect(heroWordFirst);
    const h2 = getWordRangeRect(heroWordLast);
    if (!heroRect.width || !h1 || !h2 || !h1.width || !h2.width) return;

    const u1Start = (h1.left - heroRect.left) / heroRect.width;
    const u1Width = h1.width / heroRect.width;
    const u2Start = (h2.left - heroRect.left) / heroRect.width;
    const u2Width = h2.width / heroRect.width;

    [
      { line: curtainLineFirst, wordStart: u1Start, wordSpan: u1Width },
      { line: curtainLineLast, wordStart: u2Start, wordSpan: u2Width }
    ].forEach(({ line, wordStart, wordSpan }) => {
      const lineRect = line.getBoundingClientRect();
      if (!lineRect.width) return;
      const wraps = Array.from(line.querySelectorAll('.curtain-letter-wrap'));
      wraps.forEach((wrap) => {
        const letter = wrap.querySelector('.curtain-letter');
        if (!letter) return;
        const wRect = wrap.getBoundingClientRect();
        if (!wRect.width) return;
        const t = (wRect.left - lineRect.left) / lineRect.width;
        const tw = wRect.width / lineRect.width;
        const uStart = wordStart + t * wordSpan;
        const uWidth = tw * wordSpan;
        const bgWidthPx = (2.6 / uWidth) * wRect.width;
        const bgOffsetXPx = -(uStart / uWidth) * wRect.width;
        letter.style.backgroundSize = `${bgWidthPx.toFixed(2)}px 100%`;
        letter.style.backgroundPosition = `${bgOffsetXPx.toFixed(2)}px 50%`;
      });
    });
  }

  function finishCurtain() {
    if (!curtain) return;
    if (bannerText) bannerText.classList.add('is-landed');
    curtain.classList.add('is-done');
    curtain.style.willChange = 'auto';
    htmlEl.classList.remove('curtain-pending', 'curtain-lock', 'curtain-reduced');
    window.scrollTo(0, 0);
    document.body.classList.add('hero-ready');
    fitBanner();
    document.dispatchEvent(new CustomEvent('curtaincomplete'));
    if (lenis && typeof lenis.resize === 'function') lenis.resize();
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }

  function runCurtainPreloader() {
    const armed = htmlEl.classList.contains('curtain-pending') && curtain;
    if (!armed || !curtainLineFirst || !curtainLineLast || !bannerText || !heroWordFirst || !heroWordLast) {
      revealHeroImmediately();
      return;
    }

    htmlEl.classList.add('curtain-js');
    const letters = splitCurtainLetters();
    const startTime = performance.now();
    let transitioned = false;
    let finished = false;

    const SAFETY_TIMEOUT_MS = 5800;
    const HOLD_TOTAL_MS = 2950;
    const FLIP_DURATION_S = 0.72;
    const FLIP_STAGGER_S = 0.065;
    const MOVE_DURATION_S = 0.92;

    const safetyTimer = setTimeout(() => {
      if (!finished) {
        finished = true;
        revealHeroImmediately();
      }
    }, SAFETY_TIMEOUT_MS);

    function waitForDisplayFont() {
      if (!document.fonts || !document.fonts.ready) return Promise.resolve();
      const fontLoad = typeof document.fonts.load === 'function'
        ? document.fonts.load('400 100px "Bebas Neue"', 'RISHABHGUPTA').catch(() => {})
        : Promise.resolve();
      return Promise.race([
        Promise.all([fontLoad, document.fonts.ready.catch(() => {})]),
        new Promise((resolve) => setTimeout(resolve, 950))
      ]);
    }

    function launchTransition() {
      if (transitioned || finished) return;
      transitioned = true;

      fitBanner();

      const c1 = curtainLineFirst.getBoundingClientRect();
      const c2 = curtainLineLast.getBoundingClientRect();
      const heroRect = bannerText.getBoundingClientRect();
      const r1 = getWordRangeRect(heroWordFirst);
      const r2 = getWordRangeRect(heroWordLast);

      if (!c1.width || !c2.width || !heroRect.height || !r1 || !r2 || !r1.width || !r2.width) {
        clearTimeout(safetyTimer);
        finished = true;
        finishCurtain();
        return;
      }

      const scale1 = r1.width / c1.width;
      const scale2 = r2.width / c2.width;
      const dx1 = (r1.left + r1.width / 2) - (c1.left + c1.width / 2);
      const dy1 = (heroRect.top + heroRect.height / 2) - (c1.top + c1.height / 2);
      const dx2 = (r2.left + r2.width / 2) - (c2.left + c2.width / 2);
      const dy2 = (heroRect.top + heroRect.height / 2) - (c2.top + c2.height / 2);

      curtain.classList.add('is-exiting');
      curtain.setAttribute('aria-hidden', 'true');

      const completeAll = () => {
        if (finished) return;
        finished = true;
        clearTimeout(safetyTimer);
        finishCurtain();
      };

      if (typeof window.gsap !== 'undefined') {
        const tl = window.gsap.timeline({ onComplete: completeAll });

        if (curtainRule) {
          tl.to(curtainRule, {
            scaleX: 0,
            opacity: 0,
            transformOrigin: 'right center',
            duration: 0.22,
            ease: 'power2.in'
          }, 0);
        }

        // Separate horizontal spread slightly earlier so RISHABH and GUPTA never collide mid-arc
        tl.to(curtainLineFirst, {
          x: dx1,
          duration: MOVE_DURATION_S * 0.88,
          ease: 'power3.inOut',
          force3D: true
        }, 0.04);

        tl.to(curtainLineFirst, {
          y: dy1,
          scale: scale1,
          duration: MOVE_DURATION_S,
          ease: 'expo.inOut',
          force3D: true
        }, 0.04);

        tl.to(curtainLineLast, {
          x: dx2,
          duration: MOVE_DURATION_S * 0.88,
          ease: 'power3.out',
          force3D: true
        }, 0.04);

        tl.to(curtainLineLast, {
          y: dy2,
          scale: scale2,
          duration: MOVE_DURATION_S,
          ease: 'expo.inOut',
          force3D: true
        }, 0.08);

        if (curtainBackdrop) {
          tl.to(curtainBackdrop, {
            opacity: 0,
            duration: 0.52,
            ease: 'power2.inOut'
          }, 0.36);
        }

        tl.call(() => {
          document.body.classList.add('hero-ready');
        }, null, 0.44);
      } else {
        // Fallback if GSAP failed to load
        const dur = MOVE_DURATION_S * 1000;
        const easing = 'cubic-bezier(0.76, 0, 0.24, 1)';
        if (curtainRule && curtainRule.animate) {
          curtainRule.animate(
            [{ transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(0)', opacity: 0 }],
            { duration: 240, easing: 'ease-in', fill: 'forwards' }
          );
        }
        curtainLineFirst.animate(
          [
            { transform: 'translate3d(0, 0, 0) scale(1)' },
            { transform: `translate3d(${dx1}px, ${dy1}px, 0) scale(${scale1})` }
          ],
          { duration: dur, delay: 40, easing, fill: 'forwards' }
        );
        const lastAnim = curtainLineLast.animate(
          [
            { transform: 'translate3d(0, 0, 0) scale(1)' },
            { transform: `translate3d(${dx2}px, ${dy2}px, 0) scale(${scale2})` }
          ],
          { duration: dur, delay: 40, easing, fill: 'forwards' }
        );
        if (curtainBackdrop && curtainBackdrop.animate) {
          curtainBackdrop.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 520, delay: 360, easing: 'ease-in-out', fill: 'forwards' }
          );
        }
        setTimeout(() => document.body.classList.add('hero-ready'), 440);
        lastAnim.onfinish = completeAll;
      }
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!transitioned && !finished) {
          fitBanner();
          syncCurtainGradient();
        }
      }).catch(() => {});
    }

    waitForDisplayFont().then(() => {
      if (finished) return;
      fitBanner();
      syncCurtainGradient();

      // Double rAF guarantees initial unflipped state paints cleanly before flipping in
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (finished) return;
          const flipTotalMs = ((letters.length - 1) * FLIP_STAGGER_S + FLIP_DURATION_S) * 1000;

          if (typeof window.gsap !== 'undefined') {
            window.gsap.set(letters, {
              rotateX: -92,
              yPercent: 22,
              opacity: 0,
              transformOrigin: '50% 60%',
              force3D: true
            });
            window.gsap.to(letters, {
              rotateX: 0,
              yPercent: 0,
              opacity: 1,
              duration: FLIP_DURATION_S,
              stagger: FLIP_STAGGER_S,
              ease: 'power3.out',
              force3D: true
            });
            if (curtainRule) {
              window.gsap.fromTo(curtainRule,
                { scaleX: 0, opacity: 1, transformOrigin: 'left center' },
                { scaleX: 1, duration: 0.75, delay: 0.95, ease: 'power2.out' }
              );
            }
          } else {
            letters.forEach((letter, idx) => {
              if (letter.animate) {
                const anim = letter.animate(
                  [
                    { transform: 'rotateX(-92deg) translate3d(0, 22%, 0)', opacity: 0 },
                    { transform: 'rotateX(0deg) translate3d(0, 0, 0)', opacity: 1 }
                  ],
                  {
                    duration: FLIP_DURATION_S * 1000,
                    delay: idx * FLIP_STAGGER_S * 1000,
                    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
                    fill: 'forwards'
                  }
                );
                anim.onfinish = () => letter.classList.add('is-in');
              } else {
                letter.classList.add('is-in');
              }
            });
            if (curtainRule && curtainRule.animate) {
              curtainRule.animate(
                [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
                { duration: 750, delay: 950, easing: 'ease-out', fill: 'forwards' }
              );
            }
          }

          const elapsed = performance.now() - startTime;
          const remainingToTarget = Math.max(flipTotalMs + 650, HOLD_TOTAL_MS - elapsed);
          setTimeout(launchTransition, remainingToTarget);
        });
      });
    });
  }

  runCurtainPreloader();

  // The one skip case: bfcache restore
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      revealHeroImmediately();
      window.scrollTo(0, 0);
    }
  });

  // Live Mumbai IST clock for Hero Identity block
  const mumbaiTimeEl = document.getElementById('mumbaiTime');
  function updateMumbaiTime() {
    if (!mumbaiTimeEl) return;
    try {
      const fmt = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
      mumbaiTimeEl.textContent = `${fmt} IST`;
    } catch (e) {
      mumbaiTimeEl.textContent = 'IST';
    }
  }
  updateMumbaiTime();
  setInterval(updateMumbaiTime, 60000);

  /* ============================================================
     1. LENIS SMOOTH SCROLL
     ============================================================ */
  let lenisPausedByUi = false;
  let lenisRafId = 0;

  function canUseLenis() {
    return typeof window.Lenis === 'function' && !motionQuery.matches && finePointerQuery.matches;
  }

  function lenisFrame(time) {
    lenisRafId = 0;
    if (document.hidden) return;
    if (lenis && !lenis.isStopped) lenis.raf(time);
    if (lenis && lenis.isScrolling) requestLenisFrame();
  }

  function requestLenisFrame() {
    if (!lenisRafId && !document.hidden) {
      lenisRafId = requestAnimationFrame(lenisFrame);
    }
  }

  function initLenis() {
    if (lenis || !canUseLenis()) return;
    lenis = new window.Lenis({
      lerp: 0.1,
      duration: 1.2,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      autoRaf: false,
      autoResize: true,
      anchors: { offset: -80, duration: 1.05 },
      prevent: (node) => !!(node && node.closest && node.closest('[data-lenis-prevent]')),
      respectReducedMotion: true
    });
    lenis.on('scroll', () => {
      if (window.ScrollTrigger) window.ScrollTrigger.update();
      requestLenisFrame();
    });
    requestLenisFrame();
  }

  function destroyLenis() {
    if (lenis) {
      lenis.destroy();
      lenis = null;
    }
  }

  function setLenisPaused(paused) {
    lenisPausedByUi = paused;
    if (!lenis) return;
    if (paused) lenis.stop();
    else lenis.start();
  }

  function smoothScrollTo(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    if (lenis) {
      lenis.scrollTo(el, { offset: -80, duration: 1.0 });
      return;
    }
    el.scrollIntoView({ behavior: motionQuery.matches ? 'auto' : 'smooth', block: 'start' });
  }

  initLenis();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (lenisRafId) cancelAnimationFrame(lenisRafId);
      lenisRafId = 0;
      if (lenis) lenis.stop();
      return;
    }
    if (lenis && !lenisPausedByUi) lenis.start();
    requestLenisFrame();
  });

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', () => {
      if (motionQuery.matches) destroyLenis();
      else initLenis();
    });
    finePointerQuery.addEventListener('change', (e) => {
      if (e.matches) initLenis();
      else destroyLenis();
    });
  }

  /* ============================================================
     1B. HERO BANNER — KEEP NAME FIT ON FONTS / RESIZE
     ============================================================ */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(fitBanner).catch(() => {});
  }

  let bannerResizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(bannerResizeTimer);
    bannerResizeTimer = setTimeout(fitBanner, 150);
  });
  window.addEventListener('load', fitBanner);

  if (typeof window.ResizeObserver === 'function' && bannerText && bannerText.parentElement) {
    const bandObserver = new window.ResizeObserver(() => fitBanner());
    bandObserver.observe(bannerText.parentElement);
  }

  /* ============================================================
     3. DIRECTIONAL REVEALS
     ============================================================ */
  const revealObserver = ('IntersectionObserver' in window && !motionQuery.matches)
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' })
    : null;

  function observeReveals(root = document) {
    const items = Array.from(root.querySelectorAll('.reveal-item'));
    items.forEach((el) => {
      if (el.dataset.stagger) {
        el.style.setProperty('--stagger', el.dataset.stagger);
      }
      if (revealObserver) {
        revealObserver.observe(el);
      } else {
        el.classList.add('is-visible');
      }
    });
  }

  observeReveals(document);

  /* ============================================================
     3A. APPROACH STATEMENT — SCRUBBED WORD-BY-WORD REVEAL
     ============================================================ */
  const approachStatement = document.getElementById('approachStatement');
  const hasScrollMotion = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  let approachTween = null;
  let approachResizeTimer = null;

  function buildApproachStatement() {
    if (!approachStatement || !hasScrollMotion || motionQuery.matches) return;

    if (approachTween) {
      if (approachTween.scrollTrigger) approachTween.scrollTrigger.kill();
      approachTween.kill();
      approachTween = null;
    }

    const raw = approachStatement.dataset.rawText || approachStatement.textContent.trim();
    approachStatement.dataset.rawText = raw;
    approachStatement.innerHTML = raw
      .split(/\s+/)
      .map((word) => `<span class="approach-word">${word}</span>`)
      .join(' ');

    const words = Array.from(approachStatement.querySelectorAll('.approach-word'));
    if (!words.length) return;

    window.gsap.registerPlugin(window.ScrollTrigger);

    // Very wide screens can leave the block shorter than 60% of the viewport —
    // cap the end there so start/end can never invert.
    const isShortBlock = approachStatement.offsetHeight < window.innerHeight * 0.6;
    const endPoint = isShortBlock ? 'bottom 20%' : 'bottom 15%';

    approachTween = window.gsap.fromTo(words, { '--word-alpha': 0 }, {
      '--word-alpha': 1,
      ease: 'none',
      stagger: 0.08,
      scrollTrigger: {
        trigger: approachStatement,
        start: 'top 85%',
        end: endPoint,
        scrub: 0.8,
        invalidateOnRefresh: true
      }
    });
  }

  function clearApproachStatement() {
    if (!approachStatement) return;
    if (approachTween) {
      if (approachTween.scrollTrigger) approachTween.scrollTrigger.kill();
      approachTween.kill();
      approachTween = null;
    }
    if (approachStatement.dataset.rawText) {
      approachStatement.textContent = approachStatement.dataset.rawText;
    }
  }

  buildApproachStatement();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (hasScrollMotion && !motionQuery.matches) {
        buildApproachStatement();
        window.ScrollTrigger.refresh();
      }
    }).catch(() => {});
  }

  window.addEventListener('resize', () => {
    if (!hasScrollMotion || motionQuery.matches) return;
    clearTimeout(approachResizeTimer);
    approachResizeTimer = setTimeout(() => {
      buildApproachStatement();
      window.ScrollTrigger.refresh();
    }, 150);
  });

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', () => {
      if (motionQuery.matches) clearApproachStatement();
      else buildApproachStatement();
    });
  }

  /* ============================================================
     3A2. APPROACH — PINNED STACKING CARDS
     ============================================================ */
  const approachPin = document.getElementById('approachPin');
  const approachStage = document.getElementById('approachStage');
  const approachCards = Array.from(document.querySelectorAll('.approach-card'));
  let approachMedia = null;

  function initApproachPin() {
    if (!hasScrollMotion || !approachPin || !approachStage || approachCards.length !== 3) return null;

    window.gsap.registerPlugin(window.ScrollTrigger);
    if (approachMedia) approachMedia.revert();
    approachMedia = window.gsap.matchMedia();

    approachMedia.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
      const [cardOne, cardTwo, cardThree] = approachCards;

      // Clear the CSS reveal state — the pinned stack owns opacity and transform here
      approachCards.forEach((card) => { card.style.transition = 'none'; });
      window.gsap.set(approachCards, { opacity: 1, scale: 1, y: 0, xPercent: -50, yPercent: -50 });
      window.gsap.set([cardTwo, cardThree], { yPercent: 175 });

      const stack = window.gsap.timeline({
        defaults: { ease: 'none', duration: 0.5 },
        scrollTrigger: {
          trigger: approachPin,
          start: 'top top',
          end: '+=200%',
          scrub: 0.6,
          pin: true,
          anticipatePin: 1,
          invalidateOnRefresh: true
        }
      });

      stack
        .to(cardTwo, { yPercent: -50 }, 0)
        .to(cardOne, { scale: 0.94, opacity: 0.55, y: -32 }, 0)
        .to(cardThree, { yPercent: -50 }, 0.5)
        .to(cardTwo, { scale: 0.94, opacity: 0.55, y: -32 }, 0.5);

      return () => {
        stack.scrollTrigger && stack.scrollTrigger.kill();
        stack.kill();
        approachCards.forEach((card) => { card.style.transition = ''; });
        window.gsap.set(approachCards, { clearProps: 'all' });
      };
    });

    return approachMedia;
  }

  initApproachPin();

  window.addEventListener('load', () => {
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  });

  /* ============================================================
     3B. SELECTED WORK STAGE INDICATORS
     ============================================================ */
  const workCards = Array.from(document.querySelectorAll('#workStageGrid .work-card'));
  const workDots = Array.from(document.querySelectorAll('[data-work-dot]'));
  const workPrevBtn = document.getElementById('workPrevBtn');
  const workNextBtn = document.getElementById('workNextBtn');
  let featuredWorkIndex = -1;

  function setFeaturedWork(idx) {
    if (!workCards.length) return;
    featuredWorkIndex = (idx + workCards.length) % workCards.length;
    workCards.forEach((c, i) => c.classList.toggle('is-featured', i === featuredWorkIndex));
    workDots.forEach((d, i) => d.classList.toggle('is-active', i === featuredWorkIndex));
  }

  workDots.forEach((dot) => {
    dot.addEventListener('click', () => setFeaturedWork(Number(dot.dataset.workDot) || 0));
  });
  if (workPrevBtn) workPrevBtn.addEventListener('click', () => setFeaturedWork(featuredWorkIndex - 1));
  if (workNextBtn) workNextBtn.addEventListener('click', () => setFeaturedWork(featuredWorkIndex + 1));

  /* ============================================================
     4. VIDEO & CREATIVE SHOWCASE
        - Desktop: Autoplay muted on viewport entry + single unmute toggle
        - Mobile: Tap-to-play with original audio, paused initially, zero pre-buffering
     ============================================================ */
  const videoGrid = document.getElementById('videoGrid');
  const videoFilterBtns = Array.from(document.querySelectorAll('[data-video-filter]'));
  const videosData = Array.isArray(CONFIG.videos) ? CONFIG.videos : [];
  const interiorGrid = document.getElementById('interiorGrid');
  const interiorFilterBtns = Array.from(document.querySelectorAll('[data-interior-filter]'));
  const interiorVideosData = Array.isArray(CONFIG.interiorVideos) ? CONFIG.interiorVideos : [];
  const mobileViewportQuery = window.matchMedia('(max-width: 767px)');
  const coarsePointerQuery = window.matchMedia('(hover: none) and (pointer: coarse)');

  function isMobileVideoMode() {
    return mobileViewportQuery.matches || coarsePointerQuery.matches;
  }

  let currentVideoFilter = 'all';
  let currentMobileMode = isMobileVideoMode();
  let currentInteriorFilter = 'all';
  let currentInteriorMode = isMobileVideoMode();
  let activeUnmutedCard = null;
  let activeMobileCard = null;

  function muteCard(card) {
    if (!card) return;
    const vid = card.querySelector('.video-player');
    if (vid) vid.muted = true;
    card.classList.remove('is-unmuted');
    card.setAttribute('aria-pressed', 'false');
    if (activeUnmutedCard === card) activeUnmutedCard = null;
  }

  function toggleCardSound(card) {
    const vid = card.querySelector('.video-player');
    if (!vid) return;

    if (card.classList.contains('is-unmuted')) {
      muteCard(card);
      return;
    }

    if (activeUnmutedCard && activeUnmutedCard !== card) {
      muteCard(activeUnmutedCard);
    }

    vid.muted = false;
    card.classList.add('is-unmuted');
    card.setAttribute('aria-pressed', 'true');
    activeUnmutedCard = card;

    if (vid.paused) {
      vid.play().then(() => card.classList.add('is-playing')).catch(() => {
        vid.muted = true;
        card.classList.remove('is-unmuted');
        vid.play().then(() => card.classList.add('is-playing')).catch(() => {});
      });
    }
  }

  function stopMobileCard(card, resetTime) {
    if (!card) return;
    const vid = card.querySelector('.video-player');
    card.classList.remove('is-playing', 'is-buffering');
    card.setAttribute('aria-pressed', 'false');
    if (vid) {
      vid.pause();
      if (resetTime) {
        try { vid.currentTime = 0; } catch (e) {}
      }
    }
    if (activeMobileCard === card) activeMobileCard = null;
  }

  function toggleMobileCard(card) {
    const vid = card.querySelector('.video-player');
    if (!vid) return;

    if (activeMobileCard === card && !vid.paused) {
      stopMobileCard(card, false);
      return;
    }

    if (activeMobileCard && activeMobileCard !== card) {
      stopMobileCard(activeMobileCard, false);
    }

    // Ensure playsInline / webkit-playsinline + synchronous play() in user gesture for iOS Safari
    vid.playsInline = true;
    vid.setAttribute('playsinline', '');
    vid.setAttribute('webkit-playsinline', 'true');
    if (!vid.getAttribute('src') && vid.dataset.src) {
      vid.setAttribute('src', vid.dataset.src);
    }
    vid.muted = false;
    vid.defaultMuted = false;
    vid.loop = false;
    activeMobileCard = card;
    card.setAttribute('aria-pressed', 'true');
    card.classList.add('is-buffering');

    try {
      const p = vid.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          card.classList.remove('is-buffering');
          if (activeMobileCard === card && !vid.paused) {
            card.classList.add('is-playing');
          }
        }).catch(() => {
          // If unmuted autoplay-policy check rejects on WebKit edge case, retry muted
          vid.muted = true;
          const retry = vid.play();
          if (retry && typeof retry.then === 'function') {
            retry.then(() => {
              card.classList.remove('is-buffering');
              card.classList.add('is-playing');
            }).catch(() => stopMobileCard(card, false));
          } else {
            stopMobileCard(card, false);
          }
        });
      } else {
        card.classList.remove('is-buffering');
        card.classList.add('is-playing');
      }
    } catch (err) {
      stopMobileCard(card, false);
    }
  }

  function playCardMuted(card) {
    const vid = card.querySelector('.video-player');
    if (!vid) return;
    if (!vid.getAttribute('src') && vid.dataset.src) {
      vid.setAttribute('src', vid.dataset.src);
    }
    if (card !== activeUnmutedCard) vid.muted = true;
    const p = vid.play();
    if (p && typeof p.then === 'function') {
      p.then(() => card.classList.add('is-playing')).catch(() => {});
    } else {
      card.classList.add('is-playing');
    }
  }

  function pauseDesktopCard(card) {
    const vid = card.querySelector('.video-player');
    if (!vid) return;
    vid.pause();
    if (card.classList.contains('is-unmuted')) {
      muteCard(card);
    }
  }

  // Progressive background preparation for upcoming desktop videos
  const desktopPrewarmObserver = ('IntersectionObserver' in window)
    ? new IntersectionObserver((entries) => {
        if (isMobileVideoMode()) return;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const vid = entry.target.querySelector('.video-player');
          if (vid) {
            if (!vid.getAttribute('src') && vid.dataset.src) {
              vid.setAttribute('src', vid.dataset.src);
            }
            if (vid.preload === 'none') vid.preload = 'metadata';
          }
          desktopPrewarmObserver.unobserve(entry.target);
        });
      }, { rootMargin: '450px 0px' })
    : null;

  const videoViewportObserver = ('IntersectionObserver' in window)
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const card = entry.target;
          const mobileMode = card.classList.contains('is-mobile-mode');
          if (mobileMode) {
            // Mobile: NEVER autoplay; only pause if scrolling away from a playing reel
            if (!entry.isIntersecting) {
              stopMobileCard(card, false);
            }
          } else if (entry.isIntersecting) {
            playCardMuted(card);
          } else {
            pauseDesktopCard(card);
          }
        });
      }, { threshold: 0.25 })
    : null;

  function buildVideoCard(item, idx, mobileMode) {
    const card = document.createElement('article');
    const isLandscape = item.format === 'landscape';
    card.className = `video-card reveal-item ${isLandscape ? 'is-landscape' : 'is-reel'}${mobileMode ? ' is-mobile-mode' : ''}`;
    card.dataset.reveal = 'up';
    card.dataset.stagger = String(idx % 4);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', 'false');
    card.setAttribute(
      'aria-label',
      mobileMode ? `${item.title} — tap to play` : `${item.title} — tap to toggle sound`
    );

    const posterSrc = item.poster || '';
    const hasVideo = Boolean(item.videoSrc);
    let videoElHtml = '';
    if (hasVideo) {
      if (mobileMode) {
        // iOS Safari & mobile: keep src present with preload="none" so 0 bytes buffer upfront
        // while allowing synchronous vid.play() inside the tap gesture.
        videoElHtml = `<video class="video-player" src="${item.videoSrc}"${posterSrc ? ` poster="${posterSrc}"` : ''} playsinline webkit-playsinline="true" x-webkit-airplay="allow" preload="none"></video>`;
      } else {
        const preloadMode = idx < 4 ? 'metadata' : 'none';
        videoElHtml = `<video class="video-player" src="${item.videoSrc}"${posterSrc ? ` poster="${posterSrc}"` : ''} muted loop playsinline webkit-playsinline="true" preload="${preloadMode}"></video>`;
      }
    }

    card.innerHTML = `
      <div class="video-frame">
        ${posterSrc ? `<img class="video-poster" src="${posterSrc}" alt="${item.title}" loading="lazy" decoding="async" />` : ''}
        ${videoElHtml}
        <span class="video-mobile-play" aria-hidden="true">
          <svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
        </span>
        <span class="video-sound-badge" aria-hidden="true">
          <svg class="icon-sound-off" viewBox="0 0 24 24">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <line x1="22" y1="9" x2="16" y2="15"></line>
            <line x1="16" y1="9" x2="22" y2="15"></line>
          </svg>
          <svg class="icon-sound-on" viewBox="0 0 24 24">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
          </svg>
        </span>
      </div>
      <div class="video-meta">
        <h3 class="video-title">${item.title}</h3>
        <p class="video-desc">${item.caption || ''}</p>
      </div>
    `;

    if (hasVideo) {
      const vidEl = card.querySelector('.video-player');
      vidEl.playsInline = true;
      vidEl.addEventListener('playing', () => {
        card.classList.remove('is-buffering');
        card.classList.add('is-playing');
      });
      vidEl.addEventListener('waiting', () => {
        if (mobileMode && activeMobileCard === card) card.classList.add('is-buffering');
      });
      vidEl.addEventListener('error', () => {
        card.classList.remove('is-buffering', 'is-playing');
        if (mobileMode && activeMobileCard === card) {
          stopMobileCard(card, false);
          showToast('Video could not load — tap to retry');
        }
      });

      if (mobileMode) {
        vidEl.addEventListener('ended', () => stopMobileCard(card, true));
        card.addEventListener('click', () => toggleMobileCard(card));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleMobileCard(card);
          }
        });
      } else {
        card.addEventListener('click', () => toggleCardSound(card));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleCardSound(card);
          }
        });
        if (desktopPrewarmObserver) desktopPrewarmObserver.observe(card);
      }

      if (videoViewportObserver) {
        videoViewportObserver.observe(card);
      } else if (!mobileMode) {
        playCardMuted(card);
      }
    }

    return card;
  }

  function renderVideoShowcase(gridEl, items, filter) {
    if (!gridEl) return;
    const mobileMode = isMobileVideoMode();

    if (videoViewportObserver) {
      gridEl.querySelectorAll('.video-card').forEach((c) => videoViewportObserver.unobserve(c));
    }
    if (desktopPrewarmObserver) {
      gridEl.querySelectorAll('.video-card').forEach((c) => desktopPrewarmObserver.unobserve(c));
    }
    if (activeUnmutedCard && gridEl.contains(activeUnmutedCard)) activeUnmutedCard = null;
    if (activeMobileCard && gridEl.contains(activeMobileCard)) activeMobileCard = null;
    gridEl.innerHTML = '';

    const filtered = filter === 'all' ? items : items.filter((v) => v.format === filter);
    const landscapeItems = filtered.filter((v) => v.format === 'landscape');
    const reelItems = filtered.filter((v) => v.format !== 'landscape');

    if (landscapeItems.length) {
      const landscapeWrap = document.createElement('div');
      landscapeWrap.className = 'video-landscape-grid';
      landscapeItems.forEach((item, idx) => landscapeWrap.appendChild(buildVideoCard(item, idx, mobileMode)));
      gridEl.appendChild(landscapeWrap);
    }

    if (reelItems.length) {
      const reelsWrap = document.createElement('div');
      reelsWrap.className = 'video-reels-grid';
      reelItems.forEach((item, idx) => reelsWrap.appendChild(buildVideoCard(item, idx, mobileMode)));
      gridEl.appendChild(reelsWrap);
    }

    observeReveals(gridEl);
    if (lenis && typeof lenis.resize === 'function') lenis.resize();
  }

  function renderVideos(filter) {
    currentVideoFilter = filter;
    currentMobileMode = isMobileVideoMode();
    renderVideoShowcase(videoGrid, videosData, filter);
  }

  function renderInteriorVideos(filter) {
    currentInteriorFilter = filter;
    currentInteriorMode = isMobileVideoMode();
    renderVideoShowcase(interiorGrid, interiorVideosData, filter);
  }

  renderVideos('all');
  renderInteriorVideos('all');

  const handleVideoModeChange = () => {
    const nextMode = isMobileVideoMode();
    if (nextMode !== currentMobileMode) {
      renderVideos(currentVideoFilter);
    }
    if (nextMode !== currentInteriorMode) {
      renderInteriorVideos(currentInteriorFilter);
    }
  };
  if (typeof mobileViewportQuery.addEventListener === 'function') {
    mobileViewportQuery.addEventListener('change', handleVideoModeChange);
    coarsePointerQuery.addEventListener('change', handleVideoModeChange);
  }

  videoFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      videoFilterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderVideos(btn.dataset.videoFilter);
    });
  });

  interiorFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      interiorFilterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderInteriorVideos(btn.dataset.interiorFilter);
    });
  });

  /* ============================================================
     5. UNIFIED PROJECT & VIDEO MODAL
     ============================================================ */
  const modal = document.getElementById('detailModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const modalImg = document.getElementById('modalImg');
  const modalVideo = document.getElementById('modalVideo');
  const modalCategory = document.getElementById('modalCategory');
  const modalTitle = document.getElementById('modalTitle');
  const modalDesc = document.getElementById('modalDesc');
  const modalList = document.getElementById('modalList');
  const modalEditable = document.getElementById('modalEditable');
  const modalActions = document.getElementById('modalActions');
  let lastFocusedEl = null;

  function openModalBase() {
    lastFocusedEl = document.activeElement;
    modal.classList.add('open');
    setLenisPaused(true);
    modalCloseBtn.focus();
  }

  function closeDetailModal() {
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open');
    if (modalVideo && !modalVideo.hidden) {
      modalVideo.pause();
      modalVideo.removeAttribute('src');
    }
    setLenisPaused(false);
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  function openProjectModal(projectId) {
    const project = CONFIG.projects && CONFIG.projects[projectId];
    if (!project) return;

    modalVideo.hidden = true;
    modalImg.hidden = false;
    modalImg.src = project.image;
    modalImg.alt = project.imageAlt || project.title;

    modalCategory.textContent = project.category;
    modalTitle.textContent = project.title;
    modalDesc.textContent = project.summary;

    modalList.innerHTML = '';
    (project.highlights || []).forEach((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      modalList.appendChild(li);
    });

    if (Array.isArray(project.editableFields) && project.editableFields.length) {
      modalEditable.hidden = false;
      modalEditable.innerHTML = project.editableFields
        .map((f) => `<div><strong>${f.label}:</strong> ${f.value}</div>`)
        .join('');
    } else {
      modalEditable.hidden = true;
      modalEditable.innerHTML = '';
    }

    modalActions.innerHTML = '';
    if (project.liveUrl) {
      const link = document.createElement('a');
      link.href = project.liveUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'btn-white';
      link.textContent = project.liveLabel || 'Visit Live Project';
      modalActions.appendChild(link);
    }

    openModalBase();
  }

  function openVideoModal(videoItem) {
    modalCategory.textContent = videoItem.format === 'landscape' ? 'Landscape Film · 16:9' : 'Vertical Reel · 9:16';
    modalTitle.textContent = videoItem.title;
    modalDesc.textContent = videoItem.caption;
    modalList.innerHTML = '';
    modalActions.innerHTML = '';

    if (videoItem.videoSrc) {
      modalEditable.hidden = true;
      modalImg.hidden = true;
      modalVideo.hidden = false;
      modalVideo.src = videoItem.videoSrc;
      if (videoItem.poster) modalVideo.poster = videoItem.poster;
      else modalVideo.removeAttribute('poster');
      modalVideo.play().catch(() => {});
    } else {
      modalVideo.hidden = true;
      modalImg.hidden = false;
      modalImg.src = videoItem.poster;
      modalImg.alt = videoItem.title;
      modalEditable.hidden = false;
      modalEditable.innerHTML = '<strong>Video Slot Ready:</strong> Add your <code>.mp4</code> path in <code>js/data.js</code> under <code>PORTFOLIO_CONFIG.videos</code> to enable playback here.';
    }

    openModalBase();
  }

  document.querySelectorAll('.js-open-project').forEach((btn) => {
    btn.addEventListener('click', () => openProjectModal(btn.dataset.projectId));
  });

  modalCloseBtn.addEventListener('click', closeDetailModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeDetailModal();
  });

  /* ============================================================
     6. TOAST & CONFIG LINKS
     ============================================================ */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (modal.classList.contains('open')) closeDetailModal();
  });

  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  const whatsappCta = document.getElementById('whatsappCta');
  const floatingWhatsapp = document.getElementById('floatingWhatsapp');
  if (CONFIG.personal && CONFIG.personal.whatsappUrl) {
    if (whatsappCta) whatsappCta.href = CONFIG.personal.whatsappUrl;
    if (floatingWhatsapp) floatingWhatsapp.href = CONFIG.personal.whatsappUrl;
  }

  document.querySelectorAll('.js-placeholder-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showToast(`${link.dataset.label} placeholder — configure in js/data.js`);
    });
  });
})();
