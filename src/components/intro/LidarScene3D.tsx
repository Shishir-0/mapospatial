import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
  onReady?: () => void;
}

export const LidarScene3D: React.FC<LidarScene3DProps> = ({
  elapsedRef,
  isMobile,
  onReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let readyCalled = false;
    const signalReady = () => {
      if (!readyCalled) {
        readyCalled = true;
        onReady?.();
      }
    };

    // Safety timeout so intro never stalls even on slow connections
    const readyTimeout = window.setTimeout(signalReady, 1500);

    // WebGL capability check
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      if (!gl) {
        setWebglFailed(true);
        signalReady();
        return () => window.clearTimeout(readyTimeout);
      }
    } catch {
      setWebglFailed(true);
      signalReady();
      return () => window.clearTimeout(readyTimeout);
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene & Pure White Background (#FFFFFF)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    scene.fog = new THREE.Fog(0xffffff, 28, 56);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.35, isMobile ? 26.5 : 21.5);
    camera.lookAt(0, 0.35, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      signalReady();
      return () => window.clearTimeout(readyTimeout);
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.setClearColor(0xffffff, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Subtle Studio PBR Environment Map for realistic anodized metal & optical glass
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Studio Lighting (Controlled dark charcoal contrast + crisp metallic rim)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.42);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(6, 14, 11);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdceaff, 0.75);
    fillLight.position.set(-9, 5, 7);
    scene.add(fillLight);

    const royalRimLight = new THREE.DirectionalLight(0x3478f6, 0.85);
    royalRimLight.position.set(-4, -3, 9);
    scene.add(royalRimLight);

    // Resource trackers
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // =========================================================================
    // 1. REALISTIC FARO FOCUS TERRESTRIAL LASER SCANNER (Top Center)
    // =========================================================================
    const scannerBaseY = isMobile ? 6.75 : 6.05;
    const scannerHolder = new THREE.Group();
    scannerHolder.position.set(0, scannerBaseY + 1.9, 0);
    scene.add(scannerHolder);

    // Controlled subtle royal-blue optical aperture accent (located at mirror center)
    const opticalPulseMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x3478f6,
        transparent: true,
        opacity: 0,
      })
    );
    const opticalCore = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.065, 20, 14)),
      opticalPulseMat
    );
    scannerHolder.add(opticalCore);

    // Subtle mounting shadow-catcher contact ellipse beneath instrument head
    const contactShadowGeo = trackGeo(new THREE.CircleGeometry(1.15, 48));
    const contactShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xdceaff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    );
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -1.15;
    scannerHolder.add(contactShadow);

    const loadedMats: { mat: THREE.Material; baseOpacity: number }[] = [];
    const mirrorLocalOffset = new THREE.Vector3(0, -0.15, 0);

    let disposed = false;
    const loader = new GLTFLoader();
    loader.load(
      '/assets/models/faro-focus-scanner.glb',
      (gltf) => {
        if (disposed) return;

        const root = gltf.scene;

        // Convert SketchUp Z-up orientation -> Three.js Y-up, with clean three-quarter hero angle
        const orientGroup = new THREE.Group();
        root.rotation.x = -Math.PI / 2;
        orientGroup.add(root);
        orientGroup.updateMatrixWorld(true);

        // Compute world bounding box and scale to ~2.4 world units tall
        const box = new THREE.Box3().setFromObject(orientGroup);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetSize = isMobile ? 2.15 : 2.55;
        const normScale = targetSize / maxDim;

        orientGroup.scale.setScalar(normScale);
        orientGroup.position.set(
          -center.x * normScale,
          -center.y * normScale,
          -center.z * normScale
        );

        // Pitch scanner slightly forward & rotate slightly 3/4 so both dark housing,
        // brushed metal U-bridge, screen & rotating central optical mirror read clearly!
        const tiltWrapper = new THREE.Group();
        tiltWrapper.rotation.set(0.18, -0.46, 0);
        tiltWrapper.add(orientGroup);
        scannerHolder.add(tiltWrapper);
        tiltWrapper.updateMatrixWorld(true);

        // Collect all meshes/materials cleanly for opacity fade + PBR polish
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            geometries.push(mesh.geometry);
            const matList = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];

            matList.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                // Enhance matte charcoal housing vs brushed metallic aluminum U-bridge
                if (m.name.includes('Pewter') || m.name.includes('Metal')) {
                  m.color.setHex(0xcbd5e1);
                  m.metalness = 0.82;
                  m.roughness = 0.24;
                } else if (m.name.includes('Obsidian') || m.name.includes('Shadow')) {
                  m.color.setHex(0x161b24);
                  m.roughness = 0.45;
                  m.metalness = 0.22;
                } else if (m.name.includes('Charcoal')) {
                  m.color.setHex(0x232b38);
                  m.roughness = 0.48;
                  m.metalness = 0.18;
                } else if (m.name.includes('Glass_Mirror')) {
                  m.metalness = 0.96;
                  m.roughness = 0.06;
                }
                if (m.map) textures.push(m.map);
              }
              const baseOpacity = m.opacity ?? 1;
              m.transparent = true;
              m.opacity = 0;
              materials.push(m);
              if (!loadedMats.some((entry) => entry.mat === m)) {
                loadedMats.push({ mat: m, baseOpacity });
              }
            });
          }
        });

        // Locate real optical Mirror sub-assembly so laser rays originate from its aperture!
        const mirrorObj = root.getObjectByName('Mirror');
        if (mirrorObj) {
          const mBox = new THREE.Box3().setFromObject(mirrorObj);
          const mWorld = new THREE.Vector3();
          mBox.getCenter(mWorld);
          scannerHolder.worldToLocal(mWorld);
          mirrorLocalOffset.copy(mWorld);
          opticalCore.position.copy(mirrorLocalOffset);
        }

        window.clearTimeout(readyTimeout);
        signalReady();
      },
      undefined,
      () => {
        // Fallback signal if GLB fails to load cleanly
        window.clearTimeout(readyTimeout);
        signalReady();
      }
    );

    // =========================================================================
    // 2. REALISTIC TERRESTRIAL LASER RAYS & OPTICAL PHOTONS
    // =========================================================================
    const rayCount = isMobile ? 11 : 17;
    const targetPlaneY = -3.9;
    const fanHalfWidth = isMobile ? 6.2 : 10.6;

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
      const norm = rayCount <= 1 ? 0 : (i / (rayCount - 1)) * 2 - 1;
      const targetX = norm * fanHalfWidth;
      const targetZ = Math.cos(norm * Math.PI * 0.5) * 1.4 - 0.7;
      const absNorm = Math.abs(norm);
      const speedFactor = 1.1 - absNorm * 0.2 + (i % 2 === 0 ? 0.035 : -0.025);
      const baseOpacity = 0.76 - absNorm * 0.24;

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

    const photonsPerRay = isMobile ? 2 : 3;
    const totalPhotons = rayCount * photonsPerRay;
    const photonPositions = new Float32Array(totalPhotons * 3);
    const photonGeo = trackGeo(new THREE.BufferGeometry());
    photonGeo.setAttribute('position', new THREE.BufferAttribute(photonPositions, 3));

    const photonMat = trackMat(
      new THREE.PointsMaterial({
        color: 0x3478f6,
        size: isMobile ? 0.12 : 0.1,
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
      wMesh.position.set(0, targetPlaneY + 0.2, 0);
      scene.add(wMesh);
      waves.push({ mesh: wMesh, mat: wMat, phaseOffset: w / waveCount });
    }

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
    gridGroup.add(new THREE.LineSegments(gridGeo, gridMat));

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
    // MASTER RENDER LOOP SYNCED TO TIMELINE
    // =========================================================================
    let animId = 0;

    const updateFromTimeline = () => {
      const t = elapsedRef.current;

      const sensorIn = easeOutExpo(
        rangeProgress(t, INTRO_TIMING.SENSOR_START, INTRO_TIMING.SENSOR_SETTLED)
      );
      const indicatorIn = easeOutCubic(rangeProgress(t, 0.3, 0.7));
      const exitP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.TOTAL_DURATION)
      );
      const inHold = t >= INTRO_TIMING.HOLD_START && t < INTRO_TIMING.HOLD_END;

      // 1. Update FARO Focus Scanner Materials & Position
      const overallAlpha = clamp01(sensorIn) * (1 - exitP);
      for (let i = 0; i < loadedMats.length; i++) {
        const entry = loadedMats[i];
        entry.mat.opacity = entry.baseOpacity * overallAlpha;
      }

      // Subtle contact glow & controlled blue laser aperture pulse
      contactShadowMat.opacity = 0.28 * overallAlpha;
      opticalPulseMat.opacity =
        0.72 * indicatorIn * (1 - exitP) * (inHold ? 0.45 : 1);

      const settleOffset = (1 - sensorIn) * 1.9;
      const exitOffset = exitP * 1.6;
      scannerHolder.position.y = scannerBaseY + settleOffset + exitOffset;
      scannerHolder.scale.setScalar(0.86 + sensorIn * 0.14);

      // Subtle horizontal yaw of calibrated scanner assembly during active scanning
      if (!inHold) {
        const activeT = t >= INTRO_TIMING.HOLD_END ? INTRO_TIMING.HOLD_START : t;
        scannerHolder.rotation.y = Math.sin(activeT * 0.45) * 0.14;
      }

      // 2. Compute Exact Mirror Aperture Origin in World Coordinates
      scannerHolder.updateMatrixWorld(true);
      const apertureOrigin = mirrorLocalOffset.clone().applyMatrix4(scannerHolder.matrixWorld);

      // 3. Update Descending Laser Rays & Travelling Photons
      const rayActiveP = rangeProgress(
        t,
        INTRO_TIMING.SCAN_RAYS_START,
        INTRO_TIMING.SCAN_RAYS_FULL
      );
      const rayRetractP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.EXIT_START, INTRO_TIMING.EXIT_START + 0.65)
      );
      const holdFade = inHold ? 0.22 : t >= INTRO_TIMING.HOLD_END ? 0.22 * (1 - rayRetractP) : 1;

      const photonArr = photonGeo.attributes.position.array as Float32Array;
      let photonIdx = 0;

      const reconstructP = easeInOutCubic(
        rangeProgress(t, INTRO_TIMING.RECONSTRUCT_START, INTRO_TIMING.RECONSTRUCT_END)
      );
      const scanTargetY = targetPlaneY + reconstructP * 4.35;

      for (let i = 0; i < rays.length; i++) {
        const r = rays[i];
        const rayDescend = easeOutCubic(clamp01(rayActiveP * r.speedFactor));
        const rayExtend = rayDescend * (1 - rayRetractP);

        const posArr = r.line.geometry.attributes.position.array as Float32Array;
        const endX = apertureOrigin.x + (r.targetX - apertureOrigin.x) * rayExtend;
        const endY = apertureOrigin.y + (scanTargetY - apertureOrigin.y) * rayExtend;
        const endZ = apertureOrigin.z + (r.targetZ - apertureOrigin.z) * rayExtend;

        posArr[0] = apertureOrigin.x;
        posArr[1] = apertureOrigin.y;
        posArr[2] = apertureOrigin.z;
        posArr[3] = (apertureOrigin.x + endX) * 0.5;
        posArr[4] = (apertureOrigin.y + endY) * 0.5;
        posArr[5] = (apertureOrigin.z + endZ) * 0.5;
        posArr[6] = endX;
        posArr[7] = endY;
        posArr[8] = endZ;

        r.line.geometry.attributes.position.needsUpdate = true;
        r.mat.opacity =
          r.baseOpacity * clamp01(rayActiveP * 2.2) * (1 - rayRetractP) * holdFade;

        for (let p = 0; p < photonsPerRay; p++) {
          const frozenTime = inHold ? INTRO_TIMING.HOLD_START : t;
          const travel = (frozenTime * 0.92 + r.photonPhase + p / photonsPerRay) % 1;
          photonArr[photonIdx * 3] = apertureOrigin.x + (endX - apertureOrigin.x) * travel;
          photonArr[photonIdx * 3 + 1] = apertureOrigin.y + (endY - apertureOrigin.y) * travel;
          photonArr[photonIdx * 3 + 2] = apertureOrigin.z + (endZ - apertureOrigin.z) * travel;
          photonIdx++;
        }
      }
      photonGeo.attributes.position.needsUpdate = true;
      photonMat.opacity =
        0.78 * clamp01(rayActiveP * 1.8) * (1 - rayRetractP) * (inHold ? 0.14 : 1);

      // 4. Concentric Scanning Waves & Architectural Grid
      const waveFadeIn = clamp01(rangeProgress(t, 0.9, 1.4));
      const waveFadeOut = 1 - clamp01(rangeProgress(t, 3.85, 4.12));
      waves.forEach((w) => {
        const frozenT = inHold ? INTRO_TIMING.HOLD_START : t;
        const cycle = (frozenT * 0.55 + w.phaseOffset) % 1;
        const radius = 0.8 + cycle * (isMobile ? 7.5 : 12.5);
        w.mesh.scale.set(radius, 1, radius * 0.65);
        w.mat.opacity = (1 - cycle) * 0.35 * waveFadeIn * waveFadeOut * (1 - exitP);
      });

      const gridIn = easeOutCubic(rangeProgress(t, INTRO_TIMING.GRID_START, 2.15));
      const gridHoldDim = inHold
        ? 0.42
        : t >= INTRO_TIMING.HOLD_END
        ? 0.42 * (1 - exitP)
        : 1;
      gridMat.opacity = 0.46 * gridIn * gridHoldDim;
      crossMat.opacity = 0.36 * gridIn * gridHoldDim;

      if (!inHold) {
        const camMotion = t >= INTRO_TIMING.HOLD_END ? INTRO_TIMING.HOLD_START : t;
        camera.position.x = Math.sin(camMotion * 0.32) * 0.3 * (1 - exitP);
        camera.position.y = 1.35 + (1 - sensorIn) * 0.35 - exitP * 0.25;
        camera.lookAt(0, 0.35, 0);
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
      disposed = true;
      window.clearTimeout(readyTimeout);
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);

      envRT.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((tex) => tex.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [elapsedRef, isMobile, onReady]);

  if (webglFailed) {
    return (
      <div
        className="absolute inset-0 pointer-events-none flex flex-col items-center justify-start pt-6 overflow-hidden bg-white"
        aria-hidden="true"
      >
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
