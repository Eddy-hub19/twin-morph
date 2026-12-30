"use client"

/**
 * ВРЕМЕННЫЙ визуал на примитивах — чтобы геймплей можно было играть и
 * проверять до появления Visual Engine. Заменяется через game3d/visualScene.ts.
 */
import { useFrame } from "@react-three/fiber"
import { useEffect, useMemo, useRef } from "react"
import * as THREE from "three"
import type { Vec3 } from "@/shared/sim3d/types"
import { Material } from "@/shared/sim3d/voxel"
import type { GameView, RenderFrame, VisualSceneProps } from "../contracts/visual"

const MATERIAL_COLORS: Record<number, string> = {
  [Material.Soil]: "#7a5134",
  [Material.Rock]: "#4b4f5c",
  [Material.Root]: "#a3763c",
  [Material.Crystal]: "#4fd1e0",
}
const PLAYER_COLORS = ["#ff8fab", "#8fd3ff"]
const MAX_INSTANCES = 16000

/** Всё выше слоя игрока срезается: стены в одну клетку не заслоняют червяка. */
function rebuild(meshes: THREE.InstancedMesh[], view: GameView, cut: number): void {
  const { size } = view.world
  const counts = meshes.map(() => 0)
  const matrix = new THREE.Matrix4()
  const solid = (x: number, y: number, z: number) => y <= cut && view.world.get(x, y, z) !== Material.Air
  for (let y = 0; y <= Math.min(cut, size.y - 1); y++)
    for (let z = 0; z < size.z; z++)
      for (let x = 0; x < size.x; x++) {
        const material = view.world.get(x, y, z)
        if (material === Material.Air) continue
        const exposed =
          !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y + 1, z) || !solid(x, y, z + 1) || !solid(x, y, z - 1)
        if (!exposed) continue
        const i = material - 1
        matrix.setPosition(x + 0.5, y + 0.5, z + 0.5)
        meshes[i].setMatrixAt(counts[i]++, matrix)
      }
  meshes.forEach((mesh, i) => {
    mesh.count = counts[i]
    mesh.instanceMatrix.needsUpdate = true
  })
}

function Voxels({ view, getCut }: { view: GameView; getCut: () => number }) {
  const group = useRef<THREE.Group>(null)
  const built = useRef("")
  useEffect(() => {
    built.current = ""
  }, [view])
  useFrame(() => {
    const cut = getCut()
    const key = `${view.world.version}:${cut}`
    if (!group.current || built.current === key) return
    built.current = key
    rebuild(group.current.children as THREE.InstancedMesh[], view, cut)
  })
  return (
    <group ref={group}>
      {Object.entries(MATERIAL_COLORS).map(([id, color]) => (
        <instancedMesh key={id} args={[undefined, undefined, MAX_INSTANCES]} frustumCulled={false}>
          <boxGeometry args={[0.98, 0.98, 0.98]} />
          <meshLambertMaterial color={color} />
        </instancedMesh>
      ))}
    </group>
  )
}

const position = (p: Vec3, lift = 0): [number, number, number] => [p.x, p.y + lift, p.z]

