import { Test, TestingModule } from '@nestjs/testing';
import { BaseAgent } from './base-agent.abstract';
import {
  ValidationService,
  LoggingService,
  FormattingService,
  AgentRequest,
  AgentResponse,
} from '../../shared';

// Concrete implementation for testing
class TestAgent extends BaseAgent {
  getAgentType(): string {
    return 'test-agent';
  }

  canHandle(requestType: string): boolean {
    return (
      requestType === 'test-operation' || requestType === 'another-operation'
    );
  }

  protected async processRequest(request: AgentRequest): Promise<any> {
    if (request.type === 'test-operation') {
      return {
        message: 'Test operation completed',
        data: request.payload,
      };
    }
    if (request.type === 'another-operation') {
      return {
        result: 'Another operation result',
        timestamp: new Date(),
      };
    }
    throw new Error('Unsupported operation');
  }
}

// Test agent that throws errors
class ErrorTestAgent extends BaseAgent {
  getAgentType(): string {
    return 'error-test-agent';
  }

  canHandle(requestType: string): boolean {
    return requestType === 'error-operation';
  }

  protected async processRequest(request: AgentRequest): Promise<any> {
    throw new Error('Test error message');
  }
}

describe('BaseAgent', () => {
  let testAgent: TestAgent;
  let errorTestAgent: ErrorTestAgent;
  let validationService: ValidationService;
  let loggingService: LoggingService;
  let formattingService: FormattingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ValidationService,
        LoggingService,
        FormattingService,
        TestAgent,
        ErrorTestAgent,
      ],
    }).compile();

    testAgent = module.get<TestAgent>(TestAgent);
    errorTestAgent = module.get<ErrorTestAgent>(ErrorTestAgent);
    validationService = module.get<ValidationService>(ValidationService);
    loggingService = module.get<LoggingService>(LoggingService);
    formattingService = module.get<FormattingService>(FormattingService);
  });

  describe('Basic Functionality', () => {
    it('should be defined', () => {
      expect(testAgent).toBeDefined();
      expect(errorTestAgent).toBeDefined();
    });

    it('should return correct agent type', () => {
      expect(testAgent.getAgentType()).toBe('test-agent');
      expect(errorTestAgent.getAgentType()).toBe('error-test-agent');
    });

    it('should correctly identify handleable requests', () => {
      expect(testAgent.canHandle('test-operation')).toBe(true);
      expect(testAgent.canHandle('another-operation')).toBe(true);
      expect(testAgent.canHandle('unsupported-operation')).toBe(false);
    });
  });

  describe('Request Processing', () => {
    const validRequest: AgentRequest = {
      type: 'test-operation',
      payload: { testData: 'test value' },
      requestId: '123e4567-e89b-12d3-a456-426614174000',
      metadata: { source: 'test' },
    };

    it('should process valid request successfully', async () => {
      const response = await testAgent.process(validRequest);

      expect(response.success).toBe(true);
      expect(response.data).toEqual({
        message: 'Test operation completed',
        data: { testData: 'test value' },
      });
      expect(response.metadata.agentType).toBe('test-agent');
      expect(response.metadata.requestId).toBe(validRequest.requestId);
      expect(response.metadata.timestamp).toBeInstanceOf(Date);
      expect(response.metadata.processingTimeMs).toBeGreaterThanOrEqual(0);
      expect(response.error).toBeUndefined();
    });

    it('should handle different operation types', async () => {
      const anotherRequest: AgentRequest = {
        type: 'another-operation',
        payload: { data: 'another test' },
        requestId: '123e4567-e89b-12d3-a456-426614174001',
      };

      const response = await testAgent.process(anotherRequest);

      expect(response.success).toBe(true);
      expect(response.data.result).toBe('Another operation result');
      expect(response.data.timestamp).toBeDefined();
    });

    it('should format dates in response data', async () => {
      const anotherRequest: AgentRequest = {
        type: 'another-operation',
        payload: { data: 'test' },
        requestId: '123e4567-e89b-12d3-a456-426614174002',
      };

      const response = await testAgent.process(anotherRequest);

      expect(response.success).toBe(true);
      expect(typeof response.data.timestamp).toBe('string');
      expect(response.data.timestamp).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    });
  });

  describe('Request Validation', () => {
    it('should reject request with missing type', async () => {
      const invalidRequest = {
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain('request.type is required');
    });

    it('should reject request with missing payload', async () => {
      const invalidRequest = {
        type: 'test-operation',
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain('request.payload is required');
    });

    it('should reject request with missing requestId', async () => {
      const invalidRequest = {
        type: 'test-operation',
        payload: { testData: 'test value' },
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'request.requestId is required',
      );
    });

    it('should reject request with invalid UUID format', async () => {
      const invalidRequest: AgentRequest = {
        type: 'test-operation',
        payload: { testData: 'test value' },
        requestId: 'invalid-uuid',
      };

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'request.requestId must be a valid UUID',
      );
    });

    it('should reject request with empty type', async () => {
      const invalidRequest: AgentRequest = {
        type: '',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain('must be a non-empty string');
    });
  });

  describe('Error Handling', () => {
    const validRequest: AgentRequest = {
      type: 'error-operation',
      payload: { testData: 'test value' },
      requestId: '123e4567-e89b-12d3-a456-426614174000',
    };

    it('should handle processing errors gracefully', async () => {
      const response = await errorTestAgent.process(validRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('PROCESSING_ERROR');
      expect(response.error?.message).toBe('Test error message');
      expect(response.error?.details).toBeDefined();
      expect(response.error?.details.stack).toBeDefined();
      expect(response.metadata.agentType).toBe('error-test-agent');
      expect(response.metadata.requestId).toBe(validRequest.requestId);
    });

    it('should handle unsupported request types', async () => {
      const unsupportedRequest: AgentRequest = {
        type: 'unsupported-operation',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await testAgent.process(unsupportedRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('UNSUPPORTED_REQUEST_TYPE');
      expect(response.error?.message).toContain('cannot handle request type');
    });

    it('should map different error types to appropriate codes', async () => {
      // Test validation error mapping
      const invalidRequest = {
        type: 'test-operation',
        requestId: 'invalid-uuid',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Response Formatting', () => {
    const validRequest: AgentRequest = {
      type: 'test-operation',
      payload: { testData: 'test value' },
      requestId: '123e4567-e89b-12d3-a456-426614174000',
    };

    it('should include all required metadata in success response', async () => {
      const response = await testAgent.process(validRequest);

      expect(response.metadata).toBeDefined();
      expect(response.metadata.agentType).toBe('test-agent');
      expect(response.metadata.requestId).toBe(validRequest.requestId);
      expect(response.metadata.timestamp).toBeInstanceOf(Date);
      expect(typeof response.metadata.processingTimeMs).toBe('number');
      expect(response.metadata.processingTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('should include all required metadata in error response', async () => {
      const invalidRequest = {} as AgentRequest;
      const response = await testAgent.process(invalidRequest);

      expect(response.metadata).toBeDefined();
      expect(response.metadata.agentType).toBe('test-agent');
      expect(response.metadata.timestamp).toBeInstanceOf(Date);
      expect(typeof response.metadata.processingTimeMs).toBe('number');
      expect(response.metadata.processingTimeMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Utility Methods', () => {
    it('should validate payload correctly', () => {
      const validPayload = { field1: 'value1', field2: 123 };
      const schema = {
        field1: { required: true, type: 'string' },
        field2: { required: true, type: 'number' },
      };

      expect(() => {
        (testAgent as any).validatePayload(validPayload, schema);
      }).not.toThrow();
    });

    it('should reject invalid payload', () => {
      const invalidPayload = { field1: 'value1' }; // missing field2
      const schema = {
        field1: { required: true, type: 'string' },
        field2: { required: true, type: 'number' },
      };

      expect(() => {
        (testAgent as any).validatePayload(invalidPayload, schema);
      }).toThrow();
    });

    it('should format response data with dates', () => {
      const dataWithDate = {
        message: 'test',
        timestamp: new Date('2023-01-01T00:00:00.000Z'),
        nested: {
          anotherDate: new Date('2023-01-02T00:00:00.000Z'),
        },
      };

      const formatted = (testAgent as any).formatResponseData(dataWithDate);

      expect(formatted.timestamp).toBe('2023-01-01T00:00:00.000Z');
      expect(formatted.nested.anotherDate).toBe('2023-01-02T00:00:00.000Z');
    });

    it('should create operation metadata', () => {
      const metadata = (testAgent as any).createOperationMetadata('test-op', {
        extra: 'data',
      });

      expect(metadata.operation).toBe('test-op');
      expect(metadata.agentType).toBe('test-agent');
      expect(metadata.timestamp).toBeDefined();
      expect(metadata.extra).toBe('data');
    });
  });

  describe('Logging Integration', () => {
    it('should set correlation ID from request', async () => {
      const request: AgentRequest = {
        type: 'test-operation',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await testAgent.process(request);

      // Verify that the logger was configured with correlation ID
      const logger = (testAgent as any).logger;
      expect(logger.getCurrentCorrelationId()).toBe(request.requestId);
    });

    it('should log operation start and completion', async () => {
      // Spy on the actual logger instance used by the agent
      const agentLogger = (testAgent as any).logger;
      const logSpy = jest.spyOn(agentLogger, 'logOperationStart');
      const completeSpy = jest.spyOn(agentLogger, 'logOperationComplete');

      const request: AgentRequest = {
        type: 'test-operation',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await testAgent.process(request);

      expect(logSpy).toHaveBeenCalledWith(
        'process_request',
        expect.objectContaining({
          agentType: 'test-agent',
          requestType: 'test-operation',
          requestId: request.requestId,
        }),
      );

      expect(completeSpy).toHaveBeenCalledWith(
        'process_request',
        expect.any(Number),
        expect.objectContaining({
          agentType: 'test-agent',
          requestType: 'test-operation',
          requestId: request.requestId,
          success: true,
        }),
      );
    });

    it('should log operation errors', async () => {
      // Spy on the actual logger instance used by the agent
      const agentLogger = (errorTestAgent as any).logger;
      const errorSpy = jest.spyOn(agentLogger, 'logOperationError');

      const request: AgentRequest = {
        type: 'error-operation',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await errorTestAgent.process(request);

      expect(errorSpy).toHaveBeenCalledWith(
        'process_request',
        expect.any(Error),
        expect.objectContaining({
          agentType: 'error-test-agent',
          requestType: 'error-operation',
          requestId: request.requestId,
        }),
      );
    });
  });

  describe('Advanced Error Handling', () => {
    it('should handle different error types with appropriate codes', async () => {
      class CustomErrorAgent extends BaseAgent {
        getAgentType(): string {
          return 'custom-error-agent';
        }

        canHandle(requestType: string): boolean {
          return requestType.startsWith('error-');
        }

        protected async processRequest(request: AgentRequest): Promise<any> {
          switch (request.type) {
            case 'error-timeout':
              throw new Error('Operation timeout occurred');
            case 'error-not-found':
              throw new Error('Resource not found');
            case 'error-validation':
              throw new Error('Request validation failed');
            default:
              throw new Error('Generic error');
          }
        }
      }

      const customErrorAgent = new CustomErrorAgent(
        validationService,
        loggingService,
        formattingService,
      );

      // Test timeout error
      const timeoutRequest: AgentRequest = {
        type: 'error-timeout',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const timeoutResponse = await customErrorAgent.process(timeoutRequest);
      expect(timeoutResponse.success).toBe(false);
      expect(timeoutResponse.error?.code).toBe('TIMEOUT_ERROR');

      // Test not found error
      const notFoundRequest: AgentRequest = {
        type: 'error-not-found',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174001',
      };

      const notFoundResponse = await customErrorAgent.process(notFoundRequest);
      expect(notFoundResponse.success).toBe(false);
      expect(notFoundResponse.error?.code).toBe('NOT_FOUND');

      // Test validation error
      const validationRequest: AgentRequest = {
        type: 'error-validation',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174002',
      };

      const validationResponse =
        await customErrorAgent.process(validationRequest);
      expect(validationResponse.success).toBe(false);
      expect(validationResponse.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should handle non-Error objects thrown as errors', async () => {
      class StringErrorAgent extends BaseAgent {
        getAgentType(): string {
          return 'string-error-agent';
        }

        canHandle(requestType: string): boolean {
          return requestType === 'string-error';
        }

        protected async processRequest(_request: AgentRequest): Promise<any> {
          throw 'String error message';
        }
      }

      const stringErrorAgent = new StringErrorAgent(
        validationService,
        loggingService,
        formattingService,
      );

      const request: AgentRequest = {
        type: 'string-error',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await stringErrorAgent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toBe('String error message');
      expect(response.error?.code).toBe('PROCESSING_ERROR');
    });

    it('should handle object errors with custom properties', async () => {
      class ObjectErrorAgent extends BaseAgent {
        getAgentType(): string {
          return 'object-error-agent';
        }

        canHandle(requestType: string): boolean {
          return requestType === 'object-error';
        }

        protected async processRequest(_request: AgentRequest): Promise<any> {
          throw {
            code: 'CUSTOM_ERROR',
            message: 'Custom error message',
            details: { customField: 'custom value' },
          };
        }
      }

      const objectErrorAgent = new ObjectErrorAgent(
        validationService,
        loggingService,
        formattingService,
      );

      const request: AgentRequest = {
        type: 'object-error',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await objectErrorAgent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('CUSTOM_ERROR');
      expect(response.error?.message).toBe('Custom error message');
      expect(response.error?.details.customField).toBe('custom value');
    });
  });

  describe('Complex Data Formatting', () => {
    it('should format nested objects with dates', async () => {
      class ComplexDataAgent extends BaseAgent {
        getAgentType(): string {
          return 'complex-data-agent';
        }

        canHandle(requestType: string): boolean {
          return requestType === 'complex-data';
        }

        protected async processRequest(_request: AgentRequest): Promise<any> {
          return {
            user: {
              name: 'John Doe',
              createdAt: new Date('2023-01-01T00:00:00.000Z'),
              profile: {
                lastLogin: new Date('2023-01-02T00:00:00.000Z'),
                preferences: {
                  updatedAt: new Date('2023-01-03T00:00:00.000Z'),
                },
              },
            },
            events: [
              {
                type: 'login',
                timestamp: new Date('2023-01-04T00:00:00.000Z'),
              },
              {
                type: 'logout',
                timestamp: new Date('2023-01-05T00:00:00.000Z'),
              },
            ],
          };
        }
      }

      const complexDataAgent = new ComplexDataAgent(
        validationService,
        loggingService,
        formattingService,
      );

      const request: AgentRequest = {
        type: 'complex-data',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await complexDataAgent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.user.createdAt).toBe('2023-01-01T00:00:00.000Z');
      expect(response.data.user.profile.lastLogin).toBe(
        '2023-01-02T00:00:00.000Z',
      );
      expect(response.data.user.profile.preferences.updatedAt).toBe(
        '2023-01-03T00:00:00.000Z',
      );
      expect(response.data.events[0].timestamp).toBe(
        '2023-01-04T00:00:00.000Z',
      );
      expect(response.data.events[1].timestamp).toBe(
        '2023-01-05T00:00:00.000Z',
      );
    });

    it('should handle arrays of dates', async () => {
      class DateArrayAgent extends BaseAgent {
        getAgentType(): string {
          return 'date-array-agent';
        }

        canHandle(requestType: string): boolean {
          return requestType === 'date-array';
        }

        protected async processRequest(_request: AgentRequest): Promise<any> {
          return {
            dates: [
              new Date('2023-01-01T00:00:00.000Z'),
              new Date('2023-01-02T00:00:00.000Z'),
              new Date('2023-01-03T00:00:00.000Z'),
            ],
          };
        }
      }

      const dateArrayAgent = new DateArrayAgent(
        validationService,
        loggingService,
        formattingService,
      );

      const request: AgentRequest = {
        type: 'date-array',
        payload: {},
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await dateArrayAgent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.dates).toEqual([
        '2023-01-01T00:00:00.000Z',
        '2023-01-02T00:00:00.000Z',
        '2023-01-03T00:00:00.000Z',
      ]);
    });
  });

  describe('Payload Validation Edge Cases', () => {
    it('should handle null payload', async () => {
      const invalidRequest = {
        type: 'test-operation',
        payload: null,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain('request.payload is required');
    });

    it('should handle array payload', async () => {
      const invalidRequest = {
        type: 'test-operation',
        payload: ['not', 'an', 'object'],
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'Request payload must be a valid object',
      );
    });

    it('should handle primitive payload', async () => {
      const invalidRequest = {
        type: 'test-operation',
        payload: 'string payload',
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as AgentRequest;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'Request payload must be a valid object',
      );
    });
  });

  describe('Request ID Validation Edge Cases', () => {
    it('should handle various invalid UUID formats', async () => {
      const invalidUUIDs = [
        '123',
        '123e4567-e89b-12d3-a456',
        '123e4567-e89b-12d3-a456-426614174000-extra',
        'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
        '123e4567_e89b_12d3_a456_426614174000',
      ];

      for (const invalidUUID of invalidUUIDs) {
        const invalidRequest: AgentRequest = {
          type: 'test-operation',
          payload: { testData: 'test value' },
          requestId: invalidUUID,
        };

        const response = await testAgent.process(invalidRequest);

        expect(response.success).toBe(false);
        expect(response.error?.code).toBe('VALIDATION_ERROR');
        expect(response.error?.message).toContain(
          'request.requestId must be a valid UUID',
        );
      }
    });

    it('should handle empty request ID', async () => {
      const invalidRequest: AgentRequest = {
        type: 'test-operation',
        payload: { testData: 'test value' },
        requestId: '',
      };

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'request.requestId is required',
      );
    });
  });

  describe('Type Validation Edge Cases', () => {
    it('should handle whitespace-only type', async () => {
      const invalidRequest: AgentRequest = {
        type: '   ',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain('must be a non-empty string');
    });

    it('should handle numeric type', async () => {
      const invalidRequest = {
        type: 123,
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      } as any;

      const response = await testAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
      expect(response.error?.message).toContain(
        'request.type must be a string',
      );
    });

    it('should sanitize and accept valid type with extra whitespace', async () => {
      const request: AgentRequest = {
        type: '  test-operation  ',
        payload: { testData: 'test value' },
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await testAgent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.message).toBe('Test operation completed');
    });
  });
});
