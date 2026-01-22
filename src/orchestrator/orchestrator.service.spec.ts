import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { AIOrchestrator } from './orchestrator.service';
import { AgentRegistry } from '../agents/registry/agent-registry.service';
import { AgentRequest, AgentResponse, IAIAgent } from '../shared/interfaces';
import * as fc from 'fast-check';

describe('AIOrchestrator', () => {
  let service: AIOrchestrator;
  let agentRegistry: jest.Mocked<AgentRegistry>;
  let mockAgent: jest.Mocked<IAIAgent>;

  beforeEach(async () => {
    // Create mock agent
    mockAgent = {
      getAgentType: jest.fn().mockReturnValue('test-agent'),
      canHandle: jest.fn().mockReturnValue(true),
      process: jest.fn(),
    };

    // Create mock agent registry
    const mockAgentRegistry = {
      getAgentForRequest: jest.fn(),
      getRegistryStats: jest.fn(),
      getSupportedRequestTypes: jest.fn(),
      isRequestTypeSupported: jest.fn(),
      validateRegistry: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIOrchestrator,
        {
          provide: AgentRegistry,
          useValue: mockAgentRegistry,
        },
      ],
    }).compile();

    service = module.get<AIOrchestrator>(AIOrchestrator);
    agentRegistry = module.get(AgentRegistry);

    // Suppress logger output during tests
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('processRequest', () => {
    const validRequest: AgentRequest = {
      type: 'test_request',
      payload: { data: 'test' },
      requestId: 'test-123',
    };

    it('should successfully process a valid request', async () => {
      const expectedResponse: AgentResponse = {
        success: true,
        data: { result: 'processed' },
        metadata: {
          agentType: 'test-agent',
          requestId: 'test-123',
          timestamp: new Date(),
          processingTimeMs: 50,
        },
      };

      agentRegistry.getAgentForRequest.mockReturnValue(mockAgent);
      mockAgent.process.mockResolvedValue(expectedResponse);

      const result = await service.processRequest(validRequest);

      expect(agentRegistry.getAgentForRequest).toHaveBeenCalledWith(
        'test_request',
      );
      expect(mockAgent.process).toHaveBeenCalledWith(validRequest);
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ result: 'processed' });
      expect(result.metadata.agentType).toBe('test-agent');
      expect(result.metadata.processingTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('should return error when no agent found for request type', async () => {
      agentRegistry.getAgentForRequest.mockReturnValue(undefined);

      const result = await service.processRequest(validRequest);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('AGENT_NOT_FOUND');
      expect(result.error?.message).toContain('test_request');
      expect(result.metadata.agentType).toBe('orchestrator');
    });

    it('should handle agent processing errors', async () => {
      const error = new Error('Agent processing failed');
      agentRegistry.getAgentForRequest.mockReturnValue(mockAgent);
      mockAgent.process.mockRejectedValue(error);

      const result = await service.processRequest(validRequest);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('PROCESSING_ERROR');
      expect(result.error?.message).toContain('Agent processing failed');
      expect(result.metadata.agentType).toBe('orchestrator');
    });

    it('should validate request and throw error for invalid request', async () => {
      const invalidRequest = {
        type: '',
        payload: null,
        requestId: '',
      } as AgentRequest;

      const result = await service.processRequest(invalidRequest);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('PROCESSING_ERROR');
    });

    it('should validate request type is required', async () => {
      const invalidRequest = {
        payload: { data: 'test' },
        requestId: 'test-123',
      } as AgentRequest;

      const result = await service.processRequest(invalidRequest);

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Request type is required');
    });

    it('should validate request ID is required', async () => {
      const invalidRequest = {
        type: 'test_request',
        payload: { data: 'test' },
      } as AgentRequest;

      const result = await service.processRequest(invalidRequest);

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Request ID is required');
    });

    it('should validate payload is required', async () => {
      const invalidRequest = {
        type: 'test_request',
        requestId: 'test-123',
      } as AgentRequest;

      const result = await service.processRequest(invalidRequest);

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Request payload is required');
    });
  });

  describe('getSystemInfo', () => {
    it('should return system information', () => {
      const mockStats = {
        totalAgents: 3,
        totalRequestTypes: 12,
        agentDetails: [
          {
            agentType: 'scheduling-agent',
            supportedRequestTypes: [
              'schedule_appointment',
              'cancel_appointment',
            ],
            requestTypeCount: 2,
          },
          {
            agentType: 'billing-agent',
            supportedRequestTypes: ['process_payment', 'generate_invoice'],
            requestTypeCount: 2,
          },
        ],
      };

      const mockSupportedTypes = [
        'schedule_appointment',
        'cancel_appointment',
        'process_payment',
        'generate_invoice',
      ];

      agentRegistry.getRegistryStats.mockReturnValue(mockStats);
      agentRegistry.getSupportedRequestTypes.mockReturnValue(
        mockSupportedTypes,
      );

      const result = service.getSystemInfo();

      expect(result.totalAgents).toBe(3);
      expect(result.supportedRequestTypes).toEqual(mockSupportedTypes);
      expect(result.agentDetails).toHaveLength(2);
      expect(result.agentDetails[0].agentType).toBe('scheduling-agent');
    });
  });

  describe('isRequestTypeSupported', () => {
    it('should return true for supported request type', () => {
      agentRegistry.isRequestTypeSupported.mockReturnValue(true);

      const result = service.isRequestTypeSupported('schedule_appointment');

      expect(result).toBe(true);
      expect(agentRegistry.isRequestTypeSupported).toHaveBeenCalledWith(
        'schedule_appointment',
      );
    });

    it('should return false for unsupported request type', () => {
      agentRegistry.isRequestTypeSupported.mockReturnValue(false);

      const result = service.isRequestTypeSupported('unknown_request');

      expect(result).toBe(false);
      expect(agentRegistry.isRequestTypeSupported).toHaveBeenCalledWith(
        'unknown_request',
      );
    });
  });

  describe('getAgentTypeForRequest', () => {
    it('should return agent type for supported request', () => {
      agentRegistry.getAgentForRequest.mockReturnValue(mockAgent);

      const result = service.getAgentTypeForRequest('test_request');

      expect(result).toBe('test-agent');
      expect(agentRegistry.getAgentForRequest).toHaveBeenCalledWith(
        'test_request',
      );
    });

    it('should return undefined for unsupported request', () => {
      agentRegistry.getAgentForRequest.mockReturnValue(undefined);

      const result = service.getAgentTypeForRequest('unknown_request');

      expect(result).toBeUndefined();
      expect(agentRegistry.getAgentForRequest).toHaveBeenCalledWith(
        'unknown_request',
      );
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when registry is valid', async () => {
      const mockValidation = {
        isValid: true,
        issues: [],
        warnings: [],
      };

      const mockStats = {
        totalAgents: 3,
        totalRequestTypes: 12,
        agentDetails: [],
      };

      agentRegistry.validateRegistry.mockReturnValue(mockValidation);
      agentRegistry.getRegistryStats.mockReturnValue(mockStats);

      const result = await service.healthCheck();

      expect(result.status).toBe('healthy');
      expect(result.orchestrator).toBe('ok');
      expect(result.registry).toBe('ok');
      expect(result.agents).toBe(3);
      expect(result.requestTypes).toBe(12);
      expect(result.issues).toBeUndefined();
    });

    it('should return unhealthy status when registry is invalid', async () => {
      const mockValidation = {
        isValid: false,
        issues: ['Registry validation failed'],
        warnings: [],
      };

      const mockStats = {
        totalAgents: 0,
        totalRequestTypes: 0,
        agentDetails: [],
      };

      agentRegistry.validateRegistry.mockReturnValue(mockValidation);
      agentRegistry.getRegistryStats.mockReturnValue(mockStats);

      const result = await service.healthCheck();

      expect(result.status).toBe('unhealthy');
      expect(result.orchestrator).toBe('ok');
      expect(result.registry).toBe('error');
      expect(result.agents).toBe(0);
      expect(result.requestTypes).toBe(0);
      expect(result.issues).toEqual(['Registry validation failed']);
    });

    it('should handle health check errors', async () => {
      agentRegistry.validateRegistry.mockImplementation(() => {
        throw new Error('Registry error');
      });

      const result = await service.healthCheck();

      expect(result.status).toBe('unhealthy');
      expect(result.orchestrator).toBe('error');
      expect(result.registry).toBe('error');
      expect(result.agents).toBe(0);
      expect(result.requestTypes).toBe(0);
      expect(result.issues).toContain('Health check error: Registry error');
    });
  });

  describe('Property Tests', () => {
    describe('Property 3: Request Routing Consistency', () => {
      /**
       * **Feature: nestjs-ai-orchestrator, Property 3: Request Routing Consistency**
       * **Validates: Requirements 3.2, 3.3**
       *
       * For any valid request type, the orchestrator should consistently route it to the same
       * appropriate agent across multiple invocations.
       */
      it('should consistently route the same request type to the same agent across multiple invocations', async () => {
        // Set up mock agents for different request types
        const schedulingAgent = {
          getAgentType: jest.fn().mockReturnValue('scheduling-agent'),
          canHandle: jest.fn().mockReturnValue(true),
          process: jest.fn().mockResolvedValue({
            success: true,
            data: { result: 'scheduled' },
            metadata: {
              agentType: 'scheduling-agent',
              requestId: 'test-id',
              timestamp: new Date(),
              processingTimeMs: 50,
            },
          }),
        };

        const billingAgent = {
          getAgentType: jest.fn().mockReturnValue('billing-agent'),
          canHandle: jest.fn().mockReturnValue(true),
          process: jest.fn().mockResolvedValue({
            success: true,
            data: { result: 'billed' },
            metadata: {
              agentType: 'billing-agent',
              requestId: 'test-id',
              timestamp: new Date(),
              processingTimeMs: 30,
            },
          }),
        };

        const frontOfficeAgent = {
          getAgentType: jest.fn().mockReturnValue('front-office-agent'),
          canHandle: jest.fn().mockReturnValue(true),
          process: jest.fn().mockResolvedValue({
            success: true,
            data: { result: 'handled' },
            metadata: {
              agentType: 'front-office-agent',
              requestId: 'test-id',
              timestamp: new Date(),
              processingTimeMs: 40,
            },
          }),
        };

        // Define request type to agent mapping
        const requestTypeToAgent = new Map([
          ['schedule_appointment', schedulingAgent],
          ['cancel_appointment', schedulingAgent],
          ['reschedule_appointment', schedulingAgent],
          ['get_availability', schedulingAgent],
          ['process_payment', billingAgent],
          ['generate_invoice', billingAgent],
          ['refund_payment', billingAgent],
          ['get_billing_history', billingAgent],
          ['handle_inquiry', frontOfficeAgent],
          ['escalate_issue', frontOfficeAgent],
          ['get_customer_info', frontOfficeAgent],
          ['update_preferences', frontOfficeAgent],
        ]);

        // Mock the agent registry to return consistent agents
        agentRegistry.getAgentForRequest.mockImplementation(
          (requestType: string) => {
            return requestTypeToAgent.get(requestType) || undefined;
          },
        );

        // Property test generator for valid request types
        const validRequestTypeArb = fc.constantFrom(
          ...Array.from(requestTypeToAgent.keys()),
        );

        const requestArb = fc.record({
          type: validRequestTypeArb,
          payload: fc.record({
            data: fc.string(),
            id: fc.string(),
            timestamp: fc.date(),
          }),
          requestId: fc.uuid(),
          metadata: fc.option(
            fc.record({
              source: fc.string(),
              priority: fc.constantFrom('low', 'medium', 'high'),
            }),
          ),
        });

        await fc.assert(
          fc.asyncProperty(requestArb, async request => {
            // First invocation
            const response1 = await service.processRequest(request);

            // Second invocation with the same request type but different payload/requestId
            const request2 = {
              ...request,
              requestId: fc.sample(fc.uuid(), 1)[0],
              payload: {
                ...request.payload,
                data: fc.sample(fc.string(), 1)[0],
              },
            };
            const response2 = await service.processRequest(request2);

            // Third invocation with the same request type
            const request3 = {
              ...request,
              requestId: fc.sample(fc.uuid(), 1)[0],
              payload: {
                ...request.payload,
                id: fc.sample(fc.string(), 1)[0],
              },
            };
            const response3 = await service.processRequest(request3);

            // All responses should be successful (since we have valid request types)
            expect(response1.success).toBe(true);
            expect(response2.success).toBe(true);
            expect(response3.success).toBe(true);

            // The same request type should always be routed to the same agent
            const expectedAgent = requestTypeToAgent.get(request.type);
            const expectedAgentType = expectedAgent?.getAgentType();

            expect(response1.metadata.agentType).toBe(expectedAgentType);
            expect(response2.metadata.agentType).toBe(expectedAgentType);
            expect(response3.metadata.agentType).toBe(expectedAgentType);

            // Verify that the same agent was called for all requests
            expect(response1.metadata.agentType).toBe(
              response2.metadata.agentType,
            );
            expect(response2.metadata.agentType).toBe(
              response3.metadata.agentType,
            );

            // Verify the agent registry was called with the correct request type
            expect(agentRegistry.getAgentForRequest).toHaveBeenCalledWith(
              request.type,
            );
          }),
          {
            numRuns: 100,
            verbose: true,
          },
        );
      });

      it('should consistently return error for unsupported request types', async () => {
        // Mock the agent registry to return undefined for unsupported types
        agentRegistry.getAgentForRequest.mockReturnValue(undefined);

        // Property test generator for unsupported request types
        // Filter out empty strings and other invalid values that would cause validation errors
        const unsupportedRequestTypeArb = fc
          .string({ minLength: 1 })
          .filter(
            s =>
              ![
                'schedule_appointment',
                'cancel_appointment',
                'reschedule_appointment',
                'get_availability',
                'process_payment',
                'generate_invoice',
                'refund_payment',
                'get_billing_history',
                'handle_inquiry',
                'escalate_issue',
                'get_customer_info',
                'update_preferences',
              ].includes(s),
          );

        const requestArb = fc.record({
          type: unsupportedRequestTypeArb,
          payload: fc.record({
            data: fc.string(),
          }),
          requestId: fc.uuid(),
        });

        await fc.assert(
          fc.asyncProperty(requestArb, async request => {
            // Multiple invocations with the same unsupported request type
            const response1 = await service.processRequest(request);
            const response2 = await service.processRequest({
              ...request,
              requestId: fc.sample(fc.uuid(), 1)[0],
            });
            const response3 = await service.processRequest({
              ...request,
              requestId: fc.sample(fc.uuid(), 1)[0],
            });

            // All responses should consistently fail with the same error
            expect(response1.success).toBe(false);
            expect(response2.success).toBe(false);
            expect(response3.success).toBe(false);

            expect(response1.error?.code).toBe('AGENT_NOT_FOUND');
            expect(response2.error?.code).toBe('AGENT_NOT_FOUND');
            expect(response3.error?.code).toBe('AGENT_NOT_FOUND');

            // All should be handled by the orchestrator (no agent found)
            expect(response1.metadata.agentType).toBe('orchestrator');
            expect(response2.metadata.agentType).toBe('orchestrator');
            expect(response3.metadata.agentType).toBe('orchestrator');

            // Error messages should be consistent
            expect(response1.error?.message).toContain(request.type);
            expect(response2.error?.message).toContain(request.type);
            expect(response3.error?.message).toContain(request.type);
          }),
          {
            numRuns: 100,
            verbose: true,
          },
        );
      });
    });
  });
});
