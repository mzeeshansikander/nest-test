import { FormattingService } from './formatting.service';

describe('FormattingService', () => {
  let service: FormattingService;

  beforeEach(() => {
    service = new FormattingService();
  });

  describe('formatDate', () => {
    it('should format valid dates to ISO string', () => {
      const date = new Date('2023-01-01T12:00:00.000Z');
      expect(service.formatDate(date)).toBe('2023-01-01T12:00:00.000Z');
    });

    it('should throw error for invalid dates', () => {
      const invalidDate = new Date('invalid');
      expect(() => service.formatDate(invalidDate)).toThrow(
        'Invalid date provided',
      );
    });
  });

  describe('formatDateHuman', () => {
    it('should format dates in human-readable format', () => {
      const date = new Date('2023-01-01T12:00:00.000Z');
      const result = service.formatDateHuman(date);
      expect(result).toContain('January');
      expect(result).toContain('2023');
    });

    it('should respect locale parameter', () => {
      const date = new Date('2023-01-01T12:00:00.000Z');
      const result = service.formatDateHuman(date, 'de-DE');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should throw error for invalid dates', () => {
      const invalidDate = new Date('invalid');
      expect(() => service.formatDateHuman(invalidDate)).toThrow(
        'Invalid date provided',
      );
    });
  });

  describe('formatCurrency', () => {
    it('should format currency with default USD', () => {
      expect(service.formatCurrency(123.45)).toBe('$123.45');
    });

    it('should format currency with specified currency', () => {
      const result = service.formatCurrency(123.45, 'EUR');
      expect(result).toContain('123.45');
    });

    it('should throw error for invalid amounts', () => {
      expect(() => service.formatCurrency(NaN)).toThrow(
        'Invalid amount provided',
      );
      expect(() => service.formatCurrency('not-a-number' as any)).toThrow(
        'Invalid amount provided',
      );
    });

    it('should handle edge cases with various amounts', () => {
      expect(service.formatCurrency(0)).toBe('$0.00');
      expect(service.formatCurrency(-123.45)).toBe('-$123.45');
      expect(service.formatCurrency(0.01)).toBe('$0.01');
      expect(service.formatCurrency(1000000)).toBe('$1,000,000.00');
    });

    it('should handle different locales', () => {
      const result = service.formatCurrency(1234.56, 'USD', 'de-DE');
      expect(typeof result).toBe('string');
      // German locale formats differently, so just check it contains the amount
      expect(result).toMatch(/1[\.,]234[\.,]56/);
    });

    it('should handle various currencies', () => {
      expect(service.formatCurrency(100, 'JPY')).toContain('100');
      expect(service.formatCurrency(100, 'GBP')).toContain('100');
    });
  });

  describe('formatNumber', () => {
    it('should format numbers with default 2 decimals', () => {
      expect(service.formatNumber(123.456)).toBe('123.46');
    });

    it('should format numbers with specified decimals', () => {
      expect(service.formatNumber(123.456, 1)).toBe('123.5');
      expect(service.formatNumber(123.456, 0)).toBe('123');
    });

    it('should throw error for invalid numbers', () => {
      expect(() => service.formatNumber(NaN)).toThrow(
        'Invalid number provided',
      );
    });
  });

  describe('formatPercentage', () => {
    it('should format decimal as percentage', () => {
      expect(service.formatPercentage(0.1234)).toBe('12.3%');
    });

    it('should format with specified decimals', () => {
      expect(service.formatPercentage(0.1234, 2)).toBe('12.34%');
    });

    it('should throw error for invalid values', () => {
      expect(() => service.formatPercentage(NaN)).toThrow(
        'Invalid percentage value provided',
      );
    });
  });

  describe('formatPhoneNumber', () => {
    it('should format US phone numbers', () => {
      expect(service.formatPhoneNumber('1234567890')).toBe('(123) 456-7890');
      expect(service.formatPhoneNumber('11234567890')).toBe(
        '+1 (123) 456-7890',
      );
    });

    it('should format international phone numbers', () => {
      expect(service.formatPhoneNumber('1234567890', 'international')).toBe(
        '+1234567890',
      );
    });

    it('should handle phone numbers with existing formatting', () => {
      expect(service.formatPhoneNumber('(123) 456-7890')).toBe(
        '(123) 456-7890',
      );
    });

    it('should throw error for invalid phone numbers', () => {
      expect(() => service.formatPhoneNumber('123')).toThrow(
        'Invalid phone number format',
      );
      expect(() => service.formatPhoneNumber(123 as any)).toThrow(
        'Phone number must be a string',
      );
    });

    it('should handle edge cases with various input formats', () => {
      // Test with spaces, dashes, parentheses
      expect(service.formatPhoneNumber('123-456-7890')).toBe('(123) 456-7890');
      expect(service.formatPhoneNumber('123 456 7890')).toBe('(123) 456-7890');
      expect(service.formatPhoneNumber('(123)456-7890')).toBe('(123) 456-7890');

      // Test international format edge cases
      expect(service.formatPhoneNumber('12345678901', 'international')).toBe(
        '+12345678901',
      );
      expect(
        service.formatPhoneNumber('123456789012345', 'international'),
      ).toBe('+123456789012345');
    });

    it('should handle invalid international numbers', () => {
      expect(() =>
        service.formatPhoneNumber('123456789', 'international'),
      ).toThrow('Invalid phone number format');
    });

    it('should handle empty and whitespace strings', () => {
      expect(() => service.formatPhoneNumber('')).toThrow(
        'Invalid phone number format',
      );
      expect(() => service.formatPhoneNumber('   ')).toThrow(
        'Invalid phone number format',
      );
    });
  });

  describe('formatTitleCase', () => {
    it('should convert to title case', () => {
      expect(service.formatTitleCase('hello world')).toBe('Hello World');
      expect(service.formatTitleCase('HELLO WORLD')).toBe('Hello World');
    });

    it('should throw error for non-string input', () => {
      expect(() => service.formatTitleCase(123 as any)).toThrow(
        'Text must be a string',
      );
    });
  });

  describe('formatCamelCase', () => {
    it('should convert to camelCase', () => {
      expect(service.formatCamelCase('hello world')).toBe('helloWorld');
      expect(service.formatCamelCase('Hello World')).toBe('helloWorld');
    });

    it('should throw error for non-string input', () => {
      expect(() => service.formatCamelCase(123 as any)).toThrow(
        'Text must be a string',
      );
    });
  });

  describe('formatKebabCase', () => {
    it('should convert to kebab-case', () => {
      expect(service.formatKebabCase('hello world')).toBe('hello-world');
      expect(service.formatKebabCase('HelloWorld')).toBe('hello-world');
      expect(service.formatKebabCase('hello_world')).toBe('hello-world');
    });

    it('should throw error for non-string input', () => {
      expect(() => service.formatKebabCase(123 as any)).toThrow(
        'Text must be a string',
      );
    });
  });

  describe('truncateText', () => {
    it('should truncate long text', () => {
      expect(service.truncateText('Hello World', 5)).toBe('He...');
    });

    it('should not truncate short text', () => {
      expect(service.truncateText('Hello', 10)).toBe('Hello');
    });

    it('should use custom suffix', () => {
      expect(service.truncateText('Hello World', 5, '---')).toBe('He---');
    });

    it('should throw error for invalid inputs', () => {
      expect(() => service.truncateText(123 as any, 5)).toThrow(
        'Text must be a string',
      );
      expect(() => service.truncateText('Hello', -1)).toThrow(
        'Max length must be a non-negative number',
      );
    });
  });

  describe('formatFileSize', () => {
    it('should format bytes correctly', () => {
      expect(service.formatFileSize(0)).toBe('0 Bytes');
      expect(service.formatFileSize(1024)).toBe('1 KB');
      expect(service.formatFileSize(1048576)).toBe('1 MB');
      expect(service.formatFileSize(1073741824)).toBe('1 GB');
    });

    it('should format with specified decimals', () => {
      expect(service.formatFileSize(1536, 1)).toBe('1.5 KB');
    });

    it('should throw error for invalid input', () => {
      expect(() => service.formatFileSize(-1)).toThrow(
        'Bytes must be a non-negative number',
      );
      expect(() => service.formatFileSize(NaN)).toThrow(
        'Bytes must be a non-negative number',
      );
    });
  });

  describe('formatDuration', () => {
    it('should format milliseconds', () => {
      expect(service.formatDuration(500)).toBe('500ms');
    });

    it('should format seconds', () => {
      expect(service.formatDuration(5000)).toBe('5s');
    });

    it('should format minutes', () => {
      expect(service.formatDuration(65000)).toBe('1m 5s');
    });

    it('should format hours', () => {
      expect(service.formatDuration(3665000)).toBe('1h 1m 5s');
    });

    it('should format days', () => {
      expect(service.formatDuration(90061000)).toBe('1d 1h 1m');
    });

    it('should throw error for invalid input', () => {
      expect(() => service.formatDuration(-1)).toThrow(
        'Milliseconds must be a non-negative number',
      );
    });
  });

  describe('formatJSON', () => {
    it('should format objects as JSON', () => {
      const obj = { name: 'John', age: 30 };
      const result = service.formatJSON(obj);
      expect(result).toContain('"name": "John"');
      expect(result).toContain('"age": 30');
    });

    it('should use specified indentation', () => {
      const obj = { name: 'John' };
      const result = service.formatJSON(obj, 4);
      expect(result).toContain('    "name"');
    });

    it('should throw error for non-serializable objects', () => {
      const circular: any = {};
      circular.self = circular;
      expect(() => service.formatJSON(circular)).toThrow(
        'Unable to format object as JSON',
      );
    });
  });
});
