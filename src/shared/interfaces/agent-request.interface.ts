/**
 * Standardized request structure for agent operations
 * Provides consistent input format for all agent interactions
 */
export interface AgentRequest {
  /** Type of operation being requested */
  type: string;

  /** Request payload containing operation-specific data */
  payload: any;

  /** Unique identifier for request tracking and correlation */
  requestId: string;

  /** Optional metadata for additional request context */
  metadata?: Record<string, any>;
}
