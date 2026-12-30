import type { LevelDefinition } from "../level"
import { level1 } from "./level1"

export const LEVELS: LevelDefinition[] = [level1]

export function getLevel(id: string): LevelDefinition {
  const level = LEVELS.find((candidate) => candidate.id === id)
  if (!level) throw new Error(`Unknown level: ${id}`)
  return level
}
