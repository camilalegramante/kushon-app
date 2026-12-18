import {
  BadRequestException,
  Injectable,
  PipeTransform,
  Type,
  ValidationPipe,
} from '@nestjs/common';
import { validationOptions } from '../../config/configure-app';

/**
 * Just T. Global pipes run first and see the raw body; naming the DTO class directly
 * would make them reject multipart requests for having a `data` field.
 */
export type JsonData<T> = T;

/**
 * Validates a body sent either as JSON or as multipart with the JSON in a `data`
 * field. The global ValidationPipe cannot see inside that field, so declare the
 * parameter as `@Body(new JsonDataPipe(SomeDto)) dto: JsonData<SomeDto>`.
 */
@Injectable()
export class JsonDataPipe<T extends object> implements PipeTransform {
  private readonly validator = new ValidationPipe({
    ...validationOptions,
    expectedType: this.dto,
  });

  constructor(private readonly dto: Type<T>) {}

  transform(body: { data?: unknown } | undefined): Promise<T> {
    const value = typeof body?.data === 'string' ? parse(body.data) : body;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BadRequestException('Dados inválidos');
    }
    return this.validator.transform(value, { type: 'body' }) as Promise<T>;
  }
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new BadRequestException('Dados inválidos');
  }
}
