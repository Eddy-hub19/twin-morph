/**
 * Верхние ярусы муравейника и побег. Пол этих секций — y=1 в локальных
 * координатах; глава поднимает их на RISE.
 */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Root, Slick, Plank } = Material

export const RISE = 3

const raised = (section: Omit<Section, "build"> & { build(k: Kit): void }): Section => ({
  ...section,
  build(k) {
    k.dy = RISE
    section.build(k)
  },
})
const door = (k: Kit, x: number) => k.air(x, 12, x, 15)

export const tunnels: Section = raised({
  id: "tunnels",
  width: 26,
  goal: "Лабиринт ходов: откройте путь друг другу",
  entry: [1, 4, 13],
  build(k) {
    door(k, 0)
    k.air(1, 12, 4, 15, 1, 3)
    k.air(3, 4, 4, 23, 1, 3)
    k.air(5, 4, 23, 5, 1, 3)
    k.air(5, 22, 23, 23, 1, 3)
    // Тупики для любопытных.
    k.air(9, 6, 10, 10, 1, 2)
    k.air(8, 17, 9, 21, 1, 2)
    k.crystal("deadend", 9, 1, 10, true)
    k.lever("north", 22, 1, 4)
    k.lever("south", 22, 1, 23)
    k.air(12, 22, 12, 23, 1, 3)
    k.gate("south-bar", k.cells(12, 1, 22, 12, 3, 23), ["north"])
    k.air(12, 10, 23, 17, 1, 3)
    k.air(14, 6, 15, 9, 1, 3)
    k.gate("hall-bar", k.cells(14, 1, 9, 15, 3, 9), ["south"])
    k.air(24, 12, 24, 15)
    k.air(25, 12, 25, 15)
    k.enemy("weaver", [14, 1, 22], [19, 1, 22], { kind: "spider", leash: 6 })
    k.crystal("hall", 22, 1, 17)
    k.hint(3, 1, 13, 4, "Два крыла лабиринта. Рычаг в северном поднимает решётку в южном, а южный открывает зал.")
    k.hint(11, 1, 22, 3, "Паук видит только движение. Замрите — и он пройдёт.")
    k.story("Глубокие ходы", "Здесь пахнет чужими. Где-то шуршит паук.", "danger", 1, 4, [14, 1, 22])
  },
})

export const chasm: Section = raised({
  id: "chasm",
  width: 28,
  goal: "Постройте мост через пропасть из трёх частей",
  entry: [1, 4, 13],
  build(k) {
    door(k, 0)
    k.air(1, 4, 26, 23, 1, 8)
    k.fill(8, -2, 4, 18, 0, 23, Air)
    k.hazard("abyss", 8, 4, 18, 23, -0.6)
    // Первый прут — на верхушке стебля.
    k.fill(3, 1, 6, 4, 3, 7, Root)
    k.item("twig", 4, 4, 7, { look: "branch" })
    // Второй — в южной расщелине за каменной грядой.
    k.fill(1, 1, 19, 6, 2, 19, Rock)
    k.item("petal", 2, 1, 22, { look: "leaf" })
    k.item("plank", 2, 1, 13, { heavy: true, look: "log" })
    const bridge = (x0: number, x1: number) => ({ cells: k.cells(x0, 0, 12, x1, 0, 15), material: Plank })
    k.socket("s1", 7, 1, 13, "twig", bridge(8, 10))
    k.socket("s2", 10, 1, 13, "petal", bridge(11, 13))
    k.socket("s3", 13, 1, 13, "plank", bridge(14, 18))
    k.gate("door", k.cells(27, 1, 12, 27, 4, 15), ["s3"])
    door(k, 27)
    k.crystal("stem", 3, 4, 6)
    k.crystal("far", 24, 1, 21, true)
    k.decor("garden", 22, 1, 6)
    k.hint(3, 1, 11, 4, "Три части моста: прут на стебле, лепесток за камнем и доска, которую поднимут только двое.")
  },
})

