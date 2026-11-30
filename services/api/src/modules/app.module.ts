import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { HealthController } from "./health.controller";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { PartiesController } from "./parties/parties.controller";
import { PartiesService } from "./parties/parties.service";
import { WatchPartyGateway } from "./parties/watch-party.gateway";
import { PrismaService } from "../database/prisma.service";

@Module({
  imports: [ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 100 }])],
  controllers: [HealthController, AuthController, PartiesController],
  providers: [PrismaService, AuthService, PartiesService, WatchPartyGateway, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
