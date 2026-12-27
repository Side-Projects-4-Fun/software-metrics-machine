import { BadRequestException } from '@nestjs/common';

export function requireSingleStringQueryParam(value: unknown, name: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new BadRequestException(`${name} must be a single string value`);
  }

  return value;
}
