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
  color: string;
  driftVx: number;
  driftVy: number;
}

/**
 * Draws the exact Mapo Spatial geometric monogram, "MAPO" (with meridian globe O),
 * and "SPATIAL" wordmark directly onto a 2D context in 760x220 logical coordinates
 * so LiDAR particle sampling aligns 1:1 with the inline SVG letterforms.
 */
function drawBrandSilhouetteToCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Centered visual massing inside 760px width (content span ~36..606 -> +59px)
  ctx.translate(59, 0);
  ctx.fillStyle = '#173A8A';
  ctx.strokeStyle = '#173A8A';

  // 1. Isometric M / S Monogram (offset 26, 22)
  ctx.save();
  ctx.translate(26, 22);
  ctx.beginPath();
  ctx.moveTo(10, 92);
  ctx.lineTo(10, 18);
  ctx.lineTo(62, 56);
  ctx.lineTo(128, 12);
  ctx.lineTo(128, 108);
  ctx.lineTo(105, 92);
  ctx.lineTo(105, 49);
  ctx.lineTo(62, 79);
  ctx.lineTo(29, 55);
  ctx.lineTo(29, 106);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(10, 112);
  ctx.lineTo(10, 132);
  ctx.lineTo(74, 178);
  ctx.lineTo(128, 138);
  ctx.lineTo(128, 118);
  ctx.lineTo(74, 156);
  ctx.lineTo(29, 124);
  ctx.lineTo(29, 106);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. Primary Wordmark: "MAP" tightly paired with Meridian Globe "O"
  ctx.textBaseline = 'alphabetic';
  ctx.font = "700 114px 'Space Grotesk', Inter, system-ui, sans-serif";
  let cursorX = 194;
  const mapChars = ['M', 'A', 'P'];
  for (const ch of mapChars) {
    ctx.fillText(ch, cursorX, 122);
    cursorX += ctx.measureText(ch).width + 14;
  }

  // 3. Meridian Globe "O" placed directly adjacent to P
  const globeCx = Math.max(cursorX + 36, 534);
  ctx.beginPath();
  ctx.arc(globeCx, 81, 43, 0, Math.PI * 2);
  ctx.fill();

  // 4. Secondary Wordmark: "SPATIAL" flush-aligned under MAPO
  const rightEdge = globeCx + 43;
  const startX = 196;
  const targetSpan = rightEdge - startX;
  ctx.font = "600 40px Inter, system-ui, sans-serif";
  const spatialChars = ['S', 'P', 'A', 'T', 'I', 'A', 'L'];
  const glyphSum = spatialChars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0);
  const gap = (targetSpan - glyphSum) / (spatialChars.length - 1);
  let sx = startX;
  for (const ch of spatialChars) {
    ctx.fillText(ch, sx, 176);
    sx += ctx.measureText(ch).width + gap;
  }

  // 5. Precision Baseline Rule
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(startX, 194);
  ctx.lineTo(rightEdge, 194);
  ctx.stroke();

  ctx.restore();
}

