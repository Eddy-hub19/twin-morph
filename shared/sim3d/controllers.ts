import type { FormController } from "./physics"
import type { Form } from "./types"
import { wormController } from "./worm"

/** Новая форма = новый FormController здесь. Ядро матча и prediction клиента
 * берут контроллер только отсюда. */
const CONTROLLERS: Partial<Record<Form, FormController>> = {
  worm: wormController,
}

export function hasController(form: Form): boolean {
  return CONTROLLERS[form] !== undefined
}

export function getController(form: Form): FormController {
  // Формы без своего контроллера (ещё не реализованы) двигаются как червяк.
  return CONTROLLERS[form] ?? wormController
}
