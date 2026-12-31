"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { EASE_BEZIER } from "@/lib/timing";
import { cn } from "@/lib/cn";

export interface StageBarDatum {
  label: string;
  v: number;
  hint?: string;
}

const H = 168;

const SHORT_LABEL: Record<string, string> = {
  Draft: "Draft",
  Clarifying: "Clarify",
  Reconciling: "Reconc.",
  Updated: "Updated",
  Finalised: "Final",
};

export default function BarChart({
  data,
  play,
  defaultActive = 0,
}: {
  data: StageBarDatum[];
  play: boolean;
  defaultActive?: number;
}) {
  const [active, setActive] = useState(defaultActive);
  const [hover, setHover] = useState<number | null>(null);

  const rawMax = Math.max(0, ...data.map((d) => d.v));
  const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
  const max = step * 4;
  const ticks = [max, step * 3, step * 2, step, 0];

  const activeItem = data[active];

  return (
    <div className="relative pt-3">
      {/* Mobile selected-stage summary strip (tap any bar, never clips at 360px) */}
      {activeItem && (
        <div className="mb-2 flex items-center justify-between rounded-xl bg-tray/70 px-3 py-2 text-[12px] lg:hidden">
          <span className="font-semibold text-ink">{activeItem.label}</span>
          <span className="text-muted">
            <b className="text-ink">{activeItem.v}</b>{" "}
            {activeItem.v === 1 ? "project" : "projects"}
          </span>
        </div>
      )}

      <div className="relative flex gap-2 pl-0 pt-1 lg:gap-3 lg:pl-1 lg:pt-0">
        <div
          className="flex w-[24px] flex-col justify-between text-right text-[11px] text-muted lg:w-[32px]"
          style={{ height: H }}
        >
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>

        <div className="relative flex-1">
          {/* gridlines */}
          <div
            className="absolute inset-x-0 top-0 flex flex-col justify-between"
            style={{ height: H }}
          >
            {ticks.map((t) => (
              <div key={t} className="h-px w-full bg-line" />
            ))}
          </div>

          <div
            className="relative flex items-end justify-between gap-2 px-1 lg:gap-4 lg:px-2"
            style={{ height: H }}
          >
            {data.map((d, i) => {
              const h = max > 0 ? (d.v / max) * H : 0;
              const isActive = active === i;
              return (
                <button
                  type="button"
                  key={d.label}
                  aria-label={`${d.label}: ${d.v} ${d.v === 1 ? "project" : "projects"}`}
                  className="relative flex h-full flex-1 cursor-pointer items-end justify-center focus-visible:outline-none"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setActive(i)}
                >
                  <motion.div
                    className={cn(
                      "w-full max-w-[52px] origin-bottom rounded-[10px]",
                      isActive ? "stripe-bar" : ""
                    )}
                    style={{
                      background: isActive
                        ? undefined
                        : hover === i
                          ? "#c5d1dc"
                          : "#dde3e9",
                    }}
                    initial={{ height: 0 }}
                    animate={{ height: play ? Math.max(h, d.v > 0 ? 8 : 2) : 0 }}
                    transition={{
                      duration: 1,
                      delay: play ? 0.15 + i * 0.07 : 0,
                      ease: EASE_BEZIER,
                    }}
                  />
                  <AnimatePresence>
                    {isActive && play ? (
                      <motion.div
                        key="tip"
                        initial={{ opacity: 0, y: 8, scale: 0.94 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          transition: {
                            delay: 0.35,
                            duration: 0.4,
                            ease: EASE_BEZIER,
                          },
                        }}
                        exit={{
                          opacity: 0,
                          y: 4,
                          transition: { duration: 0.15 },
                        }}
                        className="pointer-events-none absolute z-10 hidden w-[124px] rounded-lg bg-[#efeee9] px-3 py-1.5 text-center shadow-pill lg:block"
                        style={{ bottom: Math.max(h, 8) + 12 }}
                      >
                        <div className="flex items-center justify-center gap-1.5 text-[12px] font-semibold">
                          <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                          {d.v} {d.v === 1 ? "project" : "projects"}
                        </div>
                        <div className="text-[9px] text-muted">
                          {d.hint ?? `${d.label} stage`}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex justify-between px-1 text-[10.5px] text-muted lg:px-2 lg:text-[12px]">
            {data.map((d, i) => (
              <span
                key={d.label}
                className={cn(
                  "flex-1 truncate text-center",
                  active === i && "font-semibold text-ink"
                )}
              >
                <span className="lg:hidden">{SHORT_LABEL[d.label] ?? d.label}</span>
                <span className="hidden lg:inline">{d.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
