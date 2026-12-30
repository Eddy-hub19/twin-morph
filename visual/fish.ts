import * as T from "three";
import { ball, group, eyes, paint, line, smooth, type Rig } from "./kit";

export function fish(color: number, detail: number): Rig {
  const root = new T.Group();
  const body = group(root, 0, 0.27);
  const scales = paint(color, 0.32);
  const pearl = paint(0xffe3af);
  const fin = paint(0xf8a659);
  const iris = paint(0x372843);
  const shape = new T.SphereGeometry(1, detail, detail / 2);
  const hull = ball(body, shape, scales, 0, 0, 0, 0.183, 0.224, 0.375);
  hull.castShadow = true;
  const skin = (hull.geometry = shape.clone());
  const vertices = skin.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const width = 1 + 0.27 * vertices.getZ(i);
    vertices.setXYZ(
      i,
      vertices.getX(i) * width,
      vertices.getY(i) * width,
      vertices.getZ(i),
    );
  }
  skin.computeVertexNormals();
  ball(body, shape, pearl, 0, -0.089, 0.031, 0.15, 0.14, 0.327);
  const blink = eyes(body, shape, 0.116, 0.042, 0.24, 0.085, 0.82);
  line(
    body,
    [
      [-0.06, -0.05, 0.356],
      [0, -0.072, 0.366],
      [0.06, -0.05, 0.356],
    ],
    0.008,
    iris,
  );
  const tail = group(body, 0, 0, -0.31);
  const caudal = group(tail, 0, 0, -0.168);
  ball(tail, shape, scales, 0, 0, -0.08, 0.065, 0.085, 0.142);
  const wings: T.Group[] = [];
  for (const s of [-1, 1]) {
    const wing = group(body, s * 0.17, -0.05, 0.05);
    wings.push(wing);
    ball(
      wing,
      shape,
      fin,
      s * 0.075,
      0,
      -0.11,
      0.055,
      0.049,
      0.152,
    ).rotation.y = -s * 0.62;
    ball(
      caudal,
      shape,
      fin,
      0,
      s * 0.071,
      -0.082,
      0.033,
      0.079,
      0.158,
    ).rotation.x = s * 0.61;
    for (let j = 0; j < 3; j++) {
      ball(
        body,
        shape,
        pearl,
        s * (0.164 - j * 0.016),
        0.035 + j * 0.036,
        -0.024 - j * 0.086,
        0.02,
        0.027,
        0.023,
      );
    }
  }
  const crest = ball(body, shape, fin, 0, 0.18, -0.086, 0.038, 0.115, 0.19);
  crest.rotation.x = -0.32;
  let phase = 0,
    boost = 0,
    tilt = 0,
    rest = 0,
    hit = 0;
  return {
    root,
    update(p, t, dt, glow) {
      boost = smooth(boost, Number(p.state === "dash"), dt, 18);
      rest = smooth(rest, Number(p.state === "brace"), dt);
      hit = smooth(
        hit,
        Number(p.state === "damage" || p.state === "sleep"),
        dt,
      );
      tilt = smooth(
        tilt,
        T.MathUtils.clamp(-(p.pitch ?? 0) * 0.15, -0.77, 0.77),
        dt,
        8,
      );
      phase += dt * (4 + Math.min(p.speed, 5) * 2 + boost * 12);
      const wave = (1 - rest) * Math.sin(phase);
      body.rotation.x = tilt;
      body.rotation.z = hit * 1.35 + 0.066 * wave;
      body.position.y = 0.27 + 0.015 * wave - 0.09 * hit;
      body.scale.z = 1 + 0.18 * boost;
      tail.rotation.y = 0.31 * wave;
      caudal.rotation.y = 0.47 * (1 - rest) * Math.sin(phase - 0.72);
      wings.forEach(
        (wing, i) =>
          (wing.rotation.y =
            (i ? 1 : -1) * (0.34 * wave + boost * 0.61 - rest * 0.56)),
      );
      crest.rotation.x = -0.32 - 0.4 * boost;
      blink(t, hit);
      scales.emissive.setRGB(
        glow * 0.76,
        glow * 0.42 + boost * 0.23,
        glow * 0.16 + boost * 0.37,
      );
    },
  };
}
