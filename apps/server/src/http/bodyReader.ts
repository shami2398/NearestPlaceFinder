import { ValidationError } from '@npf/core';

/**
 * Checks the shape of untrusted JSON: field names and types. Rules about values
 * (coordinate range, K, cell size, ids) stay in @npf/core, so they exist only once.
 */
export class BodyReader {
  private constructor(
    private readonly fields: Readonly<Record<string, unknown>>,
    private readonly path: string,
  ) {}

  /** Unknown fields are rejected, so a typo like "cellsize" cannot be silently ignored. */
  static from(value: unknown, allowed: readonly string[], path = ''): BodyReader {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new ValidationError(
        path ? `"${path}" must be an object` : 'The request body must be a JSON object',
      );
    }
    const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
      const names = unknown.map((key) => `"${path ? `${path}.` : ''}${key}"`).join(', ');
      throw new ValidationError(`Unknown field ${names}. Allowed: ${allowed.join(', ')}`);
    }
    return new BodyReader(value as Record<string, unknown>, path ? `${path}.` : '');
  }

  has(name: string): boolean {
    return this.fields[name] !== undefined;
  }

  number(name: string, fallback?: number): number {
    return this.read(name, 'a number', (v): v is number => typeof v === 'number', fallback);
  }

  string(name: string, fallback?: string): string {
    return this.read(name, 'a string', (v): v is string => typeof v === 'string', fallback);
  }

  /** A whole number in a range. For limits that belong to the API rather than to core. */
  integer(name: string, min: number, max: number, fallback?: number): number {
    const value = this.number(name, fallback);
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new ValidationError(
        `"${this.path}${name}" must be a whole number from ${min} to ${max}, received ${value}`,
      );
    }
    return value;
  }

  array(name: string, fallback?: readonly unknown[]): readonly unknown[] {
    return this.read(name, 'an array', (v): v is unknown[] => Array.isArray(v), fallback);
  }

  object(name: string, allowed: readonly string[]): BodyReader {
    if (!this.has(name)) throw new ValidationError(`"${this.path}${name}" is required`);
    return BodyReader.from(this.fields[name], allowed, `${this.path}${name}`);
  }

  private read<T>(
    name: string,
    expected: string,
    matches: (value: unknown) => value is T,
    fallback: T | undefined,
  ): T {
    const value = this.fields[name];
    if (value === undefined) {
      if (fallback !== undefined) return fallback;
      throw new ValidationError(`"${this.path}${name}" is required`);
    }
    if (!matches(value)) throw new ValidationError(`"${this.path}${name}" must be ${expected}`);
    return value;
  }
}
