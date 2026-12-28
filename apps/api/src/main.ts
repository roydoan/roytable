import 'reflect-metadata';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:8080')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins.length ? corsOrigins : true,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'xc-token', 'Accept-Language'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('RoyTable API')
    .setDescription(
      'Local-first & Cloud-optional ERP / Spreadsheet Platform API (Auth, 2FA TOTP, Workspaces, Bases, Dynamic DDL, Workflows, Docs, Dashboards, Classic Apps, AI Gateway & MCP)',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'xc-token', in: 'header' }, 'xc-token')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('swagger', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const rawAuthMode = (process.env.AUTH_MODE || 'local').toLowerCase();
  const authMode = rawAuthMode === 'team' || rawAuthMode === 'jwt' || rawAuthMode === 'multi_user' ? 'team' : 'local';
  const port = Number(process.env.API_PORT || 8080);
  const host =
    authMode === 'local'
      ? '127.0.0.1'
      : process.env.API_HOST?.trim() || '0.0.0.0';
  await app.listen(port, host);
  logger.log(`RoyTable API running on http://${host}:${port} (AUTH_MODE=${authMode})`);
  logger.log(`Swagger UI available at http://localhost:${port}/swagger`);
}

bootstrap();
