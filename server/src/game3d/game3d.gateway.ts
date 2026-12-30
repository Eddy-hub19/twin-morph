import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets"
import type { Namespace, Socket } from "socket.io"
import { NAMESPACE_3D, PROTOCOL_VERSION, type DevCommand, type Join3DAck, type Join3DPayload, type SoloControl } from "../../../shared/sim3d/protocol"
import { getFrontendUrl } from "../frontend-url"
import { DevAccess } from "./dev.access"
import { Rooms3DService, type Room3D } from "./rooms3d.service"

type Socket3D = Socket & { data: { roomCode?: string; playerId?: string } }

@WebSocketGateway({ namespace: NAMESPACE_3D, cors: { origin: getFrontendUrl(), credentials: true } })
export class Game3DGateway implements OnGatewayInit, OnGatewayDisconnect {
  private namespace!: Namespace

  constructor(
    private readonly rooms: Rooms3DService,
    private readonly access: DevAccess,
  ) {}

  public afterInit(namespace: Namespace): void {
    this.namespace = namespace
    this.rooms.onSnapshot((code, snapshot) => this.namespace.to(code).emit("snapshot", snapshot))
  }

  @SubscribeMessage("join")
  public async join(@ConnectedSocket() client: Socket3D, @MessageBody() payload: Join3DPayload): Promise<Join3DAck> {
    if (payload?.protocol !== PROTOCOL_VERSION) return { ok: false, error: "Версия игры устарела — обновите страницу" }
    if (typeof payload.sessionId !== "string" || !payload.sessionId) return { ok: false, error: "sessionId обязателен" }
    try {
      this.leave(client)
      const code = typeof payload.roomCode === "string" ? payload.roomCode : undefined
      const { room, seat, replacedSocketId } = this.rooms.join(payload.sessionId, client.id, code, payload.solo === true)
      if (replacedSocketId) {
        const previous = this.namespace.sockets.get(replacedSocketId) as Socket3D | undefined
        previous?.emit("replaced")
        previous?.disconnect(true)
      }
      client.data.roomCode = room.code
      client.data.playerId = seat.playerId
      await client.join(room.code)
      return this.welcome(room, seat.playerId)
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Не удалось войти" }
    }
  }

  @SubscribeMessage("resync")
  public resync(@ConnectedSocket() client: Socket3D): Join3DAck {
    const room = client.data.roomCode ? this.rooms.get(client.data.roomCode) : undefined
    if (!room || !client.data.playerId) return { ok: false, error: "Вы не в комнате" }
    return this.welcome(room, client.data.playerId)
  }

  @SubscribeMessage("input")
  public input(@ConnectedSocket() client: Socket3D, @MessageBody() frames: unknown): void {
    if (client.data.roomCode) this.rooms.pushInput(client.data.roomCode, client.id, frames)
  }

  @SubscribeMessage("control")
  public control(@ConnectedSocket() client: Socket3D, @MessageBody() control: SoloControl): void {
    if (client.data.roomCode) this.rooms.control(client.data.roomCode, client.id, control)
  }

  @SubscribeMessage("emote")
  public emote(@ConnectedSocket() client: Socket3D, @MessageBody() emote: unknown): void {
    if (client.data.roomCode) this.rooms.emote(client.data.roomCode, client.id, emote)
  }

  @SubscribeMessage("respawn")
  public respawn(@ConnectedSocket() client: Socket3D): void {
    if (client.data.roomCode) this.rooms.respawn(client.data.roomCode, client.id)
  }

  @SubscribeMessage("echo")
  public echo(): true {
    return true
  }

  @SubscribeMessage("dev")
  public dev(@ConnectedSocket() client: Socket3D, @MessageBody() payload: { key?: unknown; command?: DevCommand }): { ok: boolean; error?: string } {
    if (!this.access.allows(client.handshake.address, payload?.key)) return { ok: false, error: "Нет доступа" }
    const code = client.data.roomCode
    const command = payload.command
    if (!code || !command || !this.rooms.dev(code, command)) return { ok: false, error: "Команда не выполнена" }
    if (command.type === "warp" || command.type === "restart") this.namespace.to(code).emit("reload")
    return { ok: true }
  }

  public handleDisconnect(client: Socket3D): void {
    this.leave(client)
  }

  private leave(client: Socket3D): void {
    if (!client.data.roomCode) return
    this.rooms.disconnect(client.data.roomCode, client.id)
    void client.leave(client.data.roomCode)
    client.data.roomCode = undefined
  }

  /** Полное состояние для вошедшего. takeSnapshot() забирает накопленные
   * клетки/события, поэтому тут его не вызываем повторно впустую: сначала
   * отдаём их всем, затем тот же снимок — вошедшему. */
  private welcome(room: Room3D, playerId: string): Join3DAck {
    const snapshot = room.match.takeSnapshot()
    this.namespace.to(room.code).emit("snapshot", snapshot)
    return {
      ok: true,
      playerId: room.solo ? room.solo.ids[room.solo.active] : playerId,
      solo: room.solo ? { ids: room.solo.ids, active: room.solo.active, together: room.solo.together } : undefined,
      roomCode: room.code,
      levelId: room.match.level.id,
      seed: room.match.seed,
      cells: room.match.diff(),
      snapshot: { ...snapshot, events: [] },
    }
  }
}
