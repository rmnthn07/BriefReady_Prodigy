'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUp, ArrowUpRight, AudioLines, FileText, Image as ImageIcon, Mic, Plus, X } from 'lucide-react';
import BoxLoader from '@/components/ui/box-loader';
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
import { drawSnowball, drawSnowman } from '@/lib/snow/snowman';
import type { BoxRect, CursorMode, SnowWorldState } from '@/lib/snow/types';

const PLACEHOLDER_LINES = [
  'Turn messy client messages into clear scope.',
  'Enter your Client request',
  'Spot missing details and clarify before you build.',
];

const DRAFT_STORAGE_KEY = 'briefready.prompt.draft';

interface RecentProjectItem {
  project_id: string;
  name: string;
  client_name: string | null;
  project_status: string;
}

const STAGE_LABELS: Record<string, string> = {
  draft: 'Draft',
  clarifying: 'Clarifying',
  reconciling: 'Reconciling',
  updated: 'Updated',
  finalised: 'Finalised',
};

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  let options: string[];
  if (hour >= 5 && hour < 12) {
    options = [
      'Good morning, Man',
      'Morning, Man',
      'Fresh morning, Man',
      'Ready for the day, Man?',
      'What’s on your mind this morning, Man?',
    ];
  } else if (hour >= 12 && hour < 17) {
    options = [
      'Good afternoon, Man',
      'Back at it, Man',
      'How’s the day going, Man?',
      'What are we building today, Man?',
      'Hope the afternoon’s going well, Man',
    ];
  } else if (hour >= 17 && hour < 21) {
    options = [
      'Good evening, Man',
      'Evening, Man',
      'Winding down, Man?',
      'Still going strong, Man?',
      'What’s next this evening, Man?',
    ];
  } else {
    options = [
      'Still up, Man?',
      'Late night session, Man?',
      'Burning the midnight oil, Man?',
      'Quiet hours, Man',
      'One more thing tonight, Man?',
    ];
  }
  return options[Math.floor(Math.random() * options.length)];
}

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

function deriveProjectName(requestText: string): string {
  const cleaned = requestText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Project';
  const words = cleaned.split(' ').slice(0, 6).join(' ');
  const trimmed = words.replace(/[.,;:!?-]+$/, '');
  if (trimmed.length <= 48) return trimmed || 'New Project';
  return `${trimmed.slice(0, 45).trim()}…`;
}

