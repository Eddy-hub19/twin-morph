import * as T from "three";

export function parts() {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const sphere = new T.SphereGeometry(1, 16, 10);
  const geometries: T.BufferGeometry[] = [sphere];
  const materials: T.Material[] = [];

  function paint(color: number, roughness = 0.48) {
    const material = new T.MeshStandardMaterial({ color, roughness });
    materials.push(material);
    return material;
  }

  function group(parent: T.Group, x: number, y: number, z: number) {
    const joint = new T.Group();
    joint.position.set(x, y, z);
    parent.add(joint);
    return joint;
  }

  function ball(
    parent: T.Group, material: T.Material,
    x: number, y: number, z: number,
    width: number, height = width, depth = width,
  ) {
    const mesh = new T.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const dark = paint(0x281731, 0.25);
  const blush = paint(0xff745f);
  const white = new T.MeshBasicMaterial({ color: 0xfffaf0 });
  materials.push(white);

  function eye(parent: T.Group, side: number, x: number, y: number, z: number) {
    const lid = group(parent, side * x, y, z);
    lid.rotation.y = side * 0.42;
    ball(lid, dark, 0, 0, 0, 0.055, 0.073, 0.035);
    ball(lid, white, -0.015, 0.026, 0.031, 0.015, 0.016, 0.009);
    ball(lid, white, 0.018, -0.013, 0.032, 0.007);
    return lid;
  }

  function smile(parent: T.Group, y: number, z: number, width: number) {
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(-width, 0, -0.009),
      new T.Vector3(0, -0.023, 0),
      new T.Vector3(width, 0, -0.009),
    ]);
    const tube = new T.TubeGeometry(curve, 12, 0.008, 6);
    geometries.push(tube);
    const mouth = new T.Mesh(tube, dark);
    mouth.position.set(0, y, z);
    parent.add(mouth);
    return mouth;
  }

  function dispose() {
    for (const resource of [...geometries, ...materials]) resource.dispose();
  }

  return { root, body, paint, group, ball, dark, blush, eye, smile, dispose };
}

export function blink(time: number) {
  return Math.max(0, 1 - Math.abs(time % 4 - 2) / 0.12);
}

export function legs(partsKit: ReturnType<typeof parts>, color: T.Material) {
  const { body, group, ball, dark } = partsKit;
  return [-1, 1].flatMap(side => [-1, 0, 1].map(row => {
    const joint = group(body, side * 0.12, 0.17, row * 0.12);
    joint.rotation.order = "YXZ";
    joint.rotation.y = -side * row * 0.54;
    ball(joint, color, side * 0.095, -0.065, 0, 0.14, 0.035, 0.035)
      .rotation.z = -side * 0.59;
    ball(joint, dark, side * 0.19, -0.138, 0.016, 0.052, 0.032, 0.065);
    return { joint, side, row };
  }));
}