export const granary: Section = raised({
  id: "granary",
  width: 22,
  goal: "Кладовая: закатите зёрна на обе плиты",
  entry: [1, 4, 13],
  build(k) {
    door(k, 0)
    k.air(1, 5, 20, 22, 1, 6)
    for (const x of [5, 11]) k.fill(x, 1, 20, x + 2, 2, 21, Soil)
    // Одно зерно катят на восток, другое — на север.
    k.block("barley", [6, 1, 7], [1, 1, 2], 2, { limit: [3, 14], look: "seed" })
    k.plate("east", 14, 1, 7, true)
    k.block("wheat", [15, 1, 10], [2, 1, 1], 2, { axis: "z", limit: [10, 18], look: "seed" })
    k.plate("north", 15, 1, 18, true)
    k.gate("door", k.cells(21, 1, 12, 21, 4, 15), ["east", "north"])
    door(k, 21)
    k.crystal("heap", 6, 3, 21, true)
    k.decor("store", 8, 1, 18)
    k.hint(4, 1, 8, 4, "Тяжёлое зерно катят вдвоём: встаньте рядом и толкайте в одну сторону.")
    k.story("Кладовая", "Зёрна выше головы. Замки здесь слушаются веса.", "calm", 1, 4, [10, 1, 14])
  },
})

export const collapse: Section = raised({
  id: "collapse",
  width: 42,
  goal: "Муравейник рушится — бегите и помогайте друг другу",
  entry: [1, 4, 13],
  build(k) {
    door(k, 0)
    k.air(1, 10, 40, 17, 1, 6)
    // Ступени, провалы, стенка, решётка.
    for (const x of [8, 11]) k.fill(x, 1, 10, x, 1, 17, Soil)
    k.fill(15, -1, 10, 16, 0, 17, Air)
    k.hazard("crack-1", 15, 10, 16, 17, -0.4)
    k.fill(20, 1, 10, 21, 2, 17, Root)
    k.fill(26, -1, 10, 27, 0, 17, Air)
    k.hazard("crack-2", 26, 10, 27, 17, -0.4)
    k.crumble("floor", k.cells(30, 0, 10, 31, 0, 17), 0.8, 30)
    k.fill(30, -1, 10, 31, -1, 17, Air)
    k.hazard("crack-3", 30, 10, 31, 17, -0.4)
    k.air(36, 10, 36, 17)
    k.fill(36, 1, 10, 36, 6, 11, Rock)
    k.fill(36, 1, 16, 36, 6, 17, Rock)
    const bars = k.cells(36, 1, 12, 36, 6, 15)
    k.plate("near", 34, 1, 11)
    k.plate("far", 38, 1, 16)
    k.gate("bars-near", bars, ["near"], false)
    k.gate("bars-far", bars, ["far"], false)
    k.air(41, 12, 41, 15)
    k.chase("quake", "x", [5, 1, 10], [35, 6, 17], 1, 35, 0.7)
    k.crystal("ledge", 21, 3, 11, true)
    k.hint(33, 1, 13, 3, "Решётка тяжёлая: один держит плиту, второй пробегает и держит с той стороны.")
    k.story("Обвал!", "Холм не выдержал. Бегите на восток — и не бросайте друг друга.", "danger", 4, 7)
  },
})

export const chimney: Section = raised({
  id: "chimney",
  width: 16,
  goal: "Вверх по колодцу, пока его не засыпало",
  entry: [1, 4, 13],
  build(k) {
    door(k, 0)
    k.air(1, 12, 2, 15)
    k.air(3, 10, 9, 18, 1, 10)
    k.fill(6, 1, 10, 9, 3, 18, Slick)
    k.air(10, 12, 15, 15, 7, 10)
    k.chase("rubble", "y", [3, 1, 10], [9, 9, 18], -3, 7, 0.22)
    k.crystal("wall", 4, 1, 17, true)
    k.hint(2, 1, 13, 2, "Гладкий уступ: один замирает, второй взбирается по нему — и замирает наверху.")
    k.story("Колодец", "Единственный выход — вверх. Камни уже сыплются.", "danger", 2, 5, [8, 8, 13])
  },
})

export const moult: Section = raised({
  id: "moult",
  width: 12,
  goal: "Заберитесь в кокон вдвоём",
  entry: [1, 10, 13],
  build(k) {
    k.air(0, 9, 10, 18, 7, 11)
    k.cocoon(8, 7, 13)
    k.crystal("dawn", 9, 7, 10, true)
    k.decor("nursery", 5, 7, 10)
    k.hint(2, 7, 13, 4, "Оба в кокон и удерживайте «действие».")
    k.story("Выше холма", "Пахнет водой. Время снова меняться.", "wonder", 0, 4, [8, 7, 13])
  },
})
