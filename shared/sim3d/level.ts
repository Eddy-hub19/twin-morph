import type { Form, Vec3 } from "./types"
import type { GridSize, VoxelWorld } from "./voxel"

/** Как выглядит объект. Только подсказка визуалу: на физику не влияет. */
export type Look = "leaf" | "branch" | "seed" | "egg" | "stone" | "crumb" | "pearl" | "log" | "root" | "lilypad" | "shell" | "web"

/** beetle — патруль, spider — быстрый сторож, centipede — длинный обход,
 * dragonfly — летает, pike — плавает и не боится языка. */
export type EnemyKind = "beetle" | "spider" | "centipede" | "dragonfly" | "pike" | "jelly" | "gull"

export interface Current {
  id: string
  min: Vec3
  max: Vec3
  /** Скорость сноса, ед/с. */
  flow: Vec3
  /** Любой из этих сигналов выключает течение. */
  offBy?: string[]
  /** Действует только во время высокой воды этого прилива. */
  tide?: string
}

/** Прилив: объём то заливается водой, то осушается. */
export interface Tide {
  id: string
  min: Vec3
  max: Vec3
  /** Секунды низкой и высокой воды. */
  low: number
  high: number
  /** Любой из этих сигналов навсегда оставляет воду низкой. */
  stopBy?: string[]
}

export interface Chase {
  id: string
  axis: "x" | "y"
  /** Объём, вход в который запускает погоню; он же восстанавливается при неудаче. */
  min: Vec3
  max: Vec3
  start: number
  /** Оба дальше этой координаты — спаслись. */
  end: number
  speed: number
  /** Что гонится: по умолчанию обвал (X) или подъём (Y). */
  look?: "collapse" | "flood" | "moray"
}

/**
 * Уровень — это ДАННЫЕ: геометрия + объекты + связи между сигналами. Движок
 * один на все уровни. Сигнал — id плиты, рычага или гнезда.
 */
export interface LevelDefinition {
  id: string
  title: string
  form: Form
  nextForm: Form
  size: GridSize
  /** Обязана быть детерминированной по seed. */
  generate(world: VoxelWorld, seed: number): void
  spawns: [Vec3, Vec3]
  checkpoints: { id: string; position: Vec3; radius: number; goal: string }[]
  /** heavy — нужны двое или валун. */
  plates: { id: string; position: Vec3; heavy?: boolean }[]
  currents?: Current[]
  tides?: Tide[]
  /** Коряги и стебли, к которым лягушка подтягивается языком. */
  anchors?: { id: string; position: Vec3 }[]
  /** Декорации: визуал ставит сцену вокруг точки. Виды — в VISUAL_GUIDELINES. */
  decor?: { kind: string; position: Vec3 }[]
  /** Сюжетные вставки: показываются клиентом один раз при входе в объём. */
  story?: { id: string; min: Vec3; max: Vec3; title: string; text: string; tone: "calm" | "danger" | "wonder"; focus?: Vec3 }[]
  /** seconds — рычаг отщёлкивается обратно. */
  levers: { id: string; position: Vec3; seconds?: number }[]
  /** heavy — несут только вдвоём. repels — в этом радиусе жуки не нападают. */
  carryables: { id: string; position: Vec3; heavy?: boolean; repels?: number; look?: Look }[]
  /** builds — клетки, которые появляются, когда гнездо заполнено. */
  sockets: { id: string; position: Vec3; accepts: string; builds?: { cells: Vec3[]; material: number } }[]
  crystals: { id: string; position: Vec3; secret: boolean }[]
  /** requires — нужны ВСЕ сигналы. latch — открывшись, остаётся открытой. */
  gates: { id: string; cells: Vec3[]; requires: string[]; latch: boolean }[]
  /** signal: едет в to, пока активен любой из any, иначе назад. cycle: ходит
   * туда-сюда и замирает в from, пока активен любой из any. */
  movers: {
    id: string
    size: Vec3
    from: Vec3
    to: Vec3
    speed: number
    mode: "signal" | "cycle"
    any: string[]
    crush?: boolean
    offset?: number
    look?: Look
  }[]
  /** Валуны: едут вдоль axis, когда толкают не меньше pushers игроков. */
  /** limit — дальше этой координаты по axis не толкается (не загнать в тупик). */
  blocks: { id: string; position: Vec3; size: Vec3; pushers: number; axis: "x" | "z"; limit?: [number, number]; floats?: boolean; look?: Look }[]
  /** Смертельные объёмы: возврат к контрольной точке. */
  hazards: { id: string; min: Vec3; max: Vec3 }[]
  crumbles: { id: string; cells: Vec3[]; delay: number; restore: number; material?: number; look?: Look }[]
  chases?: Chase[]
  enemies: { id: string; from: Vec3; to: Vec3; calmedBy?: string; leash?: number; kind?: EnemyKind }[]
  cocoon: { position: Vec3; radius: number; requires: string[] }
  hints: { position: Vec3; radius: number; text: string }[]
}
