/** Интерактивные объекты уровня из примитивов в палитре visual/. */
import * as T from "three"
import type { LevelDefinition } from "@/shared/sim3d/level"
import type { SolidState, Vec3 } from "@/shared/sim3d/types"

const mat = (color: number, emissive = 0, extra: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, emissive, roughness: 0.6, ...extra })

function mesh(geometry: T.BufferGeometry, material: T.Material, at?: Vec3, lift = 0): T.Mesh {
  const object = new T.Mesh(geometry, material)
  if (at) object.position.set(at.x, at.y + lift, at.z)
  return object
}

function leaf(): T.Group {
  const group = new T.Group()
  const blade = mesh(new T.SphereGeometry(0.42, 14, 8), mat(0x7fc94a, 0x14300a))
  blade.scale.set(0.75, 0.14, 1.15)
  const vein = mesh(new T.CylinderGeometry(0.025, 0.025, 1.05, 6), mat(0x3f6b22))
  vein.rotation.x = Math.PI / 2
  vein.position.y = 0.06
  group.add(blade, vein)
  return group
}

function branch(): T.Group {
  const group = new T.Group()
  const bark = mat(0x7a4a2a)
  const trunk = mesh(new T.CylinderGeometry(0.14, 0.19, 2.2, 9), bark)
  trunk.rotation.x = Math.PI / 2
  const twig = mesh(new T.CylinderGeometry(0.05, 0.08, 0.7, 7), bark)
  twig.position.set(0.2, 0.2, 0.4)
  twig.rotation.z = -0.8
  group.add(trunk, twig)
  return group
}

function seed(): T.Group {
  const group = new T.Group()
  group.add(mesh(new T.IcosahedronGeometry(0.24, 1), mat(0xe8ff8a, 0x8ab82a)))
  group.add(new T.PointLight(0xd8ff6a, 6, 7))
  return group
}

export function createCarryable(id: string): T.Group {
  return id.startsWith("leaf") ? leaf() : id === "branch" ? branch() : seed()
}

/** Валун, паром или пучок давящих корней — по виду тела. */
export function createSolid(level: LevelDefinition, solid: SolidState): T.Group {
  const group = new T.Group()
  const mover = level.movers.find((m) => m.id === solid.id)
  const center = { x: solid.w / 2, y: solid.h / 2, z: solid.d / 2 }
  if (!mover) {
    const stone = mesh(new T.DodecahedronGeometry(0.62, 1), mat(0x9a8578, 0, { flatShading: true }), center)
    stone.scale.set(solid.w * 0.86, solid.h * 0.92, solid.d * 0.86)
    const moss = mesh(new T.SphereGeometry(0.3, 8, 6), mat(0x6f9a44), { ...center, y: solid.h - 0.08 })
    moss.scale.set(solid.w * 0.9, 0.25, solid.d * 0.7)
    group.add(stone, moss)
  } else if (mover.crush) {
    const bark = mat(0x6e3f2c)
    for (let z = 0; z < solid.d; z++) {
      const spike = mesh(new T.ConeGeometry(0.34, solid.h, 7), bark, { x: solid.w / 2, y: solid.h / 2, z: z + 0.5 })
      spike.rotation.z = Math.PI
      group.add(spike)
    }
  } else {
    group.add(mesh(new T.BoxGeometry(solid.w - 0.04, solid.h, solid.d - 0.04), mat(0xa9763f), center))
    for (let i = 0; i < solid.d; i++)
      group.add(mesh(new T.BoxGeometry(solid.w, 0.06, 0.08), mat(0x6e4a26), { x: solid.w / 2, y: solid.h, z: i + 0.5 }))
  }
  return group
}

