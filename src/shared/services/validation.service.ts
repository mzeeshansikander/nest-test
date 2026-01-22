import { Injectable } from '@nestjs/common';

/**
 * ValidationService provides essential input validation utilities
 */
@Injectable()
export class ValidationService {
  /**
   * Validates if a value is not null, undefined, or empty string
   */
  validateRequired(value: any, fieldName: string): boolean {
    if (value === null || value === undefined || value === '') {
      throw new Error(`${fieldName} is required`);
    }
    return true;
  }

  /**
   * Validates if a string is a valid UUID
   */
  validateUUID(uuid: string, fieldName: string = 'id'): boolean {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(uuid)) {
      throw new Error(`${fieldName} must be a valid UUID`);
    }
    return true;
  }

  /**
   * Sanitizes a string by removing potentially harmful characters
   */
  sanitizeString(input: string): string {
    if (typeof input !== 'string') {
      return '';
    }
    return input.replace(/<[^>]*>/g, '').trim();
  }

  /**
   * Validates an object against a simple schema
   */
  validateObject(obj: any, schema: Record<string, any>): boolean {
    if (!obj || typeof obj !== 'object') {
      throw new Error('Input must be an object');
    }

    for (const [field, rules] of Object.entries(schema)) {
      const value = obj[field];

      if (rules.required) {
        this.validateRequired(value, field);
      }

      if (value !== undefined && value !== null && rules.type) {
        if (typeof value !== rules.type) {
          throw new Error(`${field} must be of type ${rules.type}`);
        }
      }
    }

    return true;
  }
}
