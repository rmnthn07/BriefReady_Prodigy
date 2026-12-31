"use client";
import gsap from "gsap";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ComponentProps, createContext, ReactNode, useCallback, useContext, useEffect, useRef } from "react";
import { buildPath, sample } from "@/lib/scribble";
import { COVER_AT, DURATION } from "@/lib/scribble-data";

const Ctx = createContext<{ go: (href: string) => void; arrived: () => boolean }>({
  go: () => {},
  arrived: () => false,
});
export const useTransition = () => useContext(Ctx);

export default function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const busy = useRef(false);
  const transitioned = useRef(false);

  const go = useCallback((href: string) => {
    if (busy.current) return;
    const target = new URL(href, window.location.href);
    if (target.pathname === window.location.pathname) {
      if (target.href !== window.location.href) router.push(href);
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return router.push(href);
    busy.current = transitioned.current = true;
    router.prefetch(href);

    const s = svg.current!, p = path.current!;
    const w = window.innerWidth, h = window.innerHeight;
    const scale = Math.max(w / 1280, h / 798);
    s.setAttribute("viewBox", `0 0 ${w} ${h}`);
    p.setAttribute("d", buildPath(w, h));
    const len = p.getTotalLength();
    const clock = { t: 0 };
    const draw = () => {
      const { tail, head, width } = sample(clock.t);
      const visible = (head - tail) * len;
      p.style.opacity = visible > 1 ? "1" : "0";
      p.style.strokeWidth = `${width * scale}`;
      p.style.strokeDasharray = `${visible} ${len * 2}`;
      p.style.strokeDashoffset = `${-tail * len}`;
    };
    draw();
    s.style.visibility = "visible";

    tl.current = gsap
      .timeline({
        onUpdate: draw,
        onComplete: () => {
          s.style.visibility = "hidden";
          busy.current = false;
        },
      })
      .to(clock, { t: COVER_AT, duration: COVER_AT, ease: "none" })
      .add(() => {
        tl.current?.pause(); // hold on screen color until the new route has rendered
        router.push(href);
      })
      .to(clock, { t: DURATION, duration: DURATION - COVER_AT, ease: "none" });
  }, [router]);

  useEffect(() => {
    tl.current?.resume();
  }, [pathname]);
  useEffect(() => () => void tl.current?.kill(), []);

  const arrived = useCallback(() => transitioned.current, []);

  return (
    <Ctx.Provider value={{ go, arrived }}>
      {children}
      <svg ref={svg} aria-hidden className="pointer-events-auto invisible fixed inset-0 z-[100] h-full w-full" preserveAspectRatio="none">
        <path ref={path} fill="none" stroke="var(--blue)" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Ctx.Provider>
  );
}

export function TransitionLink({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const { go } = useTransition();
  return (
    <Link
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
