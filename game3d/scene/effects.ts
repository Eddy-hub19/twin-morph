/** Частицы и язык лягушки. Один пул на всю сцену. */
import * as T from "three"

const COUNT = 320

export function createEffects() {
  const root = new T.Group()
  const geometry = new T.BufferGeometry()
  const positions = new Float32Array(COUNT * 3).fill(-100)
  const colors = new Float32Array(COUNT * 3)
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3))
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3))
  const points = new T.Points(geometry, new T.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false }))
  points.frustumCulled = false
  root.add(points)
  const velocity = new Float32Array(COUNT * 3)
  const life = new Float32Array(COUNT)
  let cursor = 0

  const tongueGeometry = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()])
  const tongue = new T.Line(tongueGeometry, new T.LineBasicMaterial({ color: 0xff6f8e }))
  tongue.frustumCulled = false
  tongue.visible = false
  root.add(tongue)
  let tongueFor = 0
  const color = new T.Color()

  return {
    root,
    burst(x: number, y: number, z: number, tint: number, amount: number, speed = 2): void {
      color.set(tint)
      for (let k = 0; k < amount; k++) {
        const i = cursor++ % COUNT
        const a = Math.random() * Math.PI * 2
        const s = Math.random() * speed
        positions.set([x, y, z], i * 3)
        velocity.set([Math.cos(a) * s * 0.6, 0.6 + Math.random() * speed, Math.sin(a) * s * 0.6], i * 3)
        colors.set([color.r, color.g, color.b], i * 3)
        life[i] = 0.6 + Math.random() * 0.7
      }
    },
    showTongue(from: T.Vector3, to: T.Vector3): void {
      tongueGeometry.setFromPoints([from, to])
      tongue.visible = true
      tongueFor = 0.25
    },
    update(dt: number): void {
      tongueFor -= dt
      if (tongueFor <= 0) tongue.visible = false
      for (let i = 0; i < COUNT; i++) {
        if (life[i] <= 0) continue
        life[i] -= dt
        velocity[i * 3 + 1] -= dt * 4
        for (let k = 0; k < 3; k++) positions[i * 3 + k] += velocity[i * 3 + k] * dt
        if (life[i] <= 0) positions[i * 3 + 1] = -100
      }
      geometry.attributes.position.needsUpdate = true
      geometry.attributes.color.needsUpdate = true
    },
  }
}
