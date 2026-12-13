import { useEffect, useRef } from 'react';

// Draw the filament bundle once per resize. The highlights travel on its surface.
export function SignalOrbit({ paused }: { paused: boolean }) {
  const base = useRef<HTMLCanvasElement>(null),
    lights = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const art = base.current!,
      overlay = lights.current!;
    const ctx = art.getContext('2d'),
      g = overlay.getContext('2d');
    if (!ctx || !g) return;
    const c = ctx;
    const { sin, cos, PI } = Math,
      tau = PI * 2;
    function point(t: number, k: number) {
      const phase = 2 * t + 1.45 * k + 0.5;
      const r = 219 + 85 * cos(phase) + 15 * sin(t * 3 - k) + 13 * k;
      const x = r * cos(t),
        y = r * 0.76 * sin(t) + 88 * sin(phase);
      return [370 + x * 0.874 + y * 0.485, 318 - x * 0.485 + y * 0.874];
    }
    function draw() {
      const scale = (Math.min(2, devicePixelRatio) * art.clientWidth) / 740;
      for (const layer of [art, overlay]) {
        layer.width = Math.round(scale * 740);
        layer.height = Math.round(scale * 636);
        layer.getContext('2d')!.setTransform(scale, 0, 0, scale, 0, 0);
      }
      let seed = 37;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      c.globalCompositeOperation = 'lighter';
      for (let n = 0; n < 3100; n++) {
        const x = random() * 740,
          y = random() * 636;
        const a = Math.max(0, 1 - Math.hypot(x - 370, y - 318) / 395);
        c.fillStyle = 'rgba(252,137,79,' + a * random() * 0.9 + ')';
        c.fillRect(x, y, random() * 1.45, 1);
      }
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = ['#ffb88850', '#dba88840', '#fff2da23'][i];
        c.lineWidth = 0.75;
        c.setLineDash(i === 1 ? [1, 6] : []);
        c.beginPath();
        c.ellipse(
          370,
          318,
          356 - i * 10,
          137 + i * 23,
          -0.64 + i * 0.14,
          0,
          tau,
        );
        c.stroke();
      }
      c.setLineDash([]);
      const gradient = c.createLinearGradient(180, 124, 545, 532);
      [
        '#933011',
        '#ff4914',
        '#ff6124',
        '#ffad64',
        '#ff5215',
        '#b82909',
      ].forEach((v, i) => gradient.addColorStop(i / 5, v));
      for (let i = 0; i <= 170; i++) {
        const k = i / 85 - 1;
        c.strokeStyle = gradient;
        c.lineWidth = i % 9 === 0 ? 1.15 : 0.68;
        c.globalAlpha = 0.38 + random() * 0.36;
        c.beginPath();
        for (let j = 0; j <= 480; j++) {
          const [x, y] = point((tau * j) / 480, k);
          c.lineTo(x, y);
        }
        c.stroke();
        if (i % 5 === 0) {
          c.lineWidth = 6;
          c.globalAlpha = 0.033;
          c.stroke();
        }
      }
      for (let i = 0; i < 5500; i++) {
        const [x, y] = point(random() * tau, random() * 2.5 - 1.25);
        const s = random() ** 5 * 1.8;
        c.globalAlpha = 0.2 + 0.75 * random();
        c.fillStyle = '#ff9b47';
        c.fillRect(x, y, s, s);
      }
      flash(0);
    }
    function flash(time: number) {
      g!.clearRect(0, 0, 740, 636);
      g!.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 27; i++) {
        const t = i * 2.37 + time * 0.00014 * (1 + (i % 4) * 0.15),
          k = sin(i * 123.5);
        for (let j = 0; j < 18; j++) {
          const [x, y] = point(t - j * 0.004, k);
          g!.globalAlpha = (1 - j / 18) * 0.85;
          g!.fillStyle = '#ffeac9';
          g!.beginPath();
          g!.arc(x, y, j ? 0.8 : 1.7, 0, tau);
          g!.fill();
          if (!j) {
            const glow = g!.createRadialGradient(x, y, 0, x, y, 11);
            glow.addColorStop(0, '#ff6833');
            glow.addColorStop(1, '#ff421100');
            g!.fillStyle = glow;
            g!.fillRect(x - 11, y - 11, 22, 22);
          }
        }
      }
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0,
      last = 0,
      visible = false;
    function tick(now: number) {
      if (now - last > 40) {
        flash(now);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }
    function play() {
      cancelAnimationFrame(frame);
      if (!paused && !motion.matches && visible)
        frame = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(draw),
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        play();
      });
    resize.observe(art);
    observer.observe(art);
    motion.addEventListener('change', play);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      motion.removeEventListener('change', play);
    };
  }, [paused]);
  return (
    <div className="flux-orbit" aria-hidden="true">
      <canvas ref={base} />
      <canvas ref={lights} />
    </div>
  );
}
