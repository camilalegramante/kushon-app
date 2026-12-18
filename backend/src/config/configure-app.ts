import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
  ValidationPipeOptions,
} from '@nestjs/common';

export const validationOptions: ValidationPipeOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  stopAtFirstError: true,
  exceptionFactory: (errors) =>
    new BadRequestException(validationMessages(errors)),
};

/** The DTOs' messages as a flat list without repetitions, ready to show to users. */
function validationMessages(errors: ValidationError[]): string[] {
  const messages = errors.flatMap(
    ({ property, constraints = {}, children }) => [
      ...Object.entries(constraints).map(([rule, message]) =>
        rule === 'whitelistValidation'
          ? `Campo não permitido: ${property}`
          : message,
      ),
      ...validationMessages(children ?? []),
    ],
  );
  return [...new Set(messages)];
}

/** Request handling shared by the real server (main.ts) and the e2e tests. */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe(validationOptions));
  app.setGlobalPrefix('api');
}
