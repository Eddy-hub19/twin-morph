import { assistCorner, moveAxis, overlapsSolid, SIM_DT, type FormController } from "./physics"
import type { InputFrame, PlayerBody } from "./types"
import type { VoxelWorld } from "./voxel"

const SPEED = 3.6
const CLIMB_SPEED = 2.6
const GRAVITY = 18
const MAX_FALL = 11
const CARRY_MULTIPLIER = 0.65
const SHAPE = { halfWidth: 0.34, height: 0.62 }

/** Стоит ли червяк вплотную к стене (любой из четырёх сторон). */
function touchingWall(world: VoxelWorld, body: PlayerBody): boolean {
  const r = 0.12
  return (
    overlapsSolid(world, body.x + r, body.y + 0.05, body.z, SHAPE) ||
    overlapsSolid(world, body.x - r, body.y + 0.05, body.z, SHAPE) ||
    overlapsSolid(world, body.x, body.y + 0.05, body.z + r, SHAPE) ||
    overlapsSolid(world, body.x, body.y + 0.05, body.z - r, SHAPE)
  )
}

/** Червяк: ползает, цепляется за стены и лезет по ним, не прыгает. */
export const wormController: FormController = {
  shape: SHAPE,
  speed: SPEED,
  step(body: PlayerBody, input: InputFrame, world: VoxelWorld): void {
    if (body.downed) {
      body.climbing = false
      body.vy = Math.max(body.vy - GRAVITY * SIM_DT, -MAX_FALL)
      if (moveAxis(world, body, "y", body.vy * SIM_DT, SHAPE)) body.vy = 0
      return
    }

    const multiplier = body.carrying ? CARRY_MULTIPLIER : 1
    let mx = input.mx
    let mz = input.mz
    const length = Math.hypot(mx, mz)
    if (length > 1) {
      mx /= length
      mz /= length
    }
    if (length > 0.01) body.yaw = Math.atan2(mx, mz)

    const dx = mx * SPEED * multiplier * SIM_DT
    const dz = mz * SPEED * multiplier * SIM_DT
    if (moveAxis(world, body, "x", dx, SHAPE)) assistCorner(world, body, "x", dx, SHAPE)
    if (moveAxis(world, body, "z", dz, SHAPE)) assistCorner(world, body, "z", dz, SHAPE)

    body.climbing = input.my !== 0 && touchingWall(world, body)
    if (body.climbing) {
      body.vy = input.my * CLIMB_SPEED * multiplier
    } else {
      body.vy = Math.max(body.vy - GRAVITY * SIM_DT, -MAX_FALL)
    }

    const falling = body.vy <= 0
    const blocked = moveAxis(world, body, "y", body.vy * SIM_DT, SHAPE)
    body.grounded = blocked && falling
    if (blocked) body.vy = 0
  },
}
