"use client"

import dynamic from "next/dynamic"

/** 3D-режим. Старая 2D-игра остаётся на "/". WebGL и socket — только в браузере. */
const Game3D = dynamic(() => import("@/game3d/ui/Game3D"), { ssr: false })

export default function Page3D() {
  return <Game3D />
}
