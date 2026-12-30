import { isSolid, type Box, type VoxelWorld } from "./voxel"
import type { PlayerBody, SolidState } from "./types"

/** Фиксированный шаг симуляции: один InputFrame = один шаг. */
export const SIM_HZ = 30
export const SIM_DT = 1 / SIM_HZ

const EPSILON = 1e-4

export interface BodyShape {
  halfWidth: number
  height: number
}

export function overlapsBox(box: Box, x: number, y: number, z: number, shape: BodyShape): boolean {
  const { halfWidth: w, height: h } = shape
  return (
    x + w > box.x + EPSILON && x - w < box.x + box.w - EPSILON &&
    y + h > box.y + EPSILON && y < box.y + box.h - EPSILON &&
    z + w > box.z + EPSILON && z - w < box.z + box.d - EPSILON
  )
}

/** Первая твёрдая клетка, задевающая объём, которую принимает filter. */
export function touchesCell(
  world: VoxelWorld,
  x: number,
  y: number,
  z: number,
  shape: BodyShape,
  filter: (material: number) => boolean = isSolid,
): boolean {
  const { halfWidth: w, height: h } = shape
  for (let cy = Math.floor(y + EPSILON); cy <= Math.floor(y + h - EPSILON); cy++)
    for (let cz = Math.floor(z - w + EPSILON); cz <= Math.floor(z + w - EPSILON); cz++)
      for (let cx = Math.floor(x - w + EPSILON); cx <= Math.floor(x + w - EPSILON); cx++)
        if (filter(world.get(cx, cy, cz))) return true
  return false
}

export function overlapsSolid(world: VoxelWorld, x: number, y: number, z: number, shape: BodyShape): boolean {
  return touchesCell(world, x, y, z, shape) || world.boxes.some((box) => overlapsBox(box, x, y, z, shape))
}

type Axis = "x" | "y" | "z"

/** Сдвиг по одной оси с прижатием к препятствию (бисекция: одинаково работает
 * и для клеток, и для подвижных тел). |delta| < 1. true — упёрлись. */
export function moveAxis(world: VoxelWorld, body: { x: number; y: number; z: number }, axis: Axis, delta: number, shape: BodyShape): boolean {
  if (delta === 0) return false
  const start = body[axis]
  const free = (value: number) => {
    const p = { x: body.x, y: body.y, z: body.z }
    p[axis] = value
    return !overlapsSolid(world, p.x, p.y, p.z, shape)
  }
  if (free(start + delta)) {
    body[axis] = start + delta
    return false
  }
  let low = 0
  let high = 1
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2
    if (free(start + delta * mid)) low = mid
    else high = mid
  }
  body[axis] = start + delta * low
  return true
}

/** Помогает вписаться в тоннель шириной в клетку: если упёрлись, но лёгкий
 * сдвиг к центру клетки освобождает путь — делаем этот сдвиг. */
export function assistCorner(world: VoxelWorld, body: PlayerBody, axis: "x" | "z", delta: number, shape: BodyShape): void {
  const other = axis === "x" ? "z" : "x"
  const center = Math.floor(body[other]) + 0.5
  const offset = center - body[other]
  if (Math.abs(offset) < EPSILON) return
  const probe = { x: body.x, y: body.y, z: body.z }
  probe[axis] += delta
  probe[other] = center
  if (overlapsSolid(world, probe.x, probe.y, probe.z, shape)) return
  moveAxis(world, body, other, Math.sign(offset) * Math.min(Math.abs(offset), Math.abs(delta)), shape)
}

/** Тело едет на платформе, на которой стоит, и выталкивается наверх, если она
 * поднялась в него. solids уже сдвинуты на этот шаг. */
export function rideSolids(world: VoxelWorld, body: PlayerBody, solids: readonly SolidState[], shape: BodyShape): void {
  for (const solid of solids) {
    if (solid.vx === 0 && solid.vy === 0 && solid.vz === 0) continue
    const previousTop = solid.y - solid.vy * SIM_DT + solid.h
    const px = solid.x - solid.vx * SIM_DT
    const pz = solid.z - solid.vz * SIM_DT
    const above =
      body.x + shape.halfWidth > px && body.x - shape.halfWidth < px + solid.w &&
      body.z + shape.halfWidth > pz && body.z - shape.halfWidth < pz + solid.d
    if (!above || Math.abs(body.y - previousTop) > 0.12) continue
    moveAxis(world, body, "x", solid.vx * SIM_DT, shape)
    moveAxis(world, body, "z", solid.vz * SIM_DT, shape)
    body.y = solid.y + solid.h
    return
  }
}
