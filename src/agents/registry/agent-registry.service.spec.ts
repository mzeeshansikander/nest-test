import { Test, TestingModule } from '@nestjs/testing';
import { ModuleRef } from '@nestjs/core';
import { AgentRegistry } from './agent-registry.service';
import { IAIAgent, AgentRequest, AgentResponse } from '../../shared/interfaces';
import { SchedulingAgent } from '../scheduling/scheduling.agent';
import { BillingAgent } from '../billing/billing.agent';
import { FrontOfficeAgent } from '../front-office/front-office.agent';

// Mock agent implementation for testing
class MockAgent implements IAIAgent {
  constructor(
    private agentType: string,
    private supportedRequestTypes: string[] = [],
  ) {}

  getAgentType(): string {
    return this.agentType;
  }

  canHandle(requestType: string): boolean {
    return this.supportedRequestTypes.includes(requestType);
  }

  async process(request: AgentRequest): Promise<AgentResponse> {
    return {
      success: true,
      data: { message: `Processed by ${this.agentType}` },
      metadata: {
        agentType: this.agentType,
        requestId: request.requestId,
        timestamp: new Date(),
        processingTimeMs: 100,
      },
    };
  }
}

describe('AgentRegistry', () => {
  let registry: AgentRegistry;
  let moduleRef: jest.Mocked<ModuleRef>;
  let mockSchedulingAgent: jest.Mocked<SchedulingAgent>;
  let mockBillingAgent: jest.Mocked<BillingAgent>;
  let mockFrontOfficeAgent: jest.Mocked<FrontOfficeAgent>;

  beforeEach(async () => {
    const mockModuleRef = {
      get: jest.fn(),
    };

    // Create mock agents
    mockSchedulingAgent = {
      getAgentType: jest.fn().mockReturnValue('scheduling'),
      canHandle: jest.fn().mockImplementation((requestType: string) => {
        const supportedTypes = [
          'schedule_appointment',
          'cancel_appointment',
          'reschedule_appointment',
          'get_availability',
        ];
        return supportedTypes.includes(requestType);
      }),
      process: jest.fn(),
    } as any;

    mockBillingAgent = {
      getAgentType: jest.fn().mockReturnValue('billing'),
      canHandle: jest.fn().mockImplementation((requestType: string) => {
        const supportedTypes = [
          'process_payment',
          'generate_invoice',
          'refund_payment',
          'get_billing_history',
        ];
        return supportedTypes.includes(requestType);
      }),
      process: jest.fn(),
    } as any;

    mockFrontOfficeAgent = {
      getAgentType: jest.fn().mockReturnValue('front-office'),
      canHandle: jest.fn().mockImplementation((requestType: string) => {
        const supportedTypes = [
          'handle_inquiry',
          'escalate_issue',
          'get_customer_info',
          'update_preferences',
        ];
        return supportedTypes.includes(requestType);
      }),
      process: jest.fn(),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentRegistry,
        {
          provide: ModuleRef,
          useValue: mockModuleRef,
        },
        {
          provide: SchedulingAgent,
          useValue: mockSchedulingAgent,
        },
        {
          provide: BillingAgent,
          useValue: mockBillingAgent,
        },
        {
          provide: FrontOfficeAgent,
          useValue: mockFrontOfficeAgent,
        },
      ],
    }).compile();

    registry = module.get<AgentRegistry>(AgentRegistry);
    moduleRef = module.get(ModuleRef);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('registerAgent', () => {
    it('should register a new agent successfully', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);

      registry.registerAgent(mockAgent);

      expect(registry.isAgentRegistered('test-agent')).toBe(true);
      expect(registry.getAgent('test-agent')).toBe(mockAgent);
      expect(registry.getRequestTypesForAgent('test-agent')).toEqual([
        'test_request',
      ]);
    });

    it('should throw error when registering duplicate agent type', () => {
      const mockAgent1 = new MockAgent('test-agent', ['test_request']);
      const mockAgent2 = new MockAgent('test-agent', ['other_request']);

      registry.registerAgent(mockAgent1);

      expect(() => registry.registerAgent(mockAgent2)).toThrow(
        "Agent type 'test-agent' is already registered",
      );
    });

    it('should handle agent with no supported request types', () => {
      const mockAgent = new MockAgent('empty-agent', []);

      registry.registerAgent(mockAgent);

      expect(registry.isAgentRegistered('empty-agent')).toBe(true);
      expect(registry.getRequestTypesForAgent('empty-agent')).toEqual([]);
    });

    it('should handle agent with multiple request types', () => {
      const mockAgent = new MockAgent('multi-agent', [
        'request1',
        'request2',
        'request3',
      ]);

      registry.registerAgent(mockAgent);

      expect(registry.getRequestTypesForAgent('multi-agent')).toEqual([
        'request1',
        'request2',
        'request3',
      ]);
      expect(registry.getAgentForRequest('request1')).toBe(mockAgent);
      expect(registry.getAgentForRequest('request2')).toBe(mockAgent);
      expect(registry.getAgentForRequest('request3')).toBe(mockAgent);
    });
  });

  describe('unregisterAgent', () => {
    it('should unregister an existing agent', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const result = registry.unregisterAgent('test-agent');

      expect(result).toBe(true);
      expect(registry.isAgentRegistered('test-agent')).toBe(false);
      expect(registry.getAgent('test-agent')).toBeUndefined();
      expect(registry.getAgentForRequest('test_request')).toBeUndefined();
    });

    it('should return false when unregistering non-existent agent', () => {
      const result = registry.unregisterAgent('non-existent');

      expect(result).toBe(false);
    });

    it('should clean up request type mappings when unregistering', () => {
      const mockAgent = new MockAgent('test-agent', ['request1', 'request2']);
      registry.registerAgent(mockAgent);

      registry.unregisterAgent('test-agent');

      expect(registry.isRequestTypeSupported('request1')).toBe(false);
      expect(registry.isRequestTypeSupported('request2')).toBe(false);
      expect(registry.getSupportedRequestTypes()).not.toContain('request1');
      expect(registry.getSupportedRequestTypes()).not.toContain('request2');
    });
  });

  describe('getAgent', () => {
    it('should return registered agent', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const result = registry.getAgent('test-agent');

      expect(result).toBe(mockAgent);
    });

    it('should return undefined for non-existent agent', () => {
      const result = registry.getAgent('non-existent');

      expect(result).toBeUndefined();
    });
  });

  describe('getAgentForRequest', () => {
    it('should return agent that can handle the request type', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const result = registry.getAgentForRequest('test_request');

      expect(result).toBe(mockAgent);
    });

    it('should return undefined for unsupported request type', () => {
      const result = registry.getAgentForRequest('unsupported_request');

      expect(result).toBeUndefined();
    });

    it('should handle request type override when multiple agents support same type', () => {
      const mockAgent1 = new MockAgent('agent1', ['shared_request']);
      const mockAgent2 = new MockAgent('agent2', ['shared_request']);

      registry.registerAgent(mockAgent1);
      registry.registerAgent(mockAgent2);

      // The second agent should override the first
      const result = registry.getAgentForRequest('shared_request');
      expect(result).toBe(mockAgent2);
    });
  });

  describe('getRegisteredAgentTypes', () => {
    it('should return empty array when no agents registered', () => {
      const result = registry.getRegisteredAgentTypes();

      expect(result).toEqual([]);
    });

    it('should return all registered agent types', () => {
      const mockAgent1 = new MockAgent('agent1', ['request1']);
      const mockAgent2 = new MockAgent('agent2', ['request2']);

      registry.registerAgent(mockAgent1);
      registry.registerAgent(mockAgent2);

      const result = registry.getRegisteredAgentTypes();

      expect(result).toContain('agent1');
      expect(result).toContain('agent2');
      expect(result).toHaveLength(2);
    });
  });

  describe('getSupportedRequestTypes', () => {
    it('should return empty array when no agents registered', () => {
      const result = registry.getSupportedRequestTypes();

      expect(result).toEqual([]);
    });

    it('should return all supported request types', () => {
      const mockAgent1 = new MockAgent('agent1', ['request1', 'request2']);
      const mockAgent2 = new MockAgent('agent2', ['request3']);

      registry.registerAgent(mockAgent1);
      registry.registerAgent(mockAgent2);

      const result = registry.getSupportedRequestTypes();

      expect(result).toContain('request1');
      expect(result).toContain('request2');
      expect(result).toContain('request3');
      expect(result).toHaveLength(3);
    });
  });

  describe('isRequestTypeSupported', () => {
    it('should return true for supported request type', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const result = registry.isRequestTypeSupported('test_request');

      expect(result).toBe(true);
    });

    it('should return false for unsupported request type', () => {
      const result = registry.isRequestTypeSupported('unsupported_request');

      expect(result).toBe(false);
    });
  });

  describe('getRegistryStats', () => {
    it('should return correct statistics for empty registry', () => {
      const stats = registry.getRegistryStats();

      expect(stats).toEqual({
        totalAgents: 0,
        totalRequestTypes: 0,
        agentDetails: [],
      });
    });

    it('should return correct statistics for populated registry', () => {
      const mockAgent1 = new MockAgent('agent1', ['request1', 'request2']);
      const mockAgent2 = new MockAgent('agent2', ['request3']);

      registry.registerAgent(mockAgent1);
      registry.registerAgent(mockAgent2);

      const stats = registry.getRegistryStats();

      expect(stats.totalAgents).toBe(2);
      expect(stats.totalRequestTypes).toBe(3);
      expect(stats.agentDetails).toHaveLength(2);

      const agent1Details = stats.agentDetails.find(
        d => d.agentType === 'agent1',
      );
      expect(agent1Details).toEqual({
        agentType: 'agent1',
        supportedRequestTypes: ['request1', 'request2'],
        requestTypeCount: 2,
      });

      const agent2Details = stats.agentDetails.find(
        d => d.agentType === 'agent2',
      );
      expect(agent2Details).toEqual({
        agentType: 'agent2',
        supportedRequestTypes: ['request3'],
        requestTypeCount: 1,
      });
    });
  });

  describe('validateRegistry', () => {
    it('should return valid state for healthy registry', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const validation = registry.validateRegistry();

      expect(validation.isValid).toBe(true);
      expect(validation.issues).toEqual([]);
    });

    it('should warn about agents with no request types', () => {
      const mockAgent = new MockAgent('empty-agent', []);
      registry.registerAgent(mockAgent);

      const validation = registry.validateRegistry();

      expect(validation.isValid).toBe(true);
      expect(validation.warnings).toContain(
        "Agent 'empty-agent' has no supported request types",
      );
    });
  });

  describe('getAgentInfo', () => {
    it('should return detailed info for registered agent', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      const info = registry.getAgentInfo('test-agent');

      expect(info).toEqual({
        agentType: 'test-agent',
        isRegistered: true,
        supportedRequestTypes: ['test_request'],
        instance: mockAgent,
      });
    });

    it('should return undefined for non-existent agent', () => {
      const info = registry.getAgentInfo('non-existent');

      expect(info).toBeUndefined();
    });
  });

  describe('refreshRegistry', () => {
    it('should clear and re-discover agents', async () => {
      // Setup initial state
      const mockAgent = new MockAgent('test-agent', ['test_request']);
      registry.registerAgent(mockAgent);

      expect(registry.isAgentRegistered('test-agent')).toBe(true);

      // Mock the module ref to return no agents during refresh
      moduleRef.get.mockImplementation(() => {
        throw new Error('Agent not found');
      });

      // Refresh registry - this will clear all agents and try to re-discover
      await registry.refreshRegistry();

      // The test agent should be cleared, but the real agents might still be there
      // since they're injected during module initialization
      expect(registry.isAgentRegistered('test-agent')).toBe(false);
    });
  });

  describe('isValidAgent', () => {
    it('should validate proper agent implementation', () => {
      const mockAgent = new MockAgent('test-agent', ['test_request']);

      // Access private method through type assertion
      const isValid = (registry as any).isValidAgent(mockAgent);

      expect(isValid).toBe(true);
    });

    it('should reject invalid agent implementations', () => {
      const invalidAgent = {
        getAgentType: 'not a function',
        canHandle: () => true,
        process: async () => ({}),
      };

      const isValid = (registry as any).isValidAgent(invalidAgent);

      expect(isValid).toBe(false);
    });

    it('should reject null or undefined', () => {
      expect((registry as any).isValidAgent(null)).toBe(false);
      expect((registry as any).isValidAgent(undefined)).toBe(false);
    });
  });

  describe('discoverSupportedRequestTypes', () => {
    it('should discover request types for known agent types', () => {
      const mockAgent = new MockAgent('scheduling', [
        'schedule_appointment',
        'cancel_appointment',
      ]);

      const requestTypes = (registry as any).discoverSupportedRequestTypes(
        mockAgent,
      );

      expect(requestTypes).toEqual([
        'schedule_appointment',
        'cancel_appointment',
      ]);
    });

    it('should handle unknown agent types gracefully', () => {
      const mockAgent = new MockAgent('unknown-agent', []);

      const requestTypes = (registry as any).discoverSupportedRequestTypes(
        mockAgent,
      );

      expect(requestTypes).toEqual([]);
    });

    it('should filter out request types that agent cannot handle', () => {
      // Create agent that claims to be scheduling but only handles one type
      const mockAgent = new MockAgent('scheduling', ['schedule_appointment']);

      const requestTypes = (registry as any).discoverSupportedRequestTypes(
        mockAgent,
      );

      expect(requestTypes).toEqual(['schedule_appointment']);
      expect(requestTypes).not.toContain('cancel_appointment');
    });
  });
});
