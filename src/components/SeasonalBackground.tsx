import { useEffect, useRef } from 'react';
import type { SeasonTheme } from '../lib/theme.ts';

interface SeasonalBackgroundProps {
  season: SeasonTheme;
  darkMode: boolean;
}

interface LeafParticle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swayAmp: number;
  color: string;
  alpha: number;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  swayPhase: number;
  swayAmp: number;
  alpha: number;
}

interface Petal {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speedY: number;
  speedX: number;
  angle: number;
  spin: number;
  swayPhase: number;
  color: string;
  alpha: number;
}

interface Mote {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  pulsePhase: number;
  pulseSpeed: number;
  color: string;
  baseAlpha: number;
}

const AUTUMN_COLORS_DARK = ['#d97736', '#c86432', '#a84a22', '#e09a4e', '#8c3b1e'];
const AUTUMN_COLORS_LIGHT = ['#c86432', '#a84e22', '#b45309', '#9a3412', '#d97736'];

const SPRING_COLORS_DARK = ['#f7cad0', '#e8f5e9', '#fbcfe8', '#c7e9c0', '#fce7f3'];
const SPRING_COLORS_LIGHT = ['#e58ea1', '#f2a9b8', '#6aa978', '#d87c96', '#86c294'];

const SUMMER_COLORS_DARK = ['#fbbf24', '#f59e0b', '#fde68a', '#fb923c'];
const SUMMER_COLORS_LIGHT = ['#d97706', '#b45309', '#ea580c', '#c2410c'];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function SeasonalBackground({ season, darkMode }: SeasonalBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let leaves: LeafParticle[] = [];
    let drops: RainDrop[] = [];
    let ripples: Ripple[] = [];
    let flakes: SnowFlake[] = [];
    let petals: Petal[] = [];
    let motes: Mote[] = [];

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seedParticles() {
      leaves = [];
      drops = [];
      ripples = [];
      flakes = [];
      petals = [];
      motes = [];

      const areaFactor = Math.min(1.4, Math.max(0.65, (width * height) / (1440 * 900)));

      if (season === 'autumn-rain' || season === 'autumn') {
        const count = Math.round((season === 'autumn-rain' ? 18 : 28) * areaFactor);
        const palette = darkMode ? AUTUMN_COLORS_DARK : AUTUMN_COLORS_LIGHT;
        for (let i = 0; i < count; i++) {
          leaves.push({
            x: Math.random() * width,
            y: Math.random() * height,
            size: 6 + Math.random() * 8,
            speedY: 0.45 + Math.random() * 0.75,
            speedX: 0.25 + Math.random() * 0.45,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.028,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: 0.5 + Math.random() * 1.1,
            color: pick(palette),
            alpha: darkMode
              ? 0.26 + Math.random() * 0.3
              : 0.22 + Math.random() * 0.26,
          });
        }
      }

      if (season === 'autumn-rain' || season === 'rainy') {
        const count = Math.round((season === 'rainy' ? 78 : 48) * areaFactor);
        for (let i = 0; i < count; i++) {
          drops.push({
            x: Math.random() * (width + 180) - 90,
            y: Math.random() * height,
            len: 14 + Math.random() * 20,
            speed: 5.5 + Math.random() * 4.5,
            alpha: darkMode
              ? 0.14 + Math.random() * 0.18
              : 0.14 + Math.random() * 0.16,
            width: Math.random() > 0.7 ? 1.25 : 0.85,
          });
        }
      }

      if (season === 'winter') {
        const count = Math.round(72 * areaFactor);
        for (let i = 0; i < count; i++) {
          flakes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 1.1 + Math.random() * 2.8,
            speedY: 0.4 + Math.random() * 0.95,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: 0.35 + Math.random() * 0.65,
            alpha: darkMode
              ? 0.22 + Math.random() * 0.42
              : 0.28 + Math.random() * 0.35,
          });
        }
      }

      if (season === 'spring') {
        const count = Math.round(30 * areaFactor);
        const palette = darkMode ? SPRING_COLORS_DARK : SPRING_COLORS_LIGHT;
        for (let i = 0; i < count; i++) {
          petals.push({
            x: Math.random() * width,
            y: Math.random() * height,
            rx: 4.5 + Math.random() * 4.5,
            ry: 2.5 + Math.random() * 2.5,
            speedY: 0.45 + Math.random() * 0.65,
            speedX: 0.35 + Math.random() * 0.55,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.024,
            swayPhase: Math.random() * Math.PI * 2,
            color: pick(palette),
            alpha: darkMode
              ? 0.24 + Math.random() * 0.28
              : 0.24 + Math.random() * 0.26,
          });
        }
      }

      if (season === 'summer') {
        const count = Math.round(38 * areaFactor);
        const palette = darkMode ? SUMMER_COLORS_DARK : SUMMER_COLORS_LIGHT;
        for (let i = 0; i < count; i++) {
          motes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 2 + Math.random() * 6,
            speedY: -(0.15 + Math.random() * 0.35),
            speedX: (Math.random() - 0.5) * 0.25,
            pulsePhase: Math.random() * Math.PI * 2,
            pulseSpeed: 0.012 + Math.random() * 0.018,
            color: pick(palette),
            baseAlpha: darkMode
              ? 0.1 + Math.random() * 0.18
              : 0.09 + Math.random() * 0.14,
          });
        }
      }

      if (season === 'default') {
        const count = Math.round(24 * areaFactor);
        for (let i = 0; i < count; i++) {
          motes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 1.5 + Math.random() * 3.5,
            speedY: -(0.08 + Math.random() * 0.16),
            speedX: (Math.random() - 0.5) * 0.12,
            pulsePhase: Math.random() * Math.PI * 2,
            pulseSpeed: 0.008 + Math.random() * 0.012,
            color: darkMode ? '#60a5fa' : '#2563eb',
            baseAlpha: darkMode
              ? 0.08 + Math.random() * 0.12
              : 0.06 + Math.random() * 0.09,
          });
        }
      }
    }

    function drawLeaf(leaf: LeafParticle) {
      if (!ctx) return;
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.angle);
      ctx.globalAlpha = leaf.alpha;
      ctx.fillStyle = leaf.color;
      ctx.beginPath();
      ctx.moveTo(0, -leaf.size);
      ctx.quadraticCurveTo(leaf.size * 0.85, -leaf.size * 0.2, 0, leaf.size);
      ctx.quadraticCurveTo(-leaf.size * 0.85, -leaf.size * 0.2, 0, -leaf.size);
      ctx.closePath();
      ctx.fill();

      // Delicate central vein
      ctx.strokeStyle = darkMode ? 'rgba(20,17,21,0.35)' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, -leaf.size * 0.75);
      ctx.lineTo(0, leaf.size * 0.75);
      ctx.stroke();
      ctx.restore();
    }

    function drawPetal(petal: Petal) {
      if (!ctx) return;
      ctx.save();
      ctx.translate(petal.x, petal.y);
      ctx.rotate(petal.angle);
      ctx.globalAlpha = petal.alpha;
      ctx.fillStyle = petal.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, petal.rx, petal.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function renderFrame(step: boolean) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Rain streaks & subtle horizon ripples
      if (drops.length > 0) {
        const rainColor =
          season === 'rainy'
            ? darkMode
              ? '94, 178, 186'
              : '40, 108, 118'
            : darkMode
              ? '98, 146, 158'
              : '57, 109, 120';

        ctx.lineCap = 'round';
        for (const drop of drops) {
          ctx.strokeStyle = `rgba(${rainColor}, ${drop.alpha})`;
          ctx.lineWidth = drop.width;
          ctx.beginPath();
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
          ctx.stroke();

          if (step) {
            drop.y += drop.speed;
            drop.x -= drop.speed * 0.22;
            if (drop.y > height + 10) {
              if (Math.random() < 0.14 && ripples.length < 18) {
                ripples.push({
                  x: drop.x,
                  y: height - 8 - Math.random() * 44,
                  radius: 2,
                  maxRadius: 16 + Math.random() * 20,
                  alpha: darkMode ? 0.24 : 0.18,
                });
              }
              drop.y = -drop.len - Math.random() * 80;
              drop.x = Math.random() * (width + 200);
            }
          }
        }

        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          ctx.strokeStyle = `rgba(${rainColor}, ${r.alpha})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
          if (step) {
            r.radius += 0.55;
            r.alpha -= 0.006;
            if (r.alpha <= 0 || r.radius >= r.maxRadius) {
              ripples.splice(i, 1);
            }
          }
        }
      }

      // Tumbling autumn leaves
      for (const leaf of leaves) {
        drawLeaf(leaf);
        if (step) {
          leaf.swayPhase += 0.018;
          leaf.y += leaf.speedY;
          leaf.x += leaf.speedX + Math.sin(leaf.swayPhase) * leaf.swayAmp;
          leaf.angle += leaf.spin;
          if (leaf.y > height + 24 || leaf.x > width + 32) {
            leaf.y = -20 - Math.random() * 40;
            leaf.x = Math.random() * width * 0.95 - 40;
          }
        }
      }

      // Spring blossom petals
      for (const petal of petals) {
        drawPetal(petal);
        if (step) {
          petal.swayPhase += 0.022;
          petal.y += petal.speedY;
          petal.x += petal.speedX + Math.sin(petal.swayPhase) * 0.9;
          petal.angle += petal.spin;
          if (petal.y > height + 20 || petal.x > width + 24) {
            petal.y = -16 - Math.random() * 40;
            petal.x = Math.random() * width - 30;
          }
        }
      }

      // Winter snowfall
      if (flakes.length > 0) {
        ctx.fillStyle = darkMode ? '#e2e8f0' : '#637599';
        for (const flake of flakes) {
          ctx.globalAlpha = flake.alpha;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
          ctx.fill();
          if (step) {
            flake.swayPhase += 0.014;
            flake.y += flake.speedY;
            flake.x += Math.sin(flake.swayPhase) * flake.swayAmp;
            if (flake.y > height + 10) {
              flake.y = -10;
              flake.x = Math.random() * width;
            }
            if (flake.x > width + 10) flake.x = -10;
            if (flake.x < -10) flake.x = width + 10;
          }
        }
        ctx.globalAlpha = 1;
      }

      // Summer sunlight motes / Classic ambient specks
      for (const mote of motes) {
        const pulse = Math.sin(mote.pulsePhase) * 0.45 + 0.55;
        const alpha = mote.baseAlpha * pulse;
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createRadialGradient(
          mote.x,
          mote.y,
          0,
          mote.x,
          mote.y,
          mote.radius * 2.2,
        );
        grad.addColorStop(0, mote.color);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (step) {
          mote.pulsePhase += mote.pulseSpeed;
          mote.y += mote.speedY;
          mote.x += mote.speedX;
          if (mote.y < -20) {
            mote.y = height + 20;
            mote.x = Math.random() * width;
          }
          if (mote.x < -20) mote.x = width + 20;
          if (mote.x > width + 20) mote.x = -20;
        }
      }
    }

    resize();
    seedParticles();
    renderFrame(false);

    if (prefersReducedMotion) {
      const onResize = () => {
        resize();
        seedParticles();
        renderFrame(false);
      };
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    let rafId = 0;
    let running = true;

    function tick() {
      if (!running) return;
      if (!document.hidden) {
        renderFrame(true);
      }
      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);

    const onResize = () => {
      resize();
      seedParticles();
    };
    window.addEventListener('resize', onResize);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [season, darkMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
