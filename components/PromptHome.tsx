'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  FileText,
  Image as ImageIcon,
  Mic,
  Plus,
  X,
} from 'lucide-react';
import BoxLoader from '@/components/ui/box-loader';
import Logo from '@/components/Logo';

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

function deriveProjectName(requestText: string): string {
  const cleaned = requestText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Project';
  const words = cleaned.split(' ').slice(0, 6).join(' ');
  const trimmed = words.replace(/[.,;:!?-]+$/, '');
  if (trimmed.length <= 48) return trimmed || 'New Project';
  return `${trimmed.slice(0, 45).trim()}…`;
}

export default function PromptHome() {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);

  const [prompt, setPrompt] = useState('');
  const [placeholder, setPlaceholder] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [recentProjects, setRecentProjects] = useState<RecentProjectItem[]>([]);
  const [recentLoaded, setRecentLoaded] = useState(false);

  // Set greeting before paint to avoid reload flash
  useIsomorphicLayoutEffect(() => {
    setGreeting(getTimeGreeting());
    setIsReady(true);
  }, []);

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

  // Load recent projects for compact mobile list below the prompt box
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

  // Adjust textarea height naturally as user types
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const isDesktop = window.innerWidth >= 1024;
    const maxPx = isDesktop
      ? 180
      : Math.min(260, Math.round(window.innerHeight * 0.36));
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(maxPx, Math.max(52, ta.scrollHeight))}px`;
  }, [prompt]);

  // Close attachment menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!attachOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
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

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const value = prompt.trim();
    if (!value || isCreating) return;

    setCreateError(null);
    setAttachOpen(false);
    setIsCreating(true);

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
        throw new Error(
          data.error ?? 'Unable to create project. Please try again.'
        );
      }

      // Keep the Box Loader visible briefly so the transition feels smooth and intentional
      const elapsed = performance.now() - startTime;
      const minDisplayMs = 1150;
      if (elapsed < minDisplayMs) {
        await new Promise((resolve) =>
          window.setTimeout(resolve, minDisplayMs - elapsed)
        );
      }

      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }

      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setIsCreating(false);
      setCreateError(
        err instanceof Error
          ? err.message
          : 'Unable to start a new project right now.'
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div
      className="relative min-h-dvh overflow-y-auto overflow-x-clip bg-[#191918] text-[#ecebe6] lg:min-h-screen lg:overflow-hidden"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.032) 0%, rgba(25,25,24,0) 58%)',
      }}
    >
      {/* Top brand pill */}
      <div className="pointer-events-none inset-x-0 z-30 flex justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] lg:fixed lg:top-6 lg:pt-0">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#222220]/90 px-3.5 py-1.5 text-[12px] text-[#a7a69f] backdrop-blur-sm">
          <span>BriefReady</span>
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
            <Logo className="h-7 w-7 shrink-0 text-[#d9815f] sm:h-8 sm:w-8 lg:h-9 lg:w-9" />
            <h1 className="font-literata text-center text-[26px] font-normal leading-tight tracking-[-0.02em] text-[#ecebe6] sm:text-[34px] lg:text-[42px]">
              {greeting}
            </h1>
          </div>

          {/* Wide Rounded Prompt Box */}
          <div className="relative rounded-[22px] border border-white/[0.09] bg-[#262624] shadow-[0_24px_70px_-28px_rgba(0,0,0,0.75)] transition-colors focus-within:border-white/[0.16]">
            <form onSubmit={handleSubmit} className="flex flex-col">
              <div className="relative">
                {!hasPrompt && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 px-4 pb-3 pt-4 text-[16px] leading-relaxed text-[#8e8d87] sm:px-5 sm:pt-5"
                  >
                    <span>{placeholder}</span>
                    {!isFocused && (
                      <span className="ml-[2px] inline-block h-[1.1em] w-[1.5px] translate-y-[2px] animate-pulse bg-[#b5b4ad]" />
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
                  <div ref={attachMenuRef} className="relative">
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
                            <Icon
                              size={16}
                              strokeWidth={1.75}
                              className="text-[#6f6e68]"
                            />
                            <span>{label}</span>
                          </span>
                          <span className="text-[11px] text-[#66655f]">
                            Soon
                          </span>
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
                          <ArrowUp
                            size={16}
                            strokeWidth={2.25}
                            className="shrink-0"
                          />
                        ) : (
                          <AudioLines
                            size={17}
                            strokeWidth={1.85}
                            className="shrink-0"
                          />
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
        <div className="fixed inset-0 z-50 flex items-end sm:hidden">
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
              <span className="text-[14px] font-semibold text-[#ecebe6]">
                Add to request
              </span>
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
                    <Icon
                      size={18}
                      strokeWidth={1.75}
                      className="text-[#6f6e68]"
                    />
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
    </div>
  );
}
