import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

type Variant = 'desktop' | 'mobile';
type Beats = { pourEnd: number; dunkEnd: number; rollersEnd: number; jarEnd: number };
type ChunkManifest = { files: string[]; frames: [number, number, number][] };
type Manifest = {
  fps: number;
  frameCount: number;
  width: number;
  height: number;
  sourceDurationSeconds: number;
  beats: Beats;
  chunks?: ChunkManifest;
};
type Scene = 'pour' | 'dunk' | 'rollers' | 'jar';

const sceneAt = (time: number, beats: Beats): Scene =>
  time < beats.pourEnd ? 'pour' : time < beats.dunkEnd ? 'dunk' : time < beats.rollersEnd ? 'rollers' : 'jar';
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const phase = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const videoProgress = (scrollProgress: number, manifest: Manifest) => {
  const scroll = [0, 0.28, 0.54, 0.78, 1];
  const { pourEnd, dunkEnd, rollersEnd } = manifest.beats;
  const duration = manifest.sourceDurationSeconds;
  const video = [0, pourEnd / duration, dunkEnd / duration, rollersEnd / duration, 1];
  for (let i = 1; i < scroll.length; i++) {
    if (scrollProgress <= scroll[i]) return lerp(video[i - 1], video[i], phase(scrollProgress, scroll[i - 1], scroll[i]));
  }
  return 1;
};

let canUseImageBitmap = typeof createImageBitmap === 'function';