export function createLevelProps(level: LevelDefinition) {
  const root = new T.Group()
  const byId = new Map<string, T.Object3D>()
  const add = (id: string, object: T.Object3D) => {
    byId.set(id, object)
    root.add(object)
    return object
  }

  for (const plate of level.plates) {
    const radius = plate.heavy ? 0.95 : 0.6
    const disc = mesh(new T.CylinderGeometry(radius, radius + 0.06, 0.12, 24), mat(plate.heavy ? 0xd9863a : 0xe0b84a, 0x2a1c04), plate.position, 0.08)
    for (let i = 0; i < (plate.heavy ? 2 : 1); i++)
      disc.add(mesh(new T.TorusGeometry(0.18, 0.035, 6, 18).rotateX(Math.PI / 2), mat(0xfff0b0, 0x665010), { x: plate.heavy ? i * 0.5 - 0.25 : 0, y: 0.07, z: 0 }))
    add(plate.id, disc)
  }
  for (const lever of level.levers) {
    const group = new T.Group()
    group.position.set(lever.position.x, lever.position.y, lever.position.z)
    group.add(mesh(new T.CylinderGeometry(0.22, 0.28, 0.16, 12), mat(0x5a4a70), { x: 0, y: 0.08, z: 0 }))
    const arm = new T.Group()
    arm.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.7, 8), mat(0xcaa66a), { x: 0, y: 0.35, z: 0 }))
    arm.add(mesh(new T.SphereGeometry(0.14, 10, 8), mat(0xff6943, 0x50180a), { x: 0, y: 0.72, z: 0 }))
    group.add(arm)
    add(lever.id, group)
    byId.set(`${lever.id}:arm`, arm)
  }
  for (const socket of level.sockets) {
    add(socket.id, mesh(new T.TorusGeometry(0.5, 0.07, 8, 28).rotateX(Math.PI / 2), mat(0xd8ff6a, 0x6a8a1a), socket.position, 0.08))
  }
  for (const crystal of level.crystals) {
    const gem = mesh(new T.OctahedronGeometry(0.24), mat(0x8dfbff, 0x2aa6b8), crystal.position, 0.45)
    add(crystal.id, gem)
  }
  for (const checkpoint of level.checkpoints) {
    add(checkpoint.id, mesh(new T.TorusGeometry(0.62, 0.045, 6, 30).rotateX(Math.PI / 2), mat(0x8d7bd8, 0x2a1f66), checkpoint.position, 0.04))
  }
  const sapGeometry = new T.PlaneGeometry(1, 1, 8, 8).rotateX(-Math.PI / 2)
  const sap = mat(level.id === "anthill" ? 0x2f86c4 : 0xd98a1f, level.id === "anthill" ? 0x0a2f55 : 0x5a2c00, { roughness: 0.15, transparent: true, opacity: 0.9 })
  for (const hazard of level.hazards) {
    const surface = new T.Mesh(sapGeometry, sap)
    surface.position.set((hazard.min.x + hazard.max.x) / 2, 0.22, (hazard.min.z + hazard.max.z) / 2)
    surface.scale.set(hazard.max.x - hazard.min.x, 1, hazard.max.z - hazard.min.z)
    root.add(surface)
  }
  return { root, byId }
}

/** Фронт обвала: стена из камней, растянутая по ширине тоннеля. */
export function createRubble(): T.Group {
  const group = new T.Group()
  const geometry = new T.DodecahedronGeometry(0.55)
  const material = mat(0x6a4658, 0x1a0610, { flatShading: true })
  for (let i = 0; i < 28; i++) {
    const stone = mesh(geometry, material)
    stone.position.set(-Math.abs(Math.sin(i * 12.9)) * 1.4, 1 + (i % 4) * 0.55, 13.6 + (i % 7) * 0.8)
    stone.scale.setScalar(0.7 + Math.abs(Math.sin(i * 4.1)) * 0.6)
    group.add(stone)
  }
  group.add(new T.PointLight(0xff5a3a, 8, 8))
  group.children[group.children.length - 1].position.set(0.5, 2, 15.5)
  return group
}
