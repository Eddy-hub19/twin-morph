/** Девять исходных испытаний «Корней». base — их прежняя абсолютная x. */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Root, Crystal, Slick, Clay } = Material
const door = (k: Kit, x: number, z0: number) => k.cells(x, 1, z0, x, 3, z0 + 1)
const soil = (k: Kit, x0: number, z0: number, x1: number, z1: number, height = 4) => k.fill(x0, 1, z0, x1, height, z1, Soil)

export const awakening: Section = {
  id: "awake",
  width: 15,
  goal: "Прорыть путь из стартовой норы",
  entry: [3, 1, 15],
  build(k) {
    k.spawns([3, 1, 14], [3, 1, 17])
    k.air(2, 11, 8, 20)
    soil(k, 9, 11, 13, 20)
    k.air(14, 12, 14, 19)
    // Секретный карман.
    soil(k, 3, 8, 5, 10, 2)
    k.air(3, 6, 5, 7, 1, 2)
    k.crystal("secret", 4, 1, 6, true)
    k.hint(7, 1, 15, 3, "Ройте землю способностью. Вдвоём — вдвое быстрее.")
    k.story("Глава первая · Корни", "Под старым садом проснулись двое. Наверх — только вместе.", "wonder", 0, 8)
  },
}

export const mirror: Section = {
  id: "mirror",
  width: 26,
  base: 15,
  goal: "Разделитесь: каждый открывает путь другому",
  entry: [15, 1, 15],
  build(k) {
    k.air(15, 12, 17, 19)
    k.air(16, 9, 17, 22)
    for (const [z0, z1] of [[3, 13], [18, 28]]) {
      k.air(18, z0, 38, z1)
      soil(k, 20, z0, 21, z1)
      k.fill(24, 1, z0, 24, 4, z1, Rock)
      k.fill(31, 1, z0, 31, 4, z1, Rock)
    }
    for (const x of [24, 31]) for (const z of [8, 22]) k.fill(x, 1, z, x, 3, z + 1, Root)
    k.air(38, 3, 40, 28)
    k.plate("p", 29, 1, 24)
    // Каждый рычаг открывает дверь на ЧУЖОЙ стороне.
    k.lever("n1", 23, 1, 27)
    k.lever("s1", 28, 1, 4)
    k.lever("s2", 35, 1, 4)
    k.gate("south-1", door(k, 24, 8), ["n1"])
    k.gate("north-1", door(k, 24, 22), ["s1"])
    k.gate("south-2", door(k, 31, 8), ["p"], false)
    k.gate("south-2-open", door(k, 31, 8), ["s2"])
    k.gate("north-2", door(k, 31, 22), ["s2"])
    k.crystal("pocket", 36, 1, 27)
    k.enemy("beetle", [35, 1, 20], [35, 1, 27], { leash: 4 })
    k.hint(16, 1, 15, 3, "Ходы расходятся. Рычаг на вашей стороне открывает дверь напарнику.")
    k.hint(29, 1, 24, 1.5, "Стойте на плите, пока напарник не пройдёт и не найдёт рычаг для вас.")
  },
}

export const boulder: Section = {
  id: "boulder",
  width: 18,
  base: 41,
  goal: "Перебраться через смоляной ров",
  entry: [41, 1, 15],
  build(k) {
    k.air(41, 10, 58, 21)
    k.fill(48, 0, 10, 50, 0, 21, Air)
    k.block("stone", [44, 1, 15], [3, 1, 2], 2)
    k.hazard("sap", 48, 10, 50, 21)
    k.hint(43, 1, 15, 4, "Валун слишком тяжёл для одного. Толкайте его вдвоём на восток.")
  },
}

export const ladder: Section = {
  id: "ladder",
  width: 16,
  base: 59,
  goal: "Подняться на гладкий уступ",
  entry: [59, 1, 15],
  build(k) {
    k.air(59, 11, 74, 20, 1, 7)
    k.fill(65, 1, 11, 72, 3, 20, Slick)
    // С востока — земля: ушедший вперёд всегда может вернуться.
    k.fill(72, 1, 11, 72, 3, 20, Soil)
    soil(k, 70, 21, 71, 22, 1)
    k.fill(70, 4, 21, 71, 5, 23, Air)
    k.crystal("ledge", 69, 4, 12)
    k.crystal("ledge-secret", 70, 4, 22, true)
    k.hint(63, 1, 15, 3, "Камень гладкий. Один удерживает «действие» у стены — второй лезет по нему вверх. Потом наоборот.")
  },
}

