'use client'

import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

class CanvasFallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function WolfModel() {
  const { scene, animations } = useGLTF('/retargeted_animations.glb')
  const { actions, names } = useAnimations(animations, scene)
  const idleClip = useMemo(
    () => names.find((name) => /^idle_a$/i.test(name)) ?? names.find((name) => /^idle_subtle$/i.test(name)) ?? names.find((name) => /^idle/i.test(name)),
    [names],
  )

  useEffect(() => {
    const bounds = new THREE.Box3().setFromObject(scene)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const maxDimension = Math.max(size.x, size.y, size.z) || 1
    const scale = 2.5 / maxDimension
    scene.scale.setScalar(scale)
    scene.position.set(-center.x * scale, -bounds.min.y * scale - 1.25, -center.z * scale)
    const idle = idleClip ? actions[idleClip] : Object.values(actions).find(Boolean)
    idle?.reset().fadeIn(0.35).play()
    return () => { idle?.fadeOut(0.2) }
  }, [actions, idleClip, scene])

  return <primitive object={scene} />
}

export default function VictorWolf() {
  const [webglAvailable, setWebglAvailable] = useState(false)

  useEffect(() => {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    if (context) context.getExtension('WEBGL_lose_context')?.loseContext()
    setWebglAvailable(Boolean(context))
  }, [])

  if (!webglAvailable) return <span className="wolf-fallback" role="img" aria-label="Victor wolf companion"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/ChatGPT%20Image%20Nov%2019%2C%202026%2C%2001_10_50%20AM-pQn1AuxsfAAUjzl59NwUic4euyxA9g.png" alt="" /></span>

  return (
    <CanvasFallback fallback={<span className="wolf-fallback" role="img" aria-label="Victor wolf companion"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/ChatGPT%20Image%20Nov%2019%2C%202026%2C%2001_10_50%20AM-pQn1AuxsfAAUjzl59NwUic4euyxA9g.png" alt="" /></span>}>
      <Canvas camera={{ position: [0, 0.3, 4.2], fov: 34 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
        <ambientLight intensity={1.2} />
        <directionalLight position={[2, 4, 3]} intensity={2.3} color="#d8efff" />
        <pointLight position={[-2, 1.5, 2]} intensity={34} color="#00baff" distance={6} />
        <Suspense fallback={null}>
          <WolfModel />
          <Environment preset="night" />
        </Suspense>
      </Canvas>
    </CanvasFallback>
  )
}

useGLTF.preload('/retargeted_animations.glb')
