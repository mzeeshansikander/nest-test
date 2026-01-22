# Testing Patterns and Examples

This document demonstrates the testing patterns used in the NestJS AI Orchestrator System, providing examples and best practices for different types of tests.

## Testing Strategy Overview

The system employs a comprehensive testing strategy with three main types of tests:

1. **Unit Tests** - Test individual components in isolation
2. **Property-Based Tests** - Test universal properties using fast-check
3. **Integration Tests** - Test component interactions and end-to-end workflows

## Unit Testing Patterns

### 1. Service Testing with Mocks

```typescript
// Example: Testing a service with mocked dependencies
describe('ValidationService', () => {
  let service: ValidationService;
  let mockLogger: jest.Mocked<Logger>;

  beforeEach(async () => {
    const mockLoggerProvider = {
      provide: Logger,
      useValue: {
        log: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ValidationService, mockLoggerProvider],
    }).compile();

    service = module.get<ValidationService>(ValidationService);
    mockLogger = module.get(Logger);
  });

  it('should validate email addresses correctly', () => {
    const validEmail = 'test@example.com';
    const invalidEmail = 'invalid-email';

    expect(service.isValidEmail(validEmail)).toBe(true);
    expect(service.isValidEmail(invalidEmail)).toBe(false);
  });

  it('should log validation attempts', () => {
    service.isValidEmail('test@example.com');
    
    expect(mockLogger.log).toHaveBeenCalledWith(
      expect.stringContaining('Validating email')
    );
  });
});
```

### 2. Controller Testing with Request/Response

```typescript
// Example: Testing a controller with HTTP requests
describe('OrchestratorController', () => {
  let controller: OrchestratorController;
  let orchestratorService: jest.Mocked<AIOrchestrator>;

  beforeEach(async () => {
    const mockOrchestratorService = {
      processRequest: jest.fn(),
      getSystemInfo: jest.fn(),
      healthCheck: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrchestratorController],
      providers: [
        {
          provide: AIOrchestrator,
          useValue: mockOrchestratorService,
        },
      ],
    }).compile();

    controller = module.get<OrchestratorController>(OrchestratorController);
    orchestratorService = module.get(AIOrchestrator);
  });

  it('should process valid requests', async () => {
    const mockRequest = {
      type: 'schedule_appointment',
      payload: { action: 'schedule' },
    };

    const mockResponse = {
      success: true,
      data: { appointmentId: 'apt-123' },
      metadata: {
        agentType: 'scheduling-agent',
        requestId: 'req-123',
        timestamp: new Date(),
        processingTimeMs: 50,
      },
    };

    orchestratorService.processRequest.mockResolvedValue(mockResponse);

    const result = await controller.processRequest(mockRequest);

    expect(result).toEqual(mockResponse);
    expect(orchestratorService.processRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        type: mockRequest.type,
        payload: mockRequest.payload,
        requestId: expect.any(String),
      })
    );
  });
});
```

### 3. Agent Testing with Base Class

```typescript
// Example: Testing an agent that extends BaseAgent
describe('SchedulingAgent', () => {
  let agent: SchedulingAgent;
  let validationService: jest.Mocked<ValidationService>;
  let backgroundJobService: jest.Mocked<BackgroundJobService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [SharedModule, JobsModule],
      providers: [SchedulingAgent],
    })
    .overrideProvider(ValidationService)
    .useValue({
      validateAppointmentData: jest.fn().mockReturnValue({ isValid: true }),
    })
    .overrideProvider(BackgroundJobService)
    .useValue({
      publishJob: jest.fn().mockResolvedValue('job-123'),
    })
    .compile();

    agent = module.get<SchedulingAgent>(SchedulingAgent);
    validationService = module.get(ValidationService);
    backgroundJobService = module.get(BackgroundJobService);
  });

  it('should handle schedule_appointment requests', async () => {
    const request = {
      type: 'schedule_appointment',
      payload: {
        action: 'schedule',
        appointmentData: {
          patientId: 'patient-123',
          providerId: 'provider-456',
          datetime: new Date(),
          duration: 60,
          type: 'consultation',
        },
      },
      requestId: 'req-123',
    };

    const response = await agent.process(request);

    expect(response.success).toBe(true);
    expect(response.data).toHaveProperty('appointment');
    expect(response.metadata.agentType).toBe('scheduling-agent');
    expect(validationService.validateAppointmentData).toHaveBeenCalled();
  });

  it('should handle validation errors gracefully', async () => {
    validationService.validateAppointmentData.mockReturnValue({
      isValid: false,
      errors: ['Invalid patient ID'],
    });

    const request = {
      type: 'schedule_appointment',
      payload: { action: 'schedule', appointmentData: {} },
      requestId: 'req-123',
    };

    const response = await agent.process(request);

    expect(response.success).toBe(false);
    expect(response.error).toBeDefined();
    expect(response.error!.code).toBe('VALIDATION_ERROR');
  });
});
```

## Property-Based Testing Patterns

### 1. Response Contract Validation

