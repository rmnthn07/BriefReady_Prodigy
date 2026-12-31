'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, AudioLines, Mic, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  createAccumulation,
  depositSnow,
  drawAccumulation,
  getSnowSurfaceY,
  relaxAccumulation,
  resizeAccumulation,
} from '@/lib/snow/accumulation';
import {
  createSnowFlakes,
  drawSnowFlakes,
  drawSplashParticles,
  resizeSnowFlakes,
  spawnSplashParticles,
  updateSnowFlakes,
  updateSplashParticles,
} from '@/lib/snow/particles';
import { updatePhysics } from '@/lib/snow/physics';
import { attachPointerInput } from '@/lib/snow/pointer';
import { createInitialSnowmen, drawSnowball, drawSnowman } from '@/lib/snow/snowman';
import type { BoxRect, CursorMode, SnowWorldState } from '@/lib/snow/types';

type PromptMode = 'chat' | 'focus';

function SolsticeMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Original geometric winter compass / frost mark */}
      <path
        d="M16 3.5L18.4 13.6L28.5 16L18.4 18.4L16 28.5L13.6 18.4L3.5 16L13.6 13.6L16 3.5Z"
        fill="#d9815f"
      />
      <path
        d="M16 9.2L17.4 14.6L22.8 16L17.4 17.4L16 22.8L14.6 17.4L9.2 16L14.6 14.6L16 9.2Z"
        fill="#191918"
        fillOpacity="0.22"
      />
      <circle cx="16" cy="16" r="2.1" fill="#f3d2c2" />
    </svg>
  );
}

function measureBoxRect(el: HTMLElement | null): BoxRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return {
    x: r.left,
    y: r.top,
    width: r.width,
    height: r.height,
    radius: 22,
  };
}