export default function WinterPromptScene() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<SnowWorldState | null>(null);

  const [prompt, setPrompt] = useState('');
  const [placeholder, setPlaceholder] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [cursorMode, setCursorMode] = useState<CursorMode>('default');
  const [recentProjects, setRecentProjects] = useState<RecentProjectItem[]>([]);
  const [recentLoaded, setRecentLoaded] = useState(false);

  const noticeTimerRef = useRef<number | null>(null);

  // Restore draft prompt on mount so text survives rotation / reloads
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) setPrompt(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      if (prompt) window.sessionStorage.setItem(DRAFT_STORAGE_KEY, prompt);
      else window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [prompt]);

  // Load recent projects for compact mobile list below the prompt box (uses existing GET /api/projects)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/projects');
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          projects?: RecentProjectItem[];
        };
        if (!cancelled && Array.isArray(data.projects)) {
          setRecentProjects(data.projects.slice(0, 5));
        }
      } catch {
        // Silent fallback on offline / empty workspace
      } finally {
        if (!cancelled) setRecentLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  // Adjust textarea height naturally as user types (larger cap on mobile while keeping Review visible)
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const isDesktop = window.innerWidth >= 1024;
    const maxPx = isDesktop ? 180 : Math.min(260, Math.round(window.innerHeight * 0.36));
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(maxPx, Math.max(52, ta.scrollHeight))}px`;
  }, [prompt]);

  // Close attachment menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!attachOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAttachOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [attachOpen]);

  const hasPrompt = prompt.length > 0;

  // Typewriter placeholder animation (pauses when user types or reduced motion is enabled)
  useEffect(() => {
    if (hasPrompt) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) {
      setPlaceholder(PLACEHOLDER_LINES[0]);
      return;
    }

    let lineIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timerId: number | null = null;
    let cancelled = false;

    const step = () => {
      if (cancelled) return;
      const line = PLACEHOLDER_LINES[lineIdx];

      if (!deleting) {
        charIdx += 1;
        setPlaceholder(line.slice(0, charIdx));
        if (charIdx >= line.length) {
          deleting = true;
          timerId = window.setTimeout(step, 1800);
        } else {
          timerId = window.setTimeout(step, 46);
        }
      } else {
        charIdx -= 1;
        setPlaceholder(line.slice(0, charIdx));
        if (charIdx <= 0) {
          deleting = false;
          lineIdx = (lineIdx + 1) % PLACEHOLDER_LINES.length;
          timerId = window.setTimeout(step, 320);
        } else {
          timerId = window.setTimeout(step, 24);
        }
      }
    };

    timerId = window.setTimeout(step, 260);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [hasPrompt]);

  // Main Canvas + Simulation Lifecycle + initial greeting (runs before paint to avoid reload flash)
  useIsomorphicLayoutEffect(() => {
    setGreeting(getTimeGreeting());
    setIsReady(true);

    const canvas = canvasRef.current;
    const boxEl = promptBoxRef.current;
    if (!canvas || !boxEl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = motionQuery.matches;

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
      snowmen: [],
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
      nextSnowmanId: 1,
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
            : undefined;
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

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const value = prompt.trim();
    if (!value || isCreating) return;

    setCreateError(null);
    setAttachOpen(false);
    setIsCreating(true);

    // Subtle sparkle on submit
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

    const startTime = performance.now();
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: deriveProjectName(value),
          originalRequest: value,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        project?: { id: string };
        error?: string;
      };
      if (!response.ok || !data.project?.id) {
        throw new Error(data.error ?? 'Unable to create project. Please try again.');
      }

      // Keep the Box Loader visible briefly so the transition feels smooth and intentional
      const elapsed = performance.now() - startTime;
      const minDisplayMs = 1150;
      if (elapsed < minDisplayMs) {
        await new Promise((resolve) => window.setTimeout(resolve, minDisplayMs - elapsed));
      }

      // Clear persisted draft only after successful creation
      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }

      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setIsCreating(false);
      setCreateError(
        err instanceof Error ? err.message : 'Unable to start a new project right now.'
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
      className={`relative min-h-dvh overflow-y-auto overflow-x-clip bg-[#191918] text-[#ecebe6] lg:min-h-screen lg:overflow-hidden ${cursorClass}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.032) 0%, rgba(25,25,24,0) 58%)',
      }}
    >
      {/* Top subtle original plan/preview pill */}
      <div className="pointer-events-none inset-x-0 z-30 flex justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] lg:fixed lg:top-6 lg:pt-0">
        <div
          data-snow-ignore="true"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#222220]/90 px-3.5 py-1.5 text-[12px] text-[#a7a69f] backdrop-blur-sm"
        >
          <span>BriefReady</span>
          <span className="h-1 w-1 rounded-full bg-white/25" aria-hidden="true" />
          <span className="text-[#d9815f]">Winter edition</span>
        </div>
      </div>

      {/* Main centered AI prompt workspace */}
      <main
        className={`relative z-10 flex min-h-[calc(100dvh-56px)] flex-col items-center justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:min-h-screen lg:pb-16 lg:pt-20 ${
          isReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="w-full max-w-[680px]">
          {/* Centered Serif Greeting */}
          <div className="mb-8 flex min-h-[44px] items-center justify-center gap-2.5 sm:mb-12 lg:mb-24 lg:min-h-[54px] lg:gap-3">
            <SolsticeMark className="h-7 w-7 shrink-0 sm:h-8 sm:w-8 lg:h-9 lg:w-9" />
            <h1 className="font-literata text-center text-[26px] font-normal leading-tight tracking-[-0.02em] text-[#ecebe6] sm:text-[34px] lg:text-[42px]">
              {greeting}
            </h1>
          </div>

          {/* Wide Rounded Prompt Box (snow ledge & snowmen align to this ref) */}
          <div
            ref={promptBoxRef}
            className="relative rounded-[22px] border border-white/[0.09] bg-[#262624] shadow-[0_24px_70px_-28px_rgba(0,0,0,0.75)] transition-colors focus-within:border-white/[0.16]"
          >
            <form onSubmit={handleSubmit} className="flex flex-col">
              <div className="relative">
                {!hasPrompt && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 px-4 pb-3 pt-4 text-[16px] leading-relaxed text-[#8e8d87] sm:px-5 sm:pt-5"
                  >
                    <span>{placeholder}</span>
                    {!isFocused && (
                      <span
                        className="ml-[2px] inline-block h-[1.1em] w-[1.5px] translate-y-[2px] animate-pulse bg-[#b5b4ad]"
                      />
                    )}
                  </div>
                )}
                <textarea
                  ref={textareaRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  aria-label="Prompt input"
                  className="relative w-full resize-none overflow-y-auto bg-transparent px-4 pb-3 pt-4 text-[16px] leading-relaxed text-[#ecebe6] focus:outline-none sm:px-5 sm:pt-5"
                />
              </div>

              {/* Bottom toolbar */}
              <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1 sm:px-3.5 sm:pb-3.5">
                <div className="flex items-center gap-2">
                  <div ref={attachMenuRef} className="relative" data-snow-ignore="true">
                    <button
                      type="button"
                      aria-label="Add attachment"
                      aria-haspopup="menu"
                      aria-expanded={attachOpen}
                      onClick={() => setAttachOpen((prev) => !prev)}
                      className={`grid h-11 w-11 place-items-center rounded-full text-[#a9a8a1] transition-colors hover:bg-white/[0.07] hover:text-[#ecebe6] lg:h-8 lg:w-8 ${
                        attachOpen ? 'bg-white/[0.09] text-[#ecebe6]' : ''
                      }`}
                    >
                      <Plus
                        size={18}
                        strokeWidth={1.9}
                        className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          attachOpen ? 'rotate-45' : 'rotate-0'
                        }`}
                      />
                    </button>

                    {/* Desktop/tablet smooth popover menu (>= 640px) */}
                    <div
                      role="menu"
                      aria-label="Attachment options"
                      aria-hidden={!attachOpen}
                      className={`absolute left-0 top-12 z-40 hidden w-[210px] origin-top-left rounded-2xl border border-white/[0.1] bg-[#2a2a28]/95 p-1.5 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.72)] backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:block lg:top-11 ${
                        attachOpen
                          ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                          : 'pointer-events-none -translate-y-2 scale-95 opacity-0'
                      }`}
                    >
                      {[
                        { label: 'Media', Icon: ImageIcon },
                        { label: 'Document', Icon: FileText },
                        { label: 'Voice', Icon: Mic },
                      ].map(({ label, Icon }) => (
                        <button
                          key={label}
                          type="button"
                          role="menuitem"
                          disabled
                          className="flex w-full cursor-not-allowed items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] text-[#7e7d77]"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon size={16} strokeWidth={1.75} className="text-[#6f6e68]" />
                            <span>{label}</span>
                          </span>
                          <span className="text-[11px] text-[#66655f]">Soon</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <span className="inline-flex min-h-[34px] items-center rounded-full border border-white/[0.06] bg-[#383835] px-3 py-1 text-[12.5px] font-medium text-[#f2f1ec] lg:min-h-0">
                    Chat
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {(() => {
                    const canSubmit = prompt.trim().length > 0;
                    return (
                      <button
                        type={canSubmit ? 'submit' : 'button'}
                        aria-label={canSubmit ? 'Review prompt' : 'Voice mode'}
                        className={`inline-flex h-11 min-w-11 items-center justify-center overflow-hidden rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] lg:h-8 lg:min-w-8 ${
                          canSubmit
                            ? 'max-w-[136px] bg-[#d9815f] px-4 text-[#191918] hover:brightness-105 active:scale-95 lg:max-w-[120px] lg:px-3.5'
                            : 'max-w-[44px] px-0 text-[#a9a8a1] hover:bg-white/[0.07] hover:text-[#ecebe6] lg:max-w-[32px]'
                        }`}
                      >
                        <span
                          className={`overflow-hidden whitespace-nowrap text-[13px] font-semibold tracking-[-0.01em] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] lg:text-[12.5px] ${
                            canSubmit
                              ? 'mr-1.5 max-w-[68px] opacity-100 delay-100 lg:max-w-[60px]'
                              : 'mr-0 max-w-0 opacity-0'
                          }`}
                        >
                          Review
                        </span>
                        {canSubmit ? (
                          <ArrowUp size={16} strokeWidth={2.25} className="shrink-0" />
                        ) : (
                          <AudioLines size={17} strokeWidth={1.85} className="shrink-0" />
                        )}
                      </button>
                    );
                  })()}
                </div>
              </div>
            </form>
          </div>

          {/* Error notice if project creation fails */}
          {createError && (
            <div
              data-snow-ignore="true"
              role="alert"
              className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#d9815f]/30 bg-[#2a211e]/95 px-4 py-2 text-[13px] text-[#f0c7b7]"
            >
              <span className="min-w-0 flex-1">{createError}</span>
              <button
                type="button"
                onClick={() => setCreateError(null)}
                className="min-h-[44px] shrink-0 px-2 text-[12px] font-medium text-[#d9815f] hover:underline lg:min-h-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Compact Recent Projects list on phones/tablets (< 1024px) */}
          {recentLoaded && recentProjects.length > 0 && !isFocused && (
            <section
              data-snow-ignore="true"
              aria-label="Recent projects"
              className="mt-8 w-full lg:hidden"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-[12px] font-medium uppercase tracking-wider text-[#8e8d87]">
                  Recent projects
                </h2>
                <Link
                  href="/projects"
                  className="inline-flex min-h-[44px] items-center gap-1 px-2 text-[12px] font-medium text-[#d9815f]"
                >
                  View all
                  <ArrowUpRight size={13} />
                </Link>
              </div>
              <ul className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#222220]/90">
                {recentProjects.map((p) => (
                  <li key={p.project_id}>
                    <Link
                      href={`/projects/${p.project_id}`}
                      className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 active:bg-white/[0.06]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium text-[#ecebe6]">
                          {p.name}
                        </div>
                        {p.client_name && (
                          <div className="truncate text-[12px] text-[#8e8d87]">
                            {p.client_name}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-[#c5c4bd]">
                        {STAGE_LABELS[p.project_status] ?? p.project_status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>

      {/* Mobile attachment bottom sheet (< 640px) */}
      {attachOpen && (
        <div
          data-snow-ignore="true"
          className="fixed inset-0 z-50 flex items-end sm:hidden"
        >
          <button
            type="button"
            aria-label="Close attachment options"
            onClick={() => setAttachOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div
            role="menu"
            aria-label="Attachment options"
            className="relative z-10 w-full rounded-t-[24px] border-t border-white/[0.1] bg-[#262624] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[14px] font-semibold text-[#ecebe6]">Add to request</span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setAttachOpen(false)}
                className="grid h-11 w-11 place-items-center rounded-full text-[#a9a8a1]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-1">
              {[
                { label: 'Media', Icon: ImageIcon },
                { label: 'Document', Icon: FileText },
                { label: 'Voice', Icon: Mic },
              ].map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  disabled
                  className="flex min-h-[48px] w-full cursor-not-allowed items-center justify-between rounded-xl px-3.5 text-left text-[15px] text-[#7e7d77]"
                >
                  <span className="flex items-center gap-3">
                    <Icon size={18} strokeWidth={1.75} className="text-[#6f6e68]" />
                    <span>{label}</span>
                  </span>
                  <span className="text-[12px] text-[#66655f]">Soon</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-screen Box Loader transition while the project view is set up */}
      {isCreating && (
        <div
          data-snow-ignore="true"
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#191918]/95 px-6 text-center backdrop-blur-sm transition-opacity duration-300"
        >
          <div className="mb-20 sm:mb-28">
            <BoxLoader />
          </div>
          <p className="font-literata text-[22px] font-normal tracking-[-0.015em] text-[#ecebe6]">
            Setting up your project
          </p>
          <p className="mt-1.5 text-[13px] text-[#8e8d87]">
            Preparing your workspace&hellip;
          </p>
        </div>
      )}

      {/* Subtle transient event toast (built snowman / burst / reset) */}
      {statusNotice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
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
