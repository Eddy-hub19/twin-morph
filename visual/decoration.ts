import * as T from "three";
import { own } from "./kit";
import { ball, group, mesh, line, paint } from "./kit";

export function decoration(root: T.Group, kind: string) {
  const geo = new T.SphereGeometry(1, 12, 8);
  const green = paint(0x69aa5f);
  const wood = paint(0x884731);
  const coral = paint(0xff8c6c);
  const milk = paint(0xffd0bb);
  const blue = paint(0x47c4c9);
  own(root, geo, green, wood, coral, milk, blue);
  if (kind === "lantern") {
    const brass = paint(0xc38945);
    const flame = paint(0xffcc57);
    flame.emissive.set(0xff9a24);
    ball(root, geo, flame, 0, 0.41, 0, 0.19, 0.25, 0.19);
    for (const y of [0.16, 0.66])
      mesh(root, new T.CylinderGeometry(0.22, 0.22, 0.085, 12), brass, 0, y);
    for (const side of [-1, 1])
      line(
        root,
        [
          [side * 0.19, 0.16, 0],
          [side * 0.19, 0.66, 0],
        ],
        0.018,
        brass,
      );
    mesh(root, new T.TorusGeometry(0.1, 0.022, 6, 16), brass, 0, 0.78);
    return;
  }
  if (kind === "palm") {
    line(
      root,
      [
        [0, 0, 0],
        [0.16, 1.12, 0],
        [0.48, 2.36, 0],
      ],
      0.15,
      wood,
    );
    for (let i = 0; i < 8; i++) {
      const leaf = group(root, 0.48, 2.36);
      leaf.rotation.y = (i * Math.PI) / 4;
      ball(leaf, geo, green, 0.58, 0, 0, 0.69, 0.058, 0.2).rotation.z =
        i % 2 ? -0.39 : 0.22;
      if (i < 3) ball(leaf, geo, wood, 0.18, -0.2, 0, 0.11);
    }
    return;
  }
  if (kind === "anchor") {
    const iron = paint(0x434e64);
    mesh(root, new T.TorusGeometry(0.13, 0.04, 8, 18), iron, 0, 1.04);
    line(
      root,
      [
        [0, 0.91, 0],
        [0, 0.09, 0],
      ],
      0.052,
      iron,
    );
    line(
      root,
      [
        [-0.29, 0.74, 0],
        [0.29, 0.74, 0],
      ],
      0.046,
      iron,
    );
    for (const s of [-1, 1]) {
      line(
        root,
        [
          [0, 0.09, 0],
          [s * 0.32, 0.1, 0],
          [s * 0.49, 0.44, 0],
        ],
        0.045,
        iron,
      );
      mesh(
        root,
        new T.ConeGeometry(0.11, 0.21, 4),
        iron,
        s * 0.49,
        0.44,
      ).rotation.z = -s * 0.4;
    }
    root.rotation.z = -0.38;
    return;
  }
  if (kind === "net") {
    for (const s of [-1, 1])
      line(
        root,
        [
          [s * 0.72, 0, 0],
          [s * 0.72, 1.02, 0],
        ],
        0.045,
        wood,
      );
    for (let i = 0; i <= 8; i++) {
      const x = (i - 4) * 0.18;
      line(
        root,
        [
          [x, 0.19, 0],
          [x, 0.94 + x * x * 0.15, 0],
        ],
        0.012,
        milk,
      );
      const y = 0.19 + i * 0.094;
      line(
        root,
        [
          [-0.72, y + 0.08, 0],
          [0, y, 0],
          [0.72, y + 0.08, 0],
        ],
        0.012,
        milk,
      );
    }
    return;
  }
  if (kind === "tidepool")
    ball(root, geo, blue, 0, 0.015, 0, 0.93, 0.035, 0.61);
  const count = kind === "willow" ? 1 : 6;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const height = 0.9 + 0.5 * Math.sin(i * 1.26);
    const stem = group(root, Math.cos(angle) * 0.51, 0, Math.sin(angle) * 0.5);
    stem.rotation.y = angle;
    if (kind === "shells") {
      stem.rotation.z = 0.26;
      for (let j = -2; j <= 2; j++)
        ball(
          stem,
          geo,
          j % 2 ? coral : milk,
          j * 0.037,
          0.065,
          0,
          0.045,
          0.104,
          0.047,
        ).rotation.z = -j * 0.33;
    } else if (kind === "tidepool") {
      stem.position.x *= 1.65;
      ball(stem, geo, wood, 0, 0.036, 0, 0.19, 0.087, 0.16);
    } else if (kind === "lilies") {
      const pad = mesh(
        stem,
        new T.CylinderGeometry(
          0.35,
          0.34,
          0.04,
          20,
          1,
          false,
          0.2,
          Math.PI * 2 - 0.4,
        ),
        green,
      );
      pad.rotation.y = angle;
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        ball(
          stem,
          geo,
          milk,
          Math.cos(a) * 0.088,
          0.1,
          Math.sin(a) * 0.088,
          0.055,
          0.125,
          0.06,
        ).rotation.z = -0.59 * Math.cos(a);
      }
    } else if (kind === "coral") {
      line(
        stem,
        [
          [0, 0, 0],
          [0.11, 0.3, 0.04],
          [0.16, height * 0.78, 0],
        ],
        0.049,
        coral,
      );
      for (const s of [-1, 1])
        line(
          stem,
          [
            [0.11, 0.3, 0.04],
            [s * 0.19, 0.42, 0.04],
            [s * 0.23, 0.73, 0],
          ],
          0.036,
          coral,
        );
    } else if (kind === "kelp" || kind === "reeds") {
      line(
        stem,
        [
          [0, 0, 0],
          [0.08, height * 0.5, 0.03],
          [0, height, 0],
        ],
        0.026,
        green,
      );
      for (const s of [-1, 1])
        ball(
          stem,
          geo,
          green,
          s * 0.13,
          height * 0.47,
          0.025,
          0.06,
          height * 0.49,
          0.025,
        ).rotation.z = -s * 0.26;
      if (kind === "reeds")
        ball(stem, geo, wood, 0, height, 0, 0.068, 0.23, 0.068);
    } else if (kind === "willow") {
      line(
        stem,
        [
          [0, 0, 0],
          [0.2, 1.6, 0.06],
          [0, 3, 0],
        ],
        0.29,
        wood,
      );
      for (let j = 0; j < 8; j++) {
        const x = 1.4 * Math.cos(j),
          z = 1.4 * Math.sin(j);
        line(
          stem,
          [
            [0, 2, 0],
            [x, 3.4, z],
            [x * 1.3, 1.1, z * 1.3],
          ],
          0.065,
          green,
        );
        ball(stem, geo, green, x, 3.1, z, 0.54, 0.53, 0.54);
      }
    } else if (kind === "wreck") {
      const plank = mesh(stem, new T.CylinderGeometry(0.1, 0.15, 1.7, 7), wood);
      plank.rotation.z = 1.2;
      plank.position.y = 0.45;
    } else if (kind === "vent") {
      const vent = mesh(
        stem,
        new T.CylinderGeometry(0.13, 0.24, height, 7),
        wood,
      );
      vent.position.y = height * 0.5;
      for (let j = 1; j <= 3; j++)
        ball(
          stem,
          geo,
          blue,
          0.04 * Math.sin(j + i),
          height + j * 0.15,
          0,
          0.05 - j * 0.008,
        );
      ball(stem, geo, blue, 0, height, 0, 0.11, 0.047, 0.11);
    }
  }
}
