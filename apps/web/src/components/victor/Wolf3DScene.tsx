'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const ANIMATION_MAP: Record<string, string | string[]> = {
  idle: ['Idle_A', 'Idle_Subtle', 'Idle_FoldArms'],
  sleeping: 'Sleeping',
  waking: 'LayToIdle',
  listening: 'Idle_Listening',
  speaking: 'Idle_Talking',
  thinking: 'Meditate',
  greeting: 'Greeting',
  nod: 'Head_Nod',
  walking: 'Walk',
  playing: 'Dance_Simple',
  dance: 'Dance_Simple',
  eating: 'Consume',
  celebrating: 'Victory',
  celebrate: 'Cheer_One_arm',
  success: 'Victory',
  excited: 'Victory_Fist_Pump',
  error: 'Dizzy',
  offline: 'Sleeping',
  rejected: 'Dizzy',
  angry: 'Angry',
  confused: 'Confused',
};

export type VictorAnimState = keyof typeof ANIMATION_MAP;

export function Wolf3DScene({
  state = 'idle',
  size = 'md',
  onTap,
  onDoubleTap,
}: {
  state?: VictorAnimState;
  size?: 'sm' | 'md' | 'lg';
  onTap?: () => void;
  onDoubleTap?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastTapRef = useRef(0);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);

  const playStateAnim = (animState: string) => {
    const actions = actionsRef.current;
    if (!actions.size) return;

    const target = ANIMATION_MAP[animState] || ANIMATION_MAP.idle;
    const animName = Array.isArray(target) ? target[0] : target;

    let targetAction: THREE.AnimationAction | undefined = actions.get(animName);
    if (!targetAction) {
      for (const [key, act] of actions.entries()) {
        if (key.toLowerCase().includes(animName.toLowerCase())) {
          targetAction = act;
          break;
        }
      }
    }
    if (!targetAction) {
      targetAction = actions.values().next().value;
    }

    if (targetAction && targetAction !== currentActionRef.current) {
      if (currentActionRef.current) {
        currentActionRef.current.fadeOut(0.25);
      }
      targetAction.reset().fadeIn(0.25).play();
      currentActionRef.current = targetAction;
    }
  };

  useEffect(() => {
    playStateAnim(state);
  }, [state]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let destroyed = false;
    let animId = 0;

    const width = container.clientWidth || 200;
    const height = container.clientHeight || 200;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 3.8);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
    } catch {
      return;
    }

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0x20caff, 2.2);
    dir.position.set(2, 4, 3);
    scene.add(dir);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const loader = new GLTFLoader();
    loader.load('/retargeted_animations.glb', (gltf) => {
      if (destroyed) return;
      const char = gltf.scene;
      char.scale.set(1.4, 1.4, 1.4);
      char.position.set(0, -1.2, 0);
      modelGroup.add(char);

      const mixer = new THREE.AnimationMixer(char);
      mixerRef.current = mixer;

      const actMap = new Map<string, THREE.AnimationAction>();
      gltf.animations.forEach((clip) => {
        actMap.set(clip.name, mixer.clipAction(clip));
      });
      actionsRef.current = actMap;

      playStateAnim(stateRef.current);
    }, undefined, () => {
      loader.load('/models/wolf.glb', (gltf) => {
        if (destroyed) return;
        const char = gltf.scene;
        char.scale.set(1.4, 1.4, 1.4);
        char.position.set(0, -1.2, 0);
        modelGroup.add(char);

        const mixer = new THREE.AnimationMixer(char);
        mixerRef.current = mixer;

        const actMap = new Map<string, THREE.AnimationAction>();
        gltf.animations.forEach((clip) => {
          actMap.set(clip.name, mixer.clipAction(clip));
        });
        actionsRef.current = actMap;
        playStateAnim(stateRef.current);
      });
    });

    const clock = new THREE.Clock();
    const animate = () => {
      if (destroyed) return;
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      if (mixerRef.current) mixerRef.current.update(delta);
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries.length || destroyed) return;
      const { width: nw, height: nh } = entries[0].contentRect;
      if (nw > 0 && nh > 0) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    resizeObserver.observe(container);

    return () => {
      destroyed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      if (mixerRef.current) mixerRef.current.stopAllAction();
      renderer.dispose();
    };
  }, []);

  const handleClick = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      onDoubleTap?.();
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
      setTimeout(() => {
        if (Date.now() - lastTapRef.current >= 290 && lastTapRef.current !== 0) {
          onTap?.();
        }
      }, 300);
    }
  };

  const dimClass =
    size === 'sm' ? 'w-24 h-24' : size === 'lg' ? 'w-80 h-80' : 'w-48 h-48';

  return (
    <div
      ref={containerRef}
      className={`relative ${dimClass} cursor-pointer`}
      onClick={handleClick}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
