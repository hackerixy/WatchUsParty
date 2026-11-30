import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./modules/app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:8081"] });
  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
  console.log(`WatchUsParty API listening on :${port}`);
}
void bootstrap();
