import { Module } from "@nestjs/common"
import { GameModule } from "./game/game.module"
import { Game3DModule } from "./game3d/game3d.module"
import { AppController } from "./app.controller"

@Module({
  imports: [GameModule, Game3DModule],
  controllers: [AppController],
})
export class AppModule {}
