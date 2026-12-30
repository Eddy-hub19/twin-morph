import * as T from "three";
import { own } from "./kit";
import { ball, group, line, mesh, paint } from "./kit";

export function garden(
  scene: T.Object3D,
  stage: "garden" | "nest" | "nursery" | "store",
  quality: number,
  campaign = false,
) {
  const nest = stage !== "garden";
  const random = T.MathUtils.seededRandom;
  random(839);
  const geo = new T.SphereGeometry(1, 14, 9);
  const bark = paint(0x81503a);
  const meadow = paint(nest ? 0x925642 : 0x8bae45);
  const stone = paint(
    stage === "nursery" ? 0x8e5371 : stage === "store" ? 0xb5723d : 0x976754,
  );
  const floor = mesh(scene, new T.PlaneGeometry(44, 44), meadow);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  if (campaign) floor.visible = false;
  const leaves = paint(0x7abc38);
  const dew = new T.MeshPhongMaterial({
    color: 0xaeeeff,
    transparent: true,
    opacity: 0.68,
    shininess: 120,
    specular: 0xffffff,
  });
  const wing = new T.MeshBasicMaterial({
    color: 0xfff9d5,
    transparent: true,
    opacity: 0.64,
  });
  const plants: T.Group[] = [];
  const ground = new T.InstancedMesh(geo, stone, campaign ? 60 : 260);
  scene.add(ground);
  const pebble = new T.Object3D();
  for (let i = 0; i < ground.count; i++) {
    const size = 0.016 + random() * 0.068;
    pebble.position.set(
      random() * 15 - 7.5,
      0,
      campaign ? -random() * 3 - 1 : random() * 6 - 3,
    );
    pebble.scale.set(size, size * 0.42, size * 0.73);
    pebble.updateMatrix();
    ground.setMatrixAt(i, pebble.matrix);
    ground.setColorAt(
      i,
      new T.Color().setHSL(
        0.08 + random() * 0.06,
        0.46,
        random() * 0.45 + 0.55,
      ),
    );
  }
  const bugs: T.Group[] = [];
  const petals = [paint(0xff9a59), paint(0xffcde5), paint(0xf6f0cd)];
  const pollen = paint(0xffca41);

  own(scene, leaves, dew, wing, ...petals, pollen);
  const blade = new T.PlaneGeometry(1, 1, 2, 8);
  const pos = blade.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getY(i) + 0.5;
    pos.setXYZ(
      i,
      pos.getX(i) * (1 - u * u) * 0.36,
      u,
      0.55 * u * u + 0.09 * Math.abs(pos.getX(i)),
    );
  }
  blade.computeVertexNormals();
  const count = quality * 70 + 210;
  const blades = new T.InstancedMesh(
    blade,
    new T.MeshStandardMaterial({ side: T.DoubleSide }),
    count,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const r = 2 + random() * 8;
    dummy.position.set(
      Math.cos(a) * r,
      -0.04,
      -Math.abs(Math.sin(a) * r) - 2.6,
    );
    dummy.scale.set(0.6 + random(), 1.4 + random() * 4, 1);
    dummy.rotation.set(0.12, random() * 6, 0.42 * (random() - 0.5));
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    blades.setColorAt(
      i,
      new T.Color().setHSL(
        0.19 + random() * 0.11,
        0.56,
        0.33 + random() * 0.24,
      ),
    );
  }
  if (!nest) scene.add(blades);
  else {
    blade.dispose();
    blades.material.dispose();
    blades.dispose();
  }

  for (let i = 0; i < 34; i++) {
    const x = random() * 16 - 8,
      z = -1.6 - random() * 6;
    const rock = ball(
      scene,
      geo,
      stone,
      x,
      0,
      z,
      0.23 + random() * 0.45,
      0.19 + random() * 0.4,
      0.31,
    );
    rock.rotation.z = random();
  }
  for (let i = 0; i < 8; i++) {
    const x = i * 2.65 - 9.2,
      z = -2.8 - random() * 1.1;
    const plant = group(scene, x, 0, z);
    plants.push(plant);
    if (nest) {
      const arch = group(plant);
      const size = 0.68 + random() * 0.6;
      for (let j = 0; j < 12; j++) {
        const a = (Math.PI * j) / 11;
        ball(
          arch,
          geo,
          stone,
          size * Math.cos(a),
          size * Math.sin(a),
          0,
          0.6,
          0.65,
          0.85,
        );
      }
      const hatch = ball(
        arch,
        geo,
        paint(0x422439),
        0,
        0.5,
        0.63,
        size * 0.76,
        size * 0.82,
        0.12,
      );
      hatch.scale.y *= 0.82;
      if (stage === "nursery")
        for (let j = 0; j < 6; j++)
          ball(
            plant,
            geo,
            petals[2],
            (j - 3) * 0.21,
            0.15,
            0.94,
            0.11,
            0.17,
            0.09,
          ).rotation.z = 0.4 * j;
    } else {
      const h = 1.1 + random() * 1.8;
      line(
        plant,
        [
          [0, 0, 0],
          [0.12, h * 0.5, 0.05],
          [0.35, h, 0],
        ],
        0.044,
        leaves,
      );
      for (const s of [-1, 1]) {
        const leaf = ball(
          plant,
          geo,
          leaves,
          s * 0.52,
          h * 0.5,
          0.09,
          0.72,
          0.07,
          0.35,
        );
        leaf.rotation.z = s * 0.38;
        ball(plant, geo, dew, s * 0.61, h * 0.5 + 0.13, 0.08, 0.096);
      }
      const flower = group(plant, 0.35, h, 0);
      flower.rotation.x = -0.45;
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        ball(
          flower,
          geo,
          petals[i % 3],
          0.38 * Math.sin(a),
          0.38 * Math.cos(a),
          0,
          0.205,
          0.368,
          0.1,
        ).rotation.z = -a;
      }
      ball(flower, geo, pollen, 0, 0, 0.1, 0.24, 0.24, 0.13);
    }
  }
  if (nest) {
    const amber = paint(0xffb548);
    const milk = paint(0xffe9b9);
    const silk = paint(0xe898bb);
    const gem = paint(0xffd172);
    own(scene, amber, milk, silk, gem);
    gem.emissive.set(0xff9228);
    for (let i = 0; i < 7; i++) {
      const x = i * 1.75 - 5.5;
      const nestBed = group(scene, x, 0, -1.62 - random() * 0.5);
      if (stage === "nursery") {
        ball(nestBed, geo, silk, 0, 0.02, 0, 0.61, 0.16, 0.51);
        for (let j = 0; j < 4; j++) {
          const larva = group(
            nestBed,
            (j - 1.5) * 0.21,
            0.18,
            0.15 * Math.sin(j),
          );
          larva.rotation.z = 0.2 * Math.sin(j);
          for (let k = 0; k < 5; k++)
            ball(larva, geo, milk, 0, 0.04 * k, -0.08 * k, 0.107, 0.107, 0.105);
          ball(larva, geo, amber, 0, 0.19, -0.32, 0.116);
        }
      } else if (stage === "store") {
        for (let j = 0; j < 18; j++) {
          const a = j * 2.4;
          const r = 0.42 * (1 - j / 20);
          const grain = ball(
            nestBed,
            geo,
            j % 3 === 0 ? amber : milk,
            r * Math.cos(a),
            0.13 + j * 0.027,
            r * Math.sin(a),
            0.105,
            0.143,
            0.086,
          );
          grain.rotation.set(a, 0, j);
        }
      } else {
        for (let j = 0; j < 3; j++)
          ball(
            nestBed,
            geo,
            gem,
            0.08 * j,
            0.22 + j * 0.08,
            0,
            0.046,
            0.076,
            0.046,
          );
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = nest ? -2.1 - random() : -1.2 - random();
    const stem = group(scene, i * 2.7 - 5, 0, z);
    const cap = paint(0xe26546);
    ball(stem, geo, petals[2], 0, 0.38, 0, 0.13, 0.48, 0.13);
    ball(stem, geo, cap, 0, 0.8, 0, 0.54, 0.31, 0.51);
    for (let j = 0; j < 6; j++)
      ball(
        stem,
        geo,
        petals[2],
        0.32 * Math.cos(j),
        1.02,
        0.32 * Math.sin(j),
        0.064,
      );
  }
  line(
    scene,
    [
      [-5, 0.25, -1],
      [-3, 0.35, -1.8],
      [1, 0.27, -1.4],
      [4, 0.34, -1.75],
    ],
    0.18,
    bark,
    32,
  );
  line(
    scene,
    [
      [-3, 0.34, -1.8],
      [-2.65, 0.47, -1.4],
      [-1.96, 0.64, -1.03],
    ],
    0.072,
    bark,
  );
  for (let j = 0; j < 5; j++) {
    const bug = group(scene);
    bugs.push(bug);
    ball(bug, geo, bark, 0, 0, 0, 0.064, 0.061, 0.14);
    for (const s of [-1, 1])
      ball(bug, geo, wing, s * 0.09, 0.05, 0, 0.125, 0.018, 0.07);
  }
  return (time: number) => {
    plants.forEach(
      (p, i) => (p.rotation.z = nest ? 0 : 0.067 * Math.sin(time * 1.2 + i)),
    );
    bugs.forEach((b, i) => {
      b.position.set(
        4 * Math.sin(time * 0.38 + i * 4),
        1.2 + 0.48 * Math.sin(time * 2 + i),
        -1.4 + Math.cos(time + i),
      );
      b.rotation.y = time + i;
      b.children[1].rotation.z = -Math.sin(time * 24);
      b.children[2].rotation.z = Math.sin(time * 24);
    });
  };
}
