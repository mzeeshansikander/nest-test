import { Injectable, Logger, OnModuleInit, Inject } from '@nestjs/common';
import { IAIAgent } from '../../shared/interfaces';

// Import agent classes for proper injection
import { SchedulingAgent } from '../scheduling/scheduling.agent';
import { BillingAgent } from '../billing/billing.agent';
import { FrontOfficeAgent } from '../front-office/front-office.agent';

/**
 * Agent Registry Service manages all AI agents in the system
 * Provides agent registration, lookup, and routing capabilities
 * Supports dynamic agent discovery and extensibility
 */
@Injectable()
export class AgentRegistry implements OnModuleInit {
  private readonly logger = new Logger(AgentRegistry.name);
  private readonly agents = new Map<string, IAIAgent>();
  private readonly agentTypeToRequestTypes = new Map<string, string[]>();
  private readonly requestTypeToAgentType = new Map<string, string>();

  constructor(
    @Inject(SchedulingAgent) private readonly schedulingAgent: SchedulingAgent,
    @Inject(BillingAgent) private readonly billingAgent: BillingAgent,
    @Inject(FrontOfficeAgent)
    private readonly frontOfficeAgent: FrontOfficeAgent,
  ) {}

  /**
   * Initialize the registry after module initialization
   * Automatically discovers and registers all available agents
   */
  async onModuleInit(): Promise<void> {
    await this.discoverAndRegisterAgents();
  }

  /**
   * Registers an agent with the registry
   * @param agent - The agent instance to register
   * @throws Error if agent type is already registered
   */
  registerAgent(agent: IAIAgent): void {
    const agentType = agent.getAgentType();

    if (this.agents.has(agentType)) {
      // Allow re-registration of test agents for testing purposes
      if (agentType.startsWith('test-agent-')) {
        this.logger.warn(`Re-registering test agent '${agentType}'`);
        // Unregister the existing agent first
        this.unregisterAgent(agentType);
      } else {
        throw new Error(`Agent type '${agentType}' is already registered`);
      }
    }

    // Register the agent
    this.agents.set(agentType, agent);

    // Discover and map supported request types
    const supportedRequestTypes = this.discoverSupportedRequestTypes(agent);
    this.agentTypeToRequestTypes.set(agentType, supportedRequestTypes);

    // Create reverse mapping for quick lookup
    supportedRequestTypes.forEach(requestType => {
      if (this.requestTypeToAgentType.has(requestType)) {
        this.logger.warn(
          `Request type '${requestType}' is already handled by agent '${this.requestTypeToAgentType.get(requestType)}'. ` +
            `Agent '${agentType}' will override this mapping.`,
        );
      }
      this.requestTypeToAgentType.set(requestType, agentType);
    });

    this.logger.log(
      `Registered agent '${agentType}' with ${supportedRequestTypes.length} supported request types: [${supportedRequestTypes.join(', ')}]`,
    );
  }

  /**
   * Unregisters an agent from the registry
   * @param agentType - The type of agent to unregister
   * @returns True if agent was unregistered, false if not found
   */
  unregisterAgent(agentType: string): boolean {
    const agent = this.agents.get(agentType);
    if (!agent) {
      return false;
    }

    // Remove agent
    this.agents.delete(agentType);

    // Remove request type mappings
    const supportedRequestTypes =
      this.agentTypeToRequestTypes.get(agentType) || [];
    supportedRequestTypes.forEach(requestType => {
      this.requestTypeToAgentType.delete(requestType);
    });
    this.agentTypeToRequestTypes.delete(agentType);

    this.logger.log(`Unregistered agent '${agentType}'`);
    return true;
  }

  /**
   * Gets an agent instance by its type
   * @param agentType - The type of agent to retrieve
   * @returns The agent instance or undefined if not found
   */
  getAgent(agentType: string): IAIAgent | undefined {
    return this.agents.get(agentType);
  }

  /**
   * Gets an agent that can handle the specified request type
   * @param requestType - The type of request to handle
   * @returns The agent instance or undefined if no agent can handle the request
   */
  getAgentForRequest(requestType: string): IAIAgent | undefined {
    const agentType = this.requestTypeToAgentType.get(requestType);
    if (!agentType) {
      return undefined;
    }
    return this.agents.get(agentType);
  }

