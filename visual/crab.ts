import * as T from "three";
import { ball, eyes, group, line, paint, smooth, type Rig } from "./kit";

export function crab(color: number, detail: number): Rig {
  const root = new T.Group();
  const body = group(root);
  const geo = new T.SphereGeometry(1, detail, detail / 2);
  const shell = paint(color, 0.32);
  const cream = paint(0xffedc8);
  const joint = paint(0x74384c);
  const blush = paint(0xff957e);
  ball(body, geo, cream, 0, 0.19, 0, 0.285, 0.112, 0.215);
  ball(body, geo, shell, 0, 0.26, 0, 0.326, 0.155, 0.232).castShadow = true;
  const blink = eyes(body, geo, 0.105, 0.425, 0.142, 0.06, 0.15);
  line(
    body,
    [
      [-0.04, 0.265, 0.231],
      [0, 0.249, 0.235],
      [0.04, 0.265, 0.231],
    ],
    0.008,
    joint,
  );
  const sides = [-1, 1].map((side) => {
    ball(body, geo, shell, side * 0.105, 0.376, 0.119, 0.044, 0.089, 0.04);
    ball(body, geo, blush, side * 0.158, 0.267, 0.202, 0.04, 0.021, 0.014);
    ball(body, geo, cream, side * 0.18, 0.383, -0.032, 0.036, 0.015, 0.032);
    const feet = Array.from({ length: 4 }, (_, i) => {
      const foot = group(body, side * 0.24, 0.19, 0.135 - i * 0.09);
      line(
        foot,
        [
          [0, 0, 0],
          [side * 0.126, 0.045, 0],
          [side * 0.19, -0.18, 0],
        ],
        0.026,
        joint,
      );
      ball(foot, geo, shell, side * 0.122, 0.04, 0, 0.068, 0.043, 0.043);
      return foot;
    });
    const arm = group(body, side * 0.21, 0.23, 0.095);
    const link = ball(arm, geo, joint, 0, 0, 0, 0.044);
    const claw = group(arm);
    ball(claw, geo, shell, 0, 0, 0, 0.115, 0.118, 0.105);
    const finger = group(claw, -side * 0.057, 0.038, 0);
    ball(finger, geo, shell, 0, 0.061, 0, 0.047, 0.09, 0.061);
    ball(claw, geo, shell, side * 0.045, 0.094, 0, 0.061, 0.115, 0.072);
    ball(claw, geo, cream, side * 0.035, 0.197, 0, 0.032, 0.024, 0.034);
    return { side, feet, link, claw, finger };
  });
  const up = new T.Vector3(0, 1, 0);
  const target = new T.Vector3();
  let stride = 0;
  return {
    root,
    update(p, t, dt, glow) {
      const { state } = p;
      const carry = state === "carry";
      const brace = state === "brace";
      const rest = state === "sleep" || state === "damage";
      const dig = state === "dig" || state === "pinch";
      const air = state === "fall" || state === "jump";
      const gait = !air && !rest && !brace ? Math.min(1, p.speed / 1.6) : 0;
      stride += dt * (8 + p.speed * 3);
      body.position.y = smooth(
        body.position.y,
        brace || rest
          ? -0.087
          : 0.012 * Math.sin(t * 3) + gait * 0.018 * Math.sin(stride * 2),
        dt,
      );
      body.rotation.z = smooth(
        body.rotation.z,
        state === "damage" ? 0.35 : gait * 0.05 * Math.sin(stride),
        dt,
      );
      body.rotation.x = smooth(
        body.rotation.x,
        air ? -0.2 : dig ? 0.16 : 0,
        dt,
      );
      shell.emissive.setRGB(
        glow * 0.5 + (state === "damage" ? 0.4 : 0),
        glow * 0.25,
        0,
      );
      blink(t, Number(rest));
      for (const { side, feet, link, claw, finger } of sides) {
        feet.forEach((foot, i) => {
          const step = Math.sin(stride + i * Math.PI + side * 0.6);
          foot.rotation.z =
            side *
            (air
              ? 0.63
              : brace || rest
                ? -0.25
                : gait * 0.26 * Math.max(0, step));
          foot.rotation.y =
            side *
            ((i - 1.5) * 0.25 +
              gait * step * (state === "scuttle" ? 0.24 : 0.54));
        });
        const snap = dig ? 0.5 + 0.5 * Math.sin(t * 17 + side) : 0;
        const x = side * (carry ? 0.18 : brace ? 0.245 : 0.12);
        const y = carry
          ? 0.31
          : brace
            ? 0.2
            : rest
              ? -0.09
              : 0.03 + snap * 0.09;
        const z = carry || brace ? -0.095 : 0.19 + snap * 0.17;
        claw.position.lerp(
          target.set(x - side * 0.21, y, z),
          1 - Math.exp(-dt * 18),
        );
        claw.rotation.x = dig ? 0.8 : air ? -0.45 : 0;
        finger.rotation.z = side * (carry || brace ? 0.18 : 0.65 - snap * 0.6);
        link.position.copy(claw.position).multiplyScalar(0.5);
        link.scale.y = link.position.length() + 0.04;
        link.quaternion.setFromUnitVectors(
          up,
          target.copy(claw.position).normalize(),
        );
      }
    },
  };
}
