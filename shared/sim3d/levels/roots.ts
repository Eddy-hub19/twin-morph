/** Глава 1 «Корни» (черви): исследование, совместное рытьё и два побега. */
import { compose } from "./compose"
import { awakening, boulder, chrysalis, ferry, gallery, ladder, mirror, seed } from "./sections/roots-classic"
import { centipede, grove, seesaw, shaft, sluice } from "./sections/roots-new"

export const roots = compose({ id: "roots", title: "Корни", form: "worm", nextForm: "ant", height: 14, depth: 32 }, [
  awakening,
  mirror,
  boulder,
  grove,
  ladder,
  ferry,
  seesaw,
  gallery,
  centipede,
  sluice,
  seed,
  shaft,
  chrysalis,
])
