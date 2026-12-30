import * as T from "three";

export function cave(scene: T.Scene, quality: number) {
  const random = T.MathUtils.seededRandom;
  random(193);
  const range = (min: number, max: number) => min + (max - min) * random();
  const soil = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.51,
    side: T.DoubleSide,
  });
  const wall = new T.BufferGeometry();
  const rows = 241,
    sides = 48;
  const coords = new Float32Array(rows * sides * 3);
  const colors = new Float32Array(coords.length);
  const indices = [];
  const radii = new Float32Array(rows).fill(3.3);
  for (let i = 0; i < rows; i++)
    radii[i] = 2.9 + 1.3 * Math.cos(i * 0.053) + 0.42 * Math.sin(i * 0.1);
  const noise = new Float32Array(rows * sides);
  const color = new T.Color();
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < sides; j++) {
      const n = i * sides + j;
      noise[n] = range(-0.045, 0.045);
      color
        .set(j < 18 ? "#946044" : "#513049")
        .multiplyScalar(range(0.68, 1.13))
        .toArray(colors, n * 3);
      if (i && j)
        indices.push(n - sides - 1, n - 1, n, n - sides - 1, n, n - sides);
    }
  const pos = new T.BufferAttribute(coords, 3);
  wall.setAttribute("position", pos);
  wall.setAttribute("color", new T.BufferAttribute(colors, 3));
  wall.setIndex(indices);
  const tunnel = new T.Mesh(wall, soil);
  tunnel.receiveShadow = true;
  scene.add(tunnel);
  function reshape() {
    for (let i = 0; i < rows; i++) {
      const x = i * 0.1 - 12;
      for (let j = 0; j < sides; j++) {
        const angle = (Math.max(0, j - 10) * 4.65) / (sides - 11);
        const n = i * sides + j;
        const r = radii[i] + 0.23 * Math.cos(x * 2 + angle * 4) + noise[n];
        pos.setXYZ(
          n,
          x,
          r * (1 - Math.cos(angle)) * 0.62 * Math.min(1, angle * angle),
          1.25 -
            r * Math.sin(angle) +
            Math.max(0, 10 - j) * 1.6 +
            Math.max(0, angle - 3.14) * 5,
        );
      }
    }
    pos.needsUpdate = true;
    wall.computeVertexNormals();
    wall.computeBoundingSphere();
  }
  reshape();
  const objects = new T.Group();
  scene.add(objects);
  const mat = (color: number) => new T.MeshStandardMaterial({ color });
  const bark = mat(0x633544);
  for (let i = -11; i < 12; i += 2) {
    const path = new T.CatmullRomCurve3(
      Array.from(
        { length: 8 },
        (_, j) =>
          new T.Vector3(
            i + 0.47 * Math.sin(j * 1.3 + i),
            j * 1.4,
            -1.18 + 0.33 * Math.cos(j + i),
          ),
      ),
    );
    path.points[0].y = -0.3;
    const branch = new T.CatmullRomCurve3([
      path.points[2],
      path.points[2].clone().add(new T.Vector3(0.42, -0.71, 0.17)),
      path.points[2].clone().add(new T.Vector3(0.83, -1.6, 0.13)),
    ]);
    objects.add(new T.Mesh(new T.TubeGeometry(branch, 14, 0.046, 6), bark));
    const root = new T.Mesh(
      new T.TubeGeometry(path, 32, range(0.07, 0.19), 8),
      bark,
    );
    objects.add(root);
  }
  const rock = new T.DodecahedronGeometry(1);
  const stones = new T.InstancedMesh(rock, mat(0x80505a), 240);
  const dummy = new T.Object3D();
  for (let i = 0; i < stones.count; i++) {
    const size = range(0.015, 0.18);
    dummy.position.set(range(-12, 12), 0.03, range(-1.72, 1.4));
    dummy.scale.set(size, size * 0.65, size * 0.87);
    dummy.rotation.y = range(0, 6);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    stones.setColorAt(i, color.setHSL(0.025, 0.25, range(0.35, 0.75)));
  }
  stones.receiveShadow = true;
  objects.add(stones);
  const cap = new T.SphereGeometry(
    1,
    20,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.57,
  );
  const stalk = new T.CylinderGeometry(0.055, 0.09, 0.46, 9);
  const cream = mat(0xffd39b);
  const coral = mat(0xff6943);
  coral.emissive.set(0x802018);
  const gem = new T.CylinderGeometry(0.01, 0.105, 0.73, 5);
  const ice = mat(0x66fff3);
  ice.emissive.set(0x148a99);
  const halo = new T.SpriteMaterial({
    color: 0x45fffd,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.36,
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "white");
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  halo.map = new T.CanvasTexture(canvas);
  for (let i = -10; i <= 10; i += 2) {
    const x = i + 0.4;
    for (let j = 0; j < 3; j++) {
      const scale = range(0.6, 1.55);
      const mushroom = new T.Group();
      mushroom.position.set(x + j * 0.23, 0.09, -0.74 + j * 0.17);
      mushroom.scale.setScalar(scale);
      mushroom.rotation.z = range(-0.32, 0.32);
      const stem = new T.Mesh(stalk, cream);
      stem.position.y = 0.23;
      const top = new T.Mesh(cap, coral);
      top.position.y = 0.45;
      top.scale.set(0.31, 0.23, 0.31);
      mushroom.add(stem, top);
      for (let k = 0; k < 6; k++) {
        const spot = new T.Mesh(rock, cream);
        spot.scale.setScalar(0.037);
        spot.position.set(0.21 * Math.cos(k), 0.62, 0.21 * Math.sin(k));
        mushroom.add(spot);
      }
      objects.add(mushroom);
      const crystal = new T.Mesh(gem, ice);
      crystal.position.set(x - 1 + j * 0.13, 0.35, -0.87);
      crystal.rotation.z = (1 - j) * 0.54;
      crystal.scale.y = range(1.0, 1.8);
      objects.add(crystal);
    }
    const glow = new T.Sprite(halo);
    glow.position.set(x - 0.86, 0.74, -0.76);
    glow.scale.setScalar(2.4);
    objects.add(glow);
  }
  const water = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshPhongMaterial({
      color: 0x9ae8ff,
      specular: 0xffffff,
      shininess: 80,
      transparent: true,
      opacity: 0.8,
    }),
    32,
  );
  scene.add(water);
  const dust = new T.BufferGeometry();
  const count = quality * 100 + 100;
  const particles = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
    particles.set([range(-10, 10), range(0, 4), range(-1.6, 1.6)], i * 3);
  dust.setAttribute("position", new T.BufferAttribute(particles, 3));
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffdb8a,
      size: 0.046,
      map: halo.map,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(motes);
  const debris = new T.InstancedMesh(rock, mat(0xba7444), 48);
  scene.add(debris);
  const bursts = Array.from({ length: 48 }, () => ({
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    age: 1,
  }));
  let cursor = 0;
  return {
    tunnel,
    excavate(x: number, radius: number) {
      let changed = false;
      for (let i = 0; i < rows; i++) {
        const distance = Math.abs(i * 0.1 - 12 - x);
        const target = radius - Math.max(0, distance - 0.3) * 0.8;
        if (target > radii[i]) {
          radii[i] = target;
          changed = true;
        }
      }
      if (changed) reshape();
    },
    emit(x: number, y: number, z: number) {
      const b = bursts[cursor++ % bursts.length];
      b.age = 0;
      b.position.set(x, y, z);
      b.velocity.set(range(-1, 1), range(0.5, 2), range(-1, 1));
    },
    update(time: number, dt: number) {
      for (let i = 0; i < water.count; i++) {
        const u = (time * 0.42 + i * 0.73) % 1;
        dummy.position.set(i * 0.52 - 8, 3.5 * (1 - u * u), -0.9);
        dummy.scale.set(0.023, 0.025 + 0.038 * u, 0.023);
        dummy.updateMatrix();
        water.setMatrixAt(i, dummy.matrix);
      }
      water.instanceMatrix.needsUpdate = true;
      motes.position.y = 0.15 * Math.sin(time * 0.55);
      motes.position.x = 0.3 * Math.cos(time * 0.3);
      halo.opacity = 0.32 + 0.09 * Math.sin(time * 2);
      bursts.forEach((b, i) => {
        b.age += dt;
        b.position.addScaledVector(b.velocity, dt);
        b.velocity.y -= dt * 5;
        dummy.position.copy(b.position);
        dummy.scale.setScalar(0.055 * Math.max(0, 1 - b.age * 2));
        dummy.updateMatrix();
        debris.setMatrixAt(i, dummy.matrix);
      });
      debris.instanceMatrix.needsUpdate = true;
    },
  };
}