export const ferry: Section = {
  id: "ferry",
  width: 18,
  base: 75,
  goal: "Переправить обоих через смолу",
  entry: [75, 1, 15],
  build(k) {
    k.air(75, 11, 92, 20)
    k.fill(79, 0, 11, 88, 0, 20, Air)
    k.plate("west", 77, 1, 12)
    k.plate("east", 91, 1, 12)
    k.mover("raft", { size: [3, 1, 4], from: [79, 0, 14], to: [86, 0, 14], speed: 2, any: ["west", "east"], look: "log" })
    k.hazard("sap", 79, 11, 88, 20)
    k.hint(77, 1, 15, 3, "Паром идёт на восток, пока кто-то стоит на плите — с любого берега.")
  },
}

export const gallery: Section = {
  id: "gallery",
  width: 16,
  base: 93,
  goal: "Пройти галерею обвалов",
  entry: [93, 1, 15],
  build(k) {
    k.air(93, 14, 108, 17)
    k.air(93, 12, 95, 19)
    k.air(106, 12, 108, 19)
    k.fill(97, 0, 14, 104, 0, 17, Soil)
    k.plate("hold", 94, 1, 18)
    k.lever("stop", 107, 1, 18)
    ;[99, 102, 105].forEach((x, i) =>
      k.mover(`crusher-${i}`, { size: [1, 3, 4], from: [x, 4, 14], to: [x, 1, 14], speed: 3.5, mode: "cycle", any: ["hold", "stop"], crush: true, offset: i * 0.9, look: "root" }),
    )
    k.crumble("a", k.cells(98, 0, 14, 98, 0, 17), 0.7, 4)
    k.crumble("b", k.cells(101, 0, 14, 101, 0, 17), 0.7, 4)
    k.crumble("c", k.cells(103, 0, 14, 104, 0, 17), 0.9, 4)
    k.hazard("pit", 97, 14, 104, 17)
    k.hint(95, 1, 16, 3, "Плита у входа поднимает корни. Дальний рычаг остановит их насовсем.")
  },
}

export const seed: Section = {
  id: "seed",
  width: 45,
  base: 109,
  goal: "Найти семя и донести до гнезда у корневых ворот",
  entry: [109, 1, 15],
  build(k) {
    k.air(109, 9, 116, 22)
    soil(k, 117, 9, 120, 22)
    k.air(121, 10, 126, 21)
    k.air(111, 3, 114, 6, 1, 3)
    soil(k, 111, 7, 114, 8, 3)
    k.scatter(9, 117, 9, 120, 12, Crystal, 3)
    k.scatter(9, 117, 18, 120, 22, Crystal, 3)
    k.air(127, 13, 129, 18, 1, 3)
    soil(k, 130, 14, 149, 17, 2)
    for (const x of [134, 140, 141, 146]) k.fill(x, 1, 14, x, 2, 17, Clay)
    k.air(150, 12, 153, 19)
    k.fill(130, 1, 14, 130, 2, 17, Root)
    k.item("kernel", 112, 1, 4, { repels: 3.5, look: "seed" })
    k.socket("nest", 128, 1, 13, "kernel")
    // Тоннель большого обвала открывает семя.
    k.gate("tunnel", k.cells(130, 1, 14, 130, 2, 17), ["nest"])
    k.checkpoint("chase", 127, 1, 15, "Посадить семя и бежать от обвала — ройте вместе!")
    k.chase("cave-in", "x", [131, 1, 14], [149, 2, 17], 127, 150, 0.75)
    k.crystal("hall", 115, 1, 21)
    k.enemy("beetle", [123, 1, 11], [123, 1, 20], { leash: 6 })
    k.enemy("grotto", [110, 1, 10], [115, 1, 10], { leash: 4 })
    k.hint(112, 1, 12, 4, "Свет семени отпугивает жуков. Носильщик не может рыть — зато защищает копателя. Держитесь рядом!")
    k.hint(128, 1, 15, 3, "Глину в одиночку не прогрызть вовремя. Ройте одну клетку вместе!")
    k.story("Семя света", "Единственный огонёк в темноте. Жуки боятся его, а корни — слушаются.", "wonder", 109, 112, [112, 1, 4])
    k.story("Обвал!", "Своды не выдержали. Ройте и не оглядывайтесь.", "danger", 131, 134)
  },
}

/** Зал кокона стоит на верхнем ярусе — после подъёма по стволу. */
export const chrysalis: Section = {
  id: "cocoon",
  width: 10,
  base: 154,
  goal: "Заберитесь в кокон вдвоём",
  entry: [155, 7, 15],
  build(k) {
    k.air(154, 10, 162, 21, 7, 12)
    k.cocoon(159, 7, 15, ["seed.nest"])
    k.crystal("final", 161, 7, 11, true)
    k.hint(155, 7, 15, 4, "Оба в кокон и удерживайте «действие».")
    k.story("Кокон", "Здесь кончается жизнь червя.", "wonder", 154, 158, [159, 7, 15])
  },
}
