import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { PartiesController } from "./parties/parties.controller";
import { PartiesService } from "./parties/parties.service";\nimport { WatchPartyGateway } from "./parties/watch-party.gateway";

@Module({
  controllers: [HealthController, AuthController, PartiesController],
  providers: [AuthService, PartiesService, WatchPartyGateway],
})
export class AppModule {}
