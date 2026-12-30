import { Injectable, Logger } from "@nestjs/common"
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { MatchSave } from "../../../shared/sim3d/match"

export interface CampaignSave extends MatchSave {
  roomCode: string
  /** Кто за каким персонажем: после перезапуска игроки получают своих. */
  seats: { sessionId: string; slot: 0 | 1 }[]
  savedAt: number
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

  public load(roomCode: string): CampaignSave | null {
    try {
      const save = JSON.parse(readFileSync(this.path(roomCode), "utf8")) as CampaignSave
      return save.version === 2 ? save : null
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") this.logger.warn(`Не прочитано сохранение: ${String(error)}`)
      return null
    }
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
