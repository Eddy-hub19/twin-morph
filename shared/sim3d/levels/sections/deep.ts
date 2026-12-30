/** Испытания «Глубины» (рыбы): вся комната заполнена водой y 1–11. */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Soil, Rock, Root, Clay, Crystal } = Material

const sea = (k: Kit, x0: number, x1: number, z0 = 3, z1 = 20) => k.water(x0, 1, z0, x1, 11, z1)
const door = (k: Kit, x: number) => k.water(x, 3, 10, x, 7, 13)

export const reef: Section = {
  id: "reef",
  width: 24,
  goal: "Освойтесь в глубине: проходы на разной высоте",
  entry: [3, 4, 11],
  build(k) {
    k.spawns([3, 4, 10], [3, 4, 13])
    sea(k, 1, 22)
    door(k, 23)
    // Одна преграда открыта только у поверхности, другая — только у дна.
    k.fill(9, 1, 3, 9, 8, 20, Rock)
    k.fill(16, 4, 3, 16, 11, 20, Rock)
    k.scatter(16, 2, 4, 7, 19, Root, 2)
    k.scatter(16, 18, 4, 21, 19, Crystal, 2)
    k.crystal("crest", 9, 10, 19, true)
    k.decor("coral", 5, 1, 17)
    k.decor("kelp", 13, 1, 5)
    k.hint(4, 4, 11, 4, "Вверх и вниз — те же кнопки, что прыжок и спуск. Рывок — способность.")
    k.story("Глава четвёртая · Глубина", "Впервые вверх — это тоже дорога.", "wonder", 0, 6, [9, 10, 11])
  },
}

export const drift: Section = {
  id: "drift",
  width: 26,
  goal: "Переплыть течение под прикрытием друг друга",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 24)
    door(k, 25)
    k.fill(12, 1, 9, 13, 7, 9, Rock)
    k.current("cross", [10, 1, 6], [15, 11, 20], [0, 0, 4.4], ["still"])
    k.hazard("urchins", 10, 18, 15, 20, 12)
    k.lever("still", 22, 4, 11)
    k.crystal("eye", 12, 9, 9, true)
    k.decor("vent", 12, 1, 4)
    k.hint(4, 4, 8, 5, "Течение сносит на ежей. Один вцепляется («действие») в скалу выше по потоку — другой проплывает в его тени.")
    k.story("Быстрина", "Вода идёт поперёк. За спиной друга она стихает.", "danger", 3, 7, [12, 4, 9])
  },
}

export const shells: Section = {
  id: "shells",
  width: 24,
  goal: "Пробейте ракушечник рывком, плиту — вдвоём",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 22, 8, 15)
    door(k, 23)
    k.fill(8, 1, 8, 8, 11, 15, Clay)
    k.fill(16, 1, 8, 16, 11, 15, Rock)
    k.fill(16, 3, 11, 16, 5, 11, Soil)
    k.crystal("nook", 12, 1, 8, true)
    k.hint(4, 4, 11, 3, "Ракушечник крошится от одного рывка.")
    k.hint(13, 4, 11, 3, "Эта плита крепче: ударьте в одно место оба, почти одновременно.")
  },
}

export const pearl: Section = {
  id: "pearl",
  width: 30,
  goal: "Поднимите жемчужину из впадины в раковину",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 28)
    door(k, 29)
    k.fill(20, 1, 3, 27, 5, 20, Rock)
    k.item("pearl", 11, 1, 16, { heavy: true, look: "pearl" })
    k.socket("shell", 23, 6, 11, "pearl")
    k.enemy("hunter", [8, 4, 6], [17, 4, 6], { kind: "pike", leash: 9, calmedBy: "shell" })
    k.gate("door", k.cells(29, 3, 10, 29, 7, 13), ["shell"])
    k.crystal("trench", 18, 1, 4, true)
    k.decor("wreck", 14, 1, 7)
    k.decor("kelp", 6, 1, 18)
    k.hint(6, 4, 11, 5, "Жемчужину поднимут только двое. Щуку можно оглушить рывком.")
    k.story("Жемчужина", "Свет на самом дне. Одному его не поднять.", "calm", 2, 6, [11, 2, 16])
  },
}

export const abyss: Section = {
  id: "abyss",
  width: 22,
  goal: "Нажмите плиты в бездне и заберитесь в кокон",
  entry: [1, 4, 11],
  build(k) {
    door(k, 0)
    sea(k, 1, 20)
    k.current("down", [6, 1, 3], [11, 11, 20], [0, -1.6, 0])
    k.plate("east", 9, 1, 5)
    k.plate("west", 9, 1, 18)
    k.fill(14, 1, 3, 14, 11, 20, Rock)
    k.water(14, 3, 10, 14, 7, 13)
    k.gate("door", k.cells(14, 3, 10, 14, 7, 13), ["east", "west"])
    k.cocoon(18, 4, 11, ["door"])
    k.crystal("far", 20, 10, 4, true)
    k.decor("coral", 18, 1, 16)
    k.hint(3, 4, 11, 4, "Нисходящий поток поможет спуститься. Замрите на плитах вдвоём.")
    k.story("Бездна", "Там, внизу, ждёт следующий облик.", "wonder", 1, 4, [18, 4, 11])
  },
}
