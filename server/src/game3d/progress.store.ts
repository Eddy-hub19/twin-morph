import { Injectable, Logger } from "@nestjs/common"
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { MatchSave } from "../../../shared/sim3d/match"
import { migrateSave, SaveError } from "../../../shared/sim3d/migrate"

export interface CampaignSave extends MatchSave {
  roomCode: string
  /** Кто за каким персонажем: после перезапуска игроки получают своих. */
  seats: { sessionId: string; slot: 0 | 1 }[]
  savedAt: number
  solo?: boolean
}

/**
 * Сохранения кампании по коду комнаты. Файлы на диске: на бесплатном Render
 * диск эфемерный, поэтому прогресс там переживает простои процесса, но не
 * редеплой. Для постоянного хранения достаточно заменить этот класс (БД).
 */
@Injectable()
export class ProgressStore {
  private readonly logger = new Logger(ProgressStore.name)
  private readonly directory = process.env.PROGRESS_DIR ?? join(process.cwd(), ".progress")

  private path(roomCode: string): string {
    if (!/^[A-Z0-9]{6}$/.test(roomCode)) throw new Error("Invalid room code")
    return join(this.directory, `${roomCode}.json`)
  }

  /** Занят ли код каким-либо файлом, читаемым или нет: такой не переиспользуем. */
  public exists(roomCode: string): boolean {
    return existsSync(this.path(roomCode))
  }

  /**
   * null — сохранения нет. Старый формат переносится, а оригинал остаётся рядом
   * как `<код>.v<N>.bak.json`. Непонятный файл не трогаем и бросаем SaveError.
   */
  public load(roomCode: string): CampaignSave | null {
    const file = this.path(roomCode)
    let text: string
    try {
      text = readFileSync(file, "utf8")
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
      throw this.unreadable(roomCode, error)
    }
    try {
      const { save, from, restored } = migrateSave(JSON.parse(text) as CampaignSave)
      if (from !== save.version) {
        this.backup(roomCode, `v${from}`)
        this.logger.log(`Сохранение ${roomCode}: версия ${from} → ${save.version}${restored ? ", с контрольной точки" : ""}`)
      }
      return { ...save, seats: save.seats ?? [] }
    } catch (error) {
      throw this.unreadable(roomCode, error)
    }
  }

  /** Копия файла рядом; существующую копию не перезаписываем. */
  public backup(roomCode: string, tag: string): void {
    const target = this.path(roomCode).replace(/json$/, `${tag}.bak.json`)
    if (existsSync(this.path(roomCode)) && !existsSync(target)) copyFileSync(this.path(roomCode), target)
  }

  private unreadable(roomCode: string, error: unknown): SaveError {
    this.logger.warn(`Не прочитано сохранение ${roomCode}: ${String(error)}`)
    return new SaveError(
      error instanceof SaveError ? `${error.message}. Файл сохранён без изменений.` : "Сохранение повреждено. Файл сохранён без изменений.",
    )
  }

  public save(save: CampaignSave): void {
    try {
      mkdirSync(this.directory, { recursive: true })
      const target = this.path(save.roomCode)
      writeFileSync(`${target}.tmp`, JSON.stringify(save))
      renameSync(`${target}.tmp`, target)
    } catch (error) {
      this.logger.error(`Не сохранён прогресс: ${String(error)}`)
    }
  }
}
