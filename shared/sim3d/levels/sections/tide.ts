/** Испытания «Прилива» (крабы): пляж, приливная чаша, камнепад, лагуна. */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Slick, Clay } = Material

const beachRoom = (k: Kit, x0: number, x1: number, z0 = 5, z1 = 18) => k.air(x0, z0, x1, z1, 1, 7)
const door = (k: Kit, x: number, floor = 1) => k.air(x, 10, x, 13, floor, floor + 3)

export const beach: Section = {
  id: "beach",
  width: 26,
  goal: "Пляж: клешни режут песок и ракушечник",
  entry: [3, 1, 11],
  build(k) {
    k.spawns([3, 1, 10], [3, 1, 13])
    beachRoom(k, 1, 24)
    k.fill(22, 1, 5, 22, 1, 18, Rock)
    k.fill(23, 1, 5, 24, 2, 18, Rock)
    door(k, 25, 3)
    k.fill(8, 1, 5, 8, 4, 18, Soil)
    k.fill(14, 1, 5, 14, 4, 18, Clay)
    k.lever("shell", 20, 1, 6)
    k.gate("door", k.cells(25, 3, 10, 25, 6, 13), ["shell"])
    k.enemy("gull", [18, 1, 17], [23, 1, 17], { kind: "gull", leash: 6, calmedBy: "shell" })
    k.crystal("dune", 11, 1, 17, true)
    k.decor("palm", 3, 1, 17)
    k.decor("shells", 17, 1, 8)
    k.hint(4, 1, 11, 4, "Краб быстрее всего боком. Держите способность — развернётесь клешнями вперёд и прорежете путь.")
    k.hint(18, 1, 11, 4, "Замерший под панцирем краб чайке не по клюву.")
    k.story("Глава пятая · Прилив", "Десять ног, две клешни и крыша над спиной.", "wonder", 0, 6, [14, 2, 11])
  },
}

export const basin: Section = {
  id: "basin",
  width: 30,
  goal: "Дождитесь прилива на плоту и переберитесь на уступ",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0, 3)
    k.air(1, 8, 28, 15, 3, 9)
    k.fill(8, 1, 8, 19, 2, 15, Air)
    k.fill(20, 1, 8, 24, 4, 15, Slick)
    k.fill(25, 1, 8, 28, 2, 15, Rock)
    k.tide("sea", [8, 1, 8], [19, 3, 15], 7, 7)
    k.block("raft", [17, 1, 10], [3, 1, 4], 9, { floats: true, look: "log" })
    door(k, 29, 3)
    k.crystal("floor", 10, 1, 15, true)
    k.decor("tidepool", 12, 1, 9)
    k.hint(4, 3, 11, 4, "Спуститесь в отлив, залезьте на плот и ждите воду: она поднимет вас к уступу.")
    k.story("Приливная чаша", "Море дышит: уходит и возвращается.", "calm", 1, 5, [18, 3, 11])
  },
}

export const rockfall: Section = {
  id: "rockfall",
  width: 30,
  goal: "Камнепад: держите камень панцирем, пока напарник проходит",
  entry: [1, 1, 11],
  build(k) {
    k.fill(0, 1, 10, 0, 2, 13, Air)
    k.air(0, 10, 0, 13, 1, 6)
    k.air(1, 10, 28, 13, 1, 4)
    for (const x of [8, 14, 20]) {
      k.air(x, 10, x + 1, 13, 1, 7)
      k.mover(`stone-${x}`, { size: [2, 3, 4], from: [x, 4, 10], to: [x, 1, 10], speed: 3, any: ["brake"], mode: "cycle", crush: true, offset: (x - 8) / 9, look: "stone" })
    }
    k.lever("brake", 25, 1, 12)
    door(k, 29)
    k.crystal("niche", 17, 1, 10, true)
    k.hint(3, 1, 11, 4, "Замрите под камнем («действие»): панцирь выдержит, а напарник проскочит под ним.")
    k.story("Камнепад", "Скала крошится от прибоя.", "danger", 1, 5, [9, 3, 11])
  },
}

export const lagoon: Section = {
  id: "lagoon",
  width: 30,
  goal: "Лагуна: вытащите якорь из сетей и вставьте в скалу",
  entry: [1, 1, 11],
  build(k) {
    door(k, 0)
    beachRoom(k, 1, 28, 4, 19)
    k.fill(10, 1, 4, 10, 3, 8, Rock)
    for (const x of [16, 20]) k.fill(x, 1, 15, x, 2, 19, Clay)
    k.fill(16, 1, 14, 20, 2, 14, Clay)
    k.item("anchor", 18, 1, 17, { heavy: true, look: "stone" })
    k.socket("cleft", 12, 1, 6, "anchor")
    k.enemy("gull-a", [6, 1, 16], [13, 1, 16], { kind: "gull", leash: 6, calmedBy: "cleft" })
    k.cocoon(25, 1, 11, ["cleft"])
    k.crystal("reef", 27, 1, 5, true)
    k.decor("net", 18, 1, 13)
    k.decor("palm", 26, 1, 17)
    k.hint(4, 1, 11, 4, "Якорь в ракушечнике. Прорежьте клешнями и несите вдвоём.")
    k.story("Лагуна", "Здесь прибой стихает. Наверху что-то блестит паутиной.", "wonder", 1, 5, [25, 2, 11])
  },
}
