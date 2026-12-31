import { depositSnow, getSnowSlopeAt, getSnowSurfaceY } from './accumulation';
import { spawnSplashParticles } from './particles';
import { createSnowmanFromStack, getSnowmanMetrics } from './snowman';
import type { BoxRect, SnowBall, SnowWorldState } from './types';

const GRAVITY = 880;
const AIR_DRAG = 0.22;
const BURST_SPEED_THRESHOLD = 215;

export function updatePhysics(world: SnowWorldState, dt: number): void {
  const { box, accumulation, balls, snowmen, particles, viewportWidth, viewportHeight } = world;

  // Animate snowman spring wobble & build pop-in
  for (let i = 0; i < snowmen.length; i++) {
    const s = snowmen[i];
    if (s.buildProgress < 1) {
      s.buildProgress = Math.min(1, s.buildProgress + dt * 2.6);
    }
    const stiffness = 68;
    const damping = 7.2;
    const acc = -stiffness * s.tilt - damping * s.tiltVel;
    s.tiltVel += acc * dt;
    s.tilt += s.tiltVel * dt;
    if (Math.abs(s.tilt) < 0.001 && Math.abs(s.tiltVel) < 0.001) {
      s.tilt = 0;
      s.tiltVel = 0;
    }
  }

  // Update snowballs
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.age += dt;
    // Ease impact squash back toward 1
    b.squash += (1 - b.squash) * Math.min(1, dt * 12);

    if (b.held) {
      b.restTime = 0;
      b.stackedOnId = null;
      continue;
    }

    // Apply gravity and gentle air drag
    b.vy += GRAVITY * dt;
    const drag = Math.exp(-AIR_DRAG * dt);
    b.vx *= drag;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rotation += b.vRot * dt;

    // Collide against snowmen
    if (box) {
      const hitBurst = handleSnowmanCollisions(world, b, box);
      if (hitBurst) {
        balls.splice(i, 1);
        continue;
      }
    }

    // Collide against other resting/slow snowballs (supports stacking!)
    handleBallToBallCollisions(world, b);

    // Collide with prompt box snow ledge
    let grounded = false;
    if (box) {
      const overBoxX = b.x >= box.x + 2 && b.x <= box.x + box.width - 2;
      if (overBoxX) {
        const surfaceY = getSnowSurfaceY(accumulation, box, b.x);
        const slope = getSnowSlopeAt(accumulation, b.x - box.x);
        const bottom = b.y + b.radius;

        if (bottom >= surfaceY && b.y - b.radius < box.y + 18) {
          grounded = true;
          const impactVy = b.vy;
          b.y = surfaceY - b.radius;

          if (impactVy > 115) {
            // Splash & deposit mound on hard landing
            const splashCount = Math.min(22, Math.round(6 + b.radius * 0.7 + impactVy * 0.015));
            spawnSplashParticles(
              particles,
              b.x,
              surfaceY,
              splashCount,
              Math.min(1.4, impactVy / 240),
              'splash'
            );
            depositSnow(
              accumulation,
              b.x - box.x,
              Math.min(4.2, b.radius * 0.24),
              Math.max(12, b.radius * 1.45)
            );
            b.squash = Math.min(1.26, 1 + impactVy / 900);

            // Bounce softly in snow
            b.vy = -impactVy * 0.26;
            b.vx *= 0.72;
            b.vRot = b.vx / Math.max(4, b.radius);

            // Very hard slam partially flattens/melts ball into the mound
            if (impactVy > 460 && b.radius > 7.5) {
              b.radius -= 1.6;
              depositSnow(accumulation, b.x - box.x, 1.8, b.radius * 1.4);
            }
          } else {
            // Gentle landing or rolling along the snow ledge
            b.vy = 0;
            // Subtle gravity roll down steep slopes
            b.vx += slope * 180 * dt;
            const rollFriction = Math.pow(0.08, dt);
            b.vx *= rollFriction;
            b.vRot = b.vx / Math.max(4, b.radius);
            if (Math.abs(b.vx) < 4) b.vx = 0;
          }
        }
      }
    }

    // Collide with bottom of viewport (floor bounce & roll)
    const floorY = viewportHeight - 6;
    if (b.y + b.radius >= floorY) {
      grounded = true;
      const impactVy = b.vy;
      b.y = floorY - b.radius;
      if (impactVy > 95) {
        spawnSplashParticles(
          particles,
          b.x,
          floorY,
          Math.min(18, Math.round(5 + b.radius * 0.6)),
          Math.min(1.25, impactVy / 280),
          'splash'
        );
        b.squash = Math.min(1.22, 1 + impactVy / 1000);
        b.vy = -impactVy * 0.3;
        b.vx *= 0.76;
      } else {
        b.vy = 0;
        b.vx *= Math.pow(0.12, dt);
        b.vRot = b.vx / Math.max(4, b.radius);
        if (Math.abs(b.vx) < 4) b.vx = 0;
      }
    }

    // Track rest state for stacking detection
    const speed = Math.hypot(b.vx, b.vy);
    if ((grounded || b.stackedOnId !== null) && speed < 18) {
      b.settled = true;
      b.restTime += dt;
    } else {
      b.settled = false;
      b.restTime = 0;
    }

    // Remove balls that fly far off-screen horizontally
    if (b.x < -80 || b.x > viewportWidth + 80 || b.y > viewportHeight + 120) {
      balls.splice(i, 1);
      continue;
    }

    // Cap total resting balls on screen to keep scene tidy
    if (balls.length > 24 && b.settled && b.restTime > 20 && b.stackedOnId === null) {
      balls.splice(i, 1);
    }
  }

  // Check if any three resting snowballs are stacked (bottom > middle > top) to form a snowman!
  if (box) {
    checkAndBuildSnowmen(world, box);
  }
}

