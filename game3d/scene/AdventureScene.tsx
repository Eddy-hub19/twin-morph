"use client"

import { useFrame } from "@react-three/fiber"
import { useEffect, useState } from "react"
import type { VisualSceneProps } from "../contracts/visual"
import { createSceneController } from "./SceneController"

export function AdventureScene({ view, camera }: VisualSceneProps) {
  const [controller, setController] = useState<ReturnType<typeof createSceneController> | null>(null)

  useEffect(() => {
    // Создаём и освобождаем парой: React в dev монтирует эффекты дважды.
    const next = createSceneController(view)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setController(next)
    return () => next.dispose()
  }, [view])

  useFrame((state, delta) => controller?.update(state.camera, camera, delta))

  if (!controller) return null
  return (
    <>
      <color attach="background" args={[controller.background]} />
      <fog attach="fog" args={[controller.fog, 16, 34]} />
      <primitive object={controller.root} />
    </>
  )
}
