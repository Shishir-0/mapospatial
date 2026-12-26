import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  INTRO_TIMING,
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  rangeProgress,
} from './introTimeline';

interface LidarScene3DProps {
  elapsedRef: React.MutableRefObject<number>;
  isMobile: boolean;
}

export const LidarScene3D: React.FC<LidarScene3DProps> = ({ elapsedRef, isMobile }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // WebGL capability check
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      if (!gl) {
        setWebglFailed(true);
        return;
      }
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene & Pure White Background
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    scene.fog = new THREE.Fog(0xffffff, 26, 54);

    // Camera framed symmetrically so top center holds the sensor and middle holds brand plane
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 1.4, isMobile ? 26 : 21);
    camera.lookAt(0, 0.4, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.setClearColor(0xffffff, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Controlled Studio Lighting for Precision Metallic Industrial Instrument
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.55);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(8, 16, 12);
    scene.add(keyLight);

    const coolFillLight = new THREE.DirectionalLight(0xdceaff, 1.4);
    coolFillLight.position.set(-10, 6, 10);
    scene.add(coolFillLight);

    const blueAccentLight = new THREE.PointLight(0x3478f6, 1.5, 16);
    blueAccentLight.position.set(0, 5.5, 2.5);
    scene.add(blueAccentLight);

    // Track geometries & materials for clean disposal
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // =========================================================================
    // 1. PRECISION LiDAR SENSOR ASSEMBLY (Top Center)
    // =========================================================================
    const sensorOriginY = isMobile ? 6.9 : 6.2;
    const sensorGroup = new THREE.Group();
    sensorGroup.position.set(0, sensorOriginY + 2.4, 0);
    scene.add(sensorGroup);

    const brushedAlloyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8eef6,
        metalness: 0.72,
        roughness: 0.24,
        transparent: true,
        opacity: 0,
      })
    );

    const machinedTitaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc5d2e4,
        metalness: 0.82,
        roughness: 0.2,
        transparent: true,
        opacity: 0,
      })
    );

    const royalTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x173a8a,
        metalness: 0.45,
        roughness: 0.3,
        transparent: true,
        opacity: 0,
      })
    );

    const opticalWindowMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f255c,
        metalness: 0.25,
        roughness: 0.12,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0,
      })
    );

    const emitterGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x3478f6,
        transparent: true,
        opacity: 0,
      })
    );

    // Upper mounting cylinder & chamfered cap
    const topCapGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.18, 0.28, 48));
    const topCap = new THREE.Mesh(topCapGeo, machinedTitaniumMat);
    topCap.position.y = 0.76;
    sensorGroup.add(topCap);

    // Main brushed alloy body + cooling fins
    const bodyGeo = trackGeo(new THREE.CylinderGeometry(1.18, 1.18, 0.46, 48));
    const bodyMesh = new THREE.Mesh(bodyGeo, brushedAlloyMat);
    bodyMesh.position.y = 0.4;
    sensorGroup.add(bodyMesh);

    const finAngles = [0.54, 0.42, 0.3];
    finAngles.forEach((fy) => {
      const finGeo = trackGeo(new THREE.TorusGeometry(1.19, 0.018, 8, 64));
      const fin = new THREE.Mesh(finGeo, machinedTitaniumMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.y = fy;
      sensorGroup.add(fin);
    });

    // Royal blue calibrated collar ring
    const collarGeo = trackGeo(new THREE.CylinderGeometry(1.2, 1.2, 0.075, 48));
    const collar = new THREE.Mesh(collarGeo, royalTrimMat);
    collar.position.y = 0.15;
    sensorGroup.add(collar);

    // Optical glass drum (center scanning chamber)
    const drumGeo = trackGeo(new THREE.CylinderGeometry(1.08, 1.08, 0.46, 48));
    const drumMesh = new THREE.Mesh(drumGeo, opticalWindowMat);
    drumMesh.position.y = -0.11;
    sensorGroup.add(drumMesh);

    // Rotating internal optical mirror prism inside the drum
    const prismGroup = new THREE.Group();
    prismGroup.position.y = -0.11;
    const prismGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.28, 0.14));
    const prismMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8cb8ff,
        metalness: 0.9,
        roughness: 0.1,
        transparent: true,
        opacity: 0,
      })
    );
    const prismMesh = new THREE.Mesh(prismGeo, prismMat);
    prismMesh.rotation.z = Math.PI / 6;
    prismGroup.add(prismMesh);
    sensorGroup.add(prismGroup);

    // Thin electric-blue laser indicator band around optical drum
    const indicatorRingGeo = trackGeo(new THREE.TorusGeometry(1.11, 0.022, 12, 64));
    const indicatorRing = new THREE.Mesh(indicatorRingGeo, emitterGlowMat);
    indicatorRing.rotation.x = Math.PI / 2;
    indicatorRing.position.y = -0.11;
    sensorGroup.add(indicatorRing);

    // Lower emitter aperture housing & optical lens ring
    const baseCapGeo = trackGeo(new THREE.CylinderGeometry(1.16, 0.72, 0.34, 48));
    const baseCap = new THREE.Mesh(baseCapGeo, brushedAlloyMat);
    baseCap.position.y = -0.5;
    sensorGroup.add(baseCap);

    const apertureGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.22, 0.1, 32));
    const aperture = new THREE.Mesh(apertureGeo, royalTrimMat);
    aperture.position.y = -0.68;
    sensorGroup.add(aperture);

    const emitterCoreGeo = trackGeo(new THREE.SphereGeometry(0.14, 24, 16));
    const emitterCore = new THREE.Mesh(emitterCoreGeo, emitterGlowMat);
    emitterCore.position.y = -0.73;
    sensorGroup.add(emitterCore);

    // Subtle wireframe engineering callout ring around the sensor
    const calloutGeo = trackGeo(new THREE.RingGeometry(1.45, 1.47, 64));
    const calloutMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x8cb8ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    const calloutRing = new THREE.Mesh(calloutGeo, calloutMat);
    calloutRing.rotation.x = Math.PI / 2;
    calloutRing.position.y = -0.11;
    sensorGroup.add(calloutRing);

    // =========================================================================
    // 2. SYMMETRICAL DESCENDING LiDAR LASER RAYS & PHOTONS
    // =========================================================================
    const rayCount = isMobile ? 11 : 17;
    const emitterWorldY = sensorOriginY - 0.74;
    const targetPlaneY = -3.85;
    const fanHalfWidth = isMobile ? 6.2 : 10.8;

    interface RayUnit {
      line: THREE.Line;
      mat: THREE.LineBasicMaterial;
      targetX: number;
      targetZ: number;
      speedFactor: number;
      baseOpacity: number;
      photonPhase: number;
    }

    const rays: RayUnit[] = [];
    const cTop = new THREE.Color(0x173a8a);
    const cMid = new THREE.Color(0x3478f6);
    const cTip = new THREE.Color(0x8cb8ff);

    for (let i = 0; i < rayCount; i++) {
      const norm = rayCount <= 1 ? 0 : (i / (rayCount - 1)) * 2 - 1; // -1 .. +1
      const targetX = norm * fanHalfWidth;
      const targetZ = Math.cos(norm * Math.PI * 0.5) * 1.4 - 0.7;
      // Symmetrical speed variation (center rays slightly faster, outer staggered smoothly)
      const absNorm = Math.abs(norm);
      const speedFactor = 1.12 - absNorm * 0.22 + (i % 2 === 0 ? 0.04 : -0.03);
      const baseOpacity = 0.62 - absNorm * 0.26;

      // 3-vertex line (origin -> midpoint -> tip) for smooth blue gradient
      const positions = new Float32Array(9);
      const colors = new Float32Array([
        cTop.r, cTop.g, cTop.b,
        cMid.r, cMid.g, cMid.b,
        cTip.r, cTip.g, cTip.b,
      ]);
      const rayGeo = trackGeo(new THREE.BufferGeometry());
      rayGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      rayGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const rayMat = trackMat(
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
        })
      );

      const line = new THREE.Line(rayGeo, rayMat);
      scene.add(line);

      rays.push({
        line,
        mat: rayMat,
        targetX,
        targetZ,
        speedFactor,
        baseOpacity,
        photonPhase: (i * 0.17) % 1,
      });
    }

    // Fine photons travelling along the descending rays
    const photonsPerRay = isMobile ? 2 : 3;
    const totalPhotons = rayCount * photonsPerRay;
    const photonPositions = new Float32Array(totalPhotons * 3);
    const photonGeo = trackGeo(new THREE.BufferGeometry());
    photonGeo.setAttribute('position', new THREE.BufferAttribute(photonPositions, 3));

    const photonMat = trackMat(
      new THREE.PointsMaterial({
        color: 0x3478f6,
        size: isMobile ? 0.13 : 0.11,
        transparent: true,
        opacity: 0,
        sizeAttenuation: true,
      })
    );
    const photonPoints = new THREE.Points(photonGeo, photonMat);
    scene.add(photonPoints);

    // =========================================================================
    // 3. CONCENTRIC SCANNING WAVES & ARCHITECTURAL SPATIAL GRID
    // =========================================================================
    const waveCount = 3;
    const waves: { mesh: THREE.LineLoop; mat: THREE.LineBasicMaterial; phaseOffset: number }[] = [];
    for (let w = 0; w < waveCount; w++) {
      const segs = 72;
      const wPts: THREE.Vector3[] = [];
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        wPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
      }
      const wGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(wPts));
      const wMat = trackMat(
        new THREE.LineBasicMaterial({
          color: w === 0 ? 0x3478f6 : 0x8cb8ff,
          transparent: true,
          opacity: 0,
        })
      );
      const wMesh = new THREE.LineLoop(wGeo, wMat);
      wMesh.position.set(0, targetPlaneY + 0.25, 0);
      scene.add(wMesh);
      waves.push({ mesh: wMesh, mat: wMat, phaseOffset: w / waveCount });
    }

    // Crisp architectural coordinate grid in lower spatial plane
    const gridGroup = new THREE.Group();
    gridGroup.position.set(0, targetPlaneY, 0);
    scene.add(gridGroup);

    const gridSpan = isMobile ? 22 : 34;
    const gridDivs = isMobile ? 16 : 24;
    const gridPts: number[] = [];
    const half = gridSpan / 2;
    const step = gridSpan / gridDivs;
    for (let i = 0; i <= gridDivs; i++) {
      const coord = -half + i * step;
      gridPts.push(-half, 0, coord, half, 0, coord);
      gridPts.push(coord, 0, -half, coord, 0, half);
    }
    const gridGeo = trackGeo(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
    const gridMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xb8d1ff,
        transparent: true,
        opacity: 0,
      })
    );
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    gridGroup.add(gridLines);

    // Subtle elevation coordinate crosshairs on the grid
    const crossPts: number[] = [];
    for (let gx = -12; gx <= 12; gx += 4) {
      for (let gz = -8; gz <= 4; gz += 4) {
        crossPts.push(gx - 0.18, 0.02, gz, gx + 0.18, 0.02, gz);
        crossPts.push(gx, 0.02, gz - 0.18, gx, 0.02, gz + 0.18);
      }
    }
    const crossGeo = trackGeo(new THREE.BufferGeometry());
    crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(crossPts, 3));
    const crossMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x3478f6,
        transparent: true,
        opacity: 0,
      })
    );
    gridGroup.add(new THREE.LineSegments(crossGeo, crossMat));

    // =========================================================================
    // RENDER & TIMELINE SYNC LOOP
    // =========================================================================
    let animId = 0;

    const updateFromTimeline = () => {
      const t = elapsedRef.current;

      // Phase progress helpers
      const sensorIn = easeOutExpo(
        rangeProgress(t, INTRO_TIMING.SENSOR_START, INTRO_TIMING.SENSOR_SETTLED)
      );
      const indicatorIn = easeOutCubic(rangeProgress(t, 0.25, 0.68));
      const exitP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.TOTAL_DURATION)
      );

      // Hold freeze flag (4.10s -> 4.50s): stop all major scanning movement
      const inHold = t >= INTRO_TIMING.HOLD_START && t < INTRO_TIMING.HOLD_END;

      // 1. Sensor Materialisation & Exit Retraction
      const sensorOpacity = clamp01(sensorIn) * (1 - exitP);
      brushedAlloyMat.opacity = sensorOpacity;
      machinedTitaniumMat.opacity = sensorOpacity;
      royalTrimMat.opacity = sensorOpacity;
      opticalWindowMat.opacity = sensorOpacity * 0.96;
      prismMat.opacity = sensorOpacity * 0.85;
      calloutMat.opacity = indicatorIn * 0.45 * (1 - exitP);

      const glowIntensity = indicatorIn * (1 - exitP);
      emitterGlowMat.opacity = inHold ? glowIntensity * 0.72 : glowIntensity;
      blueAccentLight.intensity = glowIntensity * 1.6;

      // Smooth vertical descent into position + subtle exit lift
      const settleOffset = (1 - sensorIn) * 2.1;
      const exitOffset = exitP * 1.8;
      sensorGroup.position.y = sensorOriginY + settleOffset + exitOffset;
      const sScale = 0.82 + sensorIn * 0.18;
      sensorGroup.scale.setScalar(sScale);

      // Internal optical mirror rotates smoothly during scanning, stops gently during 400ms hold
      if (!inHold) {
        const spinTime = t >= INTRO_TIMING.HOLD_END ? t - INTRO_TIMING.HOLD_DURATION : t;
        prismGroup.rotation.y = spinTime * 3.8;
        calloutRing.scale.setScalar(1 + Math.sin(spinTime * 2.4) * 0.03);
      }

      // 2. Symmetrical Laser Rays (descend 0.7s -> 2.0s, subtle sweep 2.0s -> 4.1s, retract 4.5s -> 5.5s)
      const rayActiveP = rangeProgress(
        t,
        INTRO_TIMING.SCAN_RAYS_START,
        INTRO_TIMING.SCAN_RAYS_FULL
      );
      const rayRetractP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.EXIT_START + 0.65)
      );
      const holdFade = inHold ? 0.25 : t >= INTRO_TIMING.HOLD_END ? 0.25 * (1 - rayRetractP) : 1;

      const photonArr = photonGeo.attributes.position.array as Float32Array;
      let photonIdx = 0;

      for (let i = 0; i < rays.length; i++) {
        const r = rays[i];
        const rayDescend = easeOutCubic(clamp01(rayActiveP * r.speedFactor));
        const rayExtend = rayDescend * (1 - rayRetractP);

        const posArr = r.line.geometry.attributes.position.array as Float32Array;
        const originX = 0;
        const originY = sensorGroup.position.y - 0.73;
        const originZ = 0;

        // During Scene 03, target scanning endpoint follows the horizontal rising scan plane subtly
        const reconstructP = easeInOutCubic(
          rangeProgress(t, INTRO_TIMING.RECONSTRUCT_START, INTRO_TIMING.RECONSTRUCT_END)
        );
        const scanTargetY = targetPlaneY + reconstructP * 4.4;

        const endX = originX + (r.targetX - originX) * rayExtend;
        const endY = originY + (scanTargetY - originY) * rayExtend;
        const endZ = originZ + (r.targetZ - originZ) * rayExtend;

        posArr[0] = originX;
        posArr[1] = originY;
        posArr[2] = originZ;
        posArr[3] = (originX + endX) * 0.5;
        posArr[4] = (originY + endY) * 0.5;
        posArr[5] = (originZ + endZ) * 0.5;
        posArr[6] = endX;
        posArr[7] = endY;
        posArr[8] = endZ;

        r.line.geometry.attributes.position.needsUpdate = true;
        r.mat.opacity =
          r.baseOpacity * clamp01(rayActiveP * 2.2) * (1 - rayRetractP) * holdFade;

        // Update travelling photons along this ray
        for (let p = 0; p < photonsPerRay; p++) {
          const frozenTime = inHold ? INTRO_TIMING.HOLD_START : t;
          const travel = (frozenTime * 0.9 + r.photonPhase + p / photonsPerRay) % 1;
          const px = originX + (endX - originX) * travel;
          const py = originY + (endY - originY) * travel;
          const pz = originZ + (endZ - originZ) * travel;
          photonArr[photonIdx * 3] = px;
          photonArr[photonIdx * 3 + 1] = py;
          photonArr[photonIdx * 3 + 2] = pz;
          photonIdx++;
        }
      }
      photonGeo.attributes.position.needsUpdate = true;
      photonMat.opacity =
        0.75 * clamp01(rayActiveP * 1.8) * (1 - rayRetractP) * (inHold ? 0.15 : 1);

      // 3. Concentric Scanning Waves (Scene 02 & 03, freeze/fade in hold, vanish in exit)
      const waveFadeIn = clamp01(rangeProgress(t, 0.9, 1.4));
      const waveFadeOut = 1 - clamp01(rangeProgress(t, 3.85, 4.12));
      waves.forEach((w) => {
        const frozenT = inHold ? INTRO_TIMING.HOLD_START : t;
        const cycle = (frozenT * 0.55 + w.phaseOffset) % 1;
        const radius = 0.8 + cycle * (isMobile ? 7.5 : 12.5);
        w.mesh.scale.set(radius, 1, radius * 0.65);
        w.mat.opacity =
          (1 - cycle) * 0.35 * waveFadeIn * waveFadeOut * (1 - exitP);
      });

      // 4. Spatial Grid Materialisation & Subtlety During Hold / Exit
      const gridIn = easeOutCubic(rangeProgress(t, INTRO_TIMING.GRID_START, 2.15));
      const gridHoldDim = inHold
        ? 0.45
        : t >= INTRO_TIMING.HOLD_END
        ? 0.45 * (1 - exitP)
        : 1;
      gridMat.opacity = 0.48 * gridIn * gridHoldDim;
      crossMat.opacity = 0.38 * gridIn * gridHoldDim;

      // Subtle camera settle for dimensional depth (frozen during 400ms hold)
      if (!inHold) {
        const camMotion = t >= INTRO_TIMING.HOLD_END ? INTRO_TIMING.HOLD_START : t;
        camera.position.x = Math.sin(camMotion * 0.35) * 0.35 * (1 - exitP);
        camera.position.y = 1.4 + (1 - sensorIn) * 0.4 - exitP * 0.3;
        camera.lookAt(0, 0.4, 0);
      }

      renderer.render(scene, camera);
      animId = requestAnimationFrame(updateFromTimeline);
    };

    animId = requestAnimationFrame(updateFromTimeline);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [elapsedRef, isMobile]);

  if (webglFailed) {
    // Graceful non-WebGL SVG/CSS fallback preserving the white & royal-blue sensor visual
    return (
      <div
        className="absolute inset-0 pointer-events-none flex flex-col items-center justify-start pt-6 overflow-hidden bg-white"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 120 72"
          className="w-24 h-14 text-[#173A8A] opacity-90 animate-fade-down"
          fill="none"
        >
          <rect x="28" y="8" width="64" height="22" rx="4" fill="#E8EEF6" stroke="#173A8A" strokeWidth="1.5" />
          <rect x="34" y="30" width="52" height="16" rx="2" fill="#0F255C" />
          <line x1="32" y1="38" x2="88" y2="38" stroke="#3478F6" strokeWidth="2.2" />
          <polygon points="44,46 76,46 66,60 54,60" fill="#C5D2E4" stroke="#173A8A" strokeWidth="1.2" />
          <circle cx="60" cy="61" r="3.5" fill="#3478F6" />
        </svg>
        <div className="w-[1px] h-48 bg-gradient-to-b from-[#173A8A] via-[#3478F6] to-transparent opacity-40" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
};
