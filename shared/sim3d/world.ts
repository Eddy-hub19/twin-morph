import type { LevelDefinition } from "./level"
import { VoxelWorld } from "./voxel"

export function createLevelWorld(level: LevelDefinition, seed: number): VoxelWorld {
  const world = new VoxelWorld(level.size)
  level.generate(world, seed)
  return world
}
