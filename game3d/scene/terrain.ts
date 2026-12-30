/** Воксельный мир и декор вокруг игрока. Меши только читают GameView. */
import * as T from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { Material } from "@/shared/sim3d/voxel"
import type { GameView } from "../contracts/visual"

export interface Palette {
  background: number
  fog: number
  sky: number
  ground: number
  soil: number
  rock: number
  decor: [number, number, number]
}

export const PALETTES: Record<string, Palette> = {
  roots: { background: 0x1d1230, fog: 0x2e1b45, sky: 0xffeac7, ground: 0x7a5bc0, soil: 0x8a5a3c, rock: 0x4d3a5e, decor: [0xff6943, 0x66fff3, 0xffd39b] },
  anthill: { background: 0x8fc7d8, fog: 0xa9d6c9, sky: 0xfff7df, ground: 0x5f8a4a, soil: 0xa8794a, rock: 0x6d7a55, decor: [0xffd94a, 0x6fbf4f, 0xff8fb4] },
  pond: { background: 0x16313c, fog: 0x1f4a50, sky: 0xd8fff0, ground: 0x2c6e62, soil: 0x5d7a4a, rock: 0x3d5a63, decor: [0xf49ac1, 0x57c785, 0xfff1a8] },
}

const RANGE_X = 26
const MAX_PER_MATERIAL = 14000
const MAX_DECOR = 700

/** Детерминированный «шум» по клетке: цвет и декор не мигают при перестройке. */
const noise = (x: number, y: number, z: number) => {
  const h = Math.imul(x * 374761393 + y * 668265263 + z * 2147483647, 1274126177)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

export function createTerrain(view: GameView, palette: Palette) {
  const root = new T.Group()
  const box = new RoundedBoxGeometry(1.01, 1.01, 1.01, 1, 0.09)
  const solid = (color: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: 0.9, ...extra })
  const materials: [number, T.MeshStandardMaterial][] = [
    [Material.Soil, solid(palette.soil)],
    [Material.Rock, solid(palette.rock)],
    [Material.Root, solid(0x9a6a3a, { roughness: 0.7 })],
    [Material.Crystal, solid(0x4fd1e0, { emissive: 0x14606c, roughness: 0.25 })],
    [Material.Slick, solid(0xb9c4e6, { roughness: 0.15, metalness: 0.35 })],
    [Material.Water, solid(0x2f9fd0, { transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false })],
    [Material.Clay, solid(0xc4623f)],
    [Material.Plank, solid(0x7fae46)],
  ]
  const meshes = new Map<number, T.InstancedMesh>()
  for (const [id, material] of materials) {
    const mesh = new T.InstancedMesh(box, material, MAX_PER_MATERIAL)
    mesh.frustumCulled = false
    meshes.set(id, mesh)
    root.add(mesh)
  }

  const stem = new T.CylinderGeometry(0.035, 0.06, 0.3, 6)
  const cap = new T.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
  const gem = new T.ConeGeometry(0.09, 0.45, 5)
  const tuft = new T.ConeGeometry(0.05, 0.28, 4)
  const decorMesh = (geometry: T.BufferGeometry, color: number, emissive = 0) => {
    const mesh = new T.InstancedMesh(geometry, solid(color, { emissive }), MAX_DECOR)
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const [first, second, third] = palette.decor
  const decor = { stem: decorMesh(stem, third), cap: decorMesh(cap, first, 0x301008), gem: decorMesh(gem, second, 0x123b44), tuft: decorMesh(tuft, second) }

  const dummy = new T.Object3D()
  const color = new T.Color()
  let built = ""

  /** Клетки выше игрока прячем только со стороны камеры: дальние стены
   * остаются высокими, ближние не заслоняют. */
  function rebuild(px: number, py: number, pz: number, forwardX: number, forwardZ: number): void {
    const key = `${view.world.version}:${Math.floor(px)}:${py}:${Math.floor(pz)}:${forwardX.toFixed(1)}:${forwardZ.toFixed(1)}`
    if (key === built) return
    built = key
    const { size } = view.world
    const x0 = Math.max(0, Math.floor(px) - RANGE_X)
    const x1 = Math.min(size.x - 1, Math.floor(px) + RANGE_X)
    const top = (x: number, z: number) => ((x + 0.5 - px) * forwardX + (z + 0.5 - pz) * forwardZ > 2.4 ? py + 2 : py)
    const shown = (x: number, y: number, z: number) => {
      const m = view.world.get(x, y, z)
      return m !== Material.Air && m !== Material.Water && y <= top(x, z)
    }
    const counts = new Map<number, number>()
    const decorCount = { stem: 0, cap: 0, gem: 0, tuft: 0 }
    const place = (name: keyof typeof decor, x: number, y: number, z: number, scale: number, tilt: number) => {
      if (decorCount[name] >= MAX_DECOR) return
      dummy.position.set(x, y, z)
      dummy.scale.setScalar(scale)
      dummy.rotation.set(tilt, tilt * 5, tilt * 0.6)
      dummy.updateMatrix()
      decor[name].setMatrixAt(decorCount[name]++, dummy.matrix)
    }

    for (let y = 0; y < size.y; y++)
      for (let z = 0; z < size.z; z++)
        for (let x = x0; x <= x1; x++) {
          const id = view.world.get(x, y, z)
          if (id === Material.Air || y > top(x, z)) continue
          if (
            shown(x + 1, y, z) && shown(x - 1, y, z) && shown(x, y + 1, z) && shown(x, y - 1, z) && shown(x, y, z + 1) && shown(x, y, z - 1)
          ) continue
          if (id === Material.Water && view.world.get(x, y + 1, z) === Material.Water && y + 1 <= top(x, z)) continue
          const mesh = meshes.get(id)!
          const n = counts.get(id) ?? 0
          if (n >= MAX_PER_MATERIAL) continue
          dummy.position.set(x + 0.5, y + 0.5, z + 0.5)
          dummy.rotation.set(0, 0, 0)
          dummy.scale.setScalar(1)
          dummy.updateMatrix()
          mesh.setMatrixAt(n, dummy.matrix)
          mesh.setColorAt(n, color.setScalar(0.82 + noise(x, y, z) * 0.3))
          counts.set(id, n + 1)

          // Декор — на полу у стен, чтобы не мешать читать проходы.
          if (id === Material.Water || view.world.get(x, y + 1, z) !== Material.Air || y + 1 > py) continue
          const byWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => view.world.get(x + dx, y + 1, z + dz) !== Material.Air)
          const roll = noise(x + 7, y, z + 3)
          const ox = x + 0.25 + noise(x, y + 9, z) * 0.5
          const oz = z + 0.25 + noise(x + 9, y, z) * 0.5
          const scale = 0.6 + noise(x, y, z + 11) * 0.8
          if (byWall && roll < 0.12) {
            place("stem", ox, y + 1 + 0.15 * scale, oz, scale, 0)
            place("cap", ox, y + 1 + 0.29 * scale, oz, scale, 0)
          } else if (byWall && roll < 0.19) place("gem", ox, y + 1 + 0.18 * scale, oz, scale, roll - 0.15)
          else if (roll > 0.88) place("tuft", ox, y + 1 + 0.12 * scale, oz, scale, roll - 0.94)
        }

    for (const [id, mesh] of meshes) {
      mesh.count = counts.get(id) ?? 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    for (const name of Object.keys(decor) as (keyof typeof decor)[]) {
      decor[name].count = decorCount[name]
      decor[name].instanceMatrix.needsUpdate = true
    }
  }

  return { root, rebuild }
}
