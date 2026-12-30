import * as T from "three";
import { ball, group, eyes, paint, line, mesh, smooth, type Rig } from "./kit";

// A continuous, tapered body. The last rings follow the tail with a phase lag.
const profile = [
  [0.36, 0.01, 0.02],
  [0.32, 0.11, 0.12],
  [0.24, 0.16, 0.185],
  [0.13, 0.18, 0.215],
  [0.02, 0.18, 0.225],
  [-0.1, 0.163, 0.21],
  [-0.21, 0.13, 0.17],
  [-0.31, 0.09, 0.115],
  [-0.4, 0.057, 0.078],
  [-0.48, 0.037, 0.058],
];

function hull(color: number, detail: number) {
  const geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(
    new Float32Array(profile.length * detail * 3),
    3,
  );
  const colors = new T.BufferAttribute(
    new Float32Array(position.array.length),
    3,
  );
  const faces: number[] = [];
  const back = new T.Color(color);
  const belly = new T.Color(0xffedcc);
  const shade = back.clone().multiplyScalar(0.52);
  profile.forEach(([z, w, h], row) => {
    for (let i = 0; i < detail; i++) {
      const a = (i * Math.PI * 2) / detail;
      const y = Math.sin(a);
      const n = row * detail + i;
      position.setXYZ(n, Math.cos(a) * w, y * h, z);
      const tint = back
        .clone()
        .lerp(belly, T.MathUtils.smoothstep(-y, 0.12, 0.61))
        .lerp(shade, Math.max(0, y) * 0.7);
      colors.setXYZ(n, tint.r, tint.g, tint.b);
      if (row === 0) continue;
      const next = row * detail + ((i + 1) % detail);
      faces.push(n, next, n - detail, next, next - detail, n - detail);
    }
  });
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", colors);
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.18;
  const base = position.array.slice();
  return {
    geometry,
    bend(wave: number, tip: number) {
      for (let row = 5; row < profile.length; row++) {
        const u = (row - 4) / 5;
        const shift = u * u * (wave * 0.08 + tip * 0.05);
        for (let i = 0; i < detail; i++) {
          const n = row * detail + i;
          position.setX(n, base[3 * n] + shift);
        }
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

// Fan-shaped fins with a contrasting outer edge and scalloped rays.
function fan(
  parent: T.Group,
  base: number,
  edge: number,
  spread: number,
  length: number,
) {
  const geometry = new T.BufferGeometry();
  const pos: number[] = [],
    colors: number[] = [],
    faces: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12,
      angle = (u - 0.5) * spread;
    const reach =
      length *
      (0.76 + 0.24 * Math.sin(Math.PI * u) + 0.055 * Math.cos(i * Math.PI));
    for (const r of [0.03, 0.72, 1]) {
      pos.push(
        0.018 * Math.sin(u * 6.28) * r,
        Math.sin(angle) * reach * r,
        -Math.cos(angle) * reach * r,
      );
      const shade = new T.Color(r === 1 ? edge : base).multiplyScalar(
        i % 2 ? 0.84 : 1,
      );
      colors.push(shade.r, shade.g, shade.b);
    }
    if (i)
      for (let j = 0; j < 2; j++) {
        const n = i * 3 + j;
        faces.push(n - 3, n, n + 1, n - 3, n + 1, n - 2);
      }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return mesh(
    parent,
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.34,
    }),
  );
}

export function fish(color: number, detail: number): Rig {
  const root = new T.Group(),
    body = group(root, 0, 0.27);
  const warm = color === 0xfa7147;
  const fin = warm ? 0xffaf32 : 0x39e7c6;
  const edge = warm ? 0xfff5b6 : 0xe3fcff;
  const shape = new T.SphereGeometry(1, detail, detail / 2);
  const skin = hull(color, detail);
  const scales = paint(0xffffff, 0.3);
  scales.vertexColors = true;
  mesh(body, skin.geometry, scales).castShadow = true;
  const iris = paint(0x372843),
    pearl = paint(edge);
  const dark = paint(warm ? 0xb32d50 : 0x155c9c);
  const blink = eyes(body, shape, 0.151, 0.05, 0.244, 0.082, 0.94);
  line(
    body,
    [
      [-0.058, -0.044, 0.343],
      [0, -0.065, 0.355],
      [0.058, -0.044, 0.343],
    ],
    0.007,
    iris,
  );
  const tail = group(body, 0, 0, -0.465);
  for (const s of [-1, 1]) {
    const lobe = fan(tail, fin, edge, 0.96, warm ? 0.235 : 0.28);
    lobe.rotation.x = s * 0.65;
    ball(
      body,
      shape,
      pearl,
      s * 0.127,
      0.052,
      0.229,
      0.049,
      0.101,
      0.09,
    ).rotation.y = s * 0.94;
    ball(
      body,
      shape,
      dark,
      s * 0.14,
      0.145,
      0.213,
      0.016,
      0.012,
      0.055,
    ).rotation.x = -0.22;
    for (let j = 0; j < 4; j++) {
      const z = 0.045 - j * 0.072;
      const x = 0.177 - j * j * 0.004;
      ball(
        body,
        shape,
        pearl,
        x * s,
        0.025 + 0.022 * Math.sin(j * 2),
        z,
        0.014,
        0.022,
        0.022,
      );
      if (!warm)
        ball(body, shape, dark, (x - 0.025) * s, 0.101, z, 0.014, 0.036, 0.013);
    }
  }
  const crest = fan(body, fin, edge, 1.22, warm ? 0.24 : 0.19);
  crest.position.set(0, 0.156, -0.018);
  crest.rotation.x = 0.66;
  const wings = [-1, 1].map((s) => {
    const wing = group(body, s * 0.153, -0.05, 0.065);
    const blade = fan(wing, fin, edge, 1.14, 0.212);
    blade.rotation.z = s * 1.32;
    return wing;
  });
  const wake = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({
      color: edge,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
    16,
  );
  body.add(wake);
  const bubble = new T.Object3D();
  let phase = 0,
    boost = 0,
    tilt = 0,
    rest = 0,
    hit = 0,
    bank = 0,
    carry = 0,
    lastYaw: number | undefined;
  return {
    root,
    update(p, t, dt, glow) {
      boost = smooth(boost, Number(p.state === "dash"), dt, 18);
      carry = smooth(
        carry,
        Number(p.state === "carry" || p.state === "interaction"),
        dt,
      );
      rest = smooth(rest, Number(p.state === "brace"), dt);
      hit = smooth(
        hit,
        Number(p.state === "damage" || p.state === "sleep"),
        dt,
      );
      tilt = smooth(
        tilt,
        T.MathUtils.clamp(-(p.pitch ?? 0) * 0.19, -0.87, 0.87) - carry * 0.15,
        dt,
        8,
      );
      const turn = p.yaw - (lastYaw ?? p.yaw);
      lastYaw = p.yaw;
      bank = smooth(
        bank,
        T.MathUtils.clamp(
          (-Math.sin(turn) / Math.max(0.01, dt)) * 0.07,
          -0.42,
          0.42,
        ),
        dt,
        7,
      );
      phase += dt * (4 + Math.min(p.speed, 5) * 2 + boost * 12);
      const amplitude = (1 - rest) * (1 - hit * 0.84) * (1 - carry * 0.45);
      const wave = amplitude * Math.sin(phase),
        tip = amplitude * Math.sin(phase - 0.74);
      skin.bend(wave, tip);
      body.rotation.x = tilt;
      body.rotation.z = hit * 1.35 + 0.055 * wave + bank;
      body.position.y = 0.27 + 0.015 * wave - 0.09 * hit;
      body.scale.z = 1 + 0.13 * boost;
      tail.position.x = wave * 0.08 + tip * 0.05;
      tail.rotation.y = -0.48 * tip - 0.36 * wave;
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.y =
          -s * (0.62 + 0.36 * wave - boost * 0.54 + rest * 0.78 + carry * 0.38);
        wing.rotation.x = 0.11 + carry * 0.52 + rest * 0.38;
      });
      crest.rotation.x = 0.66 - 0.36 * boost;
      blink(t, hit);
      scales.emissive.setRGB(
        glow * 0.76,
        glow * 0.42 + boost * 0.23,
        glow * 0.16 + boost * 0.37,
      );
      wake.visible = boost > 0.02;
      if (wake.visible) {
        for (let i = 0; i < wake.count; i++) {
          const u = (t * 2.8 + i * 0.27) % 1;
          bubble.position.set(
            0.19 * Math.sin(i * 2.4),
            0.18 * Math.cos(i * 2.4),
            -0.28 - u * 1.3,
          );
          bubble.scale.setScalar((0.012 + 0.023 * (1 - u)) * boost);
          bubble.updateMatrix();
          wake.setMatrixAt(i, bubble.matrix);
        }
        wake.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
