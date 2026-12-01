import "reflect-metadata";
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });

async function bootstrap() {
  const production = process.env.NODE_ENV === "production";
  if (production) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required in production.");
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");
    if (!process.env.CORS_ORIGIN) throw new Error("CORS_ORIGIN must be explicitly configured in production.");
  }
  const { AppModule } = await import("./modules/app.module");
  const { NestFactory } = await import("@nestjs/core");
  const { ValidationPipe } = await import("@nestjs/common");
  const helmet = (await import("helmet")).default;
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  app.use(helmet());
  app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? "http://localhost:8081").split(",").map(value => value.trim()), credentials: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
  await app.listen(port, "0.0.0.0");
  console.log(`WatchUsParty API listening on :${port}`);
}
void bootstrap();
