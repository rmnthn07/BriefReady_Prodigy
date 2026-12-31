import type { AccumulationField, BoxRect, SnowFlake, SplashParticle } from './types';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Create a sparse, gentle set of soft-white falling snowflakes.
 * Density scales modestly with viewport area so mobile and ultrawide feel balanced.
 */
export function createSnowFlakes(width: number, height: number): SnowFlake[] {
  const area = Math.max(width * height, 320 * 480);
  const count = Math.round(Math.min(Math.max(area / 19500, 34), 88));
  const flakes: SnowFlake[] = [];
  for (let i = 0; i < count; i++) {
    flakes.push(spawnFlake(width, height, true));
  }
  return flakes;
}

function spawnFlake(width: number, height: number, randomY: boolean): SnowFlake {
  // Bias toward smaller flakes with a few larger soft ones
  const rRoll = Math.random();
  const radius =
    rRoll < 0.62 ? rand(0.9, 1.8) : rRoll < 0.9 ? rand(1.8, 2.7) : rand(2.7, 3.6);
  const depthFactor = (radius - 0.8) / 2.8; // 0 (far) .. 1 (near)

  return {
    x: rand(-20, width + 20),
    y: randomY ? rand(-20, height) : rand(-40, -6),
    radius,
    opacity: rand(0.22, 0.45) + depthFactor * 0.34,
    speedY: rand(14, 24) + depthFactor * 22,
    driftAmp: rand(6, 18) + depthFactor * 10,
    driftFreq: rand(0.35, 0.85),
    phase: rand(0, Math.PI * 2),
    windFactor: 0.45 + depthFactor * 0.75,
  };
}

export function resizeSnowFlakes(
  flakes: SnowFlake[],
  width: number,
  height: number
): SnowFlake[] {
  const area = Math.max(width * height, 320 * 480);
  const target = Math.round(Math.min(Math.max(area / 19500, 34), 88));
  if (flakes.length < target) {
    for (let i = flakes.length; i < target; i++) {
      flakes.push(spawnFlake(width, height, true));
    }
  } else if (flakes.length > target) {
    flakes.length = target;
  }
  return flakes;
}

export interface FlakeUpdateContext {
  width: number;
  height: number;
  time: number;
  dt: number;
  windBase: number;
  box: BoxRect | null;
  accumulation: AccumulationField;
  onDeposit: (localX: number, amount: number, spread: number) => void;
}

export function updateSnowFlakes(flakes: SnowFlake[], ctx: FlakeUpdateContext): void {
  const { width, height, time, dt, windBase, box, onDeposit } = ctx;
  // Slowly undulating gentle breeze
  const wind = windBase + Math.sin(time * 0.18) * 7 + Math.sin(time * 0.07 + 1.3) * 4;

  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    const prevY = f.y;
    const sway = Math.cos(time * f.driftFreq + f.phase) * f.driftAmp * 0.45;
    f.x += (wind * f.windFactor + sway) * dt;
    f.y += f.speedY * dt;

    // Wrap horizontally so wind doesn't empty one edge
    if (f.x < -24) f.x = width + 20;
    else if (f.x > width + 24) f.x = -20;

    // Check gentle deposition onto the prompt box snow ledge
    if (box) {
      const margin = Math.max(6, box.radius * 0.35);
      if (f.x >= box.x + margin && f.x <= box.x + box.width - margin) {
        const localX = f.x - box.x;
        const ledgeY = box.y;
        if (prevY <= ledgeY + 2 && f.y >= ledgeY - 6) {
          // Most flakes crossing the top edge settle so the ledge grows steadily over time
          if (Math.random() < 0.9) {
            onDeposit(localX, 0.55 + f.radius * 0.22, 16 + f.radius * 2.5);
            flakes[i] = spawnFlake(width, height, false);
            continue;
          }
        }
      }
    }

    if (f.y > height + 12) {
      flakes[i] = spawnFlake(width, height, false);
    }
  }
}

export function drawSnowFlakes(ctx: CanvasRenderingContext2D, flakes: SnowFlake[]): void {
  ctx.save();
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    const alpha = Math.min(0.92, Math.max(0.08, f.opacity));

    // Larger flakes get a soft radial halo; tiny ones draw as crisp soft dots
    if (f.radius >= 2.0) {
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 1.65);
      grad.addColorStop(0, `rgba(244, 247, 252, ${alpha})`);
      grad.addColorStop(0.55, `rgba(232, 238, 248, ${alpha * 0.55})`);
      grad.addColorStop(1, 'rgba(232, 238, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * 1.65, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(240, 244, 250, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function spawnSplashParticles(
  particles: SplashParticle[],
  x: number,
  y: number,
  count: number,
  speedScale = 1,
  kind: SplashParticle['kind'] = 'splash'
): void {
  const maxParticles = 320;
  for (let i = 0; i < count; i++) {
    if (particles.length >= maxParticles) {
      particles.shift();
    }
    const angle = rand(-Math.PI * 0.96, -Math.PI * 0.04);
    const speed =
      kind === 'chunk'
        ? rand(70, 260) * speedScale
        : kind === 'sparkle'
          ? rand(28, 95) * speedScale
          : rand(35, 160) * speedScale;
    const radius =
      kind === 'chunk'
        ? rand(2.6, 6.2)
        : kind === 'sparkle'
          ? rand(1.1, 2.3)
          : rand(1.2, 3.2);
    const maxLife =
      kind === 'chunk'
        ? rand(0.65, 1.3)
        : kind === 'sparkle'
          ? rand(0.55, 1.1)
          : rand(0.35, 0.78);

    particles.push({
      x: x + rand(-4, 4),
      y: y + rand(-3, 2),
      vx: Math.cos(angle) * speed + rand(-20, 20),
      vy: Math.sin(angle) * speed - rand(10, 45),
      radius,
      opacity: kind === 'chunk' ? rand(0.86, 1) : rand(0.55, 0.9),
      life: 0,
      maxLife,
      kind,
      rotation: rand(0, Math.PI * 2),
      vRot: rand(-6, 6),
    });
  }
}

export function updateSplashParticles(
  particles: SplashParticle[],
  dt: number,
  height: number
): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife || p.y > height + 24) {
      particles.splice(i, 1);
      continue;
    }
    const gravity = p.kind === 'sparkle' ? 65 : p.kind === 'chunk' ? 520 : 380;
    p.vy += gravity * dt;
    p.vx *= Math.pow(0.45, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.vRot * dt;
  }
}

export function drawSplashParticles(
  ctx: CanvasRenderingContext2D,
  particles: SplashParticle[]
): void {
  if (particles.length === 0) return;
  ctx.save();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const progress = p.life / p.maxLife;
    const alpha = p.opacity * (1 - progress * progress);
    if (alpha <= 0.02) continue;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'chunk') {
      ctx.rotate(p.rotation);
      ctx.fillStyle = `rgba(236, 241, 248, ${alpha})`;
      // Slightly organic chunky snow shape
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.15, p.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.25, -p.radius * 0.25, p.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'sparkle') {
      ctx.fillStyle = `rgba(255, 245, 224, ${alpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(238, 243, 250, ${alpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * (1 - progress * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
