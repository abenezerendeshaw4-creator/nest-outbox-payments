import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Shared HTTP setup so tests and main.ts configure the app identically. */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
}
