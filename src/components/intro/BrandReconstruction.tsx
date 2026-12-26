import React, { useEffect, useRef } from 'react';
import {
  INTRO_TIMING,
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  rangeProgress,
} from './introTimeline';

interface BrandReconstructionProps {
  elapsedRef: React.MutableRefObject<number>;
  isMobile: boolean;
}

interface LidarPoint {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  normY: number;
  layerDelay: number;
  size: number;
  nativeColor: string;
  isGold: boolean;
  driftVx: number;
  driftVy: number;
}

export const BrandReconstruction: React.FC<BrandReconstructionProps> = ({
  elapsedRef,
  isMobile,
}) => {
  const particleCanvasRef = useRef<HTMLCanvasElement>(null);
  const logoMaskRef = useRef<HTMLDivElement>(null);
  const scanBeamRef = useRef<HTMLDivElement>(null);
  const telemetryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = particleCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Preserves exact 531 : 214 native aspect ratio of /assets/mapo-logo.png
    const logicalW = isMobile ? 330 : 620;
    const logicalH = Math.round((logicalW * 214) / 531); // ~133px mobile, ~250px desktop
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let points: LidarPoint[] = [];
    let destroyed = false;

    // Load the authoritative original /assets/mapo-logo.png and sample true RGBA pixel colors
    const logoImg = new Image();
    logoImg.onload = () => {
      if (destroyed) return;

      const offscreen = document.createElement('canvas');
      offscreen.width = logicalW;
      offscreen.height = logicalH;
      const oCtx = offscreen.getContext('2d');
      if (!oCtx) return;

      oCtx.drawImage(logoImg, 0, 0, logicalW, logicalH);
      const imageData = oCtx.getImageData(0, 0, logicalW, logicalH).data;

      const step = isMobile ? 3 : 4;
      const sampled: LidarPoint[] = [];
      const cx = logicalW * 0.5;
      const cy = logicalH * 0.5;

      for (let y = 0; y < logicalH; y += step) {
        for (let x = 0; x < logicalW; x += step) {
          const offset = (y * logicalW + x) * 4;
          const r = imageData[offset];
          const g = imageData[offset + 1];
          const b = imageData[offset + 2];
          const a = imageData[offset + 3];

          if (a > 75) {
            const normY = y / logicalH; // 0 = top, 1 = bottom
            const angle = Math.atan2(y - cy, x - cx);
            const isGold = r > 120 && r - b > 35;

            const jitterX = (Math.random() - 0.5) * (isMobile ? 20 : 32);
            const jitterY = (Math.random() - 0.5) * 14 + 18;

            sampled.push({
              tx: x,
              ty: y,
              sx: x + jitterX,
              sy: y + jitterY,
              normY,
              layerDelay: (Math.random() - 0.5) * 0.04,
              size: isMobile ? 1.1 : 1.3 + Math.random() * 0.55,
              nativeColor: `rgb(${r}, ${g}, ${b})`,
              isGold,
              driftVx: Math.cos(angle) * (24 + Math.random() * 44),
              driftVy: Math.sin(angle) * (16 + Math.random() * 32),
            });
          }
        }
      }

      points = sampled;
    };
    logoImg.src = '/assets/mapo-logo.png';

    let animId = 0;

    const renderFrame = () => {
      const t = elapsedRef.current;

      // Scene 03 reconstruction progress (2.00s -> 4.10s)
      const rawReconstructP = rangeProgress(
        t,
        INTRO_TIMING.RECONSTRUCT_START,
        INTRO_TIMING.RECONSTRUCT_END
      );
      const reconstructP = easeInOutCubic(rawReconstructP);

      // Horizontal scan plane moves strictly BOTTOM (1.03) -> TOP (-0.03)
      const scanNormY = 1.03 - reconstructP * 1.06;

      const inHold = t >= INTRO_TIMING.HOLD_START && t < INTRO_TIMING.HOLD_END;
      const exitP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.TOTAL_DURATION)
      );

      // 1. Authoritative Logo Reveal via Bottom-to-Top Clip-Path (Preserves all Gold & Navy Artwork 1:1)
      if (logoMaskRef.current) {
        if (t < INTRO_TIMING.RECONSTRUCT_START) {
          logoMaskRef.current.style.clipPath = 'inset(100% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = '0';
        } else if (inHold) {
          // Strict 400ms Hold: 100% crisp original logo, stationary, zero color filter or distortion
          logoMaskRef.current.style.clipPath = 'inset(0% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = '1';
          logoMaskRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
        } else if (t >= INTRO_TIMING.EXIT_START) {
          logoMaskRef.current.style.clipPath = 'inset(0% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = String(1 - exitP);
          logoMaskRef.current.style.transform = `translate3d(0, ${-exitP * 8}px, 0) scale(${
            1 + exitP * 0.012
          })`;
        } else {
          // Bottom portions appear first (Charting Smarter Decisions -> Gold bar -> Gold SPATIAL + bottom of Gold S -> middle S + Globe -> Navy M + MAP)
          const topClipPct = clamp01(scanNormY + 0.012) * 100;
          logoMaskRef.current.style.clipPath = `inset(${topClipPct.toFixed(2)}% 0% 0% 0%)`;
          logoMaskRef.current.style.opacity = '1';
          logoMaskRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
        }
      }

      // 2. Thin Horizontal Laser Scanning Plane Rising Upward
      if (scanBeamRef.current) {
        const beamVisible =
          t >= INTRO_TIMING.RECONSTRUCT_START && t < INTRO_TIMING.RECONSTRUCT_END;
        if (beamVisible) {
          const edgeFade =
            Math.min(1, rawReconstructP * 7) *
            Math.min(1, (1 - rawReconstructP) * 9);
          scanBeamRef.current.style.opacity = String(edgeFade);
          scanBeamRef.current.style.top = `${clamp01(scanNormY) * 100}%`;
        } else {
          scanBeamRef.current.style.opacity = '0';
        }
      }

      // 3. Restrained Coordinates Sub-label
      if (telemetryRef.current) {
        if (inHold) {
          telemetryRef.current.style.opacity = '0.9';
        } else if (t >= INTRO_TIMING.EXIT_START) {
          telemetryRef.current.style.opacity = String(0.9 * (1 - exitP));
        } else {
          const teleIn = clamp01(rangeProgress(t, 1.85, 2.3));
          telemetryRef.current.style.opacity = String(teleIn * 0.9);
        }
      }

      // 4. Genuine Point-Cloud Particle Reconstruction Preserving Original Gold & Navy Colors
      ctx.clearRect(0, 0, logicalW, logicalH);

      if (points.length > 0 && t >= 1.4) {
        const preGhostP = easeOutCubic(rangeProgress(t, 1.4, 2.0));

        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const localDelta = p.normY - (scanNormY + p.layerDelay);

          let drawX = p.tx;
          let drawY = p.ty;
          let alpha = 0;
          let radius = p.size;
          let fillColor = p.nativeColor;

          if (t < INTRO_TIMING.RECONSTRUCT_START) {
            // Faint pre-scan latent survey coordinates preserving gold/blue color accents subtly
            drawX = p.sx;
            drawY = p.sy;
            alpha = preGhostP * (p.isGold ? 0.22 : 0.14);
            radius = p.size * 0.72;
            fillColor = p.isGold ? p.nativeColor : '#3478F6';
          } else if (inHold) {
            // Strict 400ms Hold: crisp logo dominates, ultra-subtle ambient point shimmer
            const shimmer = Math.sin(t * 9 + i * 0.37) * 0.5 + 0.5;
            if (i % 10 === 0) {
              alpha = 0.06 + shimmer * 0.06;
              radius = p.size * 0.7;
              fillColor = p.isGold ? p.nativeColor : '#8CB8FF';
            }
          } else if (t >= INTRO_TIMING.EXIT_START) {
            // Scene 04 outward dissolution
            drawX = p.tx + p.driftVx * exitP;
            drawY = p.ty + p.driftVy * exitP;
            alpha = (1 - exitP) * 0.38;
            radius = p.size * (1 - exitP * 0.4);
          } else {
            // Active bottom-to-top reconstruction
            if (localDelta < -0.04) {
              // Above scan plane: sparse latent survey points
              drawX = p.sx;
              drawY = p.sy;
              alpha = p.isGold ? 0.18 : 0.12;
              radius = p.size * 0.7;
              fillColor = p.isGold ? p.nativeColor : '#3478F6';
            } else if (localDelta >= -0.04 && localDelta <= 0.15) {
              // Active laser convergence slice: gold pixels resolve in authentic gold, blue/navy pixels spark electric blue -> navy
              const settle = easeOutCubic(clamp01((localDelta + 0.04) / 0.15));
              drawX = p.sx + (p.tx - p.sx) * settle;
              drawY = p.sy + (p.ty - p.sy) * settle;
              alpha = 0.94 * (1 - settle * 0.4);
              radius = p.size * (1.22 - settle * 0.25);
              fillColor = p.isGold
                ? p.nativeColor
                : settle < 0.45
                ? '#3478F6'
                : p.nativeColor;
            } else {
              // Settled just below scan plane
              const fadeAfter = clamp01(1 - (localDelta - 0.15) / 0.2);
              alpha = fadeAfter * 0.28;
              radius = p.size * 0.82;
            }
          }

          if (alpha > 0.015) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = fillColor;
            ctx.beginPath();
            ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);

    return () => {
      destroyed = true;
      cancelAnimationFrame(animId);
    };
  }, [elapsedRef, isMobile]);

  return (
    <div className="relative z-20 flex flex-col items-center justify-center px-4 select-none pointer-events-none">
      {/* Centered Reconstruction Frame preserving exact 531:214 proportions of /assets/mapo-logo.png */}
      <div className="relative w-[330px] h-[133px] sm:w-[620px] sm:h-[250px]">
        {/* Authoritative Original Mapo Spatial Brand Logo (No blue filter, preserves Gold S, Gold SPATIAL & Gold Globe) */}
        <div
          ref={logoMaskRef}
          className="absolute inset-0 will-change-[clip-path,opacity,transform]"
          style={{ clipPath: 'inset(100% 0% 0% 0%)', opacity: 0 }}
        >
          <img
            src="/assets/mapo-logo.png"
            alt="Mapo Spatial — Charting Smarter Decisions"
            className="w-full h-full object-contain block"
            draggable={false}
          />
        </div>

        {/* Color-Accurate Point-Cloud Particle Reconstruction Overlay */}
        <canvas
          ref={particleCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Thin Horizontal Rising LiDAR Scanning Plane */}
        <div
          ref={scanBeamRef}
          className="absolute left-[-5%] right-[-5%] h-[2px] pointer-events-none -translate-y-1/2"
          style={{ opacity: 0, top: '100%' }}
        >
          <div className="w-full h-full bg-gradient-to-r from-transparent via-[#3478F6] to-transparent shadow-[0_0_12px_rgba(52,120,246,0.45)]" />
          <div className="absolute inset-x-[12%] -top-2 h-4 bg-gradient-to-b from-transparent via-[#DCEAFF]/60 to-transparent" />
          <span className="hidden sm:block absolute left-0 -top-1 w-2 h-2 border-l border-t border-[#173A8A]" />
          <span className="hidden sm:block absolute right-0 -top-1 w-2 h-2 border-r border-t border-[#173A8A]" />
        </div>
      </div>

      {/* Restrained Engineering Coordinates Sub-label */}
      <div
        ref={telemetryRef}
        className="mt-4 sm:mt-6 flex items-center gap-3 font-mono text-[10px] sm:text-[11px] tracking-[0.22em] text-[#173A8A] uppercase font-medium"
        style={{ opacity: 0 }}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#3478F6]" />
        <span>TERRESTRIAL REALITY CAPTURE</span>
        <span className="hidden sm:inline text-[#8CB8FF]">//</span>
        <span className="hidden sm:inline">POINT-CLOUD RECONSTRUCTION</span>
      </div>
    </div>
  );
};
