import { assistCorner, moveAxis, rideSolids, SIM_DT, touchesCell, overlapsBox, type BodyShape } from "./physics"
import { BUTTON_INTERACT, type Form, type InputFrame, type PlayerBody, type SolidState, type Vec3 } from "./types"
import { isSolid, Material, type VoxelWorld } from "./voxel"

const GRAVITY = 18
const MAX_FALL = 11
const CARRY_MULTIPLIER = 0.65
const PULL_SPEED = 11

export interface StepEnv {
  world: VoxelWorld
  solids: readonly SolidState[]
  /** Замершие напарники: по ним можно взобраться. */
  supports: readonly Vec3[]
}

/** Всё, чем формы отличаются друг от друга. Новая форма = новая запись здесь. */
export interface FormController {
  shape: BodyShape
  speed: number
  /** 0 — не лазает. */
  climbSpeed: number
  /** Начальная скорость прыжка, 0 — не прыгает. */
  jump: number
  swims: boolean
  canDig: boolean
  tongueRange: number
}

const worm: FormController = { shape: { halfWidth: 0.34, height: 0.62 }, speed: 3.6, climbSpeed: 2.6, jump: 0, swims: false, canDig: true, tongueRange: 0 }

export const CONTROLLERS: Partial<Record<Form, FormController>> = {
  worm,
  ant: { shape: { halfWidth: 0.32, height: 0.6 }, speed: 4.4, climbSpeed: 3.8, jump: 6.8, swims: false, canDig: false, tongueRange: 0 },
  frog: { shape: { halfWidth: 0.34, height: 0.62 }, speed: 3.8, climbSpeed: 0, jump: 11, swims: true, canDig: false, tongueRange: 7 },
}

export function getController(form: Form): FormController {
  return CONTROLLERS[form] ?? worm
}

const climbable = (material: number) => isSolid(material) && material !== Material.Slick

function canClimb(env: StepEnv, body: PlayerBody, shape: BodyShape): boolean {
  const y = body.y + 0.05
  for (const [dx, dz] of [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
    if (touchesCell(env.world, body.x + dx, y, body.z + dz, shape, climbable)) return true
    if (env.world.boxes.some((box) => overlapsBox(box, body.x + dx, y, body.z + dz, shape))) return true
  }
  return env.supports.some((s) => Math.hypot(s.x - body.x, s.z - body.z) <= 1.45 && Math.abs(body.y - s.y) <= 3.3)
}

/**
 * Один шаг тела. Общий для сервера и prediction: мутирует body и обязан быть
 * детерминированным. env.world.boxes должны соответствовать env.solids.
 */
export function stepBody(body: PlayerBody, input: InputFrame, env: StepEnv): void {
  const form = getController(body.form)
  const { shape } = form
  const { world } = env
  rideSolids(world, body, env.solids, shape)

  if (body.pullFor > 0) {
    body.pullFor = Math.max(0, body.pullFor - SIM_DT)
    const dx = body.pullX - body.x
    const dy = body.pullY - body.y
    const dz = body.pullZ - body.z
    const distance = Math.hypot(dx, dy, dz)
    if (distance < 0.4 || body.downed) body.pullFor = 0
    else {
      const step = Math.min(distance, PULL_SPEED * SIM_DT) / distance
      moveAxis(world, body, "y", dy * step, shape)
      moveAxis(world, body, "x", dx * step, shape)
      moveAxis(world, body, "z", dz * step, shape)
      body.vy = 0
      body.grounded = false
      return
    }
  }

  const wasSwimming = body.swimming
  body.swimming = form.swims && touchesCell(world, body.x, body.y + 0.1, body.z, shape, (m) => m === Material.Water)
  body.bracing = !body.downed && !body.carrying && body.grounded && (input.buttons & BUTTON_INTERACT) !== 0

  const still = body.downed || body.bracing
  const multiplier = body.carrying ? CARRY_MULTIPLIER : 1
  let mx = still ? 0 : input.mx
  let mz = still ? 0 : input.mz
  const my = still ? 0 : input.my
  const length = Math.hypot(mx, mz)
  if (length > 1) {
    mx /= length
    mz /= length
  }
  if (length > 0.01) body.yaw = Math.atan2(mx, mz)

  const dx = mx * form.speed * multiplier * SIM_DT
  const dz = mz * form.speed * multiplier * SIM_DT
  if (moveAxis(world, body, "x", dx, shape)) assistCorner(world, body, "x", dx, shape)
  if (moveAxis(world, body, "z", dz, shape)) assistCorner(world, body, "z", dz, shape)

  body.climbing = form.climbSpeed > 0 && my !== 0 && canClimb(env, body, shape)
  if (body.climbing) body.vy = my * form.climbSpeed * multiplier
  else if (body.swimming) body.vy = my !== 0 ? my * 3.2 : Math.max(body.vy - 4 * SIM_DT, -0.8)
  else {
    // Всплывая у берега, лягушка выпрыгивает из воды.
    if (wasSwimming && my > 0) body.vy = form.jump * 0.7
    if (my > 0 && body.grounded && form.jump > 0) body.vy = body.carrying ? form.jump * 0.75 : form.jump
    body.vy = Math.max(body.vy - GRAVITY * SIM_DT, -MAX_FALL)
  }

  const falling = body.vy <= 0
  const blocked = moveAxis(world, body, "y", body.vy * SIM_DT, shape)
  body.grounded = blocked && falling
  if (blocked) body.vy = 0
}