export const BrandReconstruction: React.FC<BrandReconstructionProps> = ({
  elapsedRef,
  isMobile,
}) => {
  const particleCanvasRef = useRef<HTMLCanvasElement>(null);
  const logoMaskRef = useRef<HTMLDivElement>(null);
  const scanBeamRef = useRef<HTMLDivElement>(null);
  const shimmerGradientRef = useRef<SVGLinearGradientElement>(null);
  const shimmerRectRef = useRef<SVGRectElement>(null);
  const telemetryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = particleCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const logicalW = isMobile ? 360 : 760;
    const logicalH = isMobile ? 104 : 220;
    const scaleFactor = logicalW / 760;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let points: LidarPoint[] = [];
    let destroyed = false;

    const samplePoints = () => {
      if (destroyed) return;
      const offscreen = document.createElement('canvas');
      offscreen.width = logicalW;
      offscreen.height = logicalH;
      const oCtx = offscreen.getContext('2d');
      if (!oCtx) return;

      oCtx.scale(scaleFactor, scaleFactor);
      drawBrandSilhouetteToCanvas(oCtx);
      const imageData = oCtx.getImageData(0, 0, logicalW, logicalH).data;

      const step = isMobile ? 4 : 5;
      const palette = ['#173A8A', '#2455B8', '#3478F6', '#8CB8FF'];
      const sampled: LidarPoint[] = [];
      const cx = logicalW * 0.5;
      const cy = logicalH * 0.5;

      for (let y = 0; y < logicalH; y += step) {
        for (let x = 0; x < logicalW; x += step) {
          const alpha = imageData[(y * logicalW + x) * 4 + 3];
          if (alpha > 95) {
            const normY = y / logicalH;
            const angle = Math.atan2(y - cy, x - cx);
            const jitterX = (Math.random() - 0.5) * (isMobile ? 22 : 36);
            const jitterY = (Math.random() - 0.5) * 14 + 18;
            sampled.push({
              tx: x,
              ty: y,
              sx: x + jitterX,
              sy: y + jitterY,
              normY,
              layerDelay: (Math.random() - 0.5) * 0.045,
              size: isMobile ? 1.15 : 1.35 + Math.random() * 0.65,
              color: palette[Math.floor(Math.random() * palette.length)],
              driftVx: Math.cos(angle) * (24 + Math.random() * 48),
              driftVy: Math.sin(angle) * (18 + Math.random() * 34),
            });
          }
        }
      }
      points = sampled;
    };

    samplePoints();
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        samplePoints();
      });
    }

    let animId = 0;

    const renderFrame = () => {
      const t = elapsedRef.current;

      const rawReconstructP = rangeProgress(
        t,
        INTRO_TIMING.RECONSTRUCT_START,
        INTRO_TIMING.RECONSTRUCT_END
      );
      const reconstructP = easeInOutCubic(rawReconstructP);

      // Horizontal scan plane moves strictly BOTTOM -> TOP
      const scanNormY = 1.04 - reconstructP * 1.08;

      const inHold = t >= INTRO_TIMING.HOLD_START && t < INTRO_TIMING.HOLD_END;
      const exitP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.TOTAL_DURATION)
      );

      // 1. Update SVG Wordmark Layered Clip-Path (Bottom -> Middle -> Upper)
      if (logoMaskRef.current) {
        if (t < INTRO_TIMING.RECONSTRUCT_START) {
          logoMaskRef.current.style.clipPath = 'inset(100% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = '0';
        } else if (inHold) {
          // Strict 400ms Hold: 100% visible, completely static, no fade/scale/distort
          logoMaskRef.current.style.clipPath = 'inset(0% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = '1';
          logoMaskRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
        } else if (t >= INTRO_TIMING.EXIT_START) {
          logoMaskRef.current.style.clipPath = 'inset(0% 0% 0% 0%)';
          logoMaskRef.current.style.opacity = String(1 - exitP);
          logoMaskRef.current.style.transform = `translate3d(0, ${-exitP * 8}px, 0) scale(${
            1 + exitP * 0.015
          })`;
        } else {
          const topClipPct = clamp01(scanNormY + 0.015) * 100;
          logoMaskRef.current.style.clipPath = `inset(${topClipPct.toFixed(2)}% 0% 0% 0%)`;
          logoMaskRef.current.style.opacity = '1';
          logoMaskRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
        }
      }

      // 2. Horizontal Laser Scanning Plane Line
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

      // 3. Electric-Blue Specular Highlight Sweep strictly masked onto letterforms (zero background haze)
      if (shimmerRectRef.current && shimmerGradientRef.current) {
        if (t >= 3.82 && t < INTRO_TIMING.HOLD_START) {
          const sweepP = rangeProgress(t, 3.82, INTRO_TIMING.HOLD_START);
          const xPos = -180 + sweepP * 920;
          shimmerRectRef.current.setAttribute('x', String(xPos));
          shimmerRectRef.current.setAttribute('opacity', String(Math.sin(sweepP * Math.PI) * 0.65));
        } else {
          shimmerRectRef.current.setAttribute('opacity', '0');
        }
      }

      // 4. Micro Coordinate Telemetry Label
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

      // 5. Render Genuine Point-Cloud Particle Reconstruction on Canvas
      ctx.clearRect(0, 0, logicalW, logicalH);

      if (points.length > 0 && t >= 1.45) {
        const preGhostP = easeOutCubic(rangeProgress(t, 1.45, 2.0));

        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const localDelta = p.normY - (scanNormY + p.layerDelay);

          let drawX = p.tx;
          let drawY = p.ty;
          let alpha = 0;
          let radius = p.size;

          if (t < INTRO_TIMING.RECONSTRUCT_START) {
            drawX = p.sx;
            drawY = p.sy;
            alpha = preGhostP * 0.14;
            radius = p.size * 0.75;
          } else if (inHold) {
            // During strict 400ms Hold: crisp logo dominates, ultra-subtle ambient point shimmer
            const shimmer = Math.sin(t * 9 + i * 0.37) * 0.5 + 0.5;
            if (i % 9 === 0) {
              alpha = 0.06 + shimmer * 0.06;
              radius = p.size * 0.7;
            } else {
              alpha = 0;
            }
          } else if (t >= INTRO_TIMING.EXIT_START) {
            drawX = p.tx + p.driftVx * exitP;
            drawY = p.ty + p.driftVy * exitP;
            alpha = (1 - exitP) * 0.35;
            radius = p.size * (1 - exitP * 0.4);
          } else {
            if (localDelta < -0.04) {
              drawX = p.sx;
              drawY = p.sy;
              alpha = 0.12;
              radius = p.size * 0.7;
            } else if (localDelta >= -0.04 && localDelta <= 0.16) {
              const settle = easeOutCubic(clamp01((localDelta + 0.04) / 0.16));
              drawX = p.sx + (p.tx - p.sx) * settle;
              drawY = p.sy + (p.ty - p.sy) * settle;
              alpha = 0.92 * (1 - settle * 0.45);
              radius = p.size * (1.25 - settle * 0.3);
            } else {
              const fadeAfter = clamp01(1 - (localDelta - 0.16) / 0.22);
              alpha = fadeAfter * 0.32;
              radius = p.size * 0.85;
            }
          }

          if (alpha > 0.015) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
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
      {/* Centered Reconstruction Frame preserving exact Mapo Spatial logo proportions */}
      <div className="relative w-[360px] h-[104px] sm:w-[760px] sm:h-[220px]">
        {/* Crisp Vector Logo Layer revealed strictly bottom-to-top via clip-path */}
        <div
          ref={logoMaskRef}
          className="absolute inset-0 will-change-[clip-path,opacity,transform]"
          style={{ clipPath: 'inset(100% 0% 0% 0%)', opacity: 0 }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 760 220"
            className="w-full h-full block"
            role="img"
            aria-label="Mapo Spatial"
          >
            <defs>
              <linearGradient
                ref={shimmerGradientRef}
                id="mapo-electric-shimmer"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#8CB8FF" stopOpacity="0" />
                <stop offset="50%" stopColor="#8CB8FF" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#8CB8FF" stopOpacity="0" />
              </linearGradient>

              {/* Mask matching the exact letterforms so shimmer only touches solid brand geometry */}
              <mask id="mapo-brand-letter-mask">
                <rect width="760" height="220" fill="black" />
                <g transform="translate(59, 0)" fill="white">
                  <g transform="translate(26, 22)">
                    <path d="M 10 92 L 10 18 L 62 56 L 128 12 L 128 108 L 105 92 L 105 49 L 62 79 L 29 55 L 29 106 Z" />
                    <path d="M 10 112 L 10 132 L 74 178 L 128 138 L 128 118 L 74 156 L 29 124 L 29 106 Z" />
                    <path d="M 38 78 L 38 118 L 94 158 L 94 139 L 55 111 L 55 90 Z" />
                  </g>
                  <text
                    x="194"
                    y="122"
                    fontFamily="'Space Grotesk', Inter, system-ui, sans-serif"
                    fontWeight="700"
                    fontSize="114"
                    letterSpacing="14"
                  >
                    MAP
                  </text>
                  <circle cx="534" cy="81" r="43" />
                  <text
                    x="196"
                    y="176"
                    fontFamily="Inter, system-ui, sans-serif"
                    fontWeight="600"
                    fontSize="40"
                    textLength="381"
                    lengthAdjust="spacing"
                  >
                    SPATIAL
                  </text>
                </g>
              </mask>
            </defs>

            <g transform="translate(59, 0)">
              {/* Isometric M / S Monogram preserving original brand proportions */}
              <g transform="translate(26, 22)">
                <path
                  d="M 10 92 L 10 18 L 62 56 L 128 12 L 128 108 L 105 92 L 105 49 L 62 79 L 29 55 L 29 106 Z"
                  fill="#173A8A"
                />
                <path
                  d="M 62 79 L 94 56 L 94 74 L 62 96 Z"
                  fill="#2455B8"
                />
                <path
                  d="M 10 112 L 10 132 L 74 178 L 128 138 L 128 118 L 74 156 L 29 124 L 29 106 Z"
                  fill="#2455B8"
                />
                <path
                  d="M 38 78 L 38 118 L 94 158 L 94 139 L 55 111 L 55 90 Z"
                  fill="#3478F6"
                  opacity="0.9"
                />
              </g>

              {/* Primary Wordmark: MAP tightly paired with Meridian Globe 'O' */}
              <text
                x="194"
                y="122"
                fill="#173A8A"
                fontFamily="'Space Grotesk', Inter, system-ui, sans-serif"
                fontWeight="700"
                fontSize="114"
                letterSpacing="14"
              >
                MAP
              </text>

              {/* Signature Meridian Globe 'O' */}
              <g transform="translate(534, 81)">
                <circle cx="0" cy="0" r="43" fill="#173A8A" />
                <ellipse
                  cx="0"
                  cy="0"
                  rx="22"
                  ry="42"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  opacity="0.94"
                />
                <line
                  x1="-42"
                  y1="0"
                  x2="42"
                  y2="0"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  opacity="0.94"
                />
                <path
                  d="M -37 -19 Q 0 -10 37 -19"
                  fill="none"
                  stroke="#8CB8FF"
                  strokeWidth="1.8"
                  opacity="0.92"
                />
                <path
                  d="M -37 19 Q 0 10 37 19"
                  fill="none"
                  stroke="#8CB8FF"
                  strokeWidth="1.8"
                  opacity="0.92"
                />
                <line
                  x1="0"
                  y1="-42"
                  x2="0"
                  y2="42"
                  stroke="#8CB8FF"
                  strokeWidth="1.6"
                  opacity="0.88"
                />
              </g>

              {/* Secondary Wordmark: SPATIAL flush-aligned beneath MAPO */}
              <text
                x="196"
                y="176"
                fill="#2455B8"
                fontFamily="Inter, system-ui, sans-serif"
                fontWeight="600"
                fontSize="40"
                textLength="381"
                lengthAdjust="spacing"
              >
                SPATIAL
              </text>

              {/* Precision baseline rule */}
              <line
                x1="196"
                y1="194"
                x2="577"
                y2="194"
                stroke="#8CB8FF"
                strokeWidth="2"
              />
            </g>

            {/* Electric-blue highlight travel strictly confined to letterforms */}
            <g mask="url(#mapo-brand-letter-mask)">
              <rect
                ref={shimmerRectRef}
                x="-180"
                y="0"
                width="160"
                height="220"
                fill="url(#mapo-electric-shimmer)"
                opacity="0"
              />
            </g>
          </svg>
        </div>

        {/* Genuine Point-Cloud Particle Reconstruction Overlay */}
        <canvas
          ref={particleCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Thin Horizontal Rising LiDAR Scanning Plane */}
        <div
          ref={scanBeamRef}
          className="absolute left-[-4%] right-[-4%] h-[2px] pointer-events-none -translate-y-1/2"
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
        className="mt-4 sm:mt-6 flex items-center gap-3 font-mono text-[10px] sm:text-[11px] tracking-[0.22em] text-[#2455B8] uppercase font-medium"
        style={{ opacity: 0 }}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#3478F6]" />
        <span>PRECISION SPATIAL INTELLIGENCE</span>
        <span className="hidden sm:inline text-[#8CB8FF]">//</span>
        <span className="hidden sm:inline">CHARTING SMARTER DECISIONS</span>
      </div>
    </div>
  );
};