export function GreyboxScene({ view, camera }: VisualSceneProps) {
  const { level } = view
  const root = useRef<THREE.Group>(null)
  const frameRef = useRef<RenderFrame | null>(null)
  const cut = useRef(1)
  const focus = useMemo(() => new THREE.Vector3(level.spawns[0].x, 1, level.spawns[0].z), [level])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === "KeyQ") camera.setYaw(camera.getYaw() + Math.PI / 4)
      if (event.code === "KeyR") camera.setYaw(camera.getYaw() - Math.PI / 4)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [camera])

  useFrame((state, delta) => {
    const frame = view.frame()
    frameRef.current = frame
    const me = frame.players.find((p) => p.isLocal)
    const scene = root.current
    if (!me || !scene) return

    cut.current = Math.floor(me.y + 0.01)
    focus.lerp(new THREE.Vector3(me.x, me.y, me.z), Math.min(1, delta * 8))
    const yaw = camera.getYaw()
    state.camera.position.set(focus.x - Math.sin(yaw) * 4.5, focus.y + 10, focus.z - Math.cos(yaw) * 4.5)
    state.camera.lookAt(focus)

    const byName = (name: string) => scene.getObjectByName(name)
    const place = (name: string, p: Vec3 | undefined, lift = 0, yawValue?: number) => {
      const object = byName(name)
      if (!object) return
      object.visible = p !== undefined
      if (!p) return
      object.position.set(p.x, p.y + lift, p.z)
      if (yawValue !== undefined) object.rotation.y = yawValue
    }

    for (const slot of [0, 1]) {
      const player = frame.players.find((p) => p.slot === slot)
      place(`player-${slot}`, player, 0, player?.yaw)
      const body = byName(`player-${slot}`)
      if (body && player) body.scale.set(1, player.downed || !player.connected ? 0.4 : 1, 1)
    }
    for (const enemy of frame.enemies) place(enemy.id, enemy, 0.35, enemy.yaw)
    for (const item of frame.carryables) place(item.id, item, 0.25)

    const { objects } = frame
    for (const plate of level.plates) {
      const object = byName(plate.id)
      if (object) object.position.y = plate.position.y + (objects.pressedPlates.includes(plate.id) ? 0.01 : 0.1)
    }
    for (const lever of level.levers) {
      const object = byName(lever.id)
      if (object) object.rotation.z = objects.latched.includes(lever.id) ? -0.8 : 0.8
    }
    for (const crystal of level.crystals) {
      const object = byName(crystal.id)
      if (object) object.visible = !objects.collectedCrystals.includes(crystal.id)
    }
    const cocoon = byName("cocoon")
    if (cocoon) cocoon.rotation.y += delta * (0.4 + objects.cocoonProgress * 6)
  })

  return (
    <group ref={root}>
      <color attach="background" args={["#140f1f"]} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[10, 20, 5]} intensity={1.4} />
      <Voxels view={view} getCut={() => cut.current} />

      {[0, 1].map((slot) => (
        <group key={slot} name={`player-${slot}`} visible={false}>
          <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.26, 0.4, 4, 12]} />
            <meshLambertMaterial color={PLAYER_COLORS[slot]} />
          </mesh>
          <mesh position={[0, 0.4, 0.42]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
      {level.enemies.map((e) => (
        <mesh key={e.id} name={e.id}>
          <dodecahedronGeometry args={[0.4]} />
          <meshLambertMaterial color="#d7443e" />
        </mesh>
      ))}
      {level.carryables.map((c) => (
        <mesh key={c.id} name={c.id}>
          <sphereGeometry args={[0.25, 12, 12]} />
          <meshBasicMaterial color="#d8ff6a" />
        </mesh>
      ))}
      {level.plates.map((p) => (
        <mesh key={p.id} name={p.id} position={position(p.position, 0.1)}>
          <cylinderGeometry args={[0.6, 0.6, 0.12, 20]} />
          <meshLambertMaterial color="#e0b84a" />
        </mesh>
      ))}
      {level.levers.map((l) => (
        <group key={l.id} name={l.id} position={position(l.position)}>
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[0.15, 0.8, 0.15]} />
            <meshLambertMaterial color="#e0b84a" />
          </mesh>
        </group>
      ))}
      {level.sockets.map((s) => (
        <mesh key={s.id} position={position(s.position, 0.08)} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.4, 0.09, 8, 24]} />
          <meshBasicMaterial color="#d8ff6a" />
        </mesh>
      ))}
      {level.crystals.map((c) => (
        <mesh key={c.id} name={c.id} position={position(c.position, 0.45)}>
          <octahedronGeometry args={[0.25]} />
          <meshBasicMaterial color="#7df9ff" />
        </mesh>
      ))}
      {level.checkpoints.map((c) => (
        <mesh key={c.id} position={position(c.position, 0.03)} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.62, 24]} />
          <meshBasicMaterial color="#8d7bd8" />
        </mesh>
      ))}
      <mesh name="cocoon" position={position(level.cocoon.position, 0.8)}>
        <icosahedronGeometry args={[0.8, 1]} />
        <meshBasicMaterial color="#f4f1d0" wireframe />
      </mesh>
    </group>
  )
}