```typescript
// Example: Testing that all responses conform to a contract
describe('Property: Agent Response Contract Compliance', () => {
  it('should ensure all agent responses conform to AgentResponse interface', () => {
    fc.assert(
      fc.property(
        // Generators for test data
        fc.oneof(
          fc.constant('schedule_appointment'),
          fc.constant('process_payment'),
          fc.constant('handle_inquiry')
        ),
        fc.object(),
        fc.uuid(),
        async (requestType: string, payload: any, requestId: string) => {
          const request: AgentRequest = {
            type: requestType,
            payload,
            requestId,
          };

          const response = await orchestrator.processRequest(request);

          // Universal properties that must hold for ALL responses
          expect(typeof response.success).toBe('boolean');
          expect(response.metadata).toBeDefined();
          expect(typeof response.metadata.agentType).toBe('string');
          expect(typeof response.metadata.requestId).toBe('string');
          expect(response.metadata.timestamp).toBeInstanceOf(Date);
          expect(typeof response.metadata.processingTimeMs).toBe('number');

          if (response.success) {
            expect(response.data).toBeDefined();
            expect(response.error).toBeUndefined();
          } else {
            expect(response.error).toBeDefined();
            expect(response.error!.code).toBeDefined();
            expect(response.error!.message).toBeDefined();
            expect(response.data).toBeUndefined();
          }
        }
      ),
      { numRuns: 100 } // Run 100 random test cases
    );
  });
});
```

### 2. Routing Consistency

