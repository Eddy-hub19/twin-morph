/** Продолжение «Глубины»: лес, затонувший корабль, гейзеры, мурена, отмель. */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Soil, Rock, Root, Clay } = Material

const sea = (k: Kit, x0: number, x1: number, z0 = 3, z1 = 20, top = 11) => k.water(x0, 1, z0, x1, top, z1)
const door = (k: Kit, x: number) => k.water(x, 3, 10, x, 7, 13)

export const kelp: Section = {
  id: "kelp",
  width: 28,
  goal: "Водорослевый лес: найдите три огня",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 26)
    door(k, 27)
    for (const [x, z, h] of [[6, 7, 7], [6, 16, 5], [9, 11, 6], [10, 4, 4], [11, 18, 7], [14, 8, 7], [15, 15, 6], [17, 11, 5], [18, 4, 7], [19, 19, 4], [22, 9, 6], [23, 15, 7]])
      k.fill(x, 1, z, x, h, z, Root)
    // Огонь в гроте на дне, вход заткнут ракушечником.
    k.fill(18, 1, 15, 22, 3, 19, Rock)
    k.water(19, 1, 16, 21, 2, 18)
    k.fill(18, 1, 17, 18, 2, 17, Clay)
    k.lever("crown", 8, 10, 5)
    k.lever("grotto", 20, 1, 17)
    k.lever("shade", 24, 3, 4)
    k.gate("door", k.cells(27, 3, 10, 27, 7, 13), ["crown", "grotto", "shade"])
    k.enemy("drift-a", [12, 9, 6], [12, 9, 17], { kind: "jelly", leash: 8 })
    k.enemy("drift-b", [21, 6, 5], [21, 6, 14], { kind: "jelly", leash: 8 })
    k.crystal("root", 9, 1, 19, true)
    k.decor("kelp", 8, 1, 14)
    k.decor("lantern", 8, 9, 5)
    k.decor("lantern", 24, 2, 4)
    k.hint(4, 4, 11, 4, "Три огня: над кронами, в гроте у дна и в тени за дальними стеблями. Медузы жалят, но не гонятся.")
    k.story("Водорослевый лес", "Жемчужина вернулась — и лес вспомнил, что умеет светиться. Не все огни ещё горят.", "wonder", 1, 4, [8, 10, 5])
  },
}

export const wreck: Section = {
  id: "wreck",
  width: 30,
  goal: "Затонувший корабль: достаньте якорь и поднимите люк",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 28)
    door(k, 29)
    // Корпус: вход сверху, боковая дверь открывается только изнутри.
    k.fill(8, 1, 7, 22, 6, 16, Rock)
    k.water(9, 1, 8, 21, 5, 15)
    k.water(10, 6, 11, 11, 6, 12)
    k.water(8, 1, 11, 8, 3, 12)
    k.gate("side", k.cells(8, 1, 11, 8, 3, 12), ["latch"])
    k.lever("latch", 12, 1, 14)
    k.item("anchor", 19, 1, 11, { heavy: true, look: "stone" })
    k.socket("winch", 25, 1, 11, "anchor")
    k.gate("door", k.cells(29, 3, 10, 29, 7, 13), ["winch"])
    k.crystal("cabin", 20, 1, 9, true)
    k.decor("wreck", 15, 7, 11)
    k.decor("anchor", 25, 1, 13)
    k.hint(6, 4, 11, 4, "В трюм можно попасть через люк на палубе. Боковую дверь открывают изнутри.")
    k.story("Корабль", "Чей-то дом, лежащий на боку.", "calm", 2, 6, [10, 7, 11])
  },
}

export const vents: Section = {
  id: "vents",
  width: 30,
  goal: "Кипящие гейзеры: перекрывайте их друг для друга",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 28)
    door(k, 29)
    k.current("first", [7, 1, 3], [14, 11, 20], [0, 9, 0], ["near", "far"])
    k.hazard("urchins-a", 7, 3, 14, 20, 12, 11)
    k.plate("near", 4, 1, 6)
    k.plate("far", 17, 1, 6)
    // Второй гейзер гасится только дальним рычагом: прикрывайте телом.
    k.current("second", [21, 1, 3], [23, 11, 20], [0, 9, 0], ["cap"])
    k.hazard("urchins-b", 21, 3, 23, 20, 12, 11)
    k.lever("cap", 27, 3, 11)
    k.crystal("chimney", 11, 9, 17, true)
    k.decor("vent", 10, 1, 11)
    k.decor("vent", 22, 1, 7)
    k.hint(3, 4, 8, 4, "Плита на дне глушит первый гейзер. С той стороны есть такая же.")
    k.hint(18, 4, 11, 3, "У второго гейзера плиты нет. Замрите на дне прямо в струе — напарник проплывёт над вами.")
    k.story("Гейзеры", "Дно дышит кипятком. Выше — ежи.", "danger", 1, 4, [10, 8, 11])
  },
}

export const moray: Section = {
  id: "moray",
  width: 46,
  goal: "Мурена! Плывите и пробивайте путь вдвоём",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 44, 8, 15, 7)
    door(k, 45)
    k.fill(10, 1, 8, 10, 7, 15, Clay)
    k.fill(17, 3, 8, 17, 7, 15, Rock)
    k.fill(24, 1, 8, 24, 5, 15, Rock)
    k.fill(31, 1, 8, 31, 7, 15, Rock)
    // Плотная пробка: только двойной рывок.
    k.fill(31, 3, 11, 31, 4, 11, Soil)
    k.fill(37, 1, 8, 37, 7, 15, Clay)
    k.chase("hunt", "x", [3, 1, 8], [40, 7, 15], 0, 40, 0.55, "moray")
    k.crystal("jaw", 20, 1, 8, true)
    k.story("Мурена", "Хозяйка бездны проснулась. Плывите!", "danger", 3, 7)
  },
}

export const cove: Section = {
  id: "cove",
  width: 16,
  goal: "Отмель: заберитесь в кокон вдвоём",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 14, 6, 17, 8)
    k.fill(6, 1, 6, 14, 1, 17, Soil)
    k.cocoon(11, 2, 11)
    k.crystal("shore", 14, 2, 7, true)
    k.decor("shells", 12, 2, 15)
    k.decor("coral", 6, 2, 7)
    k.hint(3, 4, 11, 3, "Оба в кокон и удерживайте «действие».")
    k.story("Отмель", "Вода светлеет. Где-то наверху шумит прибой — пора выбираться.", "wonder", 1, 4, [11, 3, 11])
  },
}