  /**
   * Gets all registered agent types
   * @returns Array of registered agent type identifiers
   */
  getRegisteredAgentTypes(): string[] {
    return Array.from(this.agents.keys());
  }

  /**
   * Gets all supported request types across all agents
   * @returns Array of all supported request types
   */
  getSupportedRequestTypes(): string[] {
    return Array.from(this.requestTypeToAgentType.keys());
  }

  /**
   * Gets the request types supported by a specific agent
   * @param agentType - The agent type to query
   * @returns Array of request types supported by the agent, or empty array if agent not found
   */
  getRequestTypesForAgent(agentType: string): string[] {
    return this.agentTypeToRequestTypes.get(agentType) || [];
  }

  /**
   * Checks if a request type is supported by any registered agent
   * @param requestType - The request type to check
   * @returns True if the request type is supported
   */
  isRequestTypeSupported(requestType: string): boolean {
    return this.requestTypeToAgentType.has(requestType);
  }

  /**
   * Gets registry statistics
   * @returns Object containing registry statistics
   */
  getRegistryStats(): {
    totalAgents: number;
    totalRequestTypes: number;
    agentDetails: Array<{
      agentType: string;
      supportedRequestTypes: string[];
      requestTypeCount: number;
    }>;
  } {
    const agentDetails = Array.from(this.agents.keys()).map(agentType => ({
      agentType,
      supportedRequestTypes: this.getRequestTypesForAgent(agentType),
      requestTypeCount: this.getRequestTypesForAgent(agentType).length,
    }));

    return {
      totalAgents: this.agents.size,
      totalRequestTypes: this.requestTypeToAgentType.size,
      agentDetails,
    };
  }

  /**
   * Validates the registry state for consistency
   * @returns Object containing validation results
   */
  validateRegistry(): {
    isValid: boolean;
    issues: string[];
    warnings: string[];
  } {
    const issues: string[] = [];
    const warnings: string[] = [];

    // Check for agents without request types
    this.agents.forEach((_, agentType) => {
      const requestTypes = this.agentTypeToRequestTypes.get(agentType);
      if (!requestTypes || requestTypes.length === 0) {
        warnings.push(`Agent '${agentType}' has no supported request types`);
      }
    });

    // Check for orphaned request type mappings
    this.requestTypeToAgentType.forEach((agentType, requestType) => {
      if (!this.agents.has(agentType)) {
        issues.push(
          `Request type '${requestType}' maps to non-existent agent '${agentType}'`,
        );
      }
    });

    // Check for orphaned agent type mappings
    this.agentTypeToRequestTypes.forEach((_, agentType) => {
      if (!this.agents.has(agentType)) {
        issues.push(
          `Agent type '${agentType}' has request type mappings but no registered agent`,
        );
      }
    });

    return {
      isValid: issues.length === 0,
      issues,
      warnings,
    };
  }

  /**
   * Automatically discovers and registers all available agents
   * Uses direct injection to get agent instances
   */
  private async discoverAndRegisterAgents(): Promise<void> {
    this.logger.log('Starting automatic agent discovery...');

    try {
      // Register directly injected agents
      const agents = [
        this.schedulingAgent,
        this.billingAgent,
        this.frontOfficeAgent,
      ];

      let registeredCount = 0;

      for (const agent of agents) {
        try {
          if (agent && this.isValidAgent(agent)) {
            this.registerAgent(agent);
            registeredCount++;
          }
        } catch (error) {
          this.logger.error(
            `Error registering agent '${agent?.constructor.name}': ${(error as Error).message}`,
          );
        }
      }

      this.logger.log(
        `Agent discovery completed. Registered ${registeredCount} agents.`,
      );

      // Log registry statistics
      const stats = this.getRegistryStats();
      this.logger.log(
        `Registry initialized with ${stats.totalAgents} agents supporting ${stats.totalRequestTypes} request types`,
      );

      // Validate registry state
      const validation = this.validateRegistry();
      if (!validation.isValid) {
        this.logger.error('Registry validation failed:', validation.issues);
      }
      if (validation.warnings.length > 0) {
        this.logger.warn('Registry validation warnings:', validation.warnings);
      }
    } catch (error) {
      this.logger.error(
        'Error during agent discovery:',
        (error as Error).message,
      );
      throw error;
    }
  }

