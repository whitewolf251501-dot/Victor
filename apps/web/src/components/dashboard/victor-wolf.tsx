'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type VictorCompanionState =
  | 'idle'
  | 'sleeping'
  | 'waking'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'walking'
  | 'playing'
  | 'eating'
  | 'greeting'
  | 'celebrating'
  | 'error'
  | 'excited'
  | 'nod';

export interface VictorWolfProps {
  state?: VictorCompanionState;
  className?: string;
  onTap?: () => void;
  onDoubleTap?: () => void;
  showPedestal?: boolean;
  interactive?: boolean;
}

const ANIMATION_NAME_MAP: Record<VictorCompanionState, string[]> = {
  idle: ['Idle_A', 'Idle_Subtle', 'Idle_FoldArms'],
  sleeping: ['Sleeping'],
  waking: ['LayToIdle'],
  listening: ['Idle_Listening'],
  speaking: ['Idle_Talking', 'Idle_TalkingPhone'],
  thinking: ['Meditate', 'Confused'],
  walking: ['Walk'],
  playing: ['Dance_Simple', 'Dance_Body_Roll'],
  eating: ['Consume'],
  greeting: ['Greeting'],
  celebrating: ['Victory', 'Cheer_One_arm'],
  excited: ['Victory_Fist_Pump', 'Victory'],
  error: ['Dizzy', 'Tired_Hunched'],
  nod: ['Head_Nod'],
};

