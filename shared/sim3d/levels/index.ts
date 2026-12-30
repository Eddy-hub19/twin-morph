import type { LevelDefinition } from "../level"
import { anthill } from "./anthill"
import { deep } from "./deep"
import { pond } from "./pond"
import { roots } from "./roots"
import { tide } from "./tide"

/** Порядок кампании: следующий уровень открывается метаморфозой. */
export const LEVELS: LevelDefinition[] = [roots, anthill, pond, deep, tide]

export function getLevel(id: string): LevelDefinition {
  const level = LEVELS.find((candidate) => candidate.id === id)
  if (!level) throw new Error(`Unknown level: ${id}`)
  return level
}
