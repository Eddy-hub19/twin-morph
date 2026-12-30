import { blink, legs, parts } from "./parts";
import type { CreatureModel } from "./types";

export function createBeetle(): CreatureModel {
  const kit = parts();
  const { root, body, paint, group, ball, dark, eye, dispose } = kit;
  const armor = paint(0x633b81, 0.32);
  const wing = paint(0x9a426d, 0.34);
  const amber = paint(0xffa23c);
  const feet = legs(kit, armor);
  const shell = group(body, 0, 0.31, -0.134);
  ball(shell, dark, 0, 0, 0, 0.338, 0.26, 0.32);
  const head = group(body, 0, 0.287, 0.202);
  ball(head, armor, 0, 0, 0, 0.263, 0.212, 0.183);
  const horn = group(head, 0, 0.119, 0.071);
  ball(horn, amber, 0, 0.086, 0.027, 0.067, 0.134, 0.055).rotation.x = 0.31;

  const sides = [-1, 1].map(side => {
    ball(shell, wing, side * 0.128, 0.057, -0.026, 0.195, 0.247, 0.281)
      .rotation.z = -side * 0.38;
    ball(shell, amber, side * 0.236, 0.206, -0.063, 0.048, 0.021, 0.054)
      .rotation.z = -side * 0.75;
    const lid = eye(head, side, 0.113, 0.021, 0.162);
    const brow = ball(head, dark, side * 0.105, 0.097, 0.15, 0.075, 0.019, 0.023);
    const fang = ball(head, amber, side * 0.087, -0.093, 0.154, 0.039, 0.065, 0.042);
    fang.rotation.z = -side * 0.37;
    return { side, lid, brow, fang };
  });

  let phase = 0;
  return {
    root, dispose,
    update({ state, speed }, time, dt) {
      const asleep = state === "idle";
      const down = state === "downed";
      const attack = state === "dig";
      const stride = state === "move" ? Math.max(0.25, speed) : 0;
      phase += dt * (attack ? 14 : 5 + 10 * stride);
      const thrust = attack ? 0.5 + 0.5 * Math.sin(phase) : 0;
      body.scale.y = down ? 0.42 : asleep ? 0.88 : 1;
      shell.scale.y = 1 + 0.026 * Math.sin(time * 2);
      head.position.z = 0.185 + 0.012 * thrust;
      head.rotation.x = asleep ? 0.19 : down ? 0.28 : 0.44 * thrust;
      horn.rotation.x = -0.16 + 0.16 * thrust;
      amber.emissive.setRGB(0.65 * thrust, 0.16 * thrust, 0);
      for (const { joint, side, row } of feet) {
        const step = side * (row === 0 ? -1 : 1) * Math.sin(phase);
        joint.rotation.x = stride * step * 0.47 - row * thrust * 0.27;
        joint.position.y = 0.17 + 0.003 * thrust;
        joint.rotation.z = side * stride * Math.max(0, step) * 0.24;
      }
      for (const { side, lid, brow, fang } of sides) {
        lid.scale.y = asleep || down ? 0.09 : 1 - 0.91 * blink(time);
        brow.rotation.z = side * (asleep ? -0.18 : 0.43);
        fang.rotation.x = -0.84 * thrust;
      }
    },
  };
}
