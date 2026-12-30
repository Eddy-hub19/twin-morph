import { BUTTON_DIG, BUTTON_INTERACT } from "@/shared/sim3d/types"
import type { CameraRig } from "../contracts/visual"

export interface RawInput {
  mx: number
  my: number
  mz: number
  buttons: number
}

/** Клавиатура + виртуальные кнопки, переведённые в мировые оси по камере. */
export class InputController {
  private keys = new Set<string>()
  private readonly touch = { x: 0, y: 0, up: 0, down: 0, buttons: 0 }
  private yaw = Math.PI / 2

  public readonly camera: CameraRig = {
    getYaw: () => this.yaw,
    setYaw: (radians) => {
      this.yaw = radians
    },
  }

  /** Методы для тач-кнопок. */
  public setTouchMove(x: number, y: number): void {
    Object.assign(this.touch, { x, y })
  }
  public setTouchUp(on: boolean): void {
    this.touch.up = on ? 1 : 0
  }
  public setTouchDown(on: boolean): void {
    this.touch.down = on ? 1 : 0
  }
  public setTouchButton(mask: number, on: boolean): void {
    this.touch.buttons = on ? this.touch.buttons | mask : this.touch.buttons & ~mask
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault()
    this.keys.add(event.code)
  }
  private readonly onKeyUp = (event: KeyboardEvent) => this.keys.delete(event.code)
  private readonly onBlur = () => this.keys.clear()

  public attach(): () => void {
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)
    window.addEventListener("blur", this.onBlur)
    return () => {
      window.removeEventListener("keydown", this.onKeyDown)
      window.removeEventListener("keyup", this.onKeyUp)
      window.removeEventListener("blur", this.onBlur)
      this.keys.clear()
    }
  }

  private axis(positive: string[], negative: string[]): number {
    return Number(positive.some((k) => this.keys.has(k))) - Number(negative.some((k) => this.keys.has(k)))
  }

  private previousBumpers = 0

  /** Стандартная раскладка: левый стик, A вверх, B вниз, X способность,
   * Y/RT действие, LB/RB камера. */
  private gamepad(): { x: number; y: number; up: number; buttons: number } {
    const pad = typeof navigator !== "undefined" ? navigator.getGamepads?.().find((p) => p?.connected) : null
    if (!pad) return { x: 0, y: 0, up: 0, buttons: 0 }
    const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v)
    const down = (i: number) => pad.buttons[i]?.pressed === true
    const bumpers = Number(down(4)) - Number(down(5))
    if (bumpers !== this.previousBumpers && bumpers !== 0) this.camera.setYaw(this.yaw + (bumpers * Math.PI) / 4)
    this.previousBumpers = bumpers
    return {
      x: dead(pad.axes[0] ?? 0) + Number(down(15)) - Number(down(14)),
      y: dead(pad.axes[1] ?? 0) + Number(down(13)) - Number(down(12)),
      up: Number(down(0)) - Number(down(1)),
      buttons: (down(2) ? BUTTON_DIG : 0) | (down(3) || down(7) ? BUTTON_INTERACT : 0),
    }
  }

  public sample(): RawInput {
    const pad = this.gamepad()
    const forward = this.axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) - this.touch.y - pad.y
    const right = this.axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) + this.touch.x + pad.x
    const sin = Math.sin(this.yaw)
    const cos = Math.cos(this.yaw)
    // yaw — куда смотрит камера: вперёд = (sin, cos), вправо = (-cos, sin).
    let mx = forward * sin - right * cos
    let mz = forward * cos + right * sin
    const length = Math.hypot(mx, mz)
    if (length > 1) {
      mx /= length
      mz /= length
    }
    const my = Math.max(-1, Math.min(1, this.axis(["Space"], ["KeyC", "ShiftLeft"]) + this.touch.up - this.touch.down + pad.up))
    let buttons = this.touch.buttons | pad.buttons
    if (this.keys.has("KeyF")) buttons |= BUTTON_DIG
    if (this.keys.has("KeyE")) buttons |= BUTTON_INTERACT
    return { mx, my, mz, buttons }
  }
}
