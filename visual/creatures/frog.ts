import { blink, parts } from "./parts";
import type { CreatureModel } from "./types";

export function createFrog(color: number): CreatureModel {
  const { root, body, paint, group, ball, dark, blush, eye, smile, dispose } = parts();
  const skin = paint(color);
  const shade = paint(color);
  shade.color.multiplyScalar(0.65);
  const cream = paint(0xffe2ab);
  const head = group(body, 0, 0.306, 0.116);
  ball(body, skin, 0, 0.194, -0.115, 0.264, 0.194, 0.292);
  ball(body, cream, 0, 0.131, 0.014, 0.212, 0.128, 0.224);
  ball(head, skin, 0, 0, 0, 0.332, 0.211, 0.287);
  const grin = smile(head, -0.048, 0.282, 0.105);
  const mouth = ball(head, dark, 0, -0.068, 0.27, 0.118, 0.074, 0.036);
  mouth.visible = false;

  const sides = [-1, 1].map(side => {
    const x = side * 0.184;
    ball(head, skin, x, 0.178, 0.085, 0.119, 0.128, 0.119);
    ball(head, cream, x, 0.178, 0.136, 0.098, 0.105, 0.083);
    const lid = eye(head, side, 0.184, 0.178, 0.215);
    ball(head, blush, side * 0.231, -0.024, 0.204, 0.052, 0.028, 0.02)
      .rotation.y = side * 0.7;
    ball(head, shade, side * 0.045, 0.018, 0.282, 0.011, 0.008, 0.006);

    const hind = group(body, side * 0.222, 0.135, -0.153);
    ball(hind, shade, 0, 0, 0, 0.134, 0.125, 0.176).rotation.x = -0.34;
    const foot = ball(body, skin, side * 0.267, 0.039, -0.109, 0.105, 0.039, 0.128);
    const arm = group(body, side * 0.166, 0.175, 0.154);
    ball(arm, shade, 0, -0.064, 0, 0.048, 0.09, 0.047);
    for (const toe of [-1, 0, 1]) {
      ball(arm, skin, toe * 0.034, -0.145, 0.047, 0.023, 0.026, 0.067)
        .rotation.y = toe * 0.42;
    }
    return { side, lid, hind, foot, arm };
  });

  let phase = 0;
  return {
    root, dispose,
    update({ state, speed }, time, dt) {
      const swim = state === "swim";
      const jump = state === "jump";
      const down = state === "downed";
      const open = state === "tongue";
      phase += dt * (5 + 9 * speed);
      const hop = state === "move" ? Math.max(0, Math.sin(phase)) : 0;
      body.position.y = hop * 0.14;
      body.scale.y = down ? 0.48 : swim ? 0.86 : 1 + 0.05 * hop;
      head.position.y = 0.306 + 0.006 * Math.sin(time * 3);
      head.rotation.x = jump ? -0.23 : down ? 0.25 : 0;
      grin.visible = !open;
      mouth.visible = open;
      for (const { side, lid, hind, foot, arm } of sides) {
        lid.scale.y = down ? 0.08 : 1 - 0.92 * blink(time);
        const stroke = swim ? Math.sin(phase) * side : 0;
        hind.rotation.x = jump ? -0.65 : stroke * 0.48 - hop * 0.48;
        hind.position.y = 0.139 + 0.045 * Math.abs(hind.rotation.x);
        foot.position.z = -0.109 + 0.14 * Math.sin(hind.rotation.x);
        foot.position.y = 0.039 + 0.035 * Math.abs(hind.rotation.x);
        arm.rotation.x = jump ? -0.8 : -stroke * 0.55 - hop * 0.4;
        arm.position.y = swim ? 0.2 : 0.175;
        arm.rotation.z = swim ? side * 0.65 : 0;
      }
    },
  };
}
