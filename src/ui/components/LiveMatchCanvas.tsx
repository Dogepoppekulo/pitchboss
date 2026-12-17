import React, { useEffect, useRef } from 'react';
import { MatchEvent } from '../../core-domain/types';

interface LiveMatchCanvasProps {
  ballX: number;
  ballY: number;
  events: MatchEvent[];
  homeShortName: string;
  awayShortName: string;
  homeColor?: string;
  awayColor?: string;
}

export const LiveMatchCanvas: React.FC<LiveMatchCanvasProps> = ({
  ballX,
  ballY,
  events,
  homeShortName,
  awayShortName,
  homeColor = '#ffffff',
  awayColor = '#38bdf8',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef({ x: ballX, y: ballY });
  const currentRef = useRef({ x: ballX, y: ballY });
  const trailRef = useRef<{ x: number; y: number }[]>([]);
  const eventsRef = useRef<MatchEvent[]>(events);

  targetRef.current = { x: ballX, y: ballY };
  eventsRef.current = events;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let running = true;
    let lastTime = performance.now();

    const draw = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(140, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Frame-rate independent smooth exponential ball interpolation
      const tgt = targetRef.current;
      const cur = currentRef.current;
      if (reducedMotion) {
        cur.x = tgt.x;
        cur.y = tgt.y;
      } else {
        const alpha = 1 - Math.exp(-11 * dt);
        cur.x += (tgt.x - cur.x) * alpha;
        cur.y += (tgt.y - cur.y) * alpha;
      }

      const lastTrail = trailRef.current[trailRef.current.length - 1];
      if (
        !lastTrail ||
        Math.hypot(lastTrail.x - cur.x, lastTrail.y - cur.y) > 0.35
      ) {
        trailRef.current.push({ x: cur.x, y: cur.y });
        if (trailRef.current.length > 14) trailRef.current.shift();
      }

      // 1. Mowed turf stripes
      const stripeCount = 10;
      const stripeW = w / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#0c2b1d' : '#103524';
        ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
      }

      // 2. Pitch markings
      const pad = 12;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(pad, pad, pw, ph);

      // Halfway line & center circle
      const midX = w / 2;
      const midY = h / 2;
      ctx.beginPath();
      ctx.moveTo(midX, pad);
      ctx.lineTo(midX, h - pad);
      ctx.stroke();

      const circleR = Math.min(34, ph * 0.26);
      ctx.beginPath();
      ctx.arc(midX, midY, circleR, 0, Math.PI * 2);
      ctx.stroke();

      // Penalty boxes
      const boxW = Math.min(54, pw * 0.13);
      const boxH = ph * 0.56;
      const boxTop = midY - boxH / 2;
      ctx.strokeRect(pad, boxTop, boxW, boxH);
      ctx.strokeRect(w - pad - boxW, boxTop, boxW, boxH);

      // 3. Recent shots & goals
      const keyEvents = eventsRef.current
        .filter((e) => e.type === 'goal' || e.type === 'shot_saved')
        .slice(-10);
      for (const ev of keyEvents) {
        const ex = pad + (ev.x / 100) * pw;
        const ey = pad + (ev.y / 100) * ph;
        ctx.beginPath();
        ctx.arc(ex, ey, ev.type === 'goal' ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle =
          ev.type === 'goal' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(56, 189, 248, 0.65)';
        ctx.fill();
        if (ev.type === 'goal') {
          ctx.beginPath();
          ctx.arc(ex, ey, 11, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // 4. Ball trajectory trail
      if (trailRef.current.length > 1) {
        for (let i = 1; i < trailRef.current.length; i++) {
          const p0 = trailRef.current[i - 1];
          const p1 = trailRef.current[i];
          const alpha = (i / trailRef.current.length) * 0.45;
          ctx.beginPath();
          ctx.moveTo(pad + (p0.x / 100) * pw, pad + (p0.y / 100) * ph);
          ctx.lineTo(pad + (p1.x / 100) * pw, pad + (p1.y / 100) * ph);
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // 5. Ball marker with luminous halo
      const bx = pad + (cur.x / 100) * pw;
      const by = pad + (cur.y / 100) * ph;
      const glow = ctx.createRadialGradient(bx, by, 1, bx, by, 16);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 6. Attack direction labels
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.fillStyle = homeColor;
      ctx.textAlign = 'left';
      ctx.fillText(`${homeShortName} →`, pad + 6, h - pad - 5);
      ctx.fillStyle = awayColor;
      ctx.textAlign = 'right';
      ctx.fillText(`← ${awayShortName}`, w - pad - 6, h - pad - 5);

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [homeShortName, awayShortName, homeColor, awayColor]);

  return (
    <div className="shrink-0 relative h-44 w-full rounded-2xl border border-emerald-500/35 overflow-hidden bg-[#0c2b1d]">
      <canvas
        ref={canvasRef}
        aria-label={`Live 2D pitch ${homeShortName} vs ${awayShortName}`}
        className="block w-full h-full"
      />
    </div>
  );
};
