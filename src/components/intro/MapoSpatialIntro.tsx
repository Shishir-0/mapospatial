import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, ArrowRight } from 'lucide-react';
import { LidarScene3D } from './LidarScene3D';
import { BrandReconstruction } from './BrandReconstruction';
import { IntroAudioController } from './AudioController';
import {
  INTRO_AUDIO_PREF_KEY,
  INTRO_SESSION_KEY,
  INTRO_TIMING,
  easeInOutCubic,
  rangeProgress,
} from './introTimeline';

interface MapoSpatialIntroProps {
  onComplete: () => void;
}

export const MapoSpatialIntro: React.FC<MapoSpatialIntroProps> = ({ onComplete }) => {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [isSkipping, setIsSkipping] = useState<boolean>(false);

  const scannerReadyRef = useRef<boolean>(false);
  const elapsedRef = useRef<number>(0);

  const handleScannerReady = useCallback(() => {
    scannerReadyRef.current = true;
  }, []);
  const overlayRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<IntroAudioController | null>(null);
  const completedRef = useRef<boolean>(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures in restricted modes
    }
    audioRef.current?.dispose();
    audioRef.current = null;
    onComplete();
  }, [onComplete]);

  const handleSkip = useCallback(() => {
    if (isSkipping || completedRef.current) return;
    setIsSkipping(true);
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    audioRef.current?.disable();
    window.setTimeout(() => {
      finishIntro();
    }, 280);
  }, [finishIntro, isSkipping]);

  const handleToggleSound = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      const audio = audioRef.current;
      if (!audio) return;

      if (soundEnabled) {
        audio.disable();
        setSoundEnabled(false);
        try {
          sessionStorage.setItem(INTRO_AUDIO_PREF_KEY, 'off');
        } catch {
          // Ignore
        }
      } else {
        const started = await audio.enable();
        setSoundEnabled(started);
        if (started) {
          audio.syncToTime(elapsedRef.current);
          try {
            sessionStorage.setItem(INTRO_AUDIO_PREF_KEY, 'on');
          } catch {
            // Ignore
          }
        }
      }
    },
    [soundEnabled]
  );

  // Keyboard Escape support to skip immediately & responsive breakpoint tracking
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);

    // Prevent background scroll strictly while intro overlay is open
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [handleSkip]);

  // Master central timeline & synchronized AudioController loop
  useEffect(() => {
    const audio = new IntroAudioController();
    audioRef.current = audio;

    // Respect prior session preference or unlock silently on first user gesture
    let userExplicitlyMuted = false;
    try {
      userExplicitlyMuted = sessionStorage.getItem(INTRO_AUDIO_PREF_KEY) === 'off';
    } catch {
      userExplicitlyMuted = false;
    }

    const tryAutoUnlockOnGesture = async () => {
      if (userExplicitlyMuted || audio.isEnabled()) return;
      const started = await audio.enable();
      if (started) {
        setSoundEnabled(true);
        audio.syncToTime(elapsedRef.current);
      }
    };

    window.addEventListener('pointerdown', tryAutoUnlockOnGesture, { once: true, passive: true });
    window.addEventListener('keydown', tryAutoUnlockOnGesture, { once: true, passive: true });

    let animId = 0;
    let startTimestamp: number | null = null;

    const tick = (now: number) => {
      if (completedRef.current) return;

      if (!scannerReadyRef.current) {
        animId = requestAnimationFrame(tick);
        return;
      }

      if (startTimestamp === null) {
        startTimestamp = now;
      }

      const elapsed = (now - startTimestamp) / 1000;
      elapsedRef.current = elapsed;

      // Sync procedural audio with exact central timeline
      audio.syncToTime(elapsed);

      // Minimal hairline timeline progress indicator
      if (progressBarRef.current) {
        const totalP = Math.min(1, elapsed / INTRO_TIMING.TOTAL_DURATION);
        progressBarRef.current.style.transform = `scaleX(${totalP})`;
      }

      // Scene 04 seamless white-space fade into existing homepage (4.85s -> 5.50s)
      if (overlayRef.current && elapsed >= INTRO_TIMING.HOLD_END) {
        const fadeOutP = easeInOutCubic(
          rangeProgress(
            elapsed,
            INTRO_TIMING.EXIT_START + 0.35,
            INTRO_TIMING.TOTAL_DURATION
          )
        );
        overlayRef.current.style.opacity = String(1 - fadeOutP);
      }

      if (elapsed >= INTRO_TIMING.TOTAL_DURATION) {
        finishIntro();
        return;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('pointerdown', tryAutoUnlockOnGesture);
      window.removeEventListener('keydown', tryAutoUnlockOnGesture);
      audio.dispose();
      audioRef.current = null;
    };
  }, [finishIntro]);

  return (
    <div
      ref={overlayRef}
      className={`fixed inset-0 z-[100] bg-[#FFFFFF] flex flex-col items-center justify-center overflow-hidden ${
        isSkipping ? 'transition-opacity duration-300 opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="region"
      aria-label="Mapo Spatial LiDAR Brand Introduction"
    >
      {/* 3D WebGL LiDAR Sensor, Symmetrical Scanning Rays & Spatial Grid */}
      <LidarScene3D
        elapsedRef={elapsedRef}
        isMobile={isMobile}
        onReady={handleScannerReady}
      />

      {/* Top-Right Discreet Controls: Sound Toggle & Skip Intro */}
      <div className="absolute top-5 right-5 sm:top-7 sm:right-8 z-30 flex items-center gap-2.5 font-mono text-[11px] tracking-wider uppercase">
        <button
          type="button"
          onClick={handleToggleSound}
          className={`px-3 py-1.5 rounded-sm border transition-all duration-200 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-[#3478F6] ${
            soundEnabled
              ? 'bg-[#F5F8FC] border-[#3478F6] text-[#173A8A]'
              : 'bg-white/90 border-[#DCEAFF] text-[#2455B8] hover:border-[#8CB8FF] hover:bg-[#F5F8FC]'
          }`}
          aria-label={soundEnabled ? 'Mute spatial audio' : 'Enable spatial audio'}
          title={soundEnabled ? 'Sound On' : 'Enable Sound'}
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-[#3478F6]" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-[#8CB8FF]" />
          )}
          <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Sound'}</span>
        </button>

        <button
          type="button"
          onClick={handleSkip}
          className="px-3.5 py-1.5 rounded-sm bg-white/90 hover:bg-[#F5F8FC] text-[#173A8A] border border-[#DCEAFF] hover:border-[#3478F6] transition-all duration-200 flex items-center gap-1.5 font-semibold focus-visible:outline-2 focus-visible:outline-[#3478F6]"
          aria-label="Skip introduction"
        >
          <span>Skip Intro</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#3478F6]" />
        </button>
      </div>

      {/* Central Bottom-to-Top Point-Cloud Brand Reconstruction */}
      <div className="relative z-20 mt-10 sm:mt-14">
        <BrandReconstruction elapsedRef={elapsedRef} isMobile={isMobile} />
      </div>

      {/* Minimal Precision Progress Hairline */}
      <div className="absolute bottom-0 inset-x-0 h-[2px] bg-[#F5F8FC] pointer-events-none">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#173A8A] via-[#3478F6] to-[#8CB8FF]"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </div>
  );
};
