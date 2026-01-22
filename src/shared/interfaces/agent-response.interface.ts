/**
 * Standardized response contract for all agent interactions
 * Ensures consistent response structure across all agents in the system
 */
export interface AgentResponse<T = any> {
  /** Indicates whether the operation was successful */
  success: boolean;

  /** Response data payload - present when success is true */
  data?: T;

  /** Error information - present when success is false */
  error?: {
    /** Machine-readable error code */
    code: string;
    /** Human-readable error message */
    message: string;
    /** Additional error context or details */
    details?: any;
  };

  /** Response metadata for tracking and debugging */
  metadata: {
    /** Type of agent that processed the request */
    agentType: string;
    /** Unique identifier for request tracking */
    requestId: string;
    /** Timestamp when response was generated */
    timestamp: Date;
    /** Processing time in milliseconds */
    processingTimeMs: number;
  };
}
