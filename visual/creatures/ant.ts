import { blink, legs, parts } from "./parts";
import type { CreatureModel } from "./types";

export function createAnt(color: number): CreatureModel {
  const kit = parts();
  const { root, body, paint, group, ball, dark, blush, eye, smile, dispose } = kit;
  const skin = paint(color);
  const shell = paint(color);
  shell.color.multiplyScalar(0.62);
  const honey = paint(0xffcf77);
  const feet = legs(kit, shell);
  const abdomen = group(body, 0, 0.26, -0.22);
  ball(abdomen, shell, 0, 0, 0, 0.216, 0.203, 0.235);
  ball(abdomen, skin, 0, 0.008, -0.025, 0.218, 0.205, 0.185);
  ball(body, skin, 0, 0.2, 0, 0.155, 0.14, 0.175);
  const head = group(body, 0, 0.31, 0.21);
  ball(head, skin, 0, 0, 0, 0.242, 0.207, 0.197);
  smile(head, -0.044, 0.193, 0.048);

  const face = [-1, 1].map(side => {
    const lid = eye(head, side, 0.105, 0.025, 0.176);
    ball(head, blush, side * 0.165, -0.053, 0.137, 0.045, 0.023, 0.018)
      .rotation.y = side * 0.66;
    const feeler = group(head, side * 0.1, 0.16, 0.014);
    ball(feeler, dark, 0, 0.069, 0, 0.017, 0.087, 0.017);
    ball(feeler, honey, 0, 0.15, 0, 0.033);
    const jaw = group(head, side * 0.093, -0.103, 0.11);
    ball(jaw, shell, 0, 0, 0.059, 0.038, 0.036, 0.079).rotation.y = -side * 0.38;
    return { side, lid, feeler, jaw };
  });

  let phase = 0;
  let stride = 0;
  return {
    root, dispose,
    update({ state, speed }, time, dt) {
      const carry = state === "carry";
      const brace = state === "brace";
      const down = state === "downed";
      const walking = state === "move" || state === "climb" || carry;
      const target = walking ? Math.max(0.25, speed) : 0;
      stride += (target - stride) * (1 - Math.exp(-dt * 12));
      phase += dt * (5 + 10 * stride);
      body.scale.y = down ? 0.49 : brace ? 0.91 : 1;
      head.position.y = 0.31 + 0.008 * Math.sin(time * 3) + 0.014 * stride * Math.sin(phase);
      head.rotation.x = down ? 0.34 : carry ? -0.18 : 0;
      abdomen.rotation.z = stride * 0.14 * Math.sin(phase);

      for (const { joint, side, row } of feet) {
        const step = side * (row === 0 ? -1 : 1) * Math.sin(phase);
        joint.rotation.x = carry && row === 1 ? -1.55 : stride * step * 0.42;
        joint.rotation.z = side * stride * Math.max(0, step) * 0.25;
        joint.position.x = side * (brace ? 0.133 : 0.12);
      }
      for (const { side, lid, feeler, jaw } of face) {
        lid.scale.y = down ? 0.09 : 1 - 0.91 * blink(time);
        feeler.rotation.z = -side * (brace ? 0.04 : down ? 1.4 : 0.6 + 0.14 * Math.sin(time * 4 + side));
        jaw.rotation.x = carry ? -0.95 : 0.16;
      }
    },
  };
}
