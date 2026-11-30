import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok", database: "connected", service: "watchusparty-api", timestamp: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException({ status: "unavailable", database: "disconnected" });
    }
  }
  @Get("live")
  live() { return { status: "alive", timestamp: new Date().toISOString() }; }
}
