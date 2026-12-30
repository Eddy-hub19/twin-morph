import * as T from "three";
import { ball, eyes, group, line, paint, smooth, type Rig } from "./kit";

export function frog(color: number, detail: number): Rig {
  const root = new T.Group();
  const geo = new T.SphereGeometry(1, detail, detail / 2);
  const skin = paint(color, 0.33);
  const cream = paint(0xffedbe);
  const lime = paint(0xaad760);
  const red = paint(0xf46a73);
  const dark = paint(0x473340);
  const body = group(root, 0, 0.25);
  const back = ball(body, geo, skin, 0, 0, -0.095, 0.265, 0.222, 0.318);
  back.castShadow = true;
  ball(body, geo, cream, 0, -0.042, -0.017, 0.248, 0.188, 0.266);
  const head = group(body, 0, 0.095, 0.155);
  ball(head, geo, skin, 0, 0, 0, 0.303, 0.193, 0.243).castShadow = true;
  ball(head, geo, cream, 0, -0.072, 0.031, 0.271, 0.137, 0.224);
  const blink = eyes(head, geo, 0.158, 0.133, 0.176, 0.084, 0.25);
  const tongue = group(head, 0, -0.041, 0.249);
  ball(tongue, geo, red, 0, 0, 0.5, 0.041, 0.035, 0.5);
  ball(tongue, geo, red, 0, 0, 0.994, 0.068, 0.052, 0.09);
  line(
    head,
    [
      [-0.233, 0.004, 0.158],
      [-0.144, -0.034, 0.222],
      [0, -0.042, 0.246],
      [0.144, -0.034, 0.222],
      [0.233, 0.004, 0.158],
    ],
    0.008,
    dark,
  );
  const legs: { hip: T.Group; knee: T.Group; s: number; front: T.Group }[] = [];
  for (const s of [-1, 1]) {
    ball(head, geo, skin, s * 0.158, 0.124, 0.092, 0.119, 0.118, 0.122);
    ball(head, geo, cream, s * 0.158, 0.133, 0.12, 0.099, 0.099, 0.102);
    ball(head, geo, dark, s * 0.04, 0.023, 0.242, 0.009, 0.006, 0.005);
    ball(head, geo, red, s * 0.207, -0.019, 0.17, 0.031, 0.019, 0.019);
    for (let i = 0; i < 3; i++)
      ball(
        body,
        geo,
        lime,
        s * (0.15 + i * 0.02),
        0.142 - i * 0.018,
        -0.16 - i * 0.057,
        0.025 - i * 0.005,
      );
    const hip = group(body, s * 0.2, -0.049, -0.124);
    const knee = group(hip, s * 0.087, -0.011, 0.139);
    ball(hip, geo, skin, s * 0.043, 0, 0.072, 0.105, 0.119, 0.189).rotation.y =
      s * 0.52;
    ball(knee, geo, lime, 0, -0.075, -0.109, 0.056, 0.063, 0.169).rotation.x =
      -0.57;
    const foot = group(knee, 0, -0.162, -0.22);
    const front = group(body, s * 0.165, -0.024, 0.132);
    ball(front, geo, skin, 0, -0.09, 0.032, 0.054, 0.143, 0.058).rotation.x =
      -0.3;
    const hand = group(front, 0, -0.207, 0.073);
    for (const end of [foot, hand])
      for (let i = -1; i <= 1; i++) {
        ball(
          end,
          geo,
          lime,
          i * 0.036,
          0,
          0.041,
          0.022,
          0.018,
          0.082,
        ).rotation.y = i * 0.45;
        ball(end, geo, cream, i * 0.063, 0, 0.102, 0.021, 0.014, 0.021);
      }
    legs.push({ hip, knee, front, s });
  }
  let jump = 0,
    land = 0,
    swim = 0,
    lick = 0,
    phase = 0;
  return {
    root,
    update(p, t, dt, glow) {
      const blend = (old: number, to: number) => smooth(old, to, dt, 13);
      jump = blend(jump, Number(p.state === "jump" || p.state === "fall"));
      land = blend(land, Number(p.state === "land"));
      swim = blend(swim, Number(p.state === "swim"));
      lick = blend(lick, Number(p.state === "tongue"));
      phase += dt * (3 + p.speed * 1.4);
      const kick = jump + swim * (0.5 + 0.5 * Math.sin(phase));
      body.position.y =
        0.25 +
        0.011 * Math.sin(t * 3) +
        0.055 * jump -
        0.068 * land -
        0.08 * swim;
      body.scale.y = 1 + 0.14 * jump - 0.19 * land;
      body.scale.z = 1 + 0.12 * jump + 0.05 * land;
      body.rotation.x = -0.29 * jump + 0.08 * swim;
      head.rotation.x = 0.17 * jump - 0.18 * lick;
      head.rotation.y = 0.1 * Math.sin(t * 2);
      blink(t, land * 0.73);
      tongue.visible = lick > 0.01;
      tongue.scale.z =
        lick * (0.14 + 1.72 * Math.pow(Math.sin(phase * 1.3), 2));
      tongue.rotation.x = -0.14 * Math.sin(phase * 1.3);
      if (p.target && p.state === "tongue") {
        const end = head.worldToLocal(p.target.clone()).sub(tongue.position);
        tongue.quaternion.setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          end.clone().normalize(),
        );
        tongue.scale.z = end.length() * (p.extension ?? 1);
      } else tongue.rotation.y = 0;
      skin.emissive.setRGB(glow * 0.74, glow * 0.48, glow * 0.1);
      for (const { hip, knee, front, s } of legs) {
        hip.rotation.x = kick * 1.24;
        hip.rotation.y = s * kick * 0.49;
        knee.rotation.x = -kick * 0.59;
        front.rotation.x =
          -0.74 * jump + 0.97 * swim * Math.cos(phase + s * 0.4);
      }
    },
  };
}
