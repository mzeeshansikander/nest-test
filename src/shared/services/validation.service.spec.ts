import { Test, TestingModule } from '@nestjs/testing';
import { ValidationService } from './validation.service';

describe('ValidationService', () => {
  let service: ValidationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ValidationService],
    }).compile();

    service = module.get<ValidationService>(ValidationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateRequired', () => {
    it('should return true for non-empty values', () => {
      expect(service.validateRequired('test', 'field')).toBe(true);
      expect(service.validateRequired(123, 'field')).toBe(true);
      expect(service.validateRequired(true, 'field')).toBe(true);
      expect(service.validateRequired({}, 'field')).toBe(true);
    });

    it('should throw error for empty values', () => {
      expect(() => service.validateRequired(null, 'field')).toThrow(
        'field is required',
      );
      expect(() => service.validateRequired(undefined, 'field')).toThrow(
        'field is required',
      );
      expect(() => service.validateRequired('', 'field')).toThrow(
        'field is required',
      );
    });
  });

  describe('validateUUID', () => {
    it('should return true for valid UUIDs', () => {
      expect(service.validateUUID('123e4567-e89b-12d3-a456-426614174000')).toBe(
        true,
      );
      expect(service.validateUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(
        true,
      );
    });

    it('should throw error for invalid UUIDs', () => {
      expect(() => service.validateUUID('not-a-uuid')).toThrow(
        'id must be a valid UUID',
      );
      expect(() => service.validateUUID('123e4567-e89b-12d3-a456')).toThrow(
        'id must be a valid UUID',
      );
    });
  });

  describe('sanitizeString', () => {
    it('should remove HTML tags', () => {
      expect(service.sanitizeString('<p>Hello</p>')).toBe('Hello');
      expect(service.sanitizeString('<div>Test</div>')).toBe('Test');
    });

    it('should handle non-string input', () => {
      expect(service.sanitizeString(123 as any)).toBe('');
      expect(service.sanitizeString(null as any)).toBe('');
    });

    it('should trim whitespace', () => {
      expect(service.sanitizeString('  test  ')).toBe('test');
    });
  });

  describe('validateObject', () => {
    it('should validate required fields', () => {
      const obj = { name: 'test', age: 25 };
      const schema = {
        name: { required: true, type: 'string' },
        age: { required: true, type: 'number' },
      };

      expect(service.validateObject(obj, schema)).toBe(true);
    });

    it('should throw error for missing required fields', () => {
      const obj = { name: 'test' };
      const schema = {
        name: { required: true, type: 'string' },
        age: { required: true, type: 'number' },
      };

      expect(() => service.validateObject(obj, schema)).toThrow(
        'age is required',
      );
    });

    it('should validate field types', () => {
      const obj = { name: 123 };
      const schema = {
        name: { required: true, type: 'string' },
      };

      expect(() => service.validateObject(obj, schema)).toThrow(
        'name must be of type string',
      );
    });

    it('should throw error for non-object input', () => {
      expect(() => service.validateObject('not-an-object', {})).toThrow(
        'Input must be an object',
      );
      expect(() => service.validateObject(null, {})).toThrow(
        'Input must be an object',
      );
    });
  });
});