async function decodeImageBlob(blob: Blob): Promise<CanvasImageSource> {
  if (canUseImageBitmap) {
    try {
      return await createImageBitmap(blob);
    } catch {
      canUseImageBitmap = false;
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (typeof img.decode === 'function') {
      await img.decode();
    } else {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image decode failed'));
      });
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function closeSource(source: CanvasImageSource | undefined): void {
  if (source && typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    source.close();
  }
}

function getSourceWidth(source: CanvasImageSource): number {
  return source instanceof HTMLImageElement ? source.naturalWidth : (source as ImageBitmap).width;
}

function getSourceHeight(source: CanvasImageSource): number {
  return source instanceof HTMLImageElement ? source.naturalHeight : (source as ImageBitmap).height;
}

function Splash({ done, ready, variant }: { done: () => void; ready: boolean; variant: Variant }) {
  const ref = useRef<HTMLDivElement>(null);
  const readyRef = useRef(ready);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const waitingRevealRef = useRef(false);

  useEffect(() => {
    readyRef.current = ready;
    if (ready && waitingRevealRef.current && tlRef.current) {
      waitingRevealRef.current = false;
      tlRef.current.resume();
    }
  }, [ready]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (!ready) return;
      const id = window.setTimeout(done, 240);
      return () => clearTimeout(id);
    }
    const first = el.querySelector('.splash-panel-first');
    const second = el.querySelector('.splash-panel-second');
    const content = el.querySelector('.splash-content');
    const stream = el.querySelector('.splash-stream');
    const ripple = el.querySelector('.splash-ripple');
    gsap.set([first, second], { xPercent: 0, yPercent: 0 });
    gsap.set(content, { opacity: 0, y: 18 });
    gsap.set(stream, { strokeDashoffset: 100 });
    gsap.set(ripple, { opacity: 0, scale: 0.7, transformOrigin: '50% 50%' });
    const tl = gsap.timeline({ onComplete: done });
    tlRef.current = tl;
    tl.to(content, { opacity: 1, y: 0, duration: 0.58, ease: 'power2.out' }, 0)
      .to(stream, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut' }, 0.22)
      .to(ripple, { opacity: 0.8, scale: 1.14, duration: 0.52, ease: 'power2.out' }, 0.7)
      .to(content, { opacity: 0, y: -14, duration: 0.3, ease: 'power2.in' }, 1.16)
      .call(
        () => {
          if (!readyRef.current) {
            waitingRevealRef.current = true;
            tl.pause();
          }
        },
        undefined,
        1.26,
      )
      .to(first, { xPercent: variant === 'desktop' ? -102 : 0, yPercent: variant === 'mobile' ? -102 : 0, duration: 0.86, ease: 'power3.inOut' }, 1.32)
      .to(second, { xPercent: variant === 'desktop' ? 102 : 0, yPercent: variant === 'mobile' ? 102 : 0, duration: 0.86, ease: 'power3.inOut' }, 1.32)
      .to(el, { opacity: 0, duration: 0.12 }, 2.08);
    return () => {
      tlRef.current = null;
      waitingRevealRef.current = false;
      tl.kill();
    };
  }, [done, variant]);

  useEffect(() => {
    if (!ready || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setTimeout(done, 240);
    return () => clearTimeout(id);
  }, [done, ready]);

  return (
    <div ref={ref} className={`film-splash film-splash-${variant}`} aria-hidden="true">
      <div className="splash-panel splash-panel-first" />
      <div className="splash-panel splash-panel-second" />
      <div className="splash-content">
        <svg className="splash-emblem" viewBox="0 0 160 150" fill="none" aria-hidden="true">
          <path className="splash-stream" d="M80 1 C70 27 89 50 78 79 C73 92 80 102 80 109" stroke="url(#splash-tea)" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="100" />
          <ellipse className="splash-ripple" cx="80" cy="111" rx="29" ry="7" stroke="#dcb780" strokeWidth="1.4" />
          <path d="M48 111 C48 132 60 142 80 142 C100 142 112 132 112 111" stroke="#e8d7bb" strokeOpacity=".76" strokeWidth="1.3" />
          <path d="M48 111 C48 103 112 103 112 111 C112 119 48 119 48 111Z" stroke="#e8d7bb" strokeWidth="1.3" />
          <path d="M112 113 C130 107 132 132 113 131" stroke="#e8d7bb" strokeOpacity=".7" strokeWidth="1.3" />
          <defs>
            <linearGradient id="splash-tea" x1="78" y1="0" x2="80" y2="110" gradientUnits="userSpaceOnUse">
              <stop stopColor="#e8c98f" />
              <stop offset="1" stopColor="#b46b32" />
            </linearGradient>
          </defs>
        </svg>
        <span className="splash-kicker">CTC BLACK TEA</span>
        <span className="splash-mark">Orū Tea</span>
        <span className="splash-tagline">FROM THE HILLS · TO THE TEA KADAI</span>
      </div>
      <span className="splash-corner splash-corner-left">EST. IN THE HILLS</span>
      <span className="splash-corner splash-corner-right">THE KADAK RITUAL</span>
    </div>
  );
}

export default function FrameFlow() {
  const trackRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glassRef = useRef<HTMLImageElement>(null);
  const timelineBarRef = useRef<HTMLSpanElement>(null);
  const glideDockRef = useRef<HTMLDivElement>(null);
  const manifestRef = useRef<Manifest | null>(null);
  const drawRef = useRef<(frame: number) => void>(() => {});
  const jumpToFractionRef = useRef<(fraction: number) => void>(() => {});
  const holdGlideRef = useRef<(dir: -1 | 0 | 1) => void>(() => {});
  const [variant, setVariant] = useState<Variant>(() => (window.matchMedia('(min-width:601px)').matches ? 'desktop' : 'mobile'));
  const [readyVariant, setReadyVariant] = useState<Variant | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const [scene, setScene] = useState<Scene>('pour');
  const [footerActive, setFooterActive] = useState(false);
  const [holdDirection, setHoldDirection] = useState<-1 | 0 | 1>(0);
  const [edgeState, setEdgeState] = useState<'start' | 'mid' | 'end'>('start');
  const finishSplash = useCallback(() => setSplashDone(true), []);

  useEffect(() => {
    const query = window.matchMedia('(min-width:601px)');
    const update = () => setVariant(query.matches ? 'desktop' : 'mobile');
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const panel = panelRef.current;
    const canvas = canvasRef.current;
    const glass = glassRef.current;
    const timelineBar = timelineBarRef.current;
    if (!stage || !panel || !canvas || !glass || !timelineBar) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    setReadyVariant(null);
    const drawing = ctx;
    const framePanel = panel;
    const glassCarry = glass;
    const progressBar = timelineBar;
    const abortController = new AbortController();
    const { signal } = abortController;

    let alive = true;
    let manifest: Manifest | undefined;
    let desired = 0;
    let direction = 1;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let painted = -1;
    let lastVisualIndex = -1;
    let glassHidden = true;
    let currentScene: Scene = 'pour';
    let firstFrameReady = false;

    const sourceRoot = variant === 'desktop' ? '/flow/desktop' : '/flow';
    const decodedLimit = variant === 'desktop' ? 40 : 36;
    const lookAhead = variant === 'desktop' ? 16 : 18;
    const lookBehind = 6;
    const maxConcurrentChunks = 3;
    const maxConcurrentDecodes = 4;

    const decodedCache = new Map<number, CanvasImageSource>();
    const chunkBlobs = new Map<number, Blob>();
    const chunksInFlight = new Set<number>();
    const failedChunks = new Set<number>();
    const fallbackBlobs = new Map<number, Blob>();
    const fallbackInFlight = new Set<number>();
    const decodingFrames = new Set<number>();
    const failedDecodeFrames = new Set<number>();

    const touchDecoded = (index: number, source: CanvasImageSource) => {
      decodedCache.delete(index);
      decodedCache.set(index, source);
    };

    const evictDecodedIfNeeded = () => {
      while (decodedCache.size > decodedLimit) {
        let victim: number | undefined;
        let maxDistance = -1;
        for (const key of decodedCache.keys()) {
          if (key === painted || key === desired) continue;
          const dist = Math.abs(key - desired);
          if (dist > maxDistance) {
            maxDistance = dist;
            victim = key;
          }
        }
        if (victim === undefined) break;
        const stale = decodedCache.get(victim);
        decodedCache.delete(victim);
        closeSource(stale);
      }
    };

    const getFrameBlob = (index: number): Blob | undefined => {
      const chunks = manifest?.chunks;
      if (chunks) {
        const entry = chunks.frames[index];
        if (entry) {
          const [chunkIdx, offset, length] = entry;
          const chunk = chunkBlobs.get(chunkIdx);
          if (chunk) return chunk.slice(offset, offset + length, 'image/webp');
        }
      }
      return fallbackBlobs.get(index);
    };

    const fetchFrameFallback = (index: number) => {
      if (!alive || fallbackBlobs.has(index) || fallbackInFlight.has(index)) return;
      if (manifest && (index < 0 || index >= manifest.frameCount)) return;
      fallbackInFlight.add(index);
      const url = `${sourceRoot}/frames/frame_${String(index).padStart(4, '0')}.webp`;
      fetch(url, { signal })
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          fallbackInFlight.delete(index);
          if (!alive || !blob) return;
          fallbackBlobs.set(index, blob);
          pumpDecodes();
        })
        .catch(() => {
          fallbackInFlight.delete(index);
        });
    };

    const priorityFrameIndices = (): number[] => {
      if (!manifest) return [0];
      const total = manifest.frameCount;
      const seen = new Set<number>();
      const out: number[] = [];
      const push = (idx: number) => {
        if (idx >= 0 && idx < total && !seen.has(idx)) {
          seen.add(idx);
          out.push(idx);
        }
      };
      push(desired);
      for (let step = 1; step <= lookAhead; step++) push(desired + step * direction);
      for (let step = 1; step <= lookBehind; step++) push(desired - step * direction);
      return out;
    };

    const pumpChunks = () => {
      if (!alive || !manifest?.chunks) return;
      const { files, frames } = manifest.chunks;
      const totalChunks = files.length;
      if (chunksInFlight.size >= maxConcurrentChunks) return;

      const prioritizedChunks: number[] = [];
      const seenChunks = new Set<number>();
      const pushChunkForFrame = (frameIdx: number) => {
        const tuple = frames[frameIdx];
        if (!tuple) return;
        const chunkIdx = tuple[0];
        if (!seenChunks.has(chunkIdx)) {
          seenChunks.add(chunkIdx);
          prioritizedChunks.push(chunkIdx);
        }
      };

      for (const frameIdx of priorityFrameIndices()) pushChunkForFrame(frameIdx);
      for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
        if (!seenChunks.has(chunkIdx)) {
          seenChunks.add(chunkIdx);
          prioritizedChunks.push(chunkIdx);
        }
      }

      for (const chunkIdx of prioritizedChunks) {
        if (chunksInFlight.size >= maxConcurrentChunks) break;
        if (chunkBlobs.has(chunkIdx) || chunksInFlight.has(chunkIdx) || failedChunks.has(chunkIdx)) continue;
        chunksInFlight.add(chunkIdx);
        const url = `${sourceRoot}/chunks/${files[chunkIdx]}`;
        fetch(url, { signal })
          .then((res) => (res.ok ? res.blob() : null))
          .then((blob) => {
            chunksInFlight.delete(chunkIdx);
            if (!alive) return;
            if (!blob) {
              failedChunks.add(chunkIdx);
              for (const frameIdx of priorityFrameIndices()) {
                if (frames[frameIdx]?.[0] === chunkIdx) fetchFrameFallback(frameIdx);
              }
            } else {
              chunkBlobs.set(chunkIdx, blob);
              pumpDecodes();
            }
            pumpChunks();
          })
          .catch(() => {
            chunksInFlight.delete(chunkIdx);
            if (!alive) return;
            failedChunks.add(chunkIdx);
            pumpChunks();
          });
      }
    };

    const pumpDecodes = () => {
      if (!alive) return;
      const candidates = manifest ? priorityFrameIndices() : [0];
      for (const idx of candidates) {
        if (decodingFrames.size >= maxConcurrentDecodes) break;
        if (decodedCache.has(idx) || decodingFrames.has(idx) || failedDecodeFrames.has(idx)) continue;
        const blob = getFrameBlob(idx);
        if (!blob) {
          if (manifest?.chunks) {
            const chunkIdx = manifest.chunks.frames[idx]?.[0];
            if (chunkIdx !== undefined && failedChunks.has(chunkIdx)) {
              fetchFrameFallback(idx);
            }
          } else if (manifest) {
            fetchFrameFallback(idx);
          }
          continue;
        }
        decodingFrames.add(idx);
        decodeImageBlob(blob)
          .then((source) => {
            decodingFrames.delete(idx);
            if (!alive) {
              closeSource(source);
              return;
            }
            touchDecoded(idx, source);
            evictDecodedIfNeeded();
            if (idx === 0 && !firstFrameReady) {
              firstFrameReady = true;
              setReadyVariant(variant);
            }
            if (manifest && painted !== desired) {
              draw(desired);
            }
            pumpDecodes();
          })
          .catch(() => {
            decodingFrames.delete(idx);
            failedDecodeFrames.add(idx);
            pumpDecodes();
          });
      }
    };

    const resize = () => {
      if (!alive) return;
      const nextWidth = framePanel.clientWidth;
      const nextHeight = framePanel.clientHeight;
      const nextDpr = Math.min(
        devicePixelRatio || 1,
        1.15,
        manifest ? Math.min(manifest.width / Math.max(1, nextWidth), manifest.height / Math.max(1, nextHeight)) : 1.15,
      );
      if (nextWidth === width && nextHeight === height && nextDpr === dpr) return;

      const still = document.createElement('canvas');
      if (painted >= 0 && canvas.width && canvas.height) {
        still.width = canvas.width;
        still.height = canvas.height;
        still.getContext('2d')?.drawImage(canvas, 0, 0);
      }
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      drawing.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (still.width) drawing.drawImage(still, 0, 0, width, height);
      painted = -1;
      draw(desired);
    };

    function draw(raw: number) {
      if (!manifest) return;
      const index = Math.round(clamp(raw, 0, manifest.frameCount - 1));
      if (index === desired && painted === index) return;
      if (index !== desired) direction = index > desired ? 1 : -1;
      desired = index;

      let image = decodedCache.get(index);
      let imageIndex = index;
      if (image) {
        touchDecoded(index, image);
      } else {
        // Fallback monotonically to the closest already-decoded frame in range so motion stays fluid.
        for (let step = 1; step <= 24; step++) {
          const candidateIndex = index - step * direction;
          const candidate = decodedCache.get(candidateIndex);
          if (candidate && (painted < 0 || (direction > 0 ? candidateIndex >= painted : candidateIndex <= painted))) {
            image = candidate;
            imageIndex = candidateIndex;
            break;
          }
        }
      }

      pumpChunks();
      pumpDecodes();

      if (image && width && height && imageIndex !== painted) {
        const iw = getSourceWidth(image);
        const ih = getSourceHeight(image);
        if (iw > 0 && ih > 0) {
          if (variant === 'desktop') {
            const scale = Math.max(width / iw, height / ih);
            const sourceWidth = width / scale;
            const sourceHeight = height / scale;
            drawing.drawImage(image, (iw - sourceWidth) / 2, (ih - sourceHeight) / 2, sourceWidth, sourceHeight, 0, 0, width, height);
          } else {
            drawing.drawImage(image, 0, 0, width, height);
          }
          painted = imageIndex;
        }
      }

      const visualIndex = painted >= 0 ? painted : index;
      if (visualIndex === lastVisualIndex) return;
      lastVisualIndex = visualIndex;

      progressBar.style.transform = `scaleY(${visualIndex / (manifest.frameCount - 1)})`;

      const time = visualIndex / manifest.fps;
      if (variant === 'mobile') {
        const carry = phase(time, 8.78, 9.15) * (1 - phase(time, 12.15, 13.1));
        if (carry > 0.001) {
          glassHidden = false;
          glassCarry.style.opacity = String(carry * 0.9);
          glassCarry.style.transform = `translateX(-50%) translateY(${lerp(0, 20, smooth(phase(time, 9, 11)))}px) scale(${lerp(0.9, 0.62, smooth(phase(time, 9, 11)))})`;
        } else if (!glassHidden) {
          glassHidden = true;
          glassCarry.style.opacity = '0';
        }
      }

      const next = sceneAt(time, manifest.beats);
      if (next !== currentScene) {
        currentScene = next;
        setScene(next);
      }
    }

    drawRef.current = draw;
    document.body.classList.add('loading');

    const observer = new ResizeObserver(resize);
    observer.observe(framePanel);
    observer.observe(stage);

    // Fetch frame 0 immediately in parallel (hits <link rel="preload">) while manifest loads.
    fetchFrameFallback(0);

    fetch(`${sourceRoot}/manifest.json`, { signal })
      .then((r) => {
        if (!r.ok) throw new Error('Video frames unavailable');
        return r.json() as Promise<Manifest>;
      })
      .then((data) => {
        if (!alive) return;
        manifest = data;
        manifestRef.current = data;
        resize();
        pumpChunks();
        pumpDecodes();
      })
      .catch((error) => {
        if (alive && error?.name !== 'AbortError') console.error(error);
      });

    return () => {
      alive = false;
      abortController.abort();
      observer.disconnect();
      manifestRef.current = null;
      drawRef.current = () => {};
      for (const src of decodedCache.values()) closeSource(src);
      decodedCache.clear();
      chunkBlobs.clear();
      fallbackBlobs.clear();
      document.body.classList.remove('loading');
    };
  }, [variant]);

  useEffect(() => {
    if (readyVariant !== variant || !splashDone) return;
    const track = trackRef.current;
    const data = manifestRef.current;
    if (!track || !data) return;

    document.body.classList.remove('loading');
    const minTraverseSeconds = 5;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frameCount = data.frameCount;

    let active = true;
    let position = 0;
    let goal = 0;
    let raf = 0;
    let lastTick = 0;
    let lastDirection = 0;
    let controlling = false;
    let holdDir: -1 | 0 | 1 = 0;
    let glideY = 0;
    let glideStartTime = 0;
    let storyStart = 0;
    let storyDistance = 1;
    let footerStart = Infinity;
    let footerShown = false;
    let currentEdge: 'start' | 'mid' | 'end' = 'start';
    const recentProgrammaticYs: number[] = [];

    const getMaxScroll = () =>
      Math.max(storyStart + storyDistance, document.documentElement.scrollHeight - window.innerHeight);

    const stopGlide = () => {
      if (holdDir === 0) return;
      holdDir = 0;
      glideStartTime = 0;
      setHoldDirection(0);
    };

    const recordProgrammaticScroll = (targetY: number) => {
      recentProgrammaticYs.push(targetY);
      if (recentProgrammaticYs.length > 5) recentProgrammaticYs.shift();
      window.scrollTo(0, targetY);
    };

    const measure = () => {
      storyStart = track.getBoundingClientRect().top + window.scrollY;
      storyDistance = Math.max(1, track.offsetHeight - window.innerHeight);
      footerStart = (footerRef.current?.getBoundingClientRect().top ?? Infinity) + window.scrollY;
    };

    const updateFooter = (scrollY = window.scrollY) => {
      const next = scrollY >= footerStart - 72;
      if (next !== footerShown) {
        footerShown = next;
        setFooterActive(next);
      }
      const maxY = getMaxScroll();
      const nextEdge: 'start' | 'mid' | 'end' = scrollY <= 3 ? 'start' : scrollY >= maxY - 3 ? 'end' : 'mid';
      if (nextEdge !== currentEdge) {
        currentEdge = nextEdge;
        setEdgeState(nextEdge);
      }
    };

    const render = () => {
      drawRef.current(videoProgress(clamp(position / storyDistance), data) * (frameCount - 1));
    };

    const tick = (now: number) => {
      raf = 0;
      const elapsed = lastTick ? Math.min((now - lastTick) / 1000, 0.05) : 0.016;
      lastTick = now;

      if (holdDir !== 0) {
        if (!glideStartTime) glideStartTime = now;
        const glideElapsed = (now - glideStartTime) / 1000;
        const endY = getMaxScroll();
        const remaining = holdDir > 0 ? endY - glideY : glideY;
        if (remaining <= 0.5) {
          glideY = holdDir > 0 ? endY : 0;
          position = clamp(glideY - storyStart, 0, storyDistance);
          goal = position;
          lastTick = 0;
          lastDirection = 0;
          controlling = false;
          recordProgrammaticScroll(glideY);
          updateFooter(glideY);
          render();
          return;
        }
        const ramp = Math.max(0.2, smooth(clamp(glideElapsed / 0.25)));
        const tail = remaining < 160 ? Math.max(0.2, smooth(remaining / 160)) : 1;
        const baseSpeed = storyDistance / 6.5;
        const step = Math.min(remaining, Math.max(0.5, baseSpeed * ramp * tail * elapsed));
        glideY += holdDir * step;
        position = clamp(glideY - storyStart, 0, storyDistance);
        goal = position;
        recordProgrammaticScroll(glideY);
        updateFooter(glideY);
        render();
        raf = requestAnimationFrame(tick);
        return;
      }

      const remaining = goal - position;
      const absRemaining = Math.abs(remaining);

      if (absRemaining <= 0.35) {
        position = goal;
        lastTick = 0;
        lastDirection = 0;
        controlling = false;
        recordProgrammaticScroll(storyStart + position);
        updateFooter();
        render();
        return;
      }

      const maxStep = (storyDistance / minTraverseSeconds) * elapsed;
      const easedStep = absRemaining * (1 - Math.exp(-14 * elapsed));
      const step = Math.min(maxStep, Math.max(easedStep, Math.min(absRemaining, 0.75)));
      position += Math.sign(remaining) * step;
      recordProgrammaticScroll(storyStart + position);
      updateFooter();
      render();
      raf = requestAnimationFrame(tick);
    };

    const queue = (delta: number, event: Event) => {
      if (!frameCount || reducedMotion || !delta) return false;
      stopGlide();
      const current = window.scrollY - storyStart;
      if (current < -0.5 || current > storyDistance + 0.5) return false;
      if ((current <= 0 && delta < 0) || (current >= storyDistance && delta > 0)) return false;
      if (event.cancelable) event.preventDefault();
      const direction = Math.sign(delta);
      if (!raf) {
        position = clamp(current, 0, storyDistance);
        goal = position;
      }
      if (lastDirection && direction !== lastDirection) goal = position;
      lastDirection = direction;
      goal = clamp(goal + delta, 0, storyDistance);
      controlling = true;
      if (!raf) raf = requestAnimationFrame(tick);
      return true;
    };

    const onWheel = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      queue(event.deltaY * unit, event);
    };
    const onTouchStart = (event: TouchEvent) => {
      if (holdDir === 0) return;
      const target = event.target as Node | null;
      if (target && glideDockRef.current?.contains(target)) return;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      controlling = false;
      lastTick = 0;
      recentProgrammaticYs.length = 0;
      stopGlide();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const delta =
        event.key === 'ArrowDown'
          ? 72
          : event.key === 'ArrowUp'
            ? -72
            : event.key === 'PageDown'
              ? window.innerHeight * 0.85
              : event.key === 'PageUp'
                ? -window.innerHeight * 0.85
                : event.key === ' '
                  ? (event.shiftKey ? -1 : 1) * window.innerHeight * 0.85
                  : 0;
      queue(delta, event);
    };

    const onScroll = () => {
      if (!frameCount) return;
      const currentY = window.scrollY;
      if (controlling && recentProgrammaticYs.some((y) => Math.abs(currentY - y) <= 3)) {
        return;
      }
      // Native touch momentum, manual scrollbar drag, or anchor scroll: yield immediately.
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      controlling = false;
      lastTick = 0;
      lastDirection = 0;
      recentProgrammaticYs.length = 0;
      stopGlide();
      position = clamp(currentY - storyStart, 0, storyDistance);
      goal = position;
      updateFooter(currentY);
      render();
    };

    const sync = () => {
      if (!frameCount) return;
      const prevDistance = storyDistance;
      measure();
      if ((holdDir !== 0 || controlling) && raf) {
        const safePrev = Math.max(1, prevDistance);
        position = clamp((position / safePrev) * storyDistance, 0, storyDistance);
        goal = clamp((goal / safePrev) * storyDistance, 0, storyDistance);
        if (holdDir !== 0) {
          glideY = clamp(window.scrollY, 0, getMaxScroll());
        }
        updateFooter();
        render();
        return;
      }
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastTick = 0;
      lastDirection = 0;
      controlling = false;
      recentProgrammaticYs.length = 0;
      stopGlide();
      position = clamp(window.scrollY - storyStart, 0, storyDistance);
      goal = position;
      updateFooter();
      render();
    };

    jumpToFractionRef.current = (fraction: number) => {
      stopGlide();
      const targetPos = clamp(fraction, 0, 1) * storyDistance;
      if (reducedMotion || window.scrollY > storyStart + storyDistance + 2) {
        window.scrollTo({ top: storyStart + targetPos, behavior: reducedMotion ? 'auto' : 'smooth' });
        return;
      }
      const current = clamp(window.scrollY - storyStart, 0, storyDistance);
      if (!raf) position = current;
      lastDirection = Math.sign(targetPos - position);
      goal = targetPos;
      controlling = true;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    holdGlideRef.current = (dir: -1 | 0 | 1) => {
      if (dir === 0) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        controlling = false;
        lastTick = 0;
        recentProgrammaticYs.length = 0;
        stopGlide();
        return;
      }
      measure();
      const endY = getMaxScroll();
      if (reducedMotion) {
        window.scrollTo({ top: dir > 0 ? endY : 0, behavior: 'auto' });
        return;
      }
      glideY = clamp(window.scrollY, 0, endY);
      if ((dir > 0 && glideY >= endY - 1) || (dir < 0 && glideY <= 1)) {
        holdDir = dir;
        setHoldDirection(dir);
        return;
      }
      glideStartTime = 0;
      lastTick = 0;
      holdDir = dir;
      controlling = true;
      setHoldDirection(dir);
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onWindowBlur = () => holdGlideRef.current(0);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', sync);
    window.addEventListener('blur', onWindowBlur);
    window.visualViewport?.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    requestAnimationFrame(() => {
      if (active) sync();
    });

    return () => {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      jumpToFractionRef.current = () => {};
      holdGlideRef.current = () => {};
      setHoldDirection(0);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', sync);
      window.removeEventListener('blur', onWindowBlur);
      window.visualViewport?.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [readyVariant, variant, splashDone]);

  const goToDunk = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    jumpToFractionRef.current(0.34);
  };
  const goToStart = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    jumpToFractionRef.current(0);
  };
  const startHold = (dir: -1 | 1, event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    holdGlideRef.current(dir);
  };
  const endHold = () => {
    holdGlideRef.current(0);
  };
  const onHoldKeyDown = (dir: -1 | 1, event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
    event.preventDefault();
    holdGlideRef.current(dir);
  };

  return (
    <div className={`film-site variant-${variant} scene-${scene}${footerActive ? ' footer-active' : ''}`}>
      <header className="film-nav">
        <a href="#top" onClick={goToStart}>
          Orū Tea
        </a>
        <span>CTC BLACK TEA</span>
        <a className="film-nav-order" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">
          ORDER NOW ↗
        </a>
      </header>
      <main>
        <div ref={trackRef} className="film-track">
          <section id="top" ref={stageRef} className="film-stage" aria-label="From chai to finished tea">
            <div className="film-backdrop film-backdrop-pour" aria-hidden="true" />
            <div className="film-backdrop film-backdrop-dunk" aria-hidden="true" />
            <div className="film-backdrop film-backdrop-rollers" aria-hidden="true" />
            <div className="film-backdrop film-backdrop-jar" aria-hidden="true" />
            <div className="film-glow" aria-hidden="true" />
            <div className="film-copy film-copy-pour">
              <p className="film-eyebrow">01 / THE RITUAL</p>
              <h1>
                From the hills
                <br />
                <em>to the tea kadai.</em>
              </h1>
              <p>Watch a strong glass of chai come to life, one pour at a time.</p>
              <a className="film-pill" href="#story" onClick={goToDunk}>
                EXPLORE THE STORY <span>↘</span>
              </a>
            </div>
            <div className="film-copy film-copy-dunk" id="story">
              <p className="film-eyebrow">02 / CHAI TIME</p>
              <h2>
                Made for
                <br />
                <em>dunking.</em>
              </h2>
              <p>A glass of strong chai, a butter biscuit, one slow dip.</p>
            </div>
            <div className="film-copy film-copy-rollers">
              <p className="film-eyebrow">03 / CRUSH · TEAR · CURL</p>
              <h2>
                Pressed into
                <br />
                <em>strength.</em>
              </h2>
              <p>Fresh leaves meet steel rollers and become the bold tea behind every cup.</p>
            </div>
            <div className="film-copy film-copy-jar">
              <p className="film-eyebrow">04 / THE FINISH</p>
              <h2>
                Kadak
                <br />
                <em>strong.</em>
              </h2>
              <p>From the first pour to the finished tea.</p>
              <a className="film-pill" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">
                ORDER NOW <span>↗</span>
              </a>
            </div>
            <div ref={panelRef} className="film-panel">
              <canvas ref={canvasRef} aria-label="Tea pours into a glass, a biscuit dips, leaves pass through rollers, and a jar fills" />
              <span className="film-panel-edge" />
            </div>
            <img ref={glassRef} className="carry-glass" src="/flow/glass-cutout.webp" alt="The same glass of chai carried into the tea-making scene" />
            <div className="film-timeline" aria-hidden="true">
              <span ref={timelineBarRef} />
            </div>
            <span className="film-scroll-hint">{variant === 'mobile' ? 'SWIPE / HOLD' : 'SCROLL TO FOLLOW THE FLOW ↓'}</span>
          </section>
        </div>
      </main>
      <footer ref={footerRef} className="film-footer">
        <div>
          <span className="film-footer-mark">Orū Tea</span>
          <h2>
            From the hills
            <br />
            <em>to the tea kadai.</em>
          </h2>
          <a className="film-pill dark" href="mailto:hello@orutea.com?subject=Or%C5%AB%20Tea%20order">
            ORDER NOW ↗
          </a>
        </div>
        <div className="film-footer-links">
          <div>
            <b>SHOP</b>
            <a href="mailto:hello@orutea.com?subject=CTC%20Black%20Tea">CTC Black Tea</a>
            <a href="mailto:hello@orutea.com?subject=Gift%20a%20jar">Gift a jar</a>
            <a href="mailto:hello@orutea.com?subject=Wholesale">Wholesale</a>
          </div>
          <div>
            <b>HOUSE</b>
            <a href="#story" onClick={goToDunk}>
              Our story
            </a>
            <a href="#story" onClick={goToDunk}>
              Brewing guide
            </a>
            <a href="#story" onClick={goToDunk}>
              Journal
            </a>
          </div>
          <div>
            <b>SAY HELLO</b>
            <a href="https://instagram.com/">Instagram</a>
            <a href="https://wa.me/">WhatsApp</a>
            <a href="mailto:hello@orutea.com">Contact</a>
          </div>
        </div>
        <small>© 2026 ORŪ TEA</small>
      </footer>
      {splashDone && (
        <div ref={glideDockRef} className={`mobile-glide-dock${footerActive ? ' is-footer' : ''}`} role="group" aria-label="Hold to glide story">
          <button
            type="button"
            className={`mobile-glide-btn${holdDirection === -1 ? ' is-active' : ''}${edgeState === 'start' ? ' at-edge' : ''}`}
            aria-label="Hold to glide to start"
            onPointerDown={(e) => startHold(-1, e)}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onLostPointerCapture={endHold}
            onKeyDown={(e) => onHoldKeyDown(-1, e)}
            onKeyUp={endHold}
            onBlur={endHold}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span aria-hidden="true">↑</span>
            START
          </button>
          <span className="mobile-glide-divider" aria-hidden="true" />
          <button
            type="button"
            className={`mobile-glide-btn${holdDirection === 1 ? ' is-active' : ''}${edgeState === 'end' ? ' at-edge' : ''}`}
            aria-label="Hold to glide to end"
            onPointerDown={(e) => startHold(1, e)}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onLostPointerCapture={endHold}
            onKeyDown={(e) => onHoldKeyDown(1, e)}
            onKeyUp={endHold}
            onBlur={endHold}
            onContextMenu={(e) => e.preventDefault()}
          >
            END
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      )}
      {!splashDone && <Splash done={finishSplash} ready={readyVariant === variant} variant={variant} />}
    </div>
  );
}
