import { LoggingService, LogLevel } from './logging.service';

describe('LoggingService', () => {
  let service: LoggingService;
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new LoggingService();
    // Mock console methods to avoid actual output during tests
    consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(console, 'warn').mockImplementation();
    jest.spyOn(console, 'debug').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('setContext', () => {
    it('should set the context', () => {
      service.setContext('TestContext');
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[TestContext]'),
      );
    });
  });

  describe('setCorrelationId', () => {
    it('should set the correlation ID', () => {
      const correlationId = 'test-correlation-id';
      service.setCorrelationId(correlationId);
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining(`[${correlationId}]`),
      );
    });
  });

  describe('generateCorrelationId', () => {
    it('should generate a valid UUID', () => {
      const correlationId = service.generateCorrelationId();
      expect(correlationId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });

    it('should generate unique IDs', () => {
      const id1 = service.generateCorrelationId();
      const id2 = service.generateCorrelationId();
      expect(id1).not.toBe(id2);
    });

    it('should generate multiple unique IDs in sequence', () => {
      const ids = new Set();
      for (let i = 0; i < 100; i++) {
        ids.add(service.generateCorrelationId());
      }
      expect(ids.size).toBe(100); // All should be unique
    });

    it('should generate IDs with correct format structure', () => {
      const correlationId = service.generateCorrelationId();
      const parts = correlationId.split('-');
      expect(parts).toHaveLength(5);
      expect(parts[0]).toHaveLength(8);
      expect(parts[1]).toHaveLength(4);
      expect(parts[2]).toHaveLength(4);
      expect(parts[3]).toHaveLength(4);
      expect(parts[4]).toHaveLength(12);
    });
  });

  describe('getCurrentCorrelationId', () => {
    it('should return undefined when no correlation ID is set', () => {
      expect(service.getCurrentCorrelationId()).toBeUndefined();
    });

    it('should return the current correlation ID', () => {
      const correlationId = 'test-id';
      service.setCorrelationId(correlationId);
      expect(service.getCurrentCorrelationId()).toBe(correlationId);
    });
  });

  describe('createCorrelatedLogger', () => {
    it('should create a new logger with correlation ID', () => {
      const correlationId = 'test-correlation';
      const correlatedLogger = service.createCorrelatedLogger(correlationId);
      expect(correlatedLogger.getCurrentCorrelationId()).toBe(correlationId);
    });

    it('should generate correlation ID if not provided', () => {
      const correlatedLogger = service.createCorrelatedLogger();
      expect(correlatedLogger.getCurrentCorrelationId()).toBeDefined();
      expect(correlatedLogger.getCurrentCorrelationId()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });

    it('should preserve context in new logger', () => {
      service.setContext('OriginalContext');
      const correlatedLogger = service.createCorrelatedLogger();
      correlatedLogger.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[OriginalContext]'),
      );
    });
  });

  describe('error', () => {
    it('should log error messages', () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation();
      service.error('test error');
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('ERROR: test error'),
      );
    });

    it('should include trace information', () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation();
      service.error('test error', 'stack trace');
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('"trace":"stack trace"'),
      );
    });
  });

  describe('warn', () => {
    it('should log warning messages', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
      service.warn('test warning');
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('WARN: test warning'),
      );
    });
  });

  describe('log', () => {
    it('should log info messages by default', () => {
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('INFO: test message'),
      );
    });

    it('should log with specified level', () => {
      const debugSpy = jest.spyOn(console, 'debug').mockImplementation();
      service.log(LogLevel.DEBUG, 'debug message');
      expect(debugSpy).toHaveBeenCalledWith(
        expect.stringContaining('DEBUG: debug message'),
      );
    });

    it('should include metadata', () => {
      service.log(LogLevel.INFO, 'test message', undefined, { key: 'value' });
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('{"key":"value"}'),
      );
    });
  });

  describe('debug', () => {
    it('should log debug messages', () => {
      const debugSpy = jest.spyOn(console, 'debug').mockImplementation();
      service.debug('debug message');
      expect(debugSpy).toHaveBeenCalledWith(
        expect.stringContaining('DEBUG: debug message'),
      );
    });
  });

  describe('verbose', () => {
    it('should log verbose messages', () => {
      service.verbose('verbose message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('VERBOSE: verbose message'),
      );
    });
  });

  describe('logOperationStart', () => {
    it('should log operation start', () => {
      service.logOperationStart('testOperation');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Starting operation: testOperation'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"operation":"testOperation"'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"phase":"start"'),
      );
    });

    it('should include metadata', () => {
      service.logOperationStart('testOperation', { userId: '123' });
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"userId":"123"'),
      );
    });
  });

  describe('logOperationComplete', () => {
    it('should log operation completion', () => {
      service.logOperationComplete('testOperation', 1500);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Completed operation: testOperation (1500ms)'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"duration":1500'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"phase":"complete"'),
      );
    });
  });

  describe('logOperationError', () => {
    it('should log operation errors', () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation();
      const error = new Error('Test error');
      service.logOperationError('testOperation', error);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Operation failed: testOperation - Test error'),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('"phase":"error"'),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('"error":"Test error"'),
      );
    });
  });

  describe('logRequestStart', () => {
    it('should log request start', () => {
      service.logRequestStart('GET', '/api/test');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('GET /api/test'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"type":"request"'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"phase":"start"'),
      );
    });
  });

  describe('logRequestComplete', () => {
    it('should log request completion', () => {
      service.logRequestComplete('GET', '/api/test', 200, 150);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('GET /api/test 200 (150ms)'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"statusCode":200'),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"duration":150'),
      );
    });
  });

  describe('log formatting', () => {
    it('should include timestamp', () => {
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/),
      );
    });

    it('should include correlation ID when set', () => {
      service.setCorrelationId('test-correlation');
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[test-correlation]'),
      );
    });

    it('should include context when set', () => {
      service.setContext('TestService');
      service.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[TestService]'),
      );
    });

    it('should handle non-string messages', () => {
      const obj = { key: 'value' };
      service.log(obj);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('{"key":"value"}'),
      );
    });

    it('should handle various message types', () => {
      // Test with different data types
      service.log(123);
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('123'));

      service.log(true);
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('true'));

      service.log(null);
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('null'));

      service.log(undefined);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('undefined'),
      );

      service.log([1, 2, 3]);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[1,2,3]'),
      );
    });

    it('should handle complex nested objects', () => {
      const complexObj = {
        user: { id: 1, name: 'John' },
        settings: { theme: 'dark', notifications: true },
        data: [
          { type: 'A', value: 100 },
          { type: 'B', value: 200 },
        ],
      };
      service.log(complexObj);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('"user":{"id":1,"name":"John"}'),
      );
    });

    it('should format log entries without correlation ID or context', () => {
      const newService = new LoggingService();
      newService.log('test message');
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringMatching(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z \[LoggingService\] INFO: test message$/,
        ),
      );
    });
  });
});