export default function WinterPromptScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const worldRef = useRef<SnowWorldState | null>(null);

  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<PromptMode>('chat');
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [cursorMode, setCursorMode] = useState<CursorMode>('default');
  const [reducedMotion, setReducedMotion] = useState(false);

  const noticeTimerRef = useRef<number | null>(null);

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 2800);
  }, []);

  const handleResetSnow = useCallback(() => {
    const world = worldRef.current;
    const box = measureBoxRect(promptBoxRef.current);
    if (!world || !box) return;
    world.box = box;
    world.accumulation = createAccumulation(box.width, box.radius);
    world.balls = [];
    world.particles = [];
    world.snowmen = createInitialSnowmen(box.width);
    world.nextSnowmanId = world.snowmen.length + 1;
    spawnSplashParticles(world.particles, box.x + box.width * 0.5, box.y - 10, 14, 0.7, 'sparkle');
    flashNotice('Fresh snow settled');
  }, [flashNotice]);

  // Adjust textarea height naturally as user types
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(180, Math.max(52, ta.scrollHeight))}px`;
  }, [prompt]);

  // Main Canvas + Simulation Lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    const boxEl = promptBoxRef.current;
    if (!canvas || !boxEl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = motionQuery.matches;
    setReducedMotion(isReduced);

    const initialBox = measureBoxRect(boxEl);
    const width = window.innerWidth;
    const height = window.innerHeight;
    const initialWidth = initialBox?.width ?? Math.min(680, width - 32);

    const world: SnowWorldState = {
      viewportWidth: width,
      viewportHeight: height,
      box: initialBox,
      flakes: createSnowFlakes(width, height),
      particles: [],
      balls: [],
      snowmen: createInitialSnowmen(initialWidth),
      accumulation: createAccumulation(initialWidth, initialBox?.radius ?? 22),
      pointer: {
        pointerId: null,
        active: false,
        ballId: null,
        originX: 0,
        originY: 0,
        currentX: 0,
        currentY: 0,
        samples: [],
        cursor: 'default',
      },
      time: 0,
      windBase: 6.5,
      reducedMotion: isReduced,
      nextBallId: 1,
      nextSnowmanId: 5,
      onSnowmanBuilt: () => flashNotice('You built a snowman'),
      onSnowmanBurst: () => flashNotice('Snowman burst!'),
    };
    worldRef.current = world;

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      world.viewportWidth = w;
      world.viewportHeight = h;
      world.flakes = resizeSnowFlakes(world.flakes, w, h);

      const rect = measureBoxRect(boxEl);
      if (rect) {
        const prevWidth = world.box?.width ?? rect.width;
        world.box = rect;
        resizeAccumulation(world.accumulation, rect.width, rect.radius);
        // Keep snowmen positioned proportionally when viewport resizes
        if (Math.abs(prevWidth - rect.width) > 2 && prevWidth > 0) {
          const scale = rect.width / prevWidth;
          for (const s of world.snowmen) {
            s.relX = Math.max(22, Math.min(rect.width - 22, s.relX * scale));
          }
        }
      }
    };

    const syncBoxRect = () => {
      const rect = measureBoxRect(boxEl);
      if (!rect) return;
      const prevWidth = world.box?.width ?? rect.width;
      world.box = rect;
      if (Math.abs(prevWidth - rect.width) > 1 && prevWidth > 0) {
        resizeAccumulation(world.accumulation, rect.width, rect.radius);
        const scale = rect.width / prevWidth;
        for (const s of world.snowmen) {
          s.relX = Math.max(22, Math.min(rect.width - 22, s.relX * scale));
        }
      }
    };

    const renderFrame = () => {
      const { viewportWidth: w, viewportHeight: h, box } = world;
      ctx.clearRect(0, 0, w, h);

      // 1. Background falling snow
      drawSnowFlakes(ctx, world.flakes);

      // 2. Snow ledge + snowmen + snowballs + splash particles
      if (box) {
        // Draw snowmen behind the very front lip of the snow ledge?
        // Actually drawing ledge first, then snowmen standing slightly embedded (+2px) looks crispest.
        drawAccumulation(ctx, world.accumulation, box);

        for (let i = 0; i < world.snowmen.length; i++) {
          drawSnowman(ctx, world.snowmen[i], box, world.accumulation, world.time);
        }
      }

      // Snowballs (held ball drawn last so it stays clearly above everything)
      let heldBall = null;
      for (let i = 0; i < world.balls.length; i++) {
        const b = world.balls[i];
        if (b.held) {
          heldBall = b;
          continue;
        }
        const surfaceY =
          box && b.x >= box.x && b.x <= box.x + box.width && b.y <= box.y + 12
            ? getSnowSurfaceY(world.accumulation, box, b.x)
            : h - 6;
        drawSnowball(ctx, b, surfaceY);
      }
      if (heldBall) {
        const surfaceY =
          box && heldBall.x >= box.x && heldBall.x <= box.x + box.width
            ? getSnowSurfaceY(world.accumulation, box, heldBall.x)
            : undefined;
        drawSnowball(ctx, heldBall, surfaceY);
      }

      // 3. Splash & burst chunk particles
      drawSplashParticles(ctx, world.particles);
    };

    syncCanvasSize();
    renderFrame();

    const detachPointer = attachPointerInput({
      world,
      onCursorChange: (next) => setCursorMode(next),
    });

    const resizeObserver = new ResizeObserver(() => {
      syncBoxRect();
      if (isReduced) renderFrame();
    });
    resizeObserver.observe(boxEl);

    const onResize = () => {
      syncCanvasSize();
      if (isReduced) renderFrame();
    };
    const onScroll = () => {
      syncBoxRect();
      if (isReduced) renderFrame();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      world.time += dt;

      if (!world.reducedMotion) {
        syncBoxRect();
        updateSnowFlakes(world.flakes, {
          width: world.viewportWidth,
          height: world.viewportHeight,
          time: world.time,
          dt,
          windBase: world.windBase,
          box: world.box,
          accumulation: world.accumulation,
          onDeposit: (localX, amount, spread) =>
            depositSnow(world.accumulation, localX, amount, spread),
        });
        relaxAccumulation(world.accumulation, dt);
        updatePhysics(world, dt);
        updateSplashParticles(world.particles, dt, world.viewportHeight);
      } else {
        // Still allow gentle relaxation and interactive snowball throws under reduced motion
        // if the user explicitly drags snow, while keeping falling flakes calm & static.
        if (world.balls.length > 0 || world.particles.length > 0) {
          updatePhysics(world, dt);
          updateSplashParticles(world.particles, dt, world.viewportHeight);
          relaxAccumulation(world.accumulation, dt);
        }
      }

      renderFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const onMotionPrefChange = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      world.reducedMotion = e.matches;
      setReducedMotion(e.matches);
    };
    motionQuery.addEventListener('change', onMotionPrefChange);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      motionQuery.removeEventListener('change', onMotionPrefChange);
      resizeObserver.disconnect();
      detachPointer();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      worldRef.current = null;
    };
  }, [flashNotice]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const value = prompt.trim();
    if (!value) return;
    setSubmittedText(value);
    setPrompt('');
    // Gently puff a tiny sparkle on the snow ledge on submit
    const world = worldRef.current;
    if (world?.box && !world.reducedMotion) {
      spawnSplashParticles(
        world.particles,
        world.box.x + world.box.width * 0.5,
        world.box.y - 10,
        8,
        0.55,
        'sparkle'
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const cursorClass =
    cursorMode === 'closed'
      ? 'cursor-grabbing select-none'
      : cursorMode === 'open'
        ? 'cursor-grab'
        : 'cursor-default';

  return (
    <div
      className={`relative min-h-screen overflow-hidden bg-[#191918] text-[#ecebe6] ${cursorClass}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.032) 0%, rgba(25,25,24,0) 58%)',
      }}
    >
      {/* Top subtle original plan/preview pill */}
      <div className="pointer-events-none fixed inset-x-0 top-6 z-30 flex justify-center px-4">
        <div
          data-snow-ignore="true"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#222220]/90 px-3.5 py-1.5 text-[12px] text-[#a7a69f] backdrop-blur-sm"
        >
          <span>Solstice</span>
          <span className="h-1 w-1 rounded-full bg-white/25" aria-hidden="true" />
          <span className="text-[#d9815f]">Winter edition</span>
        </div>
      </div>

      {/* Main centered AI prompt workspace */}
      <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-4 pb-16 pt-20 sm:px-6">
        <div className="w-full max-w-[680px]">
          {/* Centered Serif Greeting */}
          <div className="mb-12 flex items-center justify-center gap-3 sm:mb-14">
            <SolsticeMark className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <h1 className="font-literata text-[32px] font-normal leading-tight tracking-[-0.02em] text-[#ecebe6] sm:text-[42px]">
              Good morning, Man
            </h1>
          </div>

          {/* Wide Rounded Prompt Box (snow ledge & snowmen align to this ref) */}
          <div
            ref={promptBoxRef}
            className="relative rounded-[22px] border border-white/[0.09] bg-[#262624] shadow-[0_24px_70px_-28px_rgba(0,0,0,0.75)] transition-colors focus-within:border-white/[0.16]"
          >
            <form onSubmit={handleSubmit} className="flex flex-col">
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="How can I help you today?"
                rows={1}
                aria-label="Prompt input"
                className="w-full resize-none bg-transparent px-5 pb-3 pt-5 text-[15.5px] leading-relaxed text-[#ecebe6] placeholder:text-[#8e8d87] focus:outline-none sm:text-[16px]"
              />

              {/* Bottom toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pb-3.5 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Add attachment"
                    className="grid h-8 w-8 place-items-center rounded-full text-[#a9a8a1] transition-colors hover:bg-white/[0.07] hover:text-[#ecebe6]"
                  >
                    <Plus size={17} strokeWidth={1.9} />
                  </button>

                  <div
                    role="tablist"
                    aria-label="Interaction mode"
                    className="inline-flex items-center rounded-full border border-white/[0.06] bg-[#1e1e1c] p-0.5 text-[12.5px]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'chat'}
                      onClick={() => setMode('chat')}
                      className={`rounded-full px-3 py-1 font-medium transition-colors ${
                        mode === 'chat'
                          ? 'bg-[#383835] text-[#f2f1ec]'
                          : 'text-[#96958e] hover:text-[#d5d4ce]'
                      }`}
                    >
                      Chat
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'focus'}
                      onClick={() => setMode('focus')}
                      className={`rounded-full px-3 py-1 font-medium transition-colors ${
                        mode === 'focus'
                          ? 'bg-[#383835] text-[#f2f1ec]'
                          : 'text-[#96958e] hover:text-[#d5d4ce]'
                      }`}
                    >
                      Focus
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="mr-1.5 hidden text-[12.5px] text-[#9b9a93] sm:inline">
                    <span className="font-medium text-[#d4d3cc]">Solstice 2.4</span>{' '}
                    <span className="text-[#8a8982]">Balanced</span>
                  </span>

                  <button
                    type="button"
                    aria-label="Voice input"
                    className="grid h-8 w-8 place-items-center rounded-full text-[#a9a8a1] transition-colors hover:bg-white/[0.07] hover:text-[#ecebe6]"
                  >
                    <Mic size={16} strokeWidth={1.85} />
                  </button>

                  {prompt.trim().length > 0 ? (
                    <button
                      type="submit"
                      aria-label="Submit prompt"
                      className="grid h-8 w-8 place-items-center rounded-full bg-[#d9815f] text-[#191918] transition-transform hover:scale-105 active:scale-95"
                    >
                      <ArrowUp size={16} strokeWidth={2.2} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Voice mode"
                      className="grid h-8 w-8 place-items-center rounded-full text-[#a9a8a1] transition-colors hover:bg-white/[0.07] hover:text-[#ecebe6]"
                    >
                      <AudioLines size={16} strokeWidth={1.85} />
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>

          {/* Quiet hint + Reset control */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-2 text-[11.5px] text-[#787770]">
            <span>
              {reducedMotion
                ? 'Reduced motion enabled · Falling snow is paused.'
                : 'Drag snow from the ledge to scoop · Throw at snowmen or stack 3 balls to build one'}
            </span>
            <button
              type="button"
              onClick={handleResetSnow}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[#8f8e86] transition-colors hover:bg-white/[0.06] hover:text-[#d5d4ce]"
            >
              <RotateCcw size={11} />
              Reset snow
            </button>
          </div>

          {/* Submitted prompt echo (proves prompt box never gets blocked) */}
          {submittedText && (
            <div
              data-snow-ignore="true"
              className="mt-5 rounded-2xl border border-white/[0.08] bg-[#222220]/90 px-4 py-3 text-[13px] text-[#d5d4ce]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Sparkles size={15} className="mt-0.5 shrink-0 text-[#d9815f]" />
                  <div>
                    <p className="font-medium text-[#ecebe6]">Prompt received ({mode})</p>
                    <p className="mt-0.5 text-[#a7a69f]">&ldquo;{submittedText}&rdquo;</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmittedText(null)}
                  className="text-[11.5px] text-[#85847d] transition-colors hover:text-[#ecebe6]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Subtle transient event toast (built snowman / burst / reset) */}
      {statusNotice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
          <div className="rounded-full border border-white/[0.08] bg-[#242422]/90 px-3.5 py-1.5 text-[12px] text-[#dcdbd4] shadow-lg backdrop-blur-sm">
            {statusNotice}
          </div>
        </div>
      )}

      {/* Full-viewport non-blocking snow canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20"
      />
    </div>
  );
}