function handleSnowmanCollisions(
  world: SnowWorldState,
  ball: SnowBall,
  box: BoxRect
): boolean {
  const { snowmen, accumulation, particles } = world;
  const speed = Math.hypot(ball.vx, ball.vy);

  for (let sIdx = snowmen.length - 1; sIdx >= 0; sIdx--) {
    const s = snowmen[sIdx];
    const m = getSnowmanMetrics(s, box, accumulation);
    const hitR = s.radii[0] + ball.radius * 0.72;
    const dx = ball.x - m.x;
    const dy = ball.y - m.centerY;
    const verticalHit = ball.y + ball.radius > m.topY - 4 && ball.y - ball.radius < m.baseY + 2;

    if (verticalHit && Math.abs(dx) < hitR && Math.abs(dy) < m.totalHeight * 0.56 + ball.radius) {
      const impactMomentum = Math.max(speed, ball.throwSpeed * 0.65);

      if (impactMomentum >= BURST_SPEED_THRESHOLD) {
        // Hard hit! Burst snowman into flying snow chunks and leave a mound
        const burstX = m.x;
        const burstY = m.centerY;
        spawnSplashParticles(particles, burstX, burstY, 24, 1.1, 'chunk');
        spawnSplashParticles(particles, burstX, burstY - 6, 22, 1.2, 'splash');
        depositSnow(accumulation, s.relX, 6.2 + s.radii[0] * 0.25, Math.max(20, s.radii[0] * 2.1));
        snowmen.splice(sIdx, 1);
        world.onSnowmanBurst?.();
        return true;
      } else if (speed > 28) {
        // Soft graze: wobble the snowman playfully
        const pushDir = ball.vx >= 0 ? 1 : -1;
        s.tiltVel += pushDir * Math.min(3.2, speed * 0.015);
        ball.vx *= -0.35;
        ball.vy *= 0.6;
        spawnSplashParticles(particles, ball.x, ball.y, 4, 0.45, 'splash');
      }
    }
  }

  return false;
}

