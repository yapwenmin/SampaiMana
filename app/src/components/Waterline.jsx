import { useEffect, useRef } from 'react';

/**
 * Moving water at the bottom of the screen ("at feet height").
 *
 * `level` is 0..1 of the canvas height and is eased, so changes read as water rising or
 * falling rather than jumping. On the dashboard it follows the house alert level; on the
 * landing page it follows scrolling.
 *
 * Canvas 2D, not WebGL: three soft wave layers and a light glint are enough, and it runs on
 * any phone. It caps pixel density, pauses when the tab is hidden, and draws one still frame
 * for people who prefer reduced motion.
 */
const TONES = {
  light: {
    back: ['rgba(120, 178, 214, 0.20)', 'rgba(120, 178, 214, 0.05)'],
    mid: ['rgba(64, 140, 196, 0.28)', 'rgba(64, 140, 196, 0.10)'],
    front: ['rgba(26, 102, 168, 0.34)', 'rgba(16, 74, 128, 0.22)'],
    glint: 'rgba(255, 255, 255, 0.75)',
  },
  dark: {
    back: ['rgba(64, 150, 210, 0.22)', 'rgba(10, 40, 70, 0.10)'],
    mid: ['rgba(48, 128, 200, 0.32)', 'rgba(8, 36, 64, 0.30)'],
    front: ['rgba(30, 104, 182, 0.55)', 'rgba(4, 22, 42, 0.85)'],
    glint: 'rgba(190, 230, 255, 0.55)',
  },
};

// Each layer: amplitude (px), wavelength (px), speed (px/s), vertical offset (px).
const LAYERS = [
  { key: 'back', amp: 7, len: 520, speed: 14, dy: -14, harm: 0.35 },
  { key: 'mid', amp: 9, len: 380, speed: -22, dy: -6, harm: 0.25 },
  { key: 'front', amp: 6, len: 260, speed: 34, dy: 0, harm: 0.3 },
];

export default function Waterline({ level = 0.2, tone = 'light', className = '', height = '28vh' }) {
  const ref = useRef(null);
  const target = useRef(level);
  target.current = level;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colours = TONES[tone] ?? TONES.light;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let shown = target.current;
    let raf = 0;
    let last = performance.now();
    let t = Math.random() * 100;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const surface = (x, layer, base) =>
      base +
      layer.dy +
      Math.sin((x / layer.len) * Math.PI * 2 + (t * layer.speed) / layer.len) * layer.amp +
      Math.sin((x / (layer.len * 0.37)) * Math.PI * 2 - t * 0.6) * layer.amp * layer.harm;

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const base = h - shown * h; // y of the mean surface
      for (const layer of LAYERS) {
        const [top, bottom] = colours[layer.key];
        const grad = ctx.createLinearGradient(0, base - 20, 0, h);
        grad.addColorStop(0, top);
        grad.addColorStop(1, bottom);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, surface(x, layer, base));
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
      // A thin moving glint along the front crest: reads as light on water.
      const front = LAYERS[2];
      ctx.beginPath();
      for (let x = 0; x <= w + 8; x += 8) {
        const y = surface(x, front, base) + 0.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const glint = ctx.createLinearGradient(0, 0, w, 0);
      const p = (t * 0.04) % 1;
      glint.addColorStop(0, 'rgba(255,255,255,0)');
      glint.addColorStop(Math.max(0, p - 0.18), 'rgba(255,255,255,0)');
      glint.addColorStop(p, colours.glint);
      glint.addColorStop(Math.min(1, p + 0.18), 'rgba(255,255,255,0)');
      glint.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = glint;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      shown += (target.current - shown) * Math.min(1, dt * 1.6); // ease towards the target level
      draw();
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    if (reduce) {
      draw();
    } else {
      raf = requestAnimationFrame(frame);
    }
    // With reduced motion, still redraw when the level changes.
    const poll = reduce
      ? setInterval(() => {
          if (Math.abs(shown - target.current) > 0.001) {
            shown = target.current;
            draw();
          }
        }, 400)
      : null;

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(poll);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tone]);

  return <canvas ref={ref} className={`waterline ${className}`} style={{ height }} aria-hidden="true" />;
}
