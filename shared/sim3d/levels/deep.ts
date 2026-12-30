/** Глава 4 «Глубина» (рыбы): начало — 3D-плавание, течения, рывок. */
import { compose } from "./compose"
import { abyss, drift, pearl, reef, shells } from "./sections/deep"

export const deep = compose({ id: "deep", title: "Глубина", form: "fish", nextForm: "crab", height: 13, depth: 24 }, [
  reef,
  drift,
  shells,
  pearl,
  abyss,
])
