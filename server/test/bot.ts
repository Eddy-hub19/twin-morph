/** Бот-игрок для тестов: ходит только обычным вводом, без телепортов. */
import { getController } from "../../shared/sim3d/controllers"
import { SIM_DT } from "../../shared/sim3d/physics"
import { BUTTON_DIG, BUTTON_INTERACT, type InputFrame, type MatchSnapshot, type Vec3 } from "../../shared/sim3d/types"
import { isSolid, Material, type VoxelWorld } from "../../shared/sim3d/voxel"

export interface Order {
  /** Идти по кратчайшему пути по полу. */
  goto?: Vec3
  /** Идти напрямую (по платформам, по воздуху, толкая валун). */
  steer?: Vec3
  buttons?: number
  my?: number
}

export const INTERACT = BUTTON_INTERACT
export const ABILITY = BUTTON_DIG

const diggable = (material: number) => material === Material.Soil || material === Material.Clay

/** Следующая клетка пути на уровне ног: свободно или можно прорыть. */
function nextStep(world: VoxelWorld, from: Vec3, to: Vec3, canDig: boolean): Vec3 | null {
  const y = Math.floor(from.y + 0.1)
  const key = (x: number, z: number) => x + world.size.x * z
  const start = [Math.floor(from.x), Math.floor(from.z)]
  const goal = [Math.floor(to.x), Math.floor(to.z)]
  if (start[0] === goal[0] && start[1] === goal[1]) return to
  // Поиск от цели к старту: первый же сосед старта — следующий шаг.
  const queue = [goal]
  const seen = new Set([key(goal[0], goal[1])])
  for (let head = 0; head < queue.length; head++) {
    const [x, z] = queue[head]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const nz = z + dz
      if (nx === start[0] && nz === start[1]) return { x: x + 0.5, y, z: z + 0.5 }
      const material = world.get(nx, y, nz)
      if (seen.has(key(nx, nz)) || (isSolid(material) && !(canDig && diggable(material)))) continue
      // Под ногами должна быть опора: клетка или подвижное тело (не вода и не провал).
      const supported =
        isSolid(world.get(nx, y - 1, nz)) ||
        world.boxes.some((b) => nx + 0.5 > b.x && nx + 0.5 < b.x + b.w && nz + 0.5 > b.z && nz + 0.5 < b.z + b.d && Math.abs(b.y + b.h - y) < 0.3)
      if (!supported) continue
      seen.add(key(nx, nz))
      queue.push([nx, nz])
    }
  }
  return null
}

export function botInput(world: VoxelWorld, snapshot: MatchSnapshot, playerId: string, order: Order, seq: number): InputFrame {
  const me = snapshot.players.find((p) => p.id === playerId)!
  const form = getController(me.form)
  const frame: InputFrame = { seq, mx: 0, my: order.my ?? 0, mz: 0, buttons: order.buttons ?? 0 }
  const canDig = form.canDig && !me.carrying
  const step = order.steer ?? (order.goto ? nextStep(world, me, order.goto, canDig) : null)
  if (me.downed || !step) return frame
  const dx = step.x - me.x
  const dz = step.z - me.z
  const distance = Math.hypot(dx, dz)
  if (distance <= 0.08) return frame
  const scale = Math.min(1, distance / (form.speed * SIM_DT)) / distance
  frame.mx = dx * scale
  frame.mz = dz * scale
  if (order.goto && canDig) {
    const y = Math.floor(me.y + 0.1)
    const ahead = world.get(Math.floor(me.x + (dx / distance) * 0.6), y, Math.floor(me.z + (dz / distance) * 0.6))
    if (diggable(ahead) || diggable(world.get(Math.floor(step.x), y, Math.floor(step.z)))) frame.buttons |= BUTTON_DIG
  }
  return frame
}
