import * as T from "three";
import {
  ball,
  eyes,
  group,
  line,
  mesh,
  paint,
  smooth,
  type Rig,
  type Pose as ModelPose,
} from "./kit";

// The earlier scene still imports this +X, half-scale adapter.
export type Pose = Omit<ModelPose, "yaw"> & { facing: 1 | -1 };
export function worm(color: number, detail: number) {
  const root = new T.Group();
  const model = wormRig(color, detail);
  root.add(model.root);
  model.root.scale.setScalar(2);
  return {
    root,
    update(p: Pose, t: number, dt: number, glow: number) {
      root.position.set(p.x, p.y, p.z);
      root.rotation.y = (p.facing * Math.PI) / 2;
      model.update(
        { ...p, yaw: root.rotation.y, speed: p.speed * 3.6 },
        t,
        dt,
        glow,
      );
    },
  };
}
export function wormRig(color: number, detail: number): Rig {
  const root = new T.Group();
  const skin = paint(color, 0.39);
  const cream = paint(0xffdcad);
  const dark = paint(0x4a2434);
  const geo = new T.SphereGeometry(1, detail, detail / 2);
  const head = group(root);
  const face = ball(head, geo, skin, 0, 0, 0, 0.222, 0.205, 0.208);
  face.geometry = geo.clone();
  const points = face.geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const w = 1 - 0.15 * points.getY(i);
    points.setXYZ(i, points.getX(i) * w, points.getY(i), points.getZ(i) * w);
  }
  face.geometry.computeVertexNormals();
  face.castShadow = true;
  const blink = eyes(head, geo, 0.097, 0.032, 0.174, 0.063, 0.48);
  const blush = paint(0xff655c);
  const brows: T.Mesh[] = [];
  for (const s of [-1, 1]) {
    ball(
      head,
      geo,
      blush,
      s * 0.141,
      -0.05,
      0.14,
      0.039,
      0.017,
      0.018,
    ).rotation.y = s * 0.65;
    for (let i = 0; i < 3; i++)
      ball(
        head,
        geo,
        cream,
        s * (0.115 + i * 0.021),
        -0.044,
        0.164 - i * 0.015,
        0.006,
      );
    const brow = ball(
      head,
      geo,
      dark,
      s * 0.092,
      0.108,
      0.143,
      0.027,
      0.006,
      0.006,
    );
    brow.rotation.z = s * 0.15;
    brows.push(brow);
  }
  const mouth = line(
    head,
    [
      [-0.035, -0.041, 0.206],
      [0, -0.059, 0.205],
      [0.035, -0.041, 0.206],
    ],
    0.006,
    dark,
  );
  const sprout = group(head, 0, 0.194);
  for (const s of [-1, 1])
    ball(
      sprout,
      geo,
      cream,
      s * 0.029,
      0.026,
      0,
      0.021,
      0.046,
      0.014,
    ).rotation.z = -s * 0.8;

  // A single continuous skin with a scalloped profile and a lighter underside.
  const rings = 55,
    sides = detail;
  const tube = new T.BufferGeometry();
  const coords = new T.BufferAttribute(new Float32Array(rings * sides * 3), 3);
  const colors = new T.BufferAttribute(
    new Float32Array(coords.array.length),
    3,
  );
  const indices = [];
  const tint = new T.Color();
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const n = i * sides + j;
      const a = (j * Math.PI * 2) / sides;
      tint
        .set(Math.sin(a) < -0.56 ? 0xffe1bd : color)
        .multiplyScalar(0.91 + 0.09 * Math.cos((i * Math.PI) / 3));
      colors.setXYZ(n, tint.r, tint.g, tint.b);
      if (i) {
        const next = i * sides + ((j + 1) % sides);
        indices.push(n, n - sides, next, next, n - sides, next - sides);
      }
    }
  tube.setIndex(indices);
  tube.setAttribute("position", coords);
  tube.setAttribute("color", colors);
  const coat = paint(0xffffff, 0.42);
  coat.vertexColors = true;
  coat.side = T.DoubleSide;
  const tail = mesh(root, tube, coat);
  tail.frustumCulled = false;
  tail.castShadow = true;
  let phase = 0,
    stride = 0,
    dig = 0,
    hit = 0,
    joy = 0,
    climb = 0,
    turn = 0,
    lastYaw = 0,
    fall = 0,
    brace = 0;
  return {
    root,
    update(p, t, dt, glow) {
      const blend = (old: number, to: number) => smooth(old, to, dt);
      stride = blend(stride, Math.min(1, p.speed / 3.6));
      dig = blend(dig, Number(p.state === "dig"));
      hit = blend(hit, Number(p.state === "damage" || p.state === "sleep"));
      joy = blend(
        joy,
        Number(p.state === "interaction" || p.state === "carry"),
      );
      climb = blend(climb, p.state === "climb" ? (p.pitch ?? 1) : 0);
      fall = blend(fall, Number(p.state === "fall"));
      brace = blend(brace, Number(p.state === "brace"));
      const delta = Math.atan2(
        Math.sin(p.yaw - lastYaw),
        Math.cos(p.yaw - lastYaw),
      );
      turn = blend(turn, T.MathUtils.clamp(delta * 4, -1, 1));
      lastYaw = p.yaw;
      phase += dt * (2 + stride * 10 + dig * 7 + Math.abs(climb) * 6);
      const breath = 0.011 * Math.sin(t * 2.6);
      const wave = stride * 0.052 + dig * 0.026;
      head.position.set(
        0,
        0.27 +
          breath +
          0.025 * stride * Math.cos(phase) -
          dig * 0.056 +
          joy * 0.026 -
          hit * 0.1 -
          brace * 0.055,
        0.024 + wave * Math.sin(phase),
      );
      head.rotation.y = turn * 0.34 + 0.11 * Math.sin(phase);
      head.rotation.z = joy * 0.15 + hit * 0.38;
      head.rotation.x = dig * 0.45 - joy * 0.16 - climb * 0.55 + fall * 0.25;
      sprout.rotation.z = 0.23 * Math.sin(phase) + stride * 0.22;
      blink(t, Math.max(hit, joy * 0.6));
      mouth.scale.y = 1 + joy * 0.6;
      brows.forEach(
        (b, i) => (b.position.y = 0.108 + joy * 0.013 - dig * 0.016 * (i + 1)),
      );
      skin.emissive.setRGB(glow * 0.9 + hit * 0.2, glow * 0.49, glow * 0.16);
      coat.emissive.copy(skin.emissive);
      const stretch = 1 + fall * 0.08 - dig * 0.09 - brace * 0.23;
      for (let i = 0; i < rings; i++) {
        const u = i / (rings - 1);
        const pulse = phase - u * 7;
        const radius =
          (0.108 + 0.037 * Math.sin(u * 3.2)) *
          (0.94 + 0.06 * Math.cos((i * Math.PI) / 3)) *
          Math.min(1, (1 - u) * 9) *
          (1 - 0.11 * stride * Math.sin(pulse));
        const bend = turn * u * 1.2 + 0.12 * stride * Math.sin(pulse);
        const x = 0.43 * turn * u * u + 0.04 * stride * Math.sin(pulse) * u;
        const y = 0.14 + wave * (1 + Math.cos(pulse)) - 0.06 * hit;
        const z =
          -0.08 -
          u * stretch * (1.03 - 0.22 * turn * turn) +
          wave * Math.sin(pulse);
        for (let j = 0; j < sides; j++) {
          const angle = (j * Math.PI * 2) / sides;
          const width = radius * Math.cos(angle);
          coords.setXYZ(
            i * sides + j,
            x + width * Math.cos(bend),
            y + radius * Math.sin(angle),
            z + width * Math.sin(bend),
          );
        }
      }
      coords.needsUpdate = true;
      tube.computeVertexNormals();
      root.rotation.x = -climb * 1.29;
      root.position.y = Math.abs(climb) * 0.07;
    },
  };
}
