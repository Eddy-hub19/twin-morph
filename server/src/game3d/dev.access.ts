import { Injectable } from "@nestjs/common"
import { createHash, timingSafeEqual } from "node:crypto"

const MIN_KEY_LENGTH = 12
const MAX_FAILURES = 5
const LOCK_MS = 10 * 60_000

const digest = (value: string) => createHash("sha256").update(value).digest()

/**
 * Доступ к инструментам разработчика. Без переменной DEV_TOOLS_KEY они
 * выключены целиком — так и должно быть на публичном сервере.
 */
@Injectable()
export class DevAccess {
  private failures = new Map<string, { count: number; until: number }>()

  public allows(address: string, key: unknown, now = Date.now()): boolean {
    const expected = process.env.DEV_TOOLS_KEY
    if (!expected || expected.length < MIN_KEY_LENGTH || typeof key !== "string") return false
    let entry = this.failures.get(address)
    if (entry && now >= entry.until) {
      this.failures.delete(address)
      entry = undefined
    }
    if (entry && entry.count >= MAX_FAILURES) return false
    if (timingSafeEqual(digest(key), digest(expected))) return true
    this.failures.set(address, { count: (entry?.count ?? 0) + 1, until: now + LOCK_MS })
    return false
  }
}
