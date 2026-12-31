"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import Logo from "@/components/Logo";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { RevealContext } from "@/lib/RevealContext";
import { T } from "@/lib/timing";
import { NAV_ROUTES, resolveNavFromPathname, type NavId } from "@/lib/data";
import { useSidebarCollapse } from "@/lib/useSidebarCollapse";
import type { CurrentBuilder } from "@/lib/auth/session";
import type { NotificationFeed } from "@/lib/db";
import { TransitionLink as Link } from "@/components/TransitionProvider";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  Building2,
  CreditCard,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  MoreHorizontal,
  Settings,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";

const LOGO = 76; // px – size of the centred intro logo

export default function AppShell({
  builder,
  approvalsCount,
  notifications,
  children,
}: {
  builder: CurrentBuilder;
  approvalsCount: number;
  notifications: NotificationFeed;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const activeNav = resolveNavFromPathname(pathname);
  const root = useRef<HTMLDivElement>(null);
  const dash = useRef<HTMLDivElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const activeRunRef = useRef(0);

  const [revealed, setRevealed] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const { isCollapsed, toggle: toggleSidebar } = useSidebarCollapse();

  // Close mobile More sheet on navigation
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  // Replay intro when restored from browser back/forward cache (bfcache)
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setIntroDone(false);
        setRevealed(false);
        setRunKey((k) => k + 1);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    const slot = document.getElementById("logo-slot");
    if (!slot || !root.current || !dash.current) return;

    const runId = ++activeRunRef.current;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isMobileOrTablet = window.innerWidth < 1024;

    const ctx = gsap.context(() => {
      if (reduced || isMobileOrTablet) {
        gsap.set(dash.current, { clipPath: "none" });
        gsap.set(gsap.utils.toArray<HTMLElement>("[data-s]", dash.current), {
          opacity: 1,
          y: 0,
          filter: "none",
        });
        slot.style.opacity = "1";
        setRevealed(true);
        setIntroDone(true);
        return;
      }

      if (!fly.current || !label.current) return;

      document.documentElement.style.overflow = "hidden";
      slot.style.opacity = "0";

      const r = slot.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const radius =
        Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 48;

      const rays = gsap.utils.toArray<SVGLineElement>(
        "[data-ray]",
        fly.current
      );
      const ring = fly.current.querySelector("[data-ring]");
      const shellItems = gsap.utils.toArray<HTMLElement>(
        "[data-s]",
        dash.current
      );

      // ---- initial state -------------------------------------------------
      gsap.set(dash.current, { clipPath: `circle(0px at ${cx}px ${cy}px)` });
      gsap.set(fly.current, {
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        xPercent: -50,
        yPercent: -50,
        color: "#dbeafe",
      });
      gsap.set(rays, {
        attr: {
          y2: (_i: number, el: Element) =>
            Number(el.getAttribute("data-y1") ?? 0),
        },
      });
      gsap.set(ring, { opacity: 0 });
      gsap.set(label.current, { opacity: 0, y: 12 });

      // ---- timeline ------------------------------------------------------
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          if (activeRunRef.current !== runId) return;
          document.documentElement.style.overflow = "";
          gsap.set(dash.current, { clipPath: "none" });
          setIntroDone(true);
        },
      });

      tl.to(
        rays,
        {
          attr: {
            y2: (_i: number, el: Element) =>
              Number(el.getAttribute("data-y2") ?? 0),
          },
          duration: T.raysIn,
          ease: "expo.out",
          stagger: { each: 0.014 },
        },
        0.15
      )
        .to(ring, { opacity: 1, duration: 0.5 }, 0.3)
        .to(label.current, { opacity: 1, y: 0, duration: T.labelIn }, 0.4)
        .to(
          label.current,
          { opacity: 0, y: -6, duration: T.labelOut, ease: "power2.in" },
          `>+${T.hold}`
        )
        .addLabel("fly", "<+0.05")
        .to(
          fly.current,
          {
            x: cx - vw / 2,
            y: cy - vh / 2,
            scale: r.width / LOGO,
            duration: T.fly,
            ease: "power3.inOut",
          },
          "fly"
        )
        .to(
          fly.current,
          { color: "#1e3a5f", duration: T.fly * 0.7, ease: "power2.inOut" },
          "fly+=0.1"
        )
        .addLabel("reveal", `fly+=${T.fly - T.revealOverlap}`)
        .to(
          dash.current,
          {
            clipPath: `circle(${radius}px at ${cx}px ${cy}px)`,
            duration: T.reveal,
            ease: "power2.inOut",
          },
          "reveal"
        )
        .call(
          () => {
            if (activeRunRef.current === runId) setRevealed(true);
          },
          [],
          "reveal+=0.3"
        )
        .call(
          () => {
            if (activeRunRef.current !== runId) return;
            slot.style.opacity = "1";
            gsap.set(fly.current, { opacity: 0 });
          },
          [],
          `fly+=${T.fly}`
        )
        .fromTo(
          shellItems,
          { opacity: 0, y: 16, filter: "blur(8px)" },
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.8,
            stagger: T.stagger,
            clearProps: "filter,transform",
          },
          "reveal+=0.3"
        );
    }, root);

    return () => {
      document.documentElement.style.overflow = "";
      ctx.revert();
    };
  }, [runKey]);

  return (
    <RevealContext.Provider value={revealed}>
      <div ref={root} className="relative min-h-screen">
        {/* ---------- intro layer ---------- */}
        {!introDone && (
          <>
            <div className="bg-intro pointer-events-none fixed inset-0 z-40" />
            <div
              ref={label}
              className="pointer-events-none fixed left-1/2 top-1/2 z-[60] mt-[62px] -translate-x-1/2 font-serif text-[19px] italic tracking-wide text-[#dbeafe]"
            >
              BriefReady
            </div>
            <div
              ref={fly}
              className="pointer-events-none fixed left-1/2 top-1/2 z-[61]"
              style={{ width: LOGO, height: LOGO }}
            >
              <Logo size={LOGO} />
            </div>
          </>
        )}

        {/* ---------- dashboard (revealed through a circular clip-path) ---------- */}
        <div
          ref={dash}
          className="relative z-50"
          style={{ clipPath: "circle(0px at 0px 0px)" }}
        >
          <div className="min-h-dvh rounded-none bg-frame-glass overflow-x-clip lg:mx-3 lg:mt-3 lg:min-h-[calc(100vh-12px)] lg:rounded-t-[32px]">
            <div className="mx-auto flex max-w-[1440px] gap-4 px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-5 lg:gap-10 lg:px-6 lg:pb-8 lg:pt-5">
              <div className="hidden lg:block">
                <Sidebar
                  active={activeNav}
                  approvalsCount={approvalsCount}
                  builder={builder}
                  isCollapsed={isCollapsed}
                  onToggle={toggleSidebar}
                />
              </div>
              <div className="min-w-0 flex-1 lg:pr-2">
                <Header
                  active={activeNav}
                  notifications={notifications}
                  builder={builder}
                />
                <main>{children}</main>
              </div>
            </div>
          </div>
        </div>

        {/* ---------- Mobile / tablet bottom navigation (< 1024px) ---------- */}
        <nav
          aria-label="Primary navigation"
          className="fixed inset-x-0 bottom-0 z-[55] border-t border-line bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 items-center gap-1">
            {(
              [
                { id: "dashboard", label: "Home", icon: LayoutGrid },
                { id: "projects", label: "Projects", icon: CreditCard },
                { id: "clients", label: "Clients", icon: Users },
                { id: "approvals", label: "Approvals", icon: KeyRound, badge: approvalsCount },
              ] as Array<{ id: NavId; label: string; icon: React.ElementType; badge?: number }>
            ).map(({ id, label, icon: Icon, badge }) => {
              const isActive = activeNav === id;
              return (
                <Link
                  key={id}
                  href={NAV_ROUTES[id]}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-medium transition-colors",
                    isActive ? "text-ink" : "text-muted"
                  )}
                >
                  <span className="relative">
                    <Icon size={19} strokeWidth={isActive ? 2.1 : 1.75} />
                    {badge && badge > 0 ? (
                      <span className="absolute -right-2 -top-1.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-[#e5483b] px-1 text-[9px] font-bold text-white">
                        {badge > 9 ? "9+" : badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-label="More pages"
              className={cn(
                "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-medium transition-colors",
                ["insights", "requirements", "settings", "help"].includes(activeNav)
                  ? "text-ink"
                  : "text-muted"
              )}
            >
              <MoreHorizontal size={19} strokeWidth={1.75} />
              <span>More</span>
            </button>
          </div>
        </nav>

        {/* Mobile More navigation sheet */}
        <AnimatePresence>
          {moreOpen ? (
            <div className="fixed inset-0 z-[75] flex items-end lg:hidden">
              <motion.button
                type="button"
                aria-label="Close menu"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMoreOpen(false)}
                className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="More navigation"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
                className="relative z-10 w-full rounded-t-[28px] border-t border-line bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-card"
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted/40" />
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-[16px] font-semibold text-ink">More</h2>
                    <p className="text-[12px] text-muted">{builder.display_name || "My Workspace"}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setMoreOpen(false)}
                    className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      { id: "insights", label: "Analytics", desc: "Pipeline & response rates", icon: BarChart3 },
                      { id: "requirements", label: "Requirements", desc: "All items across projects", icon: Building2 },
                      { id: "settings", label: "Settings", desc: "Browser workspace status", icon: Settings },
                      { id: "help", label: "Help", desc: "Six-step BriefReady guide", icon: HelpCircle },
                    ] as const
                  ).map(({ id, label, desc, icon: Icon }) => {
                    const isActive = activeNav === id;
                    return (
                      <Link
                        key={id}
                        href={NAV_ROUTES[id]}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex min-h-[56px] items-center gap-3.5 rounded-2xl px-3.5 py-2.5 transition-colors",
                          isActive ? "bg-tray text-ink" : "hover:bg-tray/60 text-ink"
                        )}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tray text-ink">
                          <Icon size={18} strokeWidth={1.75} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold">{label}</span>
                          <span className="block truncate text-[12px] text-muted">{desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </RevealContext.Provider>
  );
}
