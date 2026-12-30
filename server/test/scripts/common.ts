/** Общие действия бот-сценариев. Сценарий пишется в локальных координатах секции. */
import assert from "node:assert/strict"
import type { ComposedLevel } from "../../../shared/sim3d/levels/compose"
import { BUTTON_INTERACT, type Vec3 } from "../../../shared/sim3d/types"
import { isSolid } from "../../../shared/sim3d/voxel"
import type { Order } from "../bot"
import type { Pair } from "../harness"

export type Id = "a" | "b"
export type Scripts = Record<string, ((s: Script) => void) | { needs: string[]; run: (s: Script) => void }>

export function script(game: Pair, level: ComposedLevel, sectionId: string) {
  const section = level.sections.find((s) => s.id === sectionId)!
  const { run, at, press, player, snapshot, step } = game
  const dx = section.x - section.base
  /** Центр клетки (x, z) на высоте y. */
  const P = (x: number, z: number, y = 1): Vec3 => ({ x: dx + x + 0.5, y, z: z + 0.5 })
  /** Произвольная точка без привязки к центру клетки. */
  const Q = (x: number, z: number, y = 1): Vec3 => ({ x: dx + x, y, z })
  const own = (name: string) => (name.includes(".") ? name : `${sectionId}.${name}`)
  const solo = (id: Id, order: Order): [Order, Order] => (id === "a" ? [order, {}] : [{}, order])
  const s = {
    game,
    P,
    Q,
    run,
    at,
    press,
    player,
    step,
    snapshot,
    dx,
    own,
    open: (name: string) => snapshot().objects.openGates.includes(own(name)),
    latched: (name: string) => snapshot().objects.latched.includes(own(name)),
    solid: (name: string) => snapshot().solids.find((o) => o.id === own(name))!,
    item: (name: string) => snapshot().carryables.find((o) => o.id === own(name))!,
    go: (id: Id, p: Vec3, label: string, radius?: number) => run(...solo(id, { goto: p }), () => at(id, p, radius), label),
    steer: (id: Id, p: Vec3, label: string, radius?: number) => run(...solo(id, { steer: p }), () => at(id, p, radius), label),
    goA: (p: Vec3, label: string) => s.go("a", p, label),
    goB: (p: Vec3, label: string) => s.go("b", p, label),
    both: (a: Vec3, b: Vec3, label: string, radius?: number) =>
      run({ goto: a }, { goto: b }, () => at("a", a, radius) && at("b", b, radius), label),
    walk: (a: Vec3, b: Vec3, label: string, radius = 0.5) =>
      run({ steer: a }, { steer: b }, () => at("a", a, radius) && at("b", b, radius), label),
    /** Идти напрямую, подпрыгивая (муравьи и лягушки). */
    hop: (id: Id, p: Vec3, label: string) => run(...solo(id, { steer: p, my: 1 }), () => at(id, p, 0.5) && player(id).grounded, label, 900),
    hopBoth: (a: Vec3, b: Vec3, label: string) =>
      run({ steer: a, my: 1 }, { steer: b, my: 1 }, () => at("a", a, 0.6) && at("b", b, 0.6), label, 900),
    /** Нажать «действие» обоим в один тик. */
    together: () => {
      step({}, {})
      step({ buttons: BUTTON_INTERACT }, { buttons: BUTTON_INTERACT })
      step({}, {})
    },
    use: (id: Id) => press(id, BUTTON_INTERACT),
    /** Идти, замирая, когда враг рядом. */
    sneak: (id: Id, p: Vec3, label: string, radius = 4, outrun = false) => {
      for (let i = 0; i < 3000; i++) {
        if (at(id, p)) return
        const me = player(id)
        // Замираем, пока враг впереди по пути; от того, что позади, убегаем.
        const near = snapshot().enemies.some((e) => {
          const distance = Math.hypot(e.x - me.x, e.z - me.z)
          const ahead = (e.x - me.x) * (p.x - me.x) + (e.z - me.z) * (p.z - me.z) > 0
          return !e.stunned && (outrun ? distance < 1.2 || (ahead && distance < radius) : distance < radius)
        })
        step(...solo(id, near ? { buttons: BUTTON_INTERACT } : { goto: p }))
      }
      assert.fail(`${label}: не прокрались ${JSON.stringify(player(id))}`)
    },
    wait: (ticks: number) => {
      for (let i = 0; i < ticks; i++) step({}, {})
    },
    /** Бежать напрямую, прыгая только перед провалом или стенкой. */
    parkour: (a: Vec3 | null, b: Vec3 | null, label: string) => {
      const order = (id: Id, target: Vec3 | null): Order => {
        if (!target) return {}
        const me = player(id)
        const dx = target.x - me.x
        const dz = target.z - me.z
        const length = Math.hypot(dx, dz)
        if (length < 0.15) return {}
        const world = game.match.world
        const x = Math.floor(me.x + (dx / length) * 0.55)
        const z = Math.floor(me.z + (dz / length) * 0.55)
        const y = Math.floor(me.y + 0.1)
        const gap = me.grounded && !isSolid(world.get(x, y - 1, z))
        const wall = isSolid(world.get(x, y, z))
        return { steer: target, my: gap || wall ? 1 : 0 }
      }
      for (let i = 0; i < 1500; i++) {
        if ((!a || at("a", a, 0.5)) && (!b || at("b", b, 0.5))) return
        step(order("a", a), order("b", b))
      }
      assert.fail(`${label}: не добежали ${JSON.stringify(snapshot().players.map((p) => [p.x, p.y, p.z]))}`)
    },
    /** Оба в кокон и держать «действие». */
    cocoon: (a: Vec3, b: Vec3) => {
      s.both(a, b, "в кокон")
      run({ buttons: BUTTON_INTERACT }, { buttons: BUTTON_INTERACT }, () => snapshot().phase === "morph", "кокон", 400)
    },
  }
  return s
}
export type Script = ReturnType<typeof script>

/** Живая лестница: base замирает у стены, climber лезет по нему и уходит. */
export function climbOver(s: Script, base: Id, climber: Id, baseSpot: Vec3, top: Vec3) {
  const orders = (b: Order, c: Order) => (base === "a" ? ([b, c] as const) : ([c, b] as const))
  s.run(...orders({ goto: baseSpot }, {}), () => s.at(base, baseSpot), "опора встала")
  s.run(
    ...orders({ buttons: BUTTON_INTERACT }, { steer: top, my: 1 }),
    () => s.at(climber, top) && s.player(climber).y >= top.y - 0.05,
    "напарник залез",
    400,
  )
}
