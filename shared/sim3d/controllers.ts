import { assistCorner, moveAxis, rideSolids, SIM_DT, touchesCell, overlapsBox, type BodyShape } from "./physics"
import { BUTTON_DIG, BUTTON_INTERACT, type Form, type InputFrame, type PlayerBody, type SolidState, type Vec3 } from "./types"
import { isSolid, Material, type VoxelWorld } from "./voxel"
import type { Current, LevelDefinition } from "./level"

const GRAVITY = 18
const MAX_FALL = 11
const CARRY_MULTIPLIER = 0.65
const PULL_SPEED = 11
const DASH_SECONDS = 0.3
const DASH_COOLDOWN = 1
const DASH_MULTIPLIER = 2.8
/** Замерший выше по течению напарник прикрывает в этом радиусе. */
const SHELTER_RADIUS = 2.5
/** Краб идёт прямо вот с такой долей боковой скорости. */
const CRAB_FORWARD = 0.35
const CRAB_TURN = 7

export interface StepEnv {
  world: VoxelWorld
  solids: readonly SolidState[]
  /** Замершие напарники: по ним можно взобраться. */
  supports: readonly Vec3[]
  /** Действующие течения. */
  currents?: readonly Current[]
}

export function activeCurrents(level: LevelDefinition, flows: readonly string[]): Current[] {
  return (level.currents ?? []).filter((c) => flows.includes(c.id))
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
  /** Плавает во всех трёх измерениях, на суше почти беспомощна. */
  swims3d?: boolean
  dashes?: boolean
  /** Быстр боком и медлен вперёд; с клешнями (способность) смотрит вперёд. */
  sideways?: boolean
  /** Множитель скорости с ношей. */
  carry?: number
}

const worm: FormController = { shape: { halfWidth: 0.34, height: 0.62 }, speed: 3.6, climbSpeed: 2.6, jump: 0, swims: false, canDig: true, tongueRange: 0 }

export const CONTROLLERS: Partial<Record<Form, FormController>> = {
  worm,
  ant: { shape: { halfWidth: 0.32, height: 0.6 }, speed: 4.4, climbSpeed: 3.8, jump: 6.8, swims: false, canDig: false, tongueRange: 0 },
  frog: { shape: { halfWidth: 0.34, height: 0.62 }, speed: 3.8, climbSpeed: 0, jump: 11, swims: true, canDig: false, tongueRange: 7 },
  fish: { shape: { halfWidth: 0.32, height: 0.55 }, speed: 3.6, climbSpeed: 0, jump: 5, swims: true, canDig: false, tongueRange: 0, swims3d: true, dashes: true },
  crab: { shape: { halfWidth: 0.36, height: 0.5 }, speed: 4.2, climbSpeed: 0, jump: 7, swims: false, canDig: true, tongueRange: 0, sideways: true, carry: 0.85 },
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
  const clinging = body.swimming && [[0.15, 0, 0], [-0.15, 0, 0], [0, 0, 0.15], [0, 0, -0.15], [0, -0.2, 0]].some(
    ([ox, oy, oz]) => touchesCell(world, body.x + ox, body.y + oy, body.z + oz, shape),
  )
  body.bracing = !body.downed && !body.carrying && (body.grounded || clinging) && (input.buttons & BUTTON_INTERACT) !== 0

  body.dashFor = Math.max(0, body.dashFor - SIM_DT)
  body.dashCooldown = Math.max(0, body.dashCooldown - SIM_DT)
  const still = body.downed || body.bracing
  const multiplier = body.carrying ? (form.carry ?? CARRY_MULTIPLIER) : 1
  let mx = still ? 0 : input.mx
  let mz = still ? 0 : input.mz
  const my = still ? 0 : input.my
  const length = Math.hypot(mx, mz)
  if (length > 1) {
    mx /= length
    mz /= length
  }
  const wading = form.sideways === true && touchesCell(world, body.x, body.y + 0.1, body.z, shape, (m) => m === Material.Water)
  let gait = 1
  if (length > 0.01) {
    const heading = Math.atan2(mx, mz)
    if (form.sideways) {
      // Панцирь разворачивается боком к ходу; с клешнями — лицом.
      const clawing = (input.buttons & BUTTON_DIG) !== 0
      const turnTo = (target: number) => Math.atan2(Math.sin(target - body.yaw), Math.cos(target - body.yaw))
      const left = turnTo(heading + Math.PI / 2)
      const right = turnTo(heading - Math.PI / 2)
      const delta = clawing ? turnTo(heading) : Math.abs(left) <= Math.abs(right) ? left : right
      body.yaw += Math.sign(delta) * Math.min(Math.abs(delta), CRAB_TURN * SIM_DT)
      gait = CRAB_FORWARD + (1 - CRAB_FORWARD) * Math.abs(Math.sin(heading - body.yaw))
    } else body.yaw = heading
  }

  if (form.dashes && !still && !body.carrying && body.swimming && body.dashCooldown <= 0 && input.buttons & BUTTON_DIG) {
    body.dashFor = DASH_SECONDS
    body.dashCooldown = DASH_COOLDOWN
  }
  let speed = form.speed * multiplier * gait * (wading ? 0.8 : 1)
  if (form.swims3d && !body.swimming) speed *= 0.35
  if (body.dashFor > 0) {
    speed *= DASH_MULTIPLIER
    if (length <= 0.01 && my === 0) {
      mx = Math.sin(body.yaw)
      mz = Math.cos(body.yaw)
    }
  }

  let driftX = 0
  let driftY = 0
  let driftZ = 0
  if ((body.swimming || wading) && !body.bracing && body.dashFor <= 0) {
    for (const current of env.currents ?? []) {
      const { min, max, flow } = current
      if (body.x < min.x || body.x > max.x || body.y < min.y || body.y > max.y || body.z < min.z || body.z > max.z) continue
      const sheltered = env.supports.some((s) => {
        const ox = s.x - body.x
        const oy = s.y - body.y
        const oz = s.z - body.z
        return Math.hypot(ox, oy, oz) <= SHELTER_RADIUS && ox * flow.x + oy * flow.y + oz * flow.z < 0
      })
      if (sheltered) continue
      driftX += flow.x
      driftY += flow.y
      driftZ += flow.z
    }
  }

  const dx = (mx * speed + driftX) * SIM_DT
  const dz = (mz * speed + driftZ) * SIM_DT
  if (moveAxis(world, body, "x", dx, shape)) assistCorner(world, body, "x", dx, shape)
  if (moveAxis(world, body, "z", dz, shape)) assistCorner(world, body, "z", dz, shape)

  body.climbing = form.climbSpeed > 0 && my !== 0 && canClimb(env, body, shape)
  if (body.climbing) body.vy = my * form.climbSpeed * multiplier
  else if (form.swims3d && body.swimming) body.vy = body.bracing ? 0 : my * speed + driftY
  else if (body.swimming) body.vy = body.bracing ? 0 : (my !== 0 ? my * 3.2 : Math.max(body.vy - 4 * SIM_DT, -0.8)) + driftY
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
