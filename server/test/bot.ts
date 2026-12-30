/** Бот-игрок для тестов: ходит только обычным вводом, без телепортов. */
import { BUTTON_DIG, BUTTON_INTERACT, type InputFrame, type MatchSnapshot, type Vec3 } from "../../shared/sim3d/types"
import { SIM_DT } from "../../shared/sim3d/physics"
import { Material, type VoxelWorld } from "../../shared/sim3d/voxel"

export interface Order {
  goto?: Vec3
  buttons?: number
  my?: number
}

/** Следующая клетка на кратчайшем пути по полу (y=1): воздух или земля. */
function nextStep(world: VoxelWorld, from: Vec3, to: Vec3, canDig: boolean): Vec3 | null {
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
      if (nx === start[0] && nz === start[1]) return { x: x + 0.5, y: 1, z: z + 0.5 }
      const material = world.get(nx, 1, nz)
      if (seen.has(key(nx, nz)) || (material !== Material.Air && !(canDig && material === Material.Soil))) continue
      seen.add(key(nx, nz))
      queue.push([nx, nz])
    }
  }
  return null
}

export function botInput(world: VoxelWorld, snapshot: MatchSnapshot, playerId: string, order: Order, seq: number): InputFrame {
  const me = snapshot.players.find((p) => p.id === playerId)!
  const frame: InputFrame = { seq, mx: 0, my: order.my ?? 0, mz: 0, buttons: order.buttons ?? 0 }
  if (!order.goto || me.downed) return frame
  const step = nextStep(world, me, order.goto, !me.carrying)
  if (!step) return frame
  const dx = step.x - me.x
  const dz = step.z - me.z
  const distance = Math.hypot(dx, dz)
  if (distance > 0.08) {
    const scale = Math.min(1, distance / (3.6 * SIM_DT)) / distance
    frame.mx = dx * scale
    frame.mz = dz * scale
    const ahead = world.get(Math.floor(me.x + (dx / distance) * 0.6), 1, Math.floor(me.z + (dz / distance) * 0.6))
    const beside = world.get(Math.floor(step.x), 1, Math.floor(step.z))
    if (ahead === Material.Soil || beside === Material.Soil) frame.buttons |= BUTTON_DIG
  }
  return frame
}

export const INTERACT = BUTTON_INTERACT
