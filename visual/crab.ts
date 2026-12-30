import * as T from "three";
import { ball, group, paint, eyes, line, smooth, type Rig } from "./kit";

export function crab(color: number, detail: number): Rig {
  const root = new T.Group(),
    body = group(root, 0, 0.23);
  const geo = new T.SphereGeometry(1, detail, detail / 2);
  const shell = paint(color, 0.33),
    cream = paint(0xffe4b6),
    joint = paint(0x743456);
  const ridge = paint(color);
  ridge.color.offsetHSL(0, 0, 0.13);
  ball(body, geo, shell, 0, 0, 0, 0.31, 0.17, 0.237).castShadow = true;
  ball(body, geo, cream, 0, -0.044, 0.071, 0.254, 0.12, 0.18);
  const stalks: T.Group[] = [],
    legs: T.Group[] = [];
  const claws: { arm: T.Group; pinch: T.Group }[] = [];
  for (const side of [-1, 1]) {
    const eye = group(body, side * 0.12, 0.092, 0.116);
    stalks.push(eye);
    ball(eye, geo, shell, 0, 0.065, 0, 0.04, 0.1, 0.04);
    ball(eye, geo, cream, 0, 0.14, 0, 0.072);
    for (let i = 0; i < 4; i++) {
      const leg = group(body, side * 0.22, -0.037, 0.095 - i * 0.078);
      leg.rotation.y = side * (i - 1.5) * 0.36;
      line(
        leg,
        [
          [0, 0, 0],
          [side * 0.115, 0.082, 0],
          [side * 0.207, 0.032, 0],
        ],
        0.033,
        shell,
        6,
      );
      line(
        leg,
        [
          [side * 0.207, 0.032, 0],
          [side * 0.249, -0.083, 0],
          [side * 0.256, -0.185, 0],
        ],
        0.022,
        joint,
        6,
      );
      legs.push(leg);
      ball(
        body,
        geo,
        ridge,
        side * (0.262 - i * 0.021),
        0.083,
        -0.053 + i * 0.057,
        0.043,
        0.033,
        0.035,
      );
    }
    const arm = group(body, side * 0.21, 0, 0.1);
    line(
      arm,
      [
        [0, 0, 0],
        [side * 0.09, -0.045, 0.073],
        [side * 0.079, 0.015, 0.16],
      ],
      0.047,
      joint,
      8,
    );
    const hand = group(arm, side * 0.079, 0.015, 0.16);
    ball(hand, geo, shell, 0, 0.06, 0, 0.104, 0.128, 0.092);
    const pinch = group(hand, -side * 0.059, 0.072);
    for (const s of [-1, 1]) {
      const claw = s === 1 ? hand : pinch;
      const x = s === 1 ? side * 0.057 : 0;
      const y = s === 1 ? 0.085 : 0;
      const tip = x - s * side * 0.042;
      line(
        claw,
        [
          [x, y, 0],
          [x + s * side * 0.016, y + 0.072, 0.025],
          [tip, y + 0.123, 0.065],
        ],
        s === 1 ? 0.043 : 0.031,
        shell,
        7,
      );
      ball(claw, geo, cream, tip, y + 0.123, 0.065, 0.024, 0.033, 0.023);
    }
    claws.push({ arm, pinch });
  }
  const blink = eyes(body, geo, 0.12, 0.232, 0.167, 0.061, 0.23);
  line(
    body,
    [
      [-0.063, -0.016, 0.235],
      [0, -0.04, 0.247],
      [0.063, -0.016, 0.235],
    ],
    0.009,
    joint,
  );
  let phase = 0,
    brace = 0,
    carry = 0,
    hit = 0,
    open = 0;
  return {
    root,
    update(p, t, dt, glow) {
      brace = smooth(brace, Number(p.state === "brace"), dt);
      carry = smooth(carry, Number(p.state === "carry"), dt);
      hit = smooth(
        hit,
        Number(p.state === "damage" || p.state === "sleep"),
        dt,
      );
      open = smooth(
        open,
        p.state === "dig" || p.state === "interaction"
          ? 0.45 + 0.4 * Math.sin(t * 18)
          : 0.23,
        dt,
        20,
      );
      phase += dt * p.speed * 5;
      const gait = Math.min(1, p.speed * 0.5) * (1 - brace);
      body.position.y =
        0.23 - 0.072 * brace + 0.019 * Math.sin(phase * 2) * gait;
      body.rotation.z = hit * 0.45 + 0.055 * Math.sin(phase) * gait;
      legs.forEach((leg, i) => {
        const side = i < 4 ? -1 : 1;
        const step = phase + i * Math.PI;
        leg.rotation.z = side * (0.26 * Math.sin(step) * gait + brace * 0.27);
        leg.rotation.x = 0.15 * Math.cos(step) * gait;
      });
      claws.forEach(({ arm, pinch }, i) => {
        const side = i ? 1 : -1;
        arm.rotation.x =
          -0.13 - carry * 0.66 - brace * 0.94 - 0.09 * Math.sin(t * 2 + i);
        arm.rotation.y = -side * carry * 0.53;
        pinch.rotation.z = side * open;
      });
      for (const stalk of stalks) stalk.scale.y = 1 - hit * 0.31;
      blink(t, hit);
      shell.emissive.setRGB(glow * 0.75, glow * 0.33, glow * 0.17);
    },
  };
}
