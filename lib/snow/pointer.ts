import { getSnowSurfaceY, isPointOverSnowLedge, scoopSnow } from './accumulation';
import { spawnSplashParticles } from './particles';
import { isPointOverSnowman } from './snowman';
import type { CursorMode, PointerSample, SnowBall, SnowWorldState } from './types';

const MAX_BALL_RADIUS = 19;
const MIN_BALL_RADIUS = 6.2;
const MAX_THROW_SPEED = 980;
const VELOCITY_WINDOW_MS = 110;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'textarea, input, button, a, select, label, [contenteditable="true"], [data-snow-ignore="true"]'
    )
  );
}

function findBallAt(world: SnowWorldState, x: number, y: number, pad = 10): SnowBall | null {
  for (let i = world.balls.length - 1; i >= 0; i--) {
    const b = world.balls[i];
    const dist = Math.hypot(x - b.x, y - b.y);
    if (dist <= b.radius + pad) return b;
  }
  return null;
}

function computeHoverCursor(world: SnowWorldState, x: number, y: number): CursorMode {
  if (world.pointer.active) return 'closed';
  if (findBallAt(world, x, y, 8)) return 'open';
  if (world.box) {
    if (isPointOverSnowLedge(world.accumulation, world.box, x, y, 12)) return 'open';
    for (let i = 0; i < world.snowmen.length; i++) {
      if (isPointOverSnowman(world.snowmen[i], world.box, world.accumulation, x, y, 6)) {
        return 'open';
      }
    }
  }
  return 'default';
}

function recordSample(samples: PointerSample[], x: number, y: number, t: number): void {
  samples.push({ x, y, t });
  const cutoff = t - VELOCITY_WINDOW_MS;
  while (samples.length > 2 && samples[0].t < cutoff) {
    samples.shift();
  }
}

function computeReleaseVelocity(samples: PointerSample[]): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dt = Math.max(0.016, (last.t - first.t) / 1000);
  let vx = (last.x - first.x) / dt;
  let vy = (last.y - first.y) / dt;

  // Slightly dampen tiny release jitter so gentle stacking feels effortless
  const speed = Math.hypot(vx, vy);
  if (speed < 45) {
    vx *= 0.25;
    vy *= 0.25;
  } else if (speed > MAX_THROW_SPEED) {
    const scale = MAX_THROW_SPEED / speed;
    vx *= scale;
    vy *= scale;
  }

  return { vx, vy };
}

export interface AttachPointerOptions {
  world: SnowWorldState;
  onCursorChange: (cursor: CursorMode) => void;
}

/**
 * Attach Pointer Events (mouse + touch) on window without blocking form controls or text selection.
 * Returns a full cleanup function.
 */
