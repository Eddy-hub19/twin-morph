import * as T from "three";
import { isSolid, Material } from "@/shared/sim3d/voxel";
import type { WorldView } from "@/game3d/contracts/visual";
import { mesh, paint, group } from "./kit";

const palette = [
  0, 0x754356, 0x514768, 0xb77439, 0x35c9ce, 0x596678, 0x1f818f, 0xb34f3b,
  0xc88842,
];
const sides = [
  [
    [0, 0, 0],
    [0, 0, 1],
    [0, 1, 1],
    [0, 1, 0],
  ],
  [
    [1, 0, 1],
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 1],
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 1],
  ],
  [
    [0, 1, 0],
    [0, 1, 1],
    [1, 1, 1],
    [1, 1, 0],
  ],
  [
    [1, 0, 0],
    [0, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
  ],
  [
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ],
];
const offsets = [
  [-1, 0, 0],
  [1, 0, 0],
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
];
function grain() {
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % 128,
      z = Math.floor(i / 512);
    const v =
      186 +
      Math.sin(x * 0.29 + Math.cos(z * 0.41)) * 17 +
      Math.cos(z * 0.35) * 14 +
      Math.random() * 34;
    pixels.set([v, v, v, 255], i);
  }
  const tex = new T.DataTexture(pixels, 128, 128);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
