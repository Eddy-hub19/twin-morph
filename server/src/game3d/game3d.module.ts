import { Module } from "@nestjs/common"
import { Game3DGateway } from "./game3d.gateway"
import { ProgressStore } from "./progress.store"
import { Rooms3DService } from "./rooms3d.service"

/** 3D-режим живёт отдельно от 2D (GameModule): свой namespace, свои комнаты. */
@Module({
  providers: [Game3DGateway, Rooms3DService, ProgressStore],
})
export class Game3DModule {}
