import "reflect-metadata";
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });

async function bootstrap() {
  const { AppModule } = await import("./modules/app.module");
  const { NestFactory } = await import("@nestjs/core");
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:8081"] });
  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
  console.log(`WatchUsParty API listening on :${port}`);
}
void bootstrap();
