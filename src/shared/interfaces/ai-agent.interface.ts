import { AgentRequest } from './agent-request.interface';
import { AgentResponse } from './agent-response.interface';

/**
 * Base interface for all AI agents in the system
 * Defines the contract that all agents must implement
 */
export interface IAIAgent {
  /**
   * Returns the type identifier for this agent
   * Used for routing and identification purposes
   */
  getAgentType(): string;

  /**
   * Determines if this agent can handle the given request type
   * @param requestType - The type of request to check
   * @returns true if the agent can handle this request type
   */
  canHandle(requestType: string): boolean;

  /**
   * Processes the given request and returns a standardized response
   * @param request - The request to process
   * @returns Promise resolving to a standardized agent response
   */
  process(request: AgentRequest): Promise<AgentResponse>;
}
