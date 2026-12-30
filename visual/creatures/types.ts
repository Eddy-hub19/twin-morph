import type * as T from "three";
export type CreatureState = "idle" | "move" | "dig" | "climb" | "carry" | "jump" | "swim" | "tongue" | "brace" | "downed";
export interface CreaturePose { speed: number; state: CreatureState; }
export interface CreatureModel {
  root: T.Group; // позицію та rotation.y root задає gameplay — модель їх НЕ змінює
  update(pose: CreaturePose, time: number, dt: number): void; // speed 0..1
  dispose(): void; // звільнити geometry/material/texture
}
