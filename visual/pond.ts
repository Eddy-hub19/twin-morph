import * as T from "three";
import { Water } from "three/examples/jsm/objects/Water.js";
import { ball, group, line, mesh, paint, type Pose } from "./kit";

export function pond(scene: T.Object3D, quality: number, campaign = false) {
  const random = T.MathUtils.seededRandom;
  random(927);
  const data = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < data.length; i += 4) {
    const u = (i / 4) % 128,
      v = Math.floor(i / 512);
    data.set(
      [
        128 + 24 * Math.sin(u * 0.49) + 13 * Math.cos(v * 0.39),
        128 + 24 * Math.sin(v * 0.54) + 11 * Math.cos(u * 0.29),
        245,
        255,
      ],
      i,
    );
  }
  const normals = new T.DataTexture(data, 128, 128);
  normals.wrapS = normals.wrapT = T.RepeatWrapping;
  normals.needsUpdate = true;
  const size = quality > 1 ? 512 : 256;
  const water = new Water(
    new T.PlaneGeometry(campaign ? 10 : 50, campaign ? 12 : 50),
    {
      textureWidth: size,
      textureHeight: size,
      waterNormals: normals,
      waterColor: 0x147e86,
      sunDirection: new T.Vector3(-0.4, 0.5, -0.4).normalize(),
      distortionScale: 2.2,
      fog: true,
    },
  );
  water.rotation.x = -Math.PI / 2;
  scene.add(water);
  const geo = new T.SphereGeometry(1, 16, 10);
  const stone = paint(0x675d7c);
  const moss = paint(0x70a953);
  const stem = paint(0x6e9a44);
  const brown = paint(0x944a32);
  const petals = paint(0xffb5d5);
  const pollen = paint(0xffcd42);
  const pad = new T.CylinderGeometry(
    1,
    1,
    0.065,
    32,
    1,
    false,
    0.16,
    Math.PI * 2 - 0.32,
  );
  const pads: T.Group[] = [];
  for (let i = 0; i < 21; i++) {
    const x = campaign
      ? random() * 10 - 5
      : i < 2
        ? i * 1.7 - 0.85
        : random() * 15 - 7.5;
    const z = campaign ? -4.8 + random() * 2 : i < 2 ? 0 : -1.4 - random() * 4;
    const leaf = group(scene, x, 0.04, z);
    pads.push(leaf);
    const radius = campaign
      ? 0.42 + random() * 0.46
      : i < 2
        ? 0.81
        : 0.35 + random() * 0.74;
    const disk = mesh(leaf, pad, moss);
    disk.scale.set(radius, 1, radius);
    disk.rotation.y = random() * 6;
    if (i > 1 && i % 3 === 0) {
      const flower = group(leaf, 0, 0.11);
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5;
        ball(
          flower,
          geo,
          petals,
          0.18 * Math.sin(a),
          0.09,
          0.18 * Math.cos(a),
          0.097,
          0.24,
          0.084,
        ).rotation.set(0.84 * Math.cos(a), 0, -0.84 * Math.sin(a));
      }
      ball(flower, geo, pollen, 0, 0.12, 0, 0.13);
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = random() * 18 - 9;
    const z = campaign ? -6.6 - random() * 2 : -5 - random() * 4;
    const h = 0.7 + random() * 2;
    ball(scene, geo, stone, x, 0.4, z, 0.64 + random() * 1.1, h, 1.02);
    ball(scene, geo, moss, x, h + 0.37, z, 0.62, 0.19, 0.72);
    if (Math.abs(x) < 1.6) continue;
    const reed = group(scene, x, 0, z + (campaign ? 0.6 : 2));
    const height = 1.8 + random() * 3;
    line(
      reed,
      [
        [0, 0, 0],
        [0.08, height * 0.5, 0],
        [0.18, height, 0],
      ],
      0.035,
      stem,
    );
    ball(reed, geo, brown, 0.18, height, 0, 0.095, 0.36, 0.095);
    for (const s of [-1, 1])
      ball(
        reed,
        geo,
        stem,
        s * 0.22,
        height * 0.28,
        0,
        0.11,
        height * 0.34,
        0.05,
      ).rotation.z = -s * 0.31;
  }
  const curtain = mesh(
    scene,
    new T.PlaneGeometry(1.82, 3.5),
    new T.MeshBasicMaterial({
      color: 0x93eaff,
      transparent: true,
      opacity: 0.73,
    }),
  );
  curtain.position.set(0, 1.65, -4.68);
  curtain.rotation.x = -0.15;
  const falls = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0xc4fbff,
      opacity: 0.76,
      transparent: true,
    }),
    quality * 24 + 52,
  );
  const spray = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ color: 0xfaffff }),
    64,
  );
  const dummy = new T.Object3D();
  scene.add(falls, spray);
  const rings = Array.from({ length: 10 }, () => {
    const ring = mesh(
      scene,
      new T.RingGeometry(0.98, 1, 48),
      new T.MeshBasicMaterial({
        color: 0xf5ffff,
        transparent: true,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    return ring;
  });
  const flies: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const fly = group(scene);
    flies.push(fly);
    ball(fly, geo, brown, 0, 0, 0, 0.04, 0.04, 0.18);
    for (const s of [-1, 1])
      for (const z of [-0.04, 0.04])
        ball(fly, geo, petals, s * 0.14, 0.015, z, 0.15, 0.012, 0.041);
  }
  const splash = [0, 0];
  return {
    update(t: number, dt: number, poses: Pose[]) {
      pads.forEach((p, i) => (p.rotation.z = 0.021 * Math.sin(t * 1.7 + i)));
      water.material.uniforms.time.value = t * 0.58;
      for (let i = 0; i < falls.count; i++) {
        const u = (i * 0.617 + t * 0.77) % 1;
        dummy.position.set(
          -0.83 + (i % 13) * 0.14,
          3.7 * (1 - u),
          -4.7 + u * 0.84,
        );
        dummy.scale.set(0.14, 0.42 + 0.28 * u, 0.105);
        dummy.updateMatrix();
        falls.setMatrixAt(i, dummy.matrix);
      }
      falls.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        const p = poses[i % 2];
        const u = (t * 0.78 + i * 0.34) % 1;
        ring.position.set(i < 4 ? 0 : p.x, 0.012, i < 4 ? -3.85 : p.z);
        ring.scale.setScalar(0.13 + u * 1.55);
        ring.material.opacity = (1 - u) * 0.62;
        ring.visible = i < 4 || p.state === "swim" || splash[i % 2] > 0;
      }
      poses.forEach((p, i) => {
        splash[i] = p.state === "land" ? 0.45 : Math.max(0, splash[i] - dt);
      });
      for (let i = 0; i < spray.count; i++) {
        const k = i % 2,
          p = poses[k];
        const u = (t * 1.8 + i * 0.17) % 1;
        const active = i < 32 || splash[k] > 0 || p.state === "swim";
        const angle = i * 2.4;
        const r = u * (i < 32 ? 1.2 : 0.54);
        dummy.position.set(
          (i < 32 ? 0 : p.x) + r * Math.cos(angle),
          u * (1 - u) * 2.4,
          (i < 32 ? -3.85 : p.z) + r * Math.sin(angle),
        );
        dummy.scale.setScalar(active ? 0.03 * (1 - u) : 0);
        dummy.updateMatrix();
        spray.setMatrixAt(i, dummy.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
      flies.forEach((f, i) => {
        f.position.set(
          3 * Math.sin(t * 0.6 + i),
          1.25 + 0.52 * Math.cos(t * 2 + i),
          -1.5 + Math.cos(t + i),
        );
        f.rotation.y = t + i;
        f.children.forEach(
          (wing, j) => (wing.rotation.z = Math.sin(t * 30) * (j < 3 ? 1 : -1)),
        );
      });
    },
    dispose() {
      scene.remove(water);
      water.dispose();
      water.geometry.dispose();
      normals.dispose();
    },
  };
}
