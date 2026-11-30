import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { PartiesController } from "./parties/parties.controller";
import { PartiesService } from "./parties/parties.service";
import { WatchPartyGateway } from "./parties/watch-party.gateway";
import { PrismaService } from "../database/prisma.service";

@Module({
  controllers: [HealthController, AuthController, PartiesController],
  providers: [PrismaService, AuthService, PartiesService, WatchPartyGateway],
})
export class AppModule {}
