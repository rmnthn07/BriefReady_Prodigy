'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  createSnowFlakes,
  resizeSnowFlakes,
  updateSnowFlakes,
} from '@/lib/snow/particles';
import { createAccumulation } from '@/lib/snow/accumulation';
import type { SnowFlake } from '@/lib/snow/types';

function drawAmbientFlakes(
  ctx: CanvasRenderingContext2D,
  flakes: SnowFlake[],
  isDark: boolean
): void {
  ctx.save();
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    const alpha = isDark
      ? Math.min(0.75, Math.max(0.16, f.opacity * 0.85))
      : Math.min(0.78, Math.max(0.28, f.opacity * 0.88));

    if (f.radius >= 2.0) {
      const grad = ctx.createRadialGradient(
        f.x,
        f.y,
        0,
        f.x,
        f.y,
        f.radius * 1.65
      );
      if (isDark) {
        grad.addColorStop(0, `rgba(244, 247, 252, ${alpha})`);
        grad.addColorStop(0.55, `rgba(232, 238, 248, ${alpha * 0.55})`);
        grad.addColorStop(1, 'rgba(232, 238, 248, 0)');
      } else {
        // Pure soft-white center with faint cool-frost halo so flakes read clearly as snow on warm light backgrounds
        grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        grad.addColorStop(0.6, `rgba(210, 224, 240, ${alpha * 0.6})`);
        grad.addColorStop(1, 'rgba(210, 224, 240, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * 1.65, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = isDark
        ? `rgba(240, 244, 250, ${alpha})`
        : `rgba(255, 255, 255, ${Math.min(0.85, alpha + 0.1)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Persistent background falling snow rendered behind cards, panels, and text (z-0)
 * on all routes except `/` and `/snow` (which already render their own interactive snow).
 */
export default function AmbientSnow() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skipSnow = pathname === '/' || pathname === '/snow';

  useEffect(() => {
    if (skipSnow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery.matches;
    let isDark = document.documentElement.classList.contains('dark');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes = createSnowFlakes(width, height);
    const dummyAccumulation = createAccumulation(200);
    let time = 0;

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = resizeSnowFlakes(flakes, width, height);
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      drawAmbientFlakes(ctx, flakes, isDark);
    };

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
      if (reduced) render();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      time += dt;

      updateSnowFlakes(flakes, {
        width,
        height,
        time,
        dt,
        windBase: 6.5,
        box: null,
        accumulation: dummyAccumulation,
        onDeposit: () => {},
      });
      render();

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== 0 || reduced) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        stopLoop();
        render();
      } else {
        startLoop();
      }
    };
    motionQuery.addEventListener('change', onMotionChange);

    syncSize();
    render();

    const onResize = () => {
      syncSize();
      if (reduced) render();
    };
    window.addEventListener('resize', onResize);

    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener('resize', onResize);
      motionQuery.removeEventListener('change', onMotionChange);
      themeObserver.disconnect();
    };
  }, [skipSnow]);

  if (skipSnow) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