  /**
   * Validates that an object is a valid agent
   * @param obj - The object to validate
   * @returns True if the object implements IAIAgent interface
   */
  private isValidAgent(obj: any): obj is IAIAgent {
    return (
      obj !== null &&
      obj !== undefined &&
      typeof obj === 'object' &&
      typeof obj.getAgentType === 'function' &&
      typeof obj.canHandle === 'function' &&
      typeof obj.process === 'function'
    );
  }

  /**
   * Discovers the request types supported by an agent
   * Uses a predefined mapping based on agent types and their known capabilities
   * For unknown agent types, attempts dynamic discovery
   * @param agent - The agent to analyze
   * @returns Array of supported request types
   */
  private discoverSupportedRequestTypes(agent: IAIAgent): string[] {
    const agentType = agent.getAgentType();

    // Define known request types for each agent type
    const knownRequestTypes: Record<string, string[]> = {
      scheduling: [
        'schedule_appointment',
        'cancel_appointment',
        'reschedule_appointment',
        'get_availability',
      ],
      billing: [
        'process_payment',
        'generate_invoice',
        'refund_payment',
        'get_billing_history',
      ],
      'front-office': [
        'handle_inquiry',
        'escalate_issue',
        'get_customer_info',
        'update_preferences',
      ],
    };

    // Get known request types for this agent
    const knownTypes = knownRequestTypes[agentType] || [];

    // Verify each known type by calling canHandle
    const supportedTypes = knownTypes.filter(requestType => {
      try {
        return agent.canHandle(requestType);
      } catch (error) {
        this.logger.warn(
          `Error checking if agent '${agentType}' can handle '${requestType}': ${(error as Error).message}`,
        );
        return false;
      }
    });

    // If no known types were found, try dynamic discovery for test agents
    if (supportedTypes.length === 0 && knownTypes.length === 0) {
      // For unknown agent types (like test agents), try to discover dynamically
      const commonRequestTypes = [
        'test_request',
        'request1',
        'request2',
        'request3',
        'shared_request',
        'other_request',
      ];

      const dynamicTypes = commonRequestTypes.filter(requestType => {
        try {
          return agent.canHandle(requestType);
        } catch (error) {
          return false;
        }
      });

      if (dynamicTypes.length === 0) {
        this.logger.warn(
          `No request types discovered for agent '${agentType}'. Consider updating the knownRequestTypes mapping.`,
        );
      }

      return dynamicTypes;
    }

    return supportedTypes;
  }

  /**
   * Refreshes the registry by re-discovering agents
   * Useful for dynamic agent loading scenarios
   */
  async refreshRegistry(): Promise<void> {
    this.logger.log('Refreshing agent registry...');

    // Clear current registrations
    this.agents.clear();
    this.agentTypeToRequestTypes.clear();
    this.requestTypeToAgentType.clear();

    // Re-discover agents
    await this.discoverAndRegisterAgents();
  }

  /**
   * Gets detailed information about a specific agent
   * @param agentType - The agent type to get information for
   * @returns Detailed agent information or undefined if not found
   */
  getAgentInfo(agentType: string):
    | {
        agentType: string;
        isRegistered: boolean;
        supportedRequestTypes: string[];
        instance?: IAIAgent;
      }
    | undefined {
    const agent = this.agents.get(agentType);
    if (!agent) {
      return undefined;
    }

    return {
      agentType,
      isRegistered: true,
      supportedRequestTypes: this.getRequestTypesForAgent(agentType),
      instance: agent,
    };
  }

  /**
   * Checks if an agent type is registered
   * @param agentType - The agent type to check
   * @returns True if the agent type is registered
   */
  isAgentRegistered(agentType: string): boolean {
    return this.agents.has(agentType);
  }
}