function handleBallToBallCollisions(world: SnowWorldState, ball: SnowBall): void {
  const { balls } = world;
  for (let j = 0; j < balls.length; j++) {
    const other = balls[j];
    if (other.id === ball.id || other.held) continue;

    const dx = ball.x - other.x;
    const dy = ball.y - other.y;
    const dist = Math.hypot(dx, dy);
    const minDist = (ball.radius + other.radius) * 0.94; // tiny natural overlap when resting in snow

    if (dist > 0.001 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      // Gently stack when ball lands vertically on top of a larger ball
      const landingOnTop = ny < -0.58 && ball.radius < other.radius * 0.96 && ball.vy >= -40;
      if (landingOnTop && Math.abs(ball.vx) < 120) {
        ball.y -= overlap;
        // Gently magnetize horizontally toward center for satisfying snowman building
        ball.x += (other.x - ball.x) * 0.14;
        ball.vx *= 0.45;
        ball.vy = 0;
        ball.stackedOnId = other.id;
        ball.settled = Math.abs(ball.vx) < 18;
      } else {
        // Normal elastic-ish soft snow separation
        const push = overlap * (other.settled ? 0.85 : 0.5);
        ball.x += nx * push;
        ball.y += ny * push;
        if (!other.settled) {
          other.x -= nx * overlap * 0.5;
          other.y -= ny * overlap * 0.5;
        }
        const relVx = ball.vx - other.vx;
        const relVy = ball.vy - other.vy;
        const velAlongNormal = relVx * nx + relVy * ny;
        if (velAlongNormal < 0) {
          const impulse = -velAlongNormal * 0.4;
          ball.vx += nx * impulse;
          ball.vy += ny * impulse;
          if (!other.settled) {
            other.vx -= nx * impulse * 0.6;
            other.vy -= ny * impulse * 0.6;
          }
        }
      }
    }
  }
}

/**
 * Detect any vertical chain of 3 settled snowballs where each is smaller than the one below.
 */
function checkAndBuildSnowmen(world: SnowWorldState, box: BoxRect): void {
  const { balls, snowmen, particles } = world;
  if (balls.length < 3) return;

  const candidates = balls.filter((b) => !b.held && b.settled && b.restTime > 0.25);
  if (candidates.length < 3) return;

  // Build lookup by id
  const byId = new Map<number, SnowBall>();
  for (const b of balls) byId.set(b.id, b);

  // Also check geometric stacking in case player gently placed balls straight on top
  const parentMap = new Map<number, number>();
  for (const upper of candidates) {
    if (upper.stackedOnId !== null) {
      const lower = byId.get(upper.stackedOnId);
      if (lower && !lower.held && upper.radius < lower.radius * 0.96) {
        parentMap.set(upper.id, lower.id);
        continue;
      }
    }
    // Geometric fallback check
    for (const lower of candidates) {
      if (lower.id === upper.id) continue;
      if (upper.radius >= lower.radius * 0.96) continue;
      const dx = Math.abs(upper.x - lower.x);
      const dy = lower.y - upper.y; // positive if upper is above lower
      const expectedDy = lower.radius + upper.radius;
      if (dx <= Math.max(10, lower.radius * 0.8) && dy > expectedDy * 0.55 && dy < expectedDy * 1.18) {
        parentMap.set(upper.id, lower.id);
        break;
      }
    }
  }

  // Find a 3-ball chain: top -> mid -> bottom
  for (const top of candidates) {
    const midId = parentMap.get(top.id);
    if (midId === undefined) continue;
    const mid = byId.get(midId);
    if (!mid) continue;
    const bottomId = parentMap.get(mid.id);
    if (bottomId === undefined) continue;
    const bottom = byId.get(bottomId);
    if (!bottom) continue;

    // Ensure bottom is near the prompt box ledge (or clamp onto ledge so snowman stands naturally)
    if (bottom.x < box.x + 14 || bottom.x > box.x + box.width - 14) continue;
    if (bottom.y > box.y + 40) continue;

    // Convert radii to charming snowman proportions while preserving relative player sizes
    const r0 = Math.max(10, Math.min(18, bottom.radius));
    const r1 = Math.max(7.2, Math.min(r0 * 0.82, mid.radius));
    const r2 = Math.max(5.2, Math.min(r1 * 0.82, top.radius));

    const relX = Math.max(22, Math.min(box.width - 22, bottom.x - box.x));
    const facing: -1 | 1 = bottom.x < box.x + box.width * 0.5 ? 1 : -1;

    const newSnowman = createSnowmanFromStack(world.nextSnowmanId++, relX, [r0, r1, r2], facing);
    snowmen.push(newSnowman);

    // Subtle celebratory sparkle & snow puff
    spawnSplashParticles(particles, bottom.x, mid.y, 14, 0.9, 'sparkle');
    spawnSplashParticles(particles, bottom.x, top.y, 10, 0.7, 'splash');

    // Remove the 3 consumed balls
    const removeIds = new Set([bottom.id, mid.id, top.id]);
    for (let i = balls.length - 1; i >= 0; i--) {
      if (removeIds.has(balls[i].id)) {
        balls.splice(i, 1);
      }
    }

    world.onSnowmanBuilt?.(snowmen.length);
    return;
  }
}