export default function VictorWolf({
  state = 'idle',
  className = '',
  onTap,
  onDoubleTap,
  showPedestal = true,
  interactive = true,
}: VictorWolfProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Three.js instance refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const pedestalGroupRef = useRef<THREE.Group | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  // Rotation interaction
  const isDraggingRef = useRef(false);
  const previousMouseXRef = useRef(0);
  const targetRotationYRef = useRef(0);
  const currentRotationYRef = useRef(0);
  const stateRef = useRef(state);
  const isLoadedRef = useRef(isLoaded);
  stateRef.current = state;
  isLoadedRef.current = isLoaded;
  const lastTapTimeRef = useRef(0);

  // Helper to find best matching action
  const playClipForState = useCallback((targetState: VictorCompanionState) => {
    const actions = actionsRef.current;
    if (!actions.size) return;

    const candidates = ANIMATION_NAME_MAP[targetState] || ANIMATION_NAME_MAP.idle;
    let targetAction: THREE.AnimationAction | undefined;

    for (const name of candidates) {
      if (actions.has(name)) {
        targetAction = actions.get(name);
        break;
      }
      // Case-insensitive fallback
      for (const [key, action] of actions.entries()) {
        if (key.toLowerCase() === name.toLowerCase()) {
          targetAction = action;
          break;
        }
      }
      if (targetAction) break;
    }

    if (!targetAction) {
      // Fallback: any action with "idle" or first available
      for (const [key, action] of actions.entries()) {
        if (/idle/i.test(key)) {
          targetAction = action;
          break;
        }
      }
      if (!targetAction) {
        targetAction = actions.values().next().value;
      }
    }

    if (targetAction && targetAction !== currentActionRef.current) {
      if (currentActionRef.current) {
        currentActionRef.current.fadeOut(0.3);
      }
      targetAction.reset().fadeIn(0.3).play();
      currentActionRef.current = targetAction;
    }
  }, []);

  // Update animation when state prop changes
  useEffect(() => {
    if (isLoaded) {
      playClipForState(state);
    }
  }, [state, isLoaded, playClipForState]);

  // Main Three.js lifecycle
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let destroyed = false;

    // 1. Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 2. Camera
    const width = container.clientWidth || 300;
    const height = container.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 4.3);
    cameraRef.current = camera;

    // 3. Renderer (Pure Vanilla WebGLRenderer — Zero React 19 fiber dependencies)
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;
    } catch (e: any) {
      setLoadError('WebGL not supported: ' + (e?.message || 'unknown error'));
      return;
    }

    // 4. Lighting (Futuristic Cyberpunk / HUD Theme)
    const ambientLight = new THREE.AmbientLight(0xd0e8ff, 1.4);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(2.5, 4, 3);
    scene.add(keyLight);

    const cyanRimLight = new THREE.PointLight(0x00f0ff, 35, 12);
    cyanRimLight.position.set(-2.5, 1.8, 2);
    scene.add(cyanRimLight);

    const blueFillLight = new THREE.PointLight(0x0066ff, 18, 10);
    blueFillLight.position.set(2, -1, -2);
    scene.add(blueFillLight);

    // 5. Holographic Pedestal / Platform
    const pedestalGroup = new THREE.Group();
    if (showPedestal) {
      // Outer glowing ring
      const ringGeo = new THREE.RingGeometry(0.85, 0.9, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      pedestalGroup.add(ringMesh);

      // Inner disc platform
      const discGeo = new THREE.CircleGeometry(0.85, 64);
      const discMat = new THREE.MeshBasicMaterial({
        color: 0x041b33,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
      });
      const discMesh = new THREE.Mesh(discGeo, discMat);
      discMesh.rotation.x = -Math.PI / 2;
      discMesh.position.y = -0.005;
      pedestalGroup.add(discMesh);

      // Concentric telemetry ring
      const innerRingGeo = new THREE.RingGeometry(0.45, 0.48, 48);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color: 0x00a8ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.4,
      });
      const innerRingMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRingMesh.rotation.x = -Math.PI / 2;
      pedestalGroup.add(innerRingMesh);

      pedestalGroup.position.y = -1.2;
      scene.add(pedestalGroup);
      pedestalGroupRef.current = pedestalGroup;
    }

    // 6. Character GLB Loading
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const loader = new GLTFLoader();
    const candidateUrls = ['/retargeted_animations.glb', '/models/wolf.glb'];

    const loadGLB = (urlIndex: number) => {
      if (destroyed || urlIndex >= candidateUrls.length) {
        if (!destroyed && !isLoadedRef.current) {
          setLoadError('Failed to load 3D character asset');
        }
        return;
      }

      loader.load(
        candidateUrls[urlIndex],
        (gltf) => {
          if (destroyed) return;
          const charScene = gltf.scene;

          // Auto-scale and center
          const box = new THREE.Box3().setFromObject(charScene);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const scale = 2.4 / maxDim;

          charScene.scale.setScalar(scale);
          charScene.position.set(
            -center.x * scale,
            -box.min.y * scale - 1.2,
            -center.z * scale
          );

          modelGroup.add(charScene);

          // Animation Mixer setup
          const mixer = new THREE.AnimationMixer(charScene);
          mixerRef.current = mixer;

          const actionMap = new Map<string, THREE.AnimationAction>();
          gltf.animations.forEach((clip) => {
            actionMap.set(clip.name, mixer.clipAction(clip));
          });
          actionsRef.current = actionMap;

          setIsLoaded(true);
          playClipForState(stateRef.current);
        },
        undefined,
        (err) => {
          console.warn(`GLB load failed for ${candidateUrls[urlIndex]}:`, err);
          loadGLB(urlIndex + 1);
        }
      );
    };

    loadGLB(0);

    // 7. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries.length || destroyed) return;
      const { width: newWidth, height: newHeight } = entries[0].contentRect;
      if (newWidth > 0 && newHeight > 0) {
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      }
    });
    resizeObserver.observe(container);

    // 8. Animation & Render Loop
    const clock = new THREE.Clock();
    const animate = () => {
      if (destroyed) return;
      animFrameIdRef.current = requestAnimationFrame(animate);

      const delta = clock.getDelta();

      // Update animations
      if (mixerRef.current) {
        mixerRef.current.update(delta);
      }

      // Smooth rotation lerp
      currentRotationYRef.current +=
        (targetRotationYRef.current - currentRotationYRef.current) * 0.1;
      if (modelGroupRef.current) {
        modelGroupRef.current.rotation.y = currentRotationYRef.current;
      }

      // Slow rotation for pedestal
      if (pedestalGroupRef.current) {
        pedestalGroupRef.current.rotation.y += delta * 0.15;
      }

      renderer.render(scene, camera);
    };
    animate();

    // 9. Cleanup
    return () => {
      destroyed = true;
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
      resizeObserver.disconnect();

      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
      }

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        }
      });

      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      mixerRef.current = null;
      actionsRef.current.clear();
      currentActionRef.current = null;
    };
  }, [playClipForState, showPedestal]);

  // Touch and Mouse Interaction Handlers
  const handlePointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    isDraggingRef.current = true;
    previousMouseXRef.current = e.clientX;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!interactive || !isDraggingRef.current) return;
    const deltaX = e.clientX - previousMouseXRef.current;
    previousMouseXRef.current = e.clientX;
    targetRotationYRef.current += deltaX * 0.015;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!interactive) return;
    isDraggingRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}

    // Tap & double tap detection
    const now = Date.now();
    if (now - lastTapTimeRef.current < 300) {
      onDoubleTap?.();
      lastTapTimeRef.current = 0;
    } else {
      lastTapTimeRef.current = now;
      setTimeout(() => {
        if (Date.now() - lastTapTimeRef.current >= 290 && lastTapTimeRef.current !== 0) {
          onTap?.();
        }
      }, 300);
    }
  };

  if (loadError) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center p-4 rounded-xl border border-cyan-500/30 bg-[#091321]/80 text-cyan-400 ${className}`}
        onClick={onTap}
      >
        <div className="w-20 h-20 rounded-full border border-cyan-500/40 flex items-center justify-center animate-pulse">
          <span className="text-2xl font-bold font-mono">VIC</span>
        </div>
        <p className="mt-2 text-xs font-mono text-cyan-400/70">{loadError}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none touch-none ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
      />
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
            <span className="text-[11px] font-mono uppercase tracking-widest text-cyan-400/80 animate-pulse">
              Materializing Victor...
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
