"use client"

/**
 * Кинематографические акценты поверх камеры Visual Engine: короткий поворот к
 * месту сюжета и тряска во время погони. Монтируется ПОСЛЕ VisualScene, поэтому
 * его useFrame выполняется следом: визуал каждый кадр ставит камеру заново, и
 * смещение не накапливается.
 */
import { useFrame } from "@react-three/fiber"
import { useState } from "react"
import { Object3D, PerspectiveCamera, Vector3 } from "three"
import type { GameClient } from "../net/GameClient"

export const CINEMATIC_SECONDS = 3.6

export function CinematicCamera({ client }: { client: GameClient }) {
  const [scratch] = useState(() => ({ aim: new PerspectiveCamera() as Object3D, focus: new Vector3(), eye: new Vector3() }))

  useFrame(({ camera, clock }) => {
    const { focus, chasing } = client.cinematic()
    if (focus) {
      const t = focus.elapsed / CINEMATIC_SECONDS
      // Плавный наезд и возврат.
      const weight = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.6
      scratch.focus.set(focus.at.x, focus.at.y + 0.5, focus.at.z)
      scratch.eye.copy(camera.position).sub(scratch.focus).setLength(6).add(scratch.focus)
      camera.position.lerp(scratch.eye, weight * 0.75)
      scratch.aim.position.copy(camera.position)
      scratch.aim.lookAt(scratch.focus)
      camera.quaternion.slerp(scratch.aim.quaternion, weight * 0.85)
    }
    if (chasing) {
      const time = clock.elapsedTime
      camera.position.x += Math.sin(time * 37) * 0.035
      camera.position.y += Math.sin(time * 53) * 0.035
    }
  })
  return null
}
