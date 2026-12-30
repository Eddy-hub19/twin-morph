/** Глава 4 «Глубина» (рыбы): вернуть свет рифу и уйти от его хозяйки. */
import { compose } from "./compose"
import { abyss, drift, pearl, reef, shells } from "./sections/deep"
import { cove, kelp, moray, vents, wreck } from "./sections/deep-more"

export const deep = compose({ id: "deep", title: "Глубина", form: "fish", nextForm: "crab", height: 13, depth: 24 }, [
  reef,
  drift,
  shells,
  pearl,
  kelp,
  wreck,
  abyss,
  vents,
  moray,
  cove,
])