export function attachPointerInput({ world, onCursorChange }: AttachPointerOptions): () => void {
  let lastCursor: CursorMode = 'default';

  const setCursor = (next: CursorMode) => {
    world.pointer.cursor = next;
    if (next !== lastCursor) {
      lastCursor = next;
      onCursorChange(next);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    if (world.pointer.active) return;

    const x = e.clientX;
    const y = e.clientY;
    const now = performance.now();

    // 1. Grab existing snowball if clicking directly on one
    const existing = findBallAt(world, x, y, 10);
    if (existing) {
      e.preventDefault();
      existing.held = true;
      existing.vx = 0;
      existing.vy = 0;
      existing.settled = false;
      existing.stackedOnId = null;
      existing.lastSweepX = x;
      existing.lastSweepY = y;

      world.pointer.active = true;
      world.pointer.pointerId = e.pointerId;
      world.pointer.ballId = existing.id;
      world.pointer.originX = x;
      world.pointer.originY = y;
      world.pointer.currentX = x;
      world.pointer.currentY = y;
      world.pointer.samples = [{ x, y, t: now }];
      setCursor('closed');
      return;
    }

    // 2. Scoop a new snowball directly from the prompt box snow ledge
    if (world.box && isPointOverSnowLedge(world.accumulation, world.box, x, y, 14)) {
      e.preventDefault();
      const localX = Math.max(4, Math.min(world.box.width - 4, x - world.box.x));
      const scooped = scoopSnow(world.accumulation, localX, 18, 4.8);
      const startRadius = Math.max(MIN_BALL_RADIUS, Math.min(9.5, 5.8 + scooped * 0.14));

      const ball: SnowBall = {
        id: world.nextBallId++,
        x,
        y: Math.min(y, getSnowSurfaceY(world.accumulation, world.box, x) - 2),
        vx: 0,
        vy: 0,
        radius: startRadius,
        rotation: 0,
        vRot: 0,
        held: true,
        settled: false,
        restTime: 0,
        stackedOnId: null,
        squash: 1,
        lastSweepX: x,
        lastSweepY: y,
        throwSpeed: 0,
        shade: Math.random(),
        age: 0,
      };
      world.balls.push(ball);
      spawnSplashParticles(world.particles, x, world.box.y - 4, 6, 0.45, 'splash');

      world.pointer.active = true;
      world.pointer.pointerId = e.pointerId;
      world.pointer.ballId = ball.id;
      world.pointer.originX = x;
      world.pointer.originY = y;
      world.pointer.currentX = x;
      world.pointer.currentY = y;
      world.pointer.samples = [{ x, y, t: now }];
      setCursor('closed');
      return;
    }

    // 3. Playful tap/nudge on a snowman (gentle wobble, doesn't block anything else)
    if (world.box) {
      for (let i = 0; i < world.snowmen.length; i++) {
        const s = world.snowmen[i];
        if (isPointOverSnowman(s, world.box, world.accumulation, x, y, 6)) {
          e.preventDefault();
          s.tiltVel += (Math.random() < 0.5 ? -1 : 1) * 2.1;
          spawnSplashParticles(world.particles, x, y, 5, 0.4, 'splash');
          return;
        }
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const x = e.clientX;
    const y = e.clientY;

    if (!world.pointer.active) {
      if (isInteractiveTarget(e.target)) {
        setCursor('default');
        return;
      }
      setCursor(computeHoverCursor(world, x, y));
      return;
    }

    if (world.pointer.pointerId !== e.pointerId) return;
    e.preventDefault();

    const now = performance.now();
    world.pointer.currentX = x;
    world.pointer.currentY = y;
    recordSample(world.pointer.samples, x, y, now);

    const ball = world.balls.find((b) => b.id === world.pointer.ballId);
    if (!ball) return;

    const prevX = ball.x;
    ball.x = x;
    ball.y = y;
    ball.vRot = (x - prevX) * 0.08;
    ball.rotation += (x - prevX) * 0.04;

    // Grow the snowball as it is grabbed and rolled along the snow ledge on the prompt box
    if (world.box) {
      const distMoved = Math.hypot(x - ball.lastSweepX, y - ball.lastSweepY);
      if (
        distMoved >= 5 &&
        x >= world.box.x + 2 &&
        x <= world.box.x + world.box.width - 2
      ) {
        const surfaceY = getSnowSurfaceY(world.accumulation, world.box, x);
        if (y >= surfaceY - ball.radius - 18 && y <= world.box.y + 24) {
          const localX = x - world.box.x;
          const scoopAmount = scoopSnow(
            world.accumulation,
            localX,
            Math.max(13, ball.radius * 1.25),
            2.1
          );
          if (scoopAmount > 0.05) {
            ball.radius = Math.min(
              MAX_BALL_RADIUS,
              ball.radius + Math.min(1.15, scoopAmount * 0.14)
            );
            if (Math.random() < 0.45) {
              spawnSplashParticles(world.particles, x, surfaceY, 2, 0.35, 'splash');
            }
          }
          ball.lastSweepX = x;
          ball.lastSweepY = y;
        }
      }
    }
  };

  const finishDrag = (e: PointerEvent) => {
    if (!world.pointer.active || world.pointer.pointerId !== e.pointerId) return;

    const ball = world.balls.find((b) => b.id === world.pointer.ballId);
    if (ball) {
      const { vx, vy } = computeReleaseVelocity(world.pointer.samples);
      ball.held = false;
      ball.vx = vx;
      ball.vy = vy;
      ball.throwSpeed = Math.hypot(vx, vy);
      ball.vRot = vx / Math.max(5, ball.radius);
      ball.restTime = 0;
    }

    world.pointer.active = false;
    world.pointer.pointerId = null;
    world.pointer.ballId = null;
    world.pointer.samples = [];
    setCursor(computeHoverCursor(world, e.clientX, e.clientY));
  };

  const onPointerCancel = (e: PointerEvent) => finishDrag(e);

  window.addEventListener('pointerdown', onPointerDown, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', onPointerCancel);

  return () => {
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', finishDrag);
    window.removeEventListener('pointercancel', onPointerCancel);
  };
}
