import { useEffect, useRef, useState } from 'react';
import { Orbit, RotateCcw, Rocket, Sparkles } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type SpaceCameraFocus = 'orbit' | 'rocket' | 'saturn' | 'exoplanet';

interface SpaceScene3DProps {
  variant?: 'hero' | 'banner';
  className?: string;
  interactive?: boolean;
}

interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      return /SwiftShader|llvmpipe|Software|Mesa/i.test(renderer);
    }
    const vendor = String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software/i.test(vendor);
  } catch {
    return false;
  }
}

function createGasGiantTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0f2744');
  grad.addColorStop(0.18, '#164e63');
  grad.addColorStop(0.32, '#22d3ee');
  grad.addColorStop(0.48, '#0e7490');
  grad.addColorStop(0.62, '#1e3a5f');
  grad.addColorStop(0.78, '#38bdf8');
  grad.addColorStop(1.0, '#09182e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Atmospheric cloud bands
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * 256;
    const h = 2 + (i % 5) * 1.8;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(165, 243, 252, 0.16)'
        : i % 3 === 1
          ? 'rgba(245, 158, 11, 0.12)'
          : 'rgba(12, 74, 110, 0.22)';
    ctx.fillRect(0, y, 512, h);
  }

  // Subtle amber-cyan vortex storm
  const stormGrad = ctx.createRadialGradient(310, 148, 2, 310, 148, 34);
  stormGrad.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
  stormGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.28)');
  stormGrad.addColorStop(1, 'rgba(14, 116, 144, 0)');
  ctx.fillStyle = stormGrad;
  ctx.beginPath();
  ctx.ellipse(310, 148, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function createRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, 'rgba(34, 211, 238, 0.0)');
  grad.addColorStop(0.18, 'rgba(34, 211, 238, 0.45)');
  grad.addColorStop(0.35, 'rgba(226, 232, 240, 0.65)');
  grad.addColorStop(0.46, 'rgba(15, 23, 42, 0.12)');
  grad.addColorStop(0.56, 'rgba(251, 191, 36, 0.52)');
  grad.addColorStop(0.78, 'rgba(56, 189, 248, 0.42)');
  grad.addColorStop(1.0, 'rgba(34, 211, 238, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createExoplanetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const ocean = ctx.createLinearGradient(0, 0, 512, 256);
  ocean.addColorStop(0, '#082f49');
  ocean.addColorStop(0.5, '#0369a1');
  ocean.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 512, 256);

  // Stylized teal/emerald landmass clusters
  const patches = [
    { x: 110, y: 110, rx: 58, ry: 34, rot: 0.3, color: '#0d9488' },
    { x: 260, y: 92, rx: 74, ry: 38, rot: -0.2, color: '#14b8a6' },
    { x: 390, y: 155, rx: 64, ry: 32, rot: 0.4, color: '#0f766e' },
    { x: 170, y: 185, rx: 46, ry: 22, rot: -0.1, color: '#2dd4bf' },
  ];
  for (const p of patches) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cloud wisps
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#e0f2fe';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 73) % 512, (i * 41) % 256, 48, 7, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAmberPlanetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#7c2d12');
  grad.addColorStop(0.5, '#d97706');
  grad.addColorStop(1, '#9a3412');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.16)' : 'rgba(67, 20, 7, 0.25)';
    ctx.beginPath();
    ctx.arc((i * 43) % 256, (i * 29) % 128, 6 + (i % 5) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRocketHullTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle panel seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Cyan & Amber orbital livery bands
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 86, 256, 14);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 104, 256, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function SpaceScene3D({
  variant = 'hero',
  className = '',
  interactive = true,
}: SpaceScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<SpaceCameraFocus>('orbit');
  const [activeFocus, setActiveFocus] = useState<SpaceCameraFocus>('orbit');
  const [webglFailed, setWebglFailed] = useState(false);

  const selectFocus = (next: SpaceCameraFocus) => {
    focusRef.current = next;
    setActiveFocus(next);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;

    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') ||
        probeCanvas.getContext('webgl') ||
        probeCanvas.getContext('experimental-webgl');
      if (!probeGl) {
        setWebglFailed(true);
        return;
      }
      isSoftwareGl = detectSoftwareWebGL(probeGl as WebGLRenderingContext);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040711');
    scene.fog = new THREE.FogExp2('#040711', 0.012);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
    camera.position.set(0.4, 2.2, variant === 'hero' ? 14.5 : 15.8);

    // Environment IBL reflections for metallic rocket hull & glass cockpit
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    // 3-Point Deep Space Lighting
    const hemiLight = new THREE.HemisphereLight('#7dd3fc', '#0b1020', 0.9);
    scene.add(hemiLight);

    const solarKey = new THREE.DirectionalLight('#fffbeb', 2.8);
    solarKey.position.set(14, 12, 10);
    scene.add(solarKey);

    const cyanRim = new THREE.DirectionalLight('#22d3ee', 1.5);
    cyanRim.position.set(-12, -4, -10);
    scene.add(cyanRim);

    const disposables: Array<{ dispose: () => void }> = [envTarget, pmrem];

    // 1. Multi-color Deep Space Starfield
    const starCount = variant === 'hero' ? 950 : 520;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#e2e8f0'),
      new THREE.Color('#67e8f9'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#93c5fd'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 24 + Math.random() * 58;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi) - 10;

      const c = palette[i % palette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);
    disposables.push(starGeo, starMat);

    // 2. Gas Giant Planet + Tilted Planetary Rings
    const saturnGroup = new THREE.Group();
    saturnGroup.position.set(-5.2, 1.35, -3.5);
    saturnGroup.rotation.z = THREE.MathUtils.degToRad(20);
    saturnGroup.rotation.x = THREE.MathUtils.degToRad(14);

    const gasTexture = createGasGiantTexture();
    const saturnGeo = new THREE.SphereGeometry(2.35, 42, 32);
    const saturnMat = new THREE.MeshStandardMaterial({
      map: gasTexture,
      roughness: 0.68,
      metalness: 0.08,
    });
    const saturnMesh = new THREE.Mesh(saturnGeo, saturnMat);
    saturnGroup.add(saturnMesh);

    const ringTexture = createRingTexture();
    const ringGeo = new THREE.RingGeometry(3.0, 5.1, 72);
    // Remap UV radially for clean concentric ring bands
    const ringUv = ringGeo.attributes.uv;
    const ringPosAttr = ringGeo.attributes.position;
    for (let i = 0; i < ringPosAttr.count; i++) {
      const x = ringPosAttr.getX(i);
      const y = ringPosAttr.getY(i);
      const dist = Math.sqrt(x * x + y * y);
      const u = THREE.MathUtils.clamp((dist - 3.0) / (5.1 - 3.0), 0, 1);
      ringUv.setXY(i, u, 0.5);
    }
    const ringMat = new THREE.MeshStandardMaterial({
      map: ringTexture,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.15,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    saturnGroup.add(ringMesh);
    scene.add(saturnGroup);
    disposables.push(gasTexture, saturnGeo, saturnMat, ringTexture, ringGeo, ringMat);

    // 3. Exoplanet + Translucent Atmosphere Shell + Orbiting Moon
    const exoGroup = new THREE.Group();
    exoGroup.position.set(5.4, -1.7, -2.2);

    const exoTex = createExoplanetTexture();
    const exoGeo = new THREE.SphereGeometry(1.55, 36, 28);
    const exoMat = new THREE.MeshStandardMaterial({
      map: exoTex,
      roughness: 0.55,
      metalness: 0.12,
    });
    const exoMesh = new THREE.Mesh(exoGeo, exoMat);
    exoGroup.add(exoMesh);

    const atmoGeo = new THREE.SphereGeometry(1.66, 32, 24);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.16,
      side: THREE.BackSide,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    exoGroup.add(atmoMesh);

    const moonPivot = new THREE.Group();
    const moonGeo = new THREE.SphereGeometry(0.32, 20, 16);
    const moonMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.85,
      metalness: 0.05,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(2.65, 0.35, 0);
    moonPivot.add(moonMesh);
    exoGroup.add(moonPivot);

    scene.add(exoGroup);
    disposables.push(exoTex, exoGeo, exoMat, atmoGeo, atmoMat, moonGeo, moonMat);

    // 4. Distant Warm Amber Planet
    const amberTex = createAmberPlanetTexture();
    const amberGeo = new THREE.SphereGeometry(0.92, 28, 22);
    const amberMat = new THREE.MeshStandardMaterial({
      map: amberTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const amberPlanet = new THREE.Mesh(amberGeo, amberMat);
    amberPlanet.position.set(5.2, 3.8, -11.5);
    scene.add(amberPlanet);
    disposables.push(amberTex, amberGeo, amberMat);

    // 5. InstancedMesh Asteroid Belt
    const asteroidCount = 85;
    const asteroidGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.85,
      metalness: 0.2,
    });
    const asteroids = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
    const asteroidMeta: Array<{
      angle: number;
      radius: number;
      yOffset: number;
      speed: number;
      scale: number;
      rotSpeed: number;
    }> = [];
    const dummy = new THREE.Object3D();
    const asteroidColor = new THREE.Color();

    for (let i = 0; i < asteroidCount; i++) {
      const angle = (i / asteroidCount) * Math.PI * 2 + Math.random() * 0.25;
      const radius = 8.4 + Math.random() * 4.5;
      const yOffset = (Math.random() - 0.5) * 2.2;
      const scale = 0.5 + Math.random() * 1.35;
      asteroidMeta.push({
        angle,
        radius,
        yOffset,
        speed: 0.045 + Math.random() * 0.055,
        scale,
        rotSpeed: 0.4 + Math.random() * 0.9,
      });

      dummy.position.set(
        Math.cos(angle) * radius,
        yOffset,
        Math.sin(angle) * radius - 4
      );
      dummy.scale.setScalar(scale);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      dummy.updateMatrix();
      asteroids.setMatrixAt(i, dummy.matrix);

      asteroidColor.setHSL(0.57, 0.14, 0.45 + Math.random() * 0.25);
      asteroids.setColorAt(i, asteroidColor);
    }
    asteroids.instanceMatrix.needsUpdate = true;
    if (asteroids.instanceColor) asteroids.instanceColor.needsUpdate = true;
    asteroids.computeBoundingSphere();
    scene.add(asteroids);
    disposables.push(asteroidGeo, asteroidMat);

    // 6. Composite Multi-Part 3D Rocket (THREE.Group)
    const rocketPivot = new THREE.Group();
    const rocketGroup = new THREE.Group();
    rocketPivot.add(rocketGroup);
    scene.add(rocketPivot);

    const hullTex = createRocketHullTexture();
    const hullMat = new THREE.MeshStandardMaterial({
      map: hullTex,
      roughness: 0.3,
      metalness: 0.42,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.8,
    });
    const accentCyanMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      roughness: 0.25,
      metalness: 0.55,
      emissive: '#0891b2',
      emissiveIntensity: 0.35,
    });
    const accentAmberMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.28,
      metalness: 0.5,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#67e8f9',
      emissive: '#22d3ee',
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.1,
      transmission: 0.35,
      ior: 1.45,
    });

    // Main cylindrical fuselage
    const bodyGeo = new THREE.CylinderGeometry(0.42, 0.48, 2.2, 28);
    const bodyMesh = new THREE.Mesh(bodyGeo, hullMat);
    rocketGroup.add(bodyMesh);

    // Tapered nose cone
    const noseGeo = new THREE.ConeGeometry(0.42, 1.05, 28);
    const noseMesh = new THREE.Mesh(noseGeo, accentAmberMat);
    noseMesh.position.y = 1.62;
    rocketGroup.add(noseMesh);

    // Nose tip antenna spike
    const tipGeo = new THREE.CylinderGeometry(0.02, 0.05, 0.32, 12);
    const tipMesh = new THREE.Mesh(tipGeo, darkMetalMat);
    tipMesh.position.y = 2.24;
    rocketGroup.add(tipMesh);

    // Structural metallic collar rings
    const collarGeo = new THREE.TorusGeometry(0.455, 0.04, 14, 32);
    const upperCollar = new THREE.Mesh(collarGeo, darkMetalMat);
    upperCollar.rotation.x = Math.PI / 2;
    upperCollar.position.y = 0.85;
    rocketGroup.add(upperCollar);

    const lowerCollar = new THREE.Mesh(collarGeo, accentCyanMat);
    lowerCollar.rotation.x = Math.PI / 2;
    lowerCollar.position.y = -0.82;
    rocketGroup.add(lowerCollar);

    // Cockpit porthole + frame
    const bezelGeo = new THREE.TorusGeometry(0.18, 0.032, 12, 24);
    const bezelMesh = new THREE.Mesh(bezelGeo, darkMetalMat);
    bezelMesh.position.set(0, 0.42, 0.43);
    rocketGroup.add(bezelMesh);

    const windowGeo = new THREE.SphereGeometry(0.16, 20, 16);
    const windowMesh = new THREE.Mesh(windowGeo, glassMat);
    windowMesh.scale.set(1, 1, 0.45);
    windowMesh.position.set(0, 0.42, 0.41);
    rocketGroup.add(windowMesh);

    // 4 Swept Stabilizer Fins (ExtrudeGeometry)
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.56, -0.35);
    finShape.lineTo(0.48, -0.78);
    finShape.lineTo(0, -0.62);
    finShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    finGeo.translate(0, 0, -0.03);

    for (let i = 0; i < 4; i++) {
      const finHolder = new THREE.Group();
      finHolder.rotation.y = (i * Math.PI) / 2;
      const finMesh = new THREE.Mesh(finGeo, i % 2 === 0 ? accentAmberMat : accentCyanMat);
      finMesh.position.set(0.42, -0.45, 0);
      finHolder.add(finMesh);
      rocketGroup.add(finHolder);
    }

    // Engine Nozzle Bell
    const nozzleGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.42, 24);
    const nozzleMesh = new THREE.Mesh(nozzleGeo, darkMetalMat);
    nozzleMesh.position.y = -1.28;
    rocketGroup.add(nozzleMesh);

    // Dual-Layer Plasma Thruster Plume + Dynamic Thruster PointLight
    const plumeCoreGeo = new THREE.ConeGeometry(0.18, 1.05, 18);
    const plumeCoreMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.92,
    });
    const plumeCore = new THREE.Mesh(plumeCoreGeo, plumeCoreMat);
    plumeCore.rotation.x = Math.PI;
    plumeCore.position.y = -1.96;
    rocketGroup.add(plumeCore);

    const plumeOuterGeo = new THREE.ConeGeometry(0.32, 1.55, 18);
    const plumeOuterMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.48,
    });
    const plumeOuter = new THREE.Mesh(plumeOuterGeo, plumeOuterMat);
    plumeOuter.rotation.x = Math.PI;
    plumeOuter.position.y = -2.18;
    rocketGroup.add(plumeOuter);

    const thrusterLight = new THREE.PointLight('#38bdf8', 3.4, 9);
    thrusterLight.position.set(0, -1.75, 0);
    rocketGroup.add(thrusterLight);

    rocketGroup.scale.setScalar(variant === 'hero' ? 0.95 : 0.85);
    rocketPivot.position.set(0.4, 0.2, 2.2);
    rocketGroup.rotation.set(0.18, 0.25, -0.58);

    disposables.push(
      hullTex,
      hullMat,
      darkMetalMat,
      accentCyanMat,
      accentAmberMat,
      glassMat,
      bodyGeo,
      noseGeo,
      tipGeo,
      collarGeo,
      bezelGeo,
      windowGeo,
      finGeo,
      nozzleGeo,
      plumeCoreGeo,
      plumeCoreMat,
      plumeOuterGeo,
      plumeOuterMat
    );

    // Reusable pre-allocated objects for zero-GC animation loop
    const desiredCamPos = new THREE.Vector3();
    const desiredLookAt = new THREE.Vector3();
    const smoothLookAt = new THREE.Vector3(0, 0, 0);
    const rocketPosVec = new THREE.Vector3();
    const presets: Record<SpaceCameraFocus, CameraPreset> = {
      orbit: {
        position: new THREE.Vector3(0.4, 2.2, variant === 'hero' ? 14.5 : 15.8),
        target: new THREE.Vector3(0, 0, -1),
      },
      rocket: {
        position: new THREE.Vector3(2.8, 1.8, 7.6),
        target: new THREE.Vector3(0.4, 0.3, 2.0),
      },
      saturn: {
        position: new THREE.Vector3(-2.6, 3.2, 7.5),
        target: new THREE.Vector3(-5.0, 1.35, -3.5),
      },
      exoplanet: {
        position: new THREE.Vector3(2.4, -0.2, 7.8),
        target: new THREE.Vector3(5.2, -1.6, -2.2),
      },
    };

    // Pointer drag & hover parallax (never blocks page vertical wheel scroll)
    let pointerX = 0;
    let pointerY = 0;
    let dragOffsetX = 0;
    let dragOffsetY = 0;
    let isDragging = false;
    let lastClientX = 0;
    let lastClientY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      isDragging = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }
      if (isDragging) {
        const dx = e.clientX - lastClientX;
        const dy = e.clientY - lastClientY;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        dragOffsetX = THREE.MathUtils.clamp(dragOffsetX - dx * 0.014, -4.5, 4.5);
        dragOffsetY = THREE.MathUtils.clamp(dragOffsetY + dy * 0.012, -2.6, 2.6);
      }
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp responsive sizing
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 100);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 100);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let contextLost = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (dt: number) => {
      elapsed += dt;

      // Gentle cosmic planet rotations
      saturnMesh.rotation.y += dt * 0.14;
      exoMesh.rotation.y += dt * 0.22;
      moonPivot.rotation.y += dt * 0.55;
      amberPlanet.rotation.y += dt * 0.1;
      starField.rotation.y += dt * 0.012;

      // Asteroid belt orbit
      for (let i = 0; i < asteroidCount; i++) {
        const m = asteroidMeta[i];
        const a = m.angle + elapsed * m.speed;
        dummy.position.set(
          Math.cos(a) * m.radius,
          m.yOffset + Math.sin(elapsed * 0.6 + i) * 0.14,
          Math.sin(a) * m.radius - 4
        );
        dummy.rotation.set(elapsed * m.rotSpeed, elapsed * m.rotSpeed * 0.7, 0);
        dummy.scale.setScalar(m.scale);
        dummy.updateMatrix();
        asteroids.setMatrixAt(i, dummy.matrix);
      }
      asteroids.instanceMatrix.needsUpdate = true;

      // Rocket graceful orbital figure-eight / banking path
      const rx = Math.sin(elapsed * 0.55) * 1.65 + 0.35;
      const ry = Math.sin(elapsed * 1.1) * 0.52 + 0.35;
      const rz = Math.cos(elapsed * 0.55) * 1.35 + 1.85;
      rocketPivot.position.set(rx, ry, rz);
      rocketGroup.rotation.z = -0.58 + Math.cos(elapsed * 0.55) * 0.22;
      rocketGroup.rotation.x = 0.18 + Math.sin(elapsed * 1.1) * 0.12;
      rocketGroup.rotation.y += dt * 0.35;

      // Pulsating plasma exhaust
      const pulse = 0.92 + Math.sin(elapsed * 22) * 0.14;
      plumeCore.scale.set(1, pulse, 1);
      plumeOuter.scale.set(1, 0.9 + Math.cos(elapsed * 17) * 0.18, 1);
      thrusterLight.intensity = 3.0 + Math.sin(elapsed * 20) * 0.7;

      // Camera smooth focus & pointer parallax
      const preset = presets[focusRef.current];
      if (focusRef.current === 'rocket') {
        rocketPivot.getWorldPosition(rocketPosVec);
        desiredCamPos.set(
          rocketPosVec.x + 2.4 + pointerX * 0.8 + dragOffsetX * 0.4,
          rocketPosVec.y + 1.4 - pointerY * 0.6 + dragOffsetY * 0.4,
          rocketPosVec.z + 5.2
        );
        desiredLookAt.copy(rocketPosVec);
      } else {
        desiredCamPos.set(
          preset.position.x + pointerX * 0.95 + dragOffsetX,
          preset.position.y - pointerY * 0.65 + dragOffsetY,
          preset.position.z
        );
        desiredLookAt.copy(preset.target);
      }

      const dampFactor = Math.min(1, dt * 4.5);
      camera.position.lerp(desiredCamPos, dampFactor);
      smoothLookAt.lerp(desiredLookAt, dampFactor);
      camera.lookAt(smoothLookAt);

      renderer.render(scene, camera);
    };

    // Initial render
    renderFrame(0.016);

    const scheduleNextFrame = () => {
      if (contextLost || reducedMotion) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      if (contextLost) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      renderFrame(dt);

      if (isSoftwareGl) {
        window.setTimeout(scheduleNextFrame, 28);
      } else {
        scheduleNextFrame();
      }
    };

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      window.cancelAnimationFrame(rafId);
    };

    const onContextRestored = () => {
      contextLost = false;
      lastTime = performance.now();
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant, interactive]);

  if (webglFailed) {
    return (
      <div
        className={`relative w-full h-full bg-gradient-to-br from-[#040711] via-[#09152B] to-[#0E1E36] flex items-center justify-center p-8 ${className}`}
      >
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
            <Rocket className="w-8 h-8" />
          </div>
          <p className="font-display text-sm text-cyan-200">Orbital Deep-Space Vault</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {interactive && (
        <div className="absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#05070E]/90 border border-slate-800 text-[11px] font-mono text-cyan-300">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>3D Orbit Interaktif · Geser untuk Putar</span>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#05070E]/90 border border-slate-800 pointer-events-auto">
            {(
              [
                { id: 'orbit', label: 'Orbit Penuh', icon: RotateCcw },
                { id: 'rocket', label: 'Roket', icon: Rocket },
                { id: 'saturn', label: 'Planet Cincin', icon: Orbit },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const active = activeFocus === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => selectFocus(btn.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
