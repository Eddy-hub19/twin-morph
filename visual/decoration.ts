import * as T from "three";
import { ball, group, mesh, line, paint } from "./kit";

export function decoration(root: T.Group, kind: string) {
  const geo = new T.SphereGeometry(1, 12, 8);
  const green = paint(0x69aa5f);
  const wood = paint(0x884731);
  const coral = paint(0xff8c6c);
  const milk = paint(0xffd0bb);
  const blue = paint(0x47c4c9);
  const count = kind === "willow" ? 1 : 6;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const height = 0.9 + 0.5 * Math.sin(i * 1.26);
    const stem = group(root, Math.cos(angle) * 0.51, 0, Math.sin(angle) * 0.5);
    stem.rotation.y = angle;
    if (kind === "lilies") {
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
      ball(stem, geo, blue, 0, height, 0, 0.11, 0.047, 0.11);
    }
  }
}
