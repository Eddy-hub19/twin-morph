import { Material, type VoxelWorld } from "./voxel"
import type { InputFrame, PlayerBody } from "./types"

/** Фиксированный шаг симуляции: один InputFrame = один шаг. */
export const SIM_HZ = 30
export const SIM_DT = 1 / SIM_HZ

const EPSILON = 1e-4

export interface BodyShape {
  halfWidth: number
  height: number
}

export interface FormController {
  shape: BodyShape
  speed: number
  /** Один шаг движения. Мутирует body; обязан быть детерминированным. */
  step(body: PlayerBody, input: InputFrame, world: VoxelWorld): void
}

export function overlapsSolid(world: VoxelWorld, x: number, y: number, z: number, shape: BodyShape): boolean {
  const { halfWidth: w, height: h } = shape
  for (let cy = Math.floor(y + EPSILON); cy <= Math.floor(y + h - EPSILON); cy++)
    for (let cz = Math.floor(z - w + EPSILON); cz <= Math.floor(z + w - EPSILON); cz++)
      for (let cx = Math.floor(x - w + EPSILON); cx <= Math.floor(x + w - EPSILON); cx++)
        if (world.get(cx, cy, cz) !== Material.Air) return true
  return false
}

type Axis = "x" | "y" | "z"

/** Сдвиг по одной оси с прижатием вплотную к препятствию. |delta| < 1. */
export function moveAxis(world: VoxelWorld, body: { x: number; y: number; z: number }, axis: Axis, delta: number, shape: BodyShape): boolean {
  if (delta === 0) return false
  const next = { x: body.x, y: body.y, z: body.z }
  next[axis] += delta
  if (!overlapsSolid(world, next.x, next.y, next.z, shape)) {
    body[axis] = next[axis]
    return false
  }
  const back = axis === "y" ? 0 : shape.halfWidth
  const front = axis === "y" ? shape.height : shape.halfWidth
  const snapped = delta > 0 ? Math.floor(next[axis] + front) - front : Math.floor(next[axis] - back) + 1 + back
  next[axis] = snapped
  if (!overlapsSolid(world, next.x, next.y, next.z, shape)) body[axis] = snapped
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