export function terrain(
  root: T.Group,
  world: WorldView,
  outdoor = false,
  beach = false,
) {
  const { size } = world;
  const surface = paint(0xffffff, 0.66);
  surface.vertexColors = true;
  surface.map = grain();
  surface.roughnessMap = surface.map;
  const chunks: {
    x: number;
    z: number;
    parent: T.Group;
    ground: T.Mesh;
    water: T.Mesh;
    instances: T.InstancedMesh[];
    cache: Uint8Array;
    cut: number;
    hidden: Set<number>;
  }[] = [];
  const liquid = new T.MeshPhongMaterial({
    color: 0x259aaf,
    specular: 0xd0ffff,
    shininess: 65,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const rock = new T.DodecahedronGeometry(1);
  const gem = new T.CylinderGeometry(0.02, 0.105, 0.52, 5);
  const crystal = paint(0x63fff2);
  crystal.emissive.set(0x087b89);
  const rootMat = paint(0x864258);
  const branch = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(-0.47, 0, 0),
      new T.Vector3(-0.2, 0.11, 0.06),
      new T.Vector3(0.2, 0.07, -0.09),
      new T.Vector3(0.56, 0, 0.04),
    ]),
    12,
    0.062,
    6,
  );
  const pebble = paint(0x91717c);
  const cap = paint(0xff7651);
  cap.emissive.set(0x5d1b0b);
  const stalk = paint(0xffdfb1);
  const mushroom = new T.SphereGeometry(1, 12, 8);
  const dummy = new T.Object3D();
  const color = new T.Color();
  const chunkSize = 8;
  for (let z = 0; z < size.z; z += chunkSize)
    for (let x = 0; x < size.x; x += chunkSize) {
      const parent = group(root);
      const ground = mesh(parent, new T.BufferGeometry(), surface);
      ground.receiveShadow = true;
      const water = mesh(parent, new T.BufferGeometry(), liquid);
      const instances = [rock, gem, mushroom, mushroom, branch].map(
        (shape, i) => {
          const m = new T.InstancedMesh(
            shape,
            [pebble, crystal, cap, stalk, rootMat][i],
            256,
          );
          m.count = 0;
          m.castShadow = i !== 0;
          parent.add(m);
          return m;
        },
      );
      chunks.push({
        x,
        z,
        parent,
        ground,
        water,
        instances,
        cache: new Uint8Array(10 * 10 * size.y),
        cut: -1,
        hidden: new Set(),
      });
    }
  let version = -1,
    lastCut = -1;
  let lastX = -1,
    lastZ = -1;
  const indexOf = (x: number, y: number, z: number) =>
    (y * size.z + z) * size.x + x;
  const box = new T.Box3();
  const ray = new T.Ray();
  const hit = new T.Vector3();
  let previous = new Set<number>();
  const hidden = new Set<number>();
  return (
    cut: number,
    focusX: number,
    focusZ: number,
    camera: T.Vector3,
    players: readonly T.Vector3Like[],
  ) => {
    hidden.clear();
    // Sweep a padded sightline to each body. The padding covers the shell, feet and noisy voxel edges.
    for (const player of players) {
      ray.origin.copy(camera);
      ray.direction.copy(player).sub(camera);
      ray.direction.y += 0.26;
      const distance = ray.direction.length();
      ray.direction.normalize();
      for (let t = 0; t <= distance; t += 0.5) {
        ray.at(t, hit);
        const ix = Math.floor(hit.x),
          iy = Math.floor(hit.y),
          iz = Math.floor(hit.z);
        for (let y = Math.max(0, iy - 1); y <= Math.min(cut, iy + 1); y++)
          for (
            let z = Math.max(0, iz - 1);
            z <= Math.min(size.z - 1, iz + 1);
            z++
          )
            for (
              let x = Math.max(0, ix - 1);
              x <= Math.min(size.x - 1, ix + 1);
              x++
            ) {
              if (y + 1 <= player.y + 0.01) continue;
              if (!isSolid(world.get(x, y, z))) continue;
              const key = indexOf(x, y, z);
              if (hidden.has(key)) continue;
              box.min.set(x - 0.46, y - 0.46, z - 0.46);
              box.max.set(x + 1.46, y + 1.46, z + 1.46);
              if (
                ray.intersectBox(box, hit) &&
                hit.distanceTo(camera) < distance
              )
                hidden.add(key);
            }
      }
    }
    const same =
      hidden.size === previous.size &&
      [...hidden].every((key) => previous.has(key));
    if (!same) previous = new Set(hidden);
    const cell = (x: number, y: number, z: number) =>
      x >= 0 &&
      z >= 0 &&
      x < size.x &&
      z < size.z &&
      hidden.has(indexOf(x, y, z))
        ? Material.Air
        : world.get(x, y, z);
    const cx = Math.floor(focusX / chunkSize),
      cz = Math.floor(focusZ / chunkSize);
    if (
      same &&
      version === world.version &&
      cut === lastCut &&
      lastX === cx &&
      lastZ === cz
    )
      return;
    const changed = version !== world.version;
    lastX = cx;
    lastZ = cz;
    version = world.version;
    lastCut = cut;
    for (const c of chunks) {
      // Keep nearby chunks warm and avoid rebuilding the entire map on every jump.
      const near =
        Math.abs(c.x / chunkSize - cx) <= 2 &&
        Math.abs(c.z / chunkSize - cz) <= 2;
      c.parent.visible = near;
      if (!near) {
        c.cut = -1;
        continue;
      }
      let dirty = c.cut !== cut;
      if (!dirty && !changed) {
        const affects = (key: number) => {
          const x = key % size.x,
            z = Math.floor(key / size.x) % size.z;
          return x >= c.x - 1 && x <= c.x + 8 && z >= c.z - 1 && z <= c.z + 8;
        };
        if (
          ![...hidden, ...c.hidden].some(
            (key) => affects(key) && hidden.has(key) !== c.hidden.has(key),
          )
        )
          continue;
      }
      c.hidden = previous;
      let index = 0;
      for (let y = 0; y <= cut; y++)
        for (let z = c.z - 1; z <= c.z + 8; z++)
          for (let x = c.x - 1; x <= c.x + 8; x++) {
            const value = cell(x, y, z);
            if (c.cache[index] !== value) {
              dirty = true;
              c.cache[index] = value;
            }
            index++;
          }
      if (!dirty) continue;
      c.cut = cut;
      const waterVertices: number[] = [];
      const positions: number[] = [],
        colors: number[] = [],
        uv: number[] = [],
        faces: number[] = [];
      const add = (
        kind: number,
        x: number,
        y: number,
        z: number,
        a: number,
        b: number,
        d: number,
        tilt = 0,
      ) => {
        const m = c.instances[kind];
        if (m.count >= 256) return;
        dummy.position.set(x, y, z);
        dummy.scale.set(a, b, d);
        dummy.rotation.z = tilt;
        dummy.rotation.y = kind === 4 ? x * 2 + z * 0.8 : 0;
        dummy.updateMatrix();
        m.setMatrixAt(m.count++, dummy.matrix);
      };
      c.instances.forEach((m) => (m.count = 0));
      for (let y = 0; y <= cut; y++)
        for (let z = c.z; z < Math.min(size.z, c.z + 8); z++)
          for (let x = c.x; x < Math.min(size.x, c.x + 8); x++) {
            const id = cell(x, y, z);
            if (!id) continue;
            if (id === Material.Water) {
              for (let f = 0; f < 6; f++) {
                const [dx, dy, dz] = offsets[f];
                if (world.get(x + dx, y + dy, z + dz) !== Material.Air)
                  continue;
                for (const i of [0, 1, 2, 0, 2, 3]) {
                  const [a, b, d] = sides[f][i];
                  waterVertices.push(x + a, y + b - 0.025, z + d);
                }
              }
              continue;
            }
            const noise = Math.sin(
              x * 17.34 +
                z * 24.67 +
                y * 7.24 +
                Math.cos(z * 2.23 + x * 3.2) * 3.54,
            );
            for (let f = 0; f < 6; f++) {
              const [dx, dy, dz] = offsets[f];
              const top = f === 3 && y === cut;
              const neighbor = cell(x + dx, y + dy, z + dz);
              if (
                !top &&
                neighbor !== Material.Air &&
                neighbor !== Material.Water
              )
                continue;
              const n = positions.length / 3;
              faces.push(n, n + 1, n + 2, n, n + 2, n + 3);
              const base =
                beach && id === Material.Soil
                  ? 0xeac589
                  : beach && id === Material.Rock
                    ? 0x737d8b
                    : beach && id === Material.Clay
                      ? 0xf3a98b
                      : neighbor === Material.Water &&
                          (id === Material.Rock || id === Material.Soil)
                        ? 0x53767f
                        : outdoor && id === Material.Soil && f === 3
                          ? 0x7c9c4c
                          : top
                            ? palette[id]
                            : id === Material.Rock && f === 3
                              ? outdoor
                                ? 0x87ad50
                                : 0x956046
                              : palette[id];
              color
                .set(base)
                .multiplyScalar((top ? 0.48 : 1.06) + noise * 0.12);
              for (const [a, b, d] of sides[f]) {
                const X = x + a,
                  Y = y + b,
                  Z = z + d;
                const bump = Math.sin(X * 2.3 + Y * 4.7 + Z * 5.3) * 0.04;
                positions.push(X + bump, Y + bump * 0.65, Z + bump);
                uv.push((X + Y * 0.67) * 0.52, (Z + Y * 0.71) * 0.52);
                const shade =
                  f === 3 &&
                  !top &&
                  (world.get(x + a * 2 - 1, y + 1, z) !== 0 ||
                    world.get(x, y + 1, z + d * 2 - 1) !== 0)
                    ? 0.44
                    : 1;
                colors.push(color.r * shade, color.g * shade, color.b * shade);
              }
              if (f !== 3 || beach) continue;
              if (top) {
                if (id === Material.Soil && noise > 0.73)
                  add(4, x + 0.5, y + 1, z + 0.5, 1.1, 1, 1);
                if (id === Material.Crystal)
                  add(1, x + 0.5, y + 1.2, z + 0.5, 0.85, 1, 0.85, 0.22);
                continue;
              }
              const wall = offsets.some(
                ([a, b, d]) => b === 0 && world.get(x + a, y + 1, z + d) !== 0,
              );
              if (id === Material.Plank) continue;
              if (neighbor === Material.Water) {
                if (noise > 0.46)
                  add(0, x + 0.36, y + 1.02, z + 0.6, 0.12, 0.08, 0.15, noise);
                continue;
              }
              if (wall && noise > 0.65) {
                const scale = 0.6 + 0.42 * noise;
                for (let i = 0; i < 2; i++) {
                  const xx = x + 0.27 + i * 0.34,
                    zz = z + 0.35 + i * 0.1;
                  add(3, xx, y + 1.2, zz, 0.065, 0.22, 0.065);
                  for (let k = 0; k < 4; k++)
                    add(
                      3,
                      xx + 0.1 * Math.cos(k),
                      y + 1.451,
                      zz + 0.1 * Math.sin(k),
                      0.023,
                      0.017,
                      0.023,
                    );
                  add(
                    2,
                    xx,
                    y + 1.36,
                    zz,
                    0.16 * scale,
                    0.11 * scale,
                    0.16 * scale,
                    0.18 * i,
                  );
                }
              } else if (wall && noise < -0.64) {
                for (let i = -1; i <= 1; i++)
                  add(
                    1,
                    x + 0.5 + i * 0.13,
                    y + 1.25,
                    z + 0.5,
                    1,
                    0.9 + 0.25 * i,
                    1,
                    -i * 0.56,
                  );
              } else if (noise > 0.23)
                add(0, x + 0.37, y + 1.01, z + 0.59, 0.09, 0.07, 0.12, noise);
            }
          }
      const liquidGeometry = new T.BufferGeometry();
      liquidGeometry.setAttribute(
        "position",
        new T.Float32BufferAttribute(waterVertices, 3),
      );
      liquidGeometry.computeVertexNormals();
      c.water.geometry.dispose();
      c.water.geometry = liquidGeometry;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(faces);
      geo.computeVertexNormals();
      c.ground.geometry.dispose();
      c.ground.geometry = geo;
      for (const m of c.instances) {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }
  };
}