```typescript
// Example: Testing that routing is deterministic
describe('Property: Request Routing Consistency', () => {
  it('should route the same request type to the same agent consistently', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant('schedule_appointment'),
          fc.constant('cancel_appointment'),
          fc.constant('process_payment'),
          fc.constant('handle_inquiry')
        ),
        (requestType: string) => {
          // Get agent type multiple times
          const agentType1 = orchestrator.getAgentTypeForRequest(requestType);
          const agentType2 = orchestrator.getAgentTypeForRequest(requestType);
          const agentType3 = orchestrator.getAgentTypeForRequest(requestType);

          // Should always return the same agent type
          expect(agentType1).toBe(agentType2);
          expect(agentType2).toBe(agentType3);
          expect(agentType1).toBeDefined();
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### 3. Error Handling Consistency

```typescript
// Example: Testing error response standardization
describe('Property: Error Response Standardization', () => {
  it('should return standardized error responses for invalid requests', () => {
    fc.assert(
      fc.property(
        // Generate invalid request types
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => 
          !['schedule_appointment', 'process_payment', 'handle_inquiry'].includes(s)
        ),
        fc.object(),
        fc.uuid(),
        async (invalidType: string, payload: any, requestId: string) => {
          const request: AgentRequest = {
            type: invalidType,
            payload,
            requestId,
          };

          const response = await orchestrator.processRequest(request);

          // All error responses should have consistent structure
          expect(response.success).toBe(false);
          expect(response.error).toBeDefined();
          expect(response.error!.code).toBe('AGENT_NOT_FOUND');
          expect(response.error!.message).toContain('No agent found');
          expect(response.metadata.agentType).toBe('orchestrator');
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

## Integration Testing Patterns

### 1. End-to-End Request Flow

```typescript
// Example: Testing complete request flow through the system
describe('Integration: End-to-End Request Processing', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should process scheduling request end-to-end', async () => {
    const requestBody = {
      type: 'schedule_appointment',
      payload: {
        action: 'schedule',
        appointmentData: {
          patientId: 'patient-123',
          providerId: 'provider-456',
          datetime: new Date(Date.now() + 24 * 60 * 60 * 1000),
          duration: 60,
          type: 'consultation',
        },
      },
    };

    const response = await request(app.getHttpServer())
      .post('/api/v1/orchestrator/process')
      .send(requestBody)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.appointment).toBeDefined();
    expect(response.body.metadata.agentType).toBe('scheduling-agent');
  });
});
```

### 2. Module Integration Testing

```typescript
// Example: Testing module interactions
describe('Integration: Agent Registry and Orchestrator', () => {
  let orchestrator: AIOrchestrator;
  let agentRegistry: AgentRegistry;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [OrchestratorModule, AgentsModule],
    }).compile();

    orchestrator = module.get<AIOrchestrator>(AIOrchestrator);
    agentRegistry = module.get<AgentRegistry>(AgentRegistry);
  });

  it('should integrate orchestrator with agent registry', async () => {
    // Verify agents are registered
    const stats = agentRegistry.getRegistryStats();
    expect(stats.totalAgents).toBeGreaterThan(0);

    // Verify orchestrator can use registry
    const systemInfo = orchestrator.getSystemInfo();
    expect(systemInfo.totalAgents).toBe(stats.totalAgents);
    expect(systemInfo.supportedRequestTypes.length).toBeGreaterThan(0);
  });
});
```

## Test Data Patterns

### 1. Factory Pattern for Test Data

```typescript
// Example: Test data factories
export class TestDataFactory {
  static createValidAppointmentRequest(): AgentRequest {
    return {
      type: 'schedule_appointment',
      payload: {
        action: 'schedule',
        appointmentData: {
          patientId: `patient-${Date.now()}`,
          providerId: `provider-${Date.now()}`,
          datetime: new Date(Date.now() + 24 * 60 * 60 * 1000),
          duration: 60,
          type: 'consultation',
        },
      },
      requestId: `req-${Date.now()}`,
    };
  }

  static createValidPaymentRequest(): AgentRequest {
    return {
      type: 'process_payment',
      payload: {
        action: 'process_payment',
        paymentData: {
          amount: 150.00,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: `customer-${Date.now()}`,
        },
      },
      requestId: `req-${Date.now()}`,
    };
  }
}
```

### 2. Builder Pattern for Complex Objects

```typescript
// Example: Test data builders
export class AgentRequestBuilder {
  private request: Partial<AgentRequest> = {};

  static create(): AgentRequestBuilder {
    return new AgentRequestBuilder();
  }

  withType(type: string): AgentRequestBuilder {
    this.request.type = type;
    return this;
  }

  withPayload(payload: any): AgentRequestBuilder {
    this.request.payload = payload;
    return this;
  }

  withRequestId(requestId: string): AgentRequestBuilder {
    this.request.requestId = requestId;
    return this;
  }

  build(): AgentRequest {
    return {
      type: this.request.type || 'default_type',
      payload: this.request.payload || {},
      requestId: this.request.requestId || `req-${Date.now()}`,
      ...this.request,
    } as AgentRequest;
  }
}

// Usage in tests:
const request = AgentRequestBuilder.create()
  .withType('schedule_appointment')
  .withPayload({ action: 'schedule' })
  .build();
```

## Mocking Patterns

### 1. Service Mocking

```typescript
// Example: Comprehensive service mocking
const createMockValidationService = (): jest.Mocked<ValidationService> => ({
  isValidEmail: jest.fn().mockReturnValue(true),
  isValidPhoneNumber: jest.fn().mockReturnValue(true),
  validateAppointmentData: jest.fn().mockReturnValue({ isValid: true }),
  sanitizeInput: jest.fn().mockImplementation(input => input),
});

const createMockBackgroundJobService = (): jest.Mocked<BackgroundJobService> => ({
  publishJob: jest.fn().mockResolvedValue('job-123'),
  getJobStatus: jest.fn().mockResolvedValue({
    id: 'job-123',
    status: 'completed',
    type: 'test',
    payload: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
});
```

### 2. Partial Mocking

```typescript
// Example: Mocking only specific methods
describe('SchedulingAgent', () => {
  let agent: SchedulingAgent;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [SharedModule, JobsModule],
      providers: [SchedulingAgent],
    }).compile();

    agent = module.get<SchedulingAgent>(SchedulingAgent);

    // Spy on specific methods
    jest.spyOn(agent, 'scheduleAppointment').mockResolvedValue({
      appointmentId: 'apt-123',
      status: 'scheduled',
    });
  });

  it('should use mocked schedule method', async () => {
    const result = await agent.scheduleAppointment({});
    expect(result.appointmentId).toBe('apt-123');
    expect(agent.scheduleAppointment).toHaveBeenCalled();
  });
});
```

## Best Practices

### 1. Test Organization

```typescript
// Good: Organized test structure
describe('SchedulingAgent', () => {
  describe('Constructor and Setup', () => {
    // Tests for initialization
  });

  describe('Request Handling', () => {
    describe('schedule_appointment', () => {
      // Tests for scheduling
    });

    describe('cancel_appointment', () => {
      // Tests for cancellation
    });
  });

  describe('Error Handling', () => {
    // Tests for error scenarios
  });

  describe('Integration with Shared Tools', () => {
    // Tests for service integration
  });
});
```

### 2. Descriptive Test Names

```typescript
// Good: Descriptive test names
it('should return VALIDATION_ERROR when appointment data is invalid', () => {});
it('should publish background job when appointment is successfully scheduled', () => {});
it('should maintain request correlation ID throughout processing', () => {});

// Bad: Vague test names
it('should work', () => {});
it('should handle errors', () => {});
it('should process requests', () => {});
```

### 3. Test Data Management

```typescript
// Good: Isolated test data
beforeEach(() => {
  // Create fresh test data for each test
  testData = TestDataFactory.createValidAppointmentRequest();
});

// Good: Cleanup after tests
afterEach(async () => {
  // Clean up any created resources
  await cleanupTestData();
});
```

### 4. Assertion Patterns

```typescript
// Good: Specific assertions
expect(response.success).toBe(true);
expect(response.data.appointment).toMatchObject({
  appointmentId: expect.any(String),
  status: 'scheduled',
  datetime: expect.any(Date),
});

// Good: Error assertions
expect(response.success).toBe(false);
expect(response.error).toMatchObject({
  code: 'VALIDATION_ERROR',
  message: expect.stringContaining('Invalid'),
});
```

This testing strategy ensures comprehensive coverage while maintaining maintainable and reliable tests that serve as both verification and documentation of the system's behavior.