/** Персонажи и враги: модели Codex (visual/) в координатах симуляции. */
import * as T from "three"
import { createAnt } from "@/visual/creatures/ant"
import { createBeetle } from "@/visual/creatures/beetle"
import { createFrog } from "@/visual/creatures/frog"
import type { CreatureState } from "@/visual/creatures/types"
import { worm, type Pose } from "@/visual/worm"
import type { Form } from "@/shared/sim3d/types"
import type { RenderPlayer } from "../contracts/visual"

export const PLAYER_COLORS = [0xff9262, 0x42c9ce]
/** Червь Codex длиной ~2.8 — вписываем в хитбокс 0.68. */
const WORM_SCALE = 0.5

export interface Actor {
  root: T.Group
  form: Form
  update(player: RenderPlayer, time: number, dt: number, morph: number): void
  dispose(): void
}

export function disposeTree(root: T.Object3D): void {
  const resources = new Set<{ dispose(): void }>()
  root.traverse((item) => {
    if (!(item instanceof T.Mesh || item instanceof T.Line || item instanceof T.Points)) return
    resources.add(item.geometry)
    for (const material of [item.material].flat()) resources.add(material)
    if (item instanceof T.InstancedMesh) resources.add(item)
  })
  resources.forEach((resource) => resource.dispose())
}

function creatureState(player: RenderPlayer): CreatureState {
  if (player.downed || !player.connected) return "downed"
  if (player.bracing) return "brace"
  if (player.swimming) return "swim"
  if (player.climbing) return "climb"
  if (!player.grounded && Math.abs(player.vy) > 2) return "jump"
  if (player.carrying) return "carry"
  return player.speed > 0.3 ? "move" : "idle"
}

export function createActor(form: Form, slot: 0 | 1): Actor {
  const root = new T.Group()
  const color = PLAYER_COLORS[slot]

  // Формы после лягушки ещё не имеют моделей и уровней; червь — для всех прочих.
  if (form === "ant" || form === "frog") {
    const model = form === "ant" ? createAnt(color) : createFrog(color)
    root.add(model.root)
    return {
      root,
      form,
      update(player, time, dt) {
        model.update({ state: creatureState(player), speed: Math.min(1, player.speed / 4) }, time, dt)
      },
      dispose: () => model.dispose(),
    }
  }

  const model = worm(color, 20)
  const holder = new T.Group()
  holder.scale.setScalar(WORM_SCALE)
  // Модель смотрит в +X, симуляция — в +Z при yaw = 0.
  holder.rotation.y = -Math.PI / 2
  holder.add(model.root)
  root.add(holder)
  return {
    root,
    form,
    update(player, time, dt, morph) {
      const state: Pose["state"] =
        player.downed || !player.connected ? "damage"
        : player.digging ? "dig"
        : player.bracing ? "interaction"
        : morph > 0 ? "morph"
        : player.speed > 0.3 || player.climbing ? "movement"
        : "idle"
      model.update({ x: 0, y: 0, z: 0, facing: 1, state, speed: Math.min(1, player.speed / 3.6) }, time, dt, morph)
    },
    dispose: () => disposeTree(root),
  }
}

export function createEnemy() {
  const root = new T.Group()
  const model = createBeetle()
  root.add(model.root)
  return { root, model }
}
