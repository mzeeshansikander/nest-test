import { Injectable, Logger } from '@nestjs/common';
import { AgentRegistry } from '../agents/registry/agent-registry.service';
import { AgentRequest, AgentResponse } from '../shared/interfaces';

/**
 * AI Orchestrator Service - Central hub for routing requests to appropriate AI agents
 * Handles request processing, agent routing, error handling, and response formatting
 */
@Injectable()
export class AIOrchestrator {
  private readonly logger = new Logger(AIOrchestrator.name);

  constructor(private readonly agentRegistry: AgentRegistry) {}

  /**
   * Processes an incoming request by routing it to the appropriate agent
   * @param request - The standardized agent request to process
   * @returns Promise resolving to a standardized agent response
   */
  async processRequest(request: AgentRequest): Promise<AgentResponse> {
    const startTime = Date.now();

    this.logger.log(
      `Processing request ${request.requestId} of type '${request.type}'`,
    );

    try {
      // Validate the request
      this.validateRequest(request);

      // Find the appropriate agent for this request type
      const agent = this.agentRegistry.getAgentForRequest(request.type);

      if (!agent) {
        return this.createErrorResponse(
          'AGENT_NOT_FOUND',
          `No agent found to handle request type '${request.type}'`,
          request,
          startTime,
        );
      }

      // Process the request with the selected agent
      const response = await agent.process(request);

      // Update processing time in metadata
      response.metadata.processingTimeMs = Date.now() - startTime;

      this.logger.log(
        `Successfully processed request ${request.requestId} with agent '${response.metadata.agentType}' in ${response.metadata.processingTimeMs}ms`,
      );

      return response;
    } catch (error) {
      this.logger.error(
        `Error processing request ${request.requestId}: ${(error as Error).message}`,
        (error as Error).stack,
      );

      return this.createErrorResponse(
        'PROCESSING_ERROR',
        `Failed to process request: ${(error as Error).message}`,
        request,
        startTime,
        error,
      );
    }
  }

  /**
   * Gets information about available agents and supported request types
   * @returns Object containing registry statistics and supported operations
   */
  getSystemInfo(): {
    totalAgents: number;
    supportedRequestTypes: string[];
    agentDetails: Array<{
      agentType: string;
      supportedRequestTypes: string[];
    }>;
  } {
    const stats = this.agentRegistry.getRegistryStats();

    return {
      totalAgents: stats.totalAgents,
      supportedRequestTypes: this.agentRegistry.getSupportedRequestTypes(),
      agentDetails: stats.agentDetails.map(detail => ({
        agentType: detail.agentType,
        supportedRequestTypes: detail.supportedRequestTypes,
      })),
    };
  }

  /**
   * Checks if a request type is supported by the system
   * @param requestType - The request type to check
   * @returns True if the request type is supported
   */
  isRequestTypeSupported(requestType: string): boolean {
    return this.agentRegistry.isRequestTypeSupported(requestType);
  }

  /**
   * Gets the agent type that handles a specific request type
   * @param requestType - The request type to query
   * @returns The agent type that handles this request, or undefined if not supported
   */
  getAgentTypeForRequest(requestType: string): string | undefined {
    const agent = this.agentRegistry.getAgentForRequest(requestType);
    return agent?.getAgentType();
  }

  /**
   * Validates an incoming request for required fields and format
   * @param request - The request to validate
   * @throws Error if the request is invalid
   */
  private validateRequest(request: AgentRequest): void {
    if (!request) {
      throw new Error('Request is required');
    }

    if (!request.type || typeof request.type !== 'string') {
      throw new Error('Request type is required and must be a string');
    }

    if (!request.requestId || typeof request.requestId !== 'string') {
      throw new Error('Request ID is required and must be a string');
    }

    if (request.payload === undefined) {
      throw new Error('Request payload is required');
    }

    // Additional validation can be added here as needed
  }

  /**
   * Creates a standardized error response
   * @param code - Machine-readable error code
   * @param message - Human-readable error message
   * @param request - The original request that caused the error
   * @param startTime - When request processing started
   * @param error - Optional error object for additional details
   * @returns Standardized error response
   */
  private createErrorResponse(
    code: string,
    message: string,
    request: AgentRequest,
    startTime: number,
    error?: any,
  ): AgentResponse {
    return {
      success: false,
      error: {
        code,
        message,
        details: error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack,
            }
          : undefined,
      },
      metadata: {
        agentType: 'orchestrator',
        requestId: request.requestId,
        timestamp: new Date(),
        processingTimeMs: Date.now() - startTime,
      },
    };
  }

  /**
   * Health check method to verify orchestrator and registry status
   * @returns Object containing health status information
   */
  async healthCheck(): Promise<{
    status: 'healthy' | 'unhealthy';
    orchestrator: 'ok' | 'error';
    registry: 'ok' | 'error';
    agents: number;
    requestTypes: number;
    issues?: string[];
  }> {
    try {
      // Check registry health
      const validation = this.agentRegistry.validateRegistry();
      const stats = this.agentRegistry.getRegistryStats();

      const isHealthy = validation.isValid && stats.totalAgents > 0;

      return {
        status: isHealthy ? 'healthy' : 'unhealthy',
        orchestrator: 'ok',
        registry: validation.isValid ? 'ok' : 'error',
        agents: stats.totalAgents,
        requestTypes: stats.totalRequestTypes,
        ...(validation.issues.length > 0 && { issues: validation.issues }),
      };
    } catch (error) {
      this.logger.error('Health check failed:', (error as Error).message);

      return {
        status: 'unhealthy',
        orchestrator: 'error',
        registry: 'error',
        agents: 0,
        requestTypes: 0,
        issues: [`Health check error: ${(error as Error).message}`],
      };
    }
  }
}
