/** Новые территории «Корней»: роща, качели, ход многоножки, шлюз и ствол. */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Root, Slick, Clay, Crystal } = Material

/** Проём 4×4 в торце секции; с requires — закрыт корнями. */
const door = (k: Kit, x: number) => k.air(x, 14, x, 17)
const exitGate = (k: Kit, x: number, requires: string[]) => {
  door(k, x)
  k.gate("exit", k.cells(x, 1, 14, x, 4, 17), requires)
}

export const grove: Section = {
  id: "grove",
  width: 30,
  goal: "Грибная роща: найдите два рычага в боковых норах",
  entry: [1, 1, 15],
  build(k) {
    door(k, 0)
    k.air(1, 6, 28, 25)
    for (const [x, z] of [[7, 10], [7, 21], [14, 14], [20, 20], [21, 9], [25, 15]]) k.fill(x, 1, z, x + 1, 4, z + 1, Root)
    // Северная нора: дверь держит плита на другом конце рощи.
    k.air(10, 27, 16, 30)
    k.fill(12, 1, 26, 13, 4, 26, Air)
    k.plate("hold", 24, 1, 7)
    k.gate("den", k.cells(12, 1, 26, 13, 4, 26), ["hold"], false)
    k.lever("north", 15, 1, 29)
    // Южный лаз: долгий ход в земле с глиняными пробками — быстрее вдвоём.
    k.air(16, 2, 27, 5, 1, 2)
    k.fill(16, 1, 2, 25, 2, 5, Soil)
    for (const x of [19, 23]) k.fill(x, 1, 2, x, 2, 5, Clay)
    k.fill(16, 1, 2, 16, 2, 3, Air)
    k.lever("south", 26, 1, 3)
    // Тайник за тонкой земляной жилой в западной стене.
    k.fill(2, 1, 26, 3, 2, 28, Soil)
    k.air(2, 29, 5, 30, 1, 2)
    k.crystal("vein", 5, 1, 30, true)
    k.crystal("glade", 22, 1, 23)
    exitGate(k, 29, ["north", "south"])
    k.hint(3, 1, 15, 4, "Роща большая: осмотрите норы на севере и юге. Корни на востоке ждут оба рычага.")
    k.hint(14, 1, 24, 3, "Эту дверь держит плита в другом конце рощи. Один стоит — другой заходит.")
    k.story("Грибная роща", "Здесь тихо. Споры светятся, а где-то под корнями щёлкают старые замки.", "calm", 1, 5, [15, 1, 15])
  },
}

export const seesaw: Section = {
  id: "seesaw",
  width: 22,
  goal: "Перебраться через гладкую стену: поднимайте друг друга",
  entry: [1, 1, 15],
  build(k) {
    door(k, 0)
    k.air(1, 10, 20, 21, 1, 9)
    k.fill(10, 1, 10, 11, 4, 21, Slick)
    k.plate("west", 4, 1, 19)
    k.plate("east", 16, 1, 19)
    k.mover("lift", { size: [2, 1, 2], from: [8, 0, 11], to: [8, 4, 11], speed: 2, any: ["west", "east"], look: "leaf" })
    // Восточная сторона тоже имеет лифт: вернуться можно всегда.
    k.mover("return", { size: [2, 1, 2], from: [12, 0, 11], to: [12, 4, 11], speed: 2, any: ["east", "west"], look: "leaf" })
    k.crystal("top", 10, 5, 20)
    exitGate(k, 21, [])
    k.hint(3, 1, 15, 4, "Стена гладкая. Один стоит на плите — второй едет на листе наверх. А потом поднимет первого с той стороны.")
  },
}

export const centipede: Section = {
  id: "centipede",
  width: 30,
  goal: "Ход многоножки: прячьтесь в нишах и замирайте",
  entry: [1, 1, 15],
  build(k) {
    door(k, 0)
    k.air(1, 12, 27, 19)
    for (const x of [7, 14, 21]) k.fill(x, 1, 14, x + 1, 4, 17, Rock)
    for (const x of [4, 11, 18]) {
      k.fill(x, 1, 10, x + 1, 2, 11, Soil)
      k.fill(x, 1, 20, x + 1, 2, 21, Soil)
    }
    // Нора с рычагом: многоножка засыпает, ворота открываются.
    k.air(22, 2, 27, 6, 1, 2)
    // Ниша перед пробкой вне поля зрения многоножки: здесь можно копать спокойно.
    k.air(24, 9, 25, 11, 1, 2)
    k.fill(24, 1, 7, 25, 2, 8, Clay)
    k.lever("hush", 23, 1, 3)
    k.enemy("crawler", [5, 1, 13], [24, 1, 13], { kind: "centipede", leash: 22, calmedBy: "hush" })
    k.crystal("niche", 11, 1, 21)
    exitGate(k, 29, ["hush"])
    k.air(28, 14, 28, 17)
    k.hint(3, 1, 15, 4, "Многоножка слепа к тому, кто замер (удерживайте «действие»). Или переждите в нише, прорытой в земле.")
    k.story("Чьи это ноги?", "Ход дрожит. Что-то длинное ходит туда и обратно.", "danger", 1, 5, [14, 1, 13])
  },
}

export const sluice: Section = {
  id: "sluice",
  width: 24,
  goal: "Два замка должны щёлкнуть одновременно",
  entry: [1, 1, 15],
  build(k) {
    door(k, 0)
    k.air(1, 12, 22, 19)
    k.air(8, 4, 18, 11)
    k.air(8, 20, 18, 27)
    k.fill(8, 1, 9, 18, 4, 10, Soil)
    k.fill(8, 1, 21, 18, 4, 22, Soil)
    k.scatter(10, 3, 12, 20, 13, Crystal, 2)
    k.lever("north", 13, 1, 25, 4)
    k.lever("south", 13, 1, 5, 4)
    k.gate("exit", k.cells(23, 1, 14, 23, 4, 17), ["north", "south"])
    door(k, 23)
    k.crystal("far", 17, 1, 26, true)
    k.hint(3, 1, 15, 4, "Замки тугие и отщёлкиваются через несколько секунд. Разойдитесь и дёрните разом — сигналы на 1–4.")
  },
}

export const shaft: Section = {
  id: "shaft",
  width: 16,
  goal: "Смола поднимается! Вверх по стволу, прогрызая пробки",
  entry: [1, 1, 15],
  build(k) {
    door(k, 0)
    k.air(1, 14, 2, 17)
    k.air(3, 12, 9, 19, 1, 9)
    k.fill(3, 3, 12, 9, 3, 19, Soil)
    k.fill(3, 5, 12, 9, 5, 19, Soil)
    k.air(10, 14, 15, 17, 7, 9)
    k.chase("sap", "y", [3, 1, 12], [9, 9, 19], -0.5, 7, 0.4)
    k.crystal("bark", 4, 4, 18, true)
    k.hint(2, 1, 15, 2, "Прижмитесь к стене и лезьте вверх. Пробку над головой грызите на ходу.")
    k.story("Сердце корня", "Старое дерево просыпается — и по стволу снизу идёт смола. Вверх!", "danger", 2, 6, [6, 8, 15])
  },
}
