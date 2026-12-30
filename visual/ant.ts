import * as T from "three";
import { ball, eyes, group, line, paint, smooth, type Rig } from "./kit";

export function ant(color: number, detail: number): Rig {
  const root = new T.Group();
  const geo = new T.SphereGeometry(1, detail, detail / 2);
  const shell = paint(color, 0.31);
  const joint = paint(0x572b46);
  const amber = paint(0xffbf63);
  const body = group(root, 0, 0.26);
  const belly = ball(body, geo, shell, 0, 0.018, -0.294, 0.168, 0.157, 0.23);
  belly.castShadow = true;
  for (const z of [-0.27, -0.36])
    ball(
      body,
      geo,
      joint,
      0,
      0.018,
      z,
      0.169 - (z < -0.3 ? 0.014 : 0),
      0.159 - (z < -0.3 ? 0.014 : 0),
      0.02,
    );
  ball(body, geo, joint, 0, 0, -0.115, 0.075, 0.07, 0.097);
  ball(body, geo, shell, 0, 0, 0, 0.13, 0.117, 0.158);
  const head = group(body, 0, 0.045, 0.219);
  ball(head, geo, shell, 0, 0, 0, 0.193, 0.168, 0.179).castShadow = true;
  const blink = eyes(head, geo, 0.094, 0.014, 0.143, 0.067, 0.59);
  const legs: { hip: T.Group; knee: T.Group; s: number; i: number }[] = [],
    feelers: T.Group[] = [],
    jaws: T.Group[] = [];
  for (const s of [-1, 1]) {
    const antenna = group(head, s * 0.081, 0.117, 0.085);
    line(
      antenna,
      [
        [0, 0, 0],
        [s * 0.048, 0.088, 0.041],
        [s * 0.118, 0.112, 0.084],
        [s * 0.147, 0.06, 0.134],
      ],
      0.009,
      joint,
    );
    ball(antenna, geo, amber, s * 0.147, 0.06, 0.134, 0.019);
    feelers.push(antenna);
    const jaw = group(head, s * 0.052, -0.081, 0.14);
    line(
      jaw,
      [
        [0, 0, 0],
        [s * 0.035, -0.016, 0.047],
        [s * 0.017, -0.025, 0.08],
        [-s * 0.012, -0.018, 0.091],
      ],
      0.012,
      joint,
    );
    jaws.push(jaw);
    ball(head, geo, amber, s * 0.14, -0.052, 0.103, 0.028, 0.014, 0.016);
    for (let i = 0; i < 3; i++) {
      const hip = group(root, s * 0.083, 0.23, 0.095 * (1 - i));
      const knee = group(hip, s * 0.147, 0.063, 0);
      line(
        hip,
        [
          [0, 0, 0],
          [s * 0.066, 0.018, 0],
          [s * 0.147, 0.063, 0],
        ],
        0.019,
        joint,
        6,
      );
      ball(knee, geo, shell, 0, 0, 0, 0.024);
      line(
        knee,
        [
          [0, 0, 0],
          [s * 0.072, -0.085, 0],
          [s * 0.114, -0.253, 0.01],
          [s * 0.136, -0.284, 0.046],
        ],
        0.014,
        joint,
        8,
      );
      legs.push({ hip, knee, s, i });
    }
  }
  let phase = 0,
    moving = 0,
    carry = 0,
    fall = 0,
    climb = 0,
    hit = 0,
    act = 0;
  return {
    root,
    update(p, t, dt, glow) {
      const blend = (old: number, to: number) => smooth(old, to, dt);
      moving = blend(moving, Math.min(1, p.speed / 3.6));
      carry = blend(carry, Number(p.state === "carry"));
      act = blend(act, Number(p.state === "interaction"));
      fall = blend(fall, Number(p.state === "fall"));
      climb = blend(climb, p.state === "climb" ? (p.pitch ?? 1) : 0);
      hit = blend(hit, Number(p.state === "damage" || p.state === "sleep"));
      phase += dt * (2 + moving * 13 + Math.abs(climb) * 9);
      const effort = Math.max(moving, Math.abs(climb));
      root.rotation.x = -climb * 1.5 + fall * 0.38;
      root.position.y = 0.21 * Math.abs(climb);
      body.position.y =
        0.26 + 0.012 * Math.sin(phase * 2) * effort - 0.094 * hit;
      body.rotation.z = hit * 0.48 + 0.05 * Math.sin(phase) * effort;
      head.rotation.x = -carry * 0.38 + act * 0.16 + 0.06 * Math.sin(t * 2);
      head.rotation.y = 0.12 * Math.sin(t * 2.3);
      belly.rotation.x = 0.08 * Math.sin(phase) + fall * 0.32;
      shell.emissive.setRGB(glow * 0.8, glow * 0.43, glow * 0.16);
      blink(t, hit);
      feelers.forEach(
        (a, i) =>
          (a.rotation.x =
            0.19 * Math.sin(t * 4 + i) + 0.25 * effort - carry * 0.42),
      );
      jaws.forEach(
        (j, i) =>
          (j.rotation.y =
            (i ? 1 : -1) *
            (0.12 + act * 0.34 * Math.sin(t * 10) - carry * 0.17)),
      );
      for (const { hip, knee, s, i } of legs) {
        const step = phase + (s === 1 ? 0 : Math.PI) + i * Math.PI;
        hip.rotation.y = s * ((i - 1) * 0.73 + 0.38 * Math.cos(step) * effort);
        hip.rotation.z =
          s *
          (0.24 * Math.max(0, Math.sin(step)) * effort +
            fall * 0.56 +
            hit * 0.15);
        knee.rotation.z =
          s * (0.24 * Math.max(0, Math.sin(step)) * effort + fall * 0.38);
      }
    },
  };
}
