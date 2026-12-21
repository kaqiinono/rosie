import { useEffect, useRef } from 'react'
import type { TomatoController } from './useTomatoTimer'

function Confetti({ burst }: Pick<TomatoController, 'burst'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !burst) return
    const { count } = burst
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#FF6B5B", "#FFB703", "#43B97F", "#8B5CF6", "#FF85A1", "#38BDF8"];
    const particles = Array.from({ length: count }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 12,
      vy: -Math.random() * 11 - 4,
      size: 6 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25
    }));

    let frames = 0;
    let frame = 0;
    const draw = () => {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.36;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (p.y < canvas.height + 30) alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }
      if (alive && frames < 160) {
        frame = window.requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame)
  }, [burst])
  return <canvas ref={ref} id="confetti-canvas" />
}

export function TomatoDecorations({ burst, toasts }: Pick<TomatoController, 'burst' | 'toasts'>) {
  return <>
    <Confetti burst={burst} />
    <div className="sky-decor" aria-hidden="true">
      <div className="cloud cloud-1" />
      <div className="cloud cloud-2" />
      <div className="cloud cloud-3" />
    </div>
    <div className="dot-pattern" aria-hidden="true" />
    <div className="toast-stack" id="toast-stack" aria-live="polite">
      {toasts.map(({ id, icon, message }) => <div key={id} className="toast-item">
        <span style={{ fontSize: 20 }}>{icon}</span><span>{message}</span>
      </div>)}
    </div>
  </>
}
