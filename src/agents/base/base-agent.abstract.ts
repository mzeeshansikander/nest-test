import { Injectable } from '@nestjs/common';
import {
  IAIAgent,
  AgentRequest,
  AgentResponse,
  ValidationService,
  LoggingService,
  FormattingService,
} from '../../shared';

/**
 * Abstract base class for all AI agents in the system
 * Provides common functionality including request validation, response formatting,
 * error handling, and logging integration
 */
@Injectable()
export abstract class BaseAgent implements IAIAgent {
  protected readonly logger: LoggingService;

  constructor(
    protected readonly validationService: ValidationService,
    protected readonly loggingService: LoggingService,
    protected readonly formattingService: FormattingService,
  ) {
    // Create a correlated logger for this agent instance
    this.logger = this.loggingService.createCorrelatedLogger();
    this.logger.setContext(this.constructor.name);
  }

  /**
   * Abstract method that must be implemented by concrete agents
   * Returns the type identifier for this agent
   */
  abstract getAgentType(): string;

  /**
   * Abstract method that must be implemented by concrete agents
   * Determines if this agent can handle the given request type
   */
  abstract canHandle(requestType: string): boolean;

  /**
   * Abstract method that must be implemented by concrete agents
   * Contains the core business logic for processing requests
   */
  protected abstract processRequest(request: AgentRequest): Promise<any>;

  /**
   * Main processing method that handles the complete request lifecycle
   * Includes validation, logging, error handling, and response formatting
   */
  async process(request: AgentRequest): Promise<AgentResponse> {
    const startTime = Date.now();
    const correlationId = request.requestId;

    // Set correlation ID for request tracking
    this.logger.setCorrelationId(correlationId);

    this.logger.logOperationStart('process_request', {
      agentType: this.getAgentType(),
      requestType: request.type,
      requestId: request.requestId,
    });

    try {
      // Validate the incoming request
      this.validateRequest(request);

      // Check if this agent can handle the request
      if (!this.canHandle(request.type)) {
        throw new Error(
          `Agent ${this.getAgentType()} cannot handle request type: ${request.type}`,
        );
      }

      // Process the request using the concrete agent implementation
      const result = await this.processRequest(request);

      // Format the response data consistently
      const formattedResult = this.formatResponseData(result);

      // Create successful response
      const response = this.createSuccessResponse(
        formattedResult,
        request,
        Date.now() - startTime,
      );

      this.logger.logOperationComplete(
        'process_request',
        Date.now() - startTime,
        {
          agentType: this.getAgentType(),
          requestType: request.type,
          requestId: request.requestId,
          success: true,
        },
      );

      return response;
    } catch (error) {
      // Create error response
      const response = this.createErrorResponse(
        error,
        request,
        Date.now() - startTime,
      );

      this.logger.logOperationError('process_request', error as Error, {
        agentType: this.getAgentType(),
        requestType: request.type,
        requestId: request.requestId,
      });

      return response;
    }
  }

  /**
   * Validates the incoming request structure and required fields
   * @param request - The request to validate
   * @throws Error if validation fails
   */
  protected validateRequest(request: AgentRequest): void {
    try {
      // Validate required fields (but allow empty strings for type to handle separately)
      if (request.type === null || request.type === undefined) {
        throw new Error('request.type is required');
      }
      this.validationService.validateRequired(
        request.payload,
        'request.payload',
      );
      this.validationService.validateRequired(
        request.requestId,
        'request.requestId',
      );

      // Validate request ID format (should be UUID)
      this.validationService.validateUUID(
        request.requestId,
        'request.requestId',
      );

      // Validate request type is a non-empty string after sanitization
      if (typeof request.type !== 'string') {
        throw new Error('request.type must be a string');
      }

      // Sanitize first, then check if empty
      const sanitizedType = this.validationService.sanitizeString(request.type);
      if (sanitizedType.trim().length === 0) {
        throw new Error('request.type must be a non-empty string');
      }

      request.type = sanitizedType;

      // Validate payload type - must be a valid object
      this.validatePayload(request.payload);

      // Sanitize string fields - moved after type validation
      // request.type is already sanitized above

      this.logger.debug('Request validation successful', this.constructor.name);
    } catch (error) {
      this.logger.error(
        'Request validation failed',
        (error as Error).stack,
        this.constructor.name,
      );
      throw new Error(`Request validation failed: ${(error as Error).message}`);
    }
  }

  /**
   * Creates a successful response with standardized format
   * @param data - The response data
   * @param request - The original request
   * @param processingTimeMs - Processing time in milliseconds
   * @returns Formatted success response
   */
  protected createSuccessResponse<T>(
    data: T,
    request: AgentRequest,
    processingTimeMs: number,
  ): AgentResponse<T> {
    return {
      success: true,
      data,
      metadata: {
        agentType: this.getAgentType(),
        requestId: request.requestId,
        timestamp: new Date(),
        processingTimeMs,
      },
    };
  }

  /**
   * Creates an error response with standardized format
   * @param error - The error that occurred
   * @param request - The original request
   * @param processingTimeMs - Processing time in milliseconds
   * @returns Formatted error response
   */
  protected createErrorResponse(
    error: Error | any,
    request: AgentRequest,
    processingTimeMs: number,
  ): AgentResponse {
    // Determine error code based on error type
    let errorCode = 'PROCESSING_ERROR';
    let errorMessage = 'An error occurred while processing the request';
    let errorDetails: any = undefined;

    if (error instanceof Error) {
      errorMessage = error.message;
      errorDetails = {
        stack: error.stack,
        name: error.name,
      };

      // Map specific error types to codes
      if (error.message.includes('validation failed')) {
        errorCode = 'VALIDATION_ERROR';
      } else if (error.message.includes('cannot handle request type')) {
        errorCode = 'UNSUPPORTED_REQUEST_TYPE';
      } else if (error.message.includes('timeout')) {
        errorCode = 'TIMEOUT_ERROR';
      } else if (error.message.includes('not found')) {
        errorCode = 'NOT_FOUND';
      }
    } else if (typeof error === 'string') {
      errorMessage = error;
    } else if (error && typeof error === 'object') {
      errorMessage = error.message || errorMessage;
      errorCode = error.code || errorCode;
      errorDetails = error.details || error;
    }

    return {
      success: false,
      error: {
        code: errorCode,
        message: errorMessage,
        details: errorDetails,
      },
      metadata: {
        agentType: this.getAgentType(),
        requestId: request.requestId,
        timestamp: new Date(),
        processingTimeMs,
      },
    };
  }

  /**
   * Utility method to validate agent-specific request payload
   * Concrete agents can override this for custom validation
   * @param payload - The request payload to validate
   * @param schema - Optional schema definition for validation
   */
  protected validatePayload(payload: any, schema?: Record<string, any>): void {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Request payload must be a valid object');
    }

    if (schema) {
      this.validationService.validateObject(payload, schema);
    }
  }

  /**
   * Utility method to format response data consistently
   * @param data - The data to format
   * @returns Formatted data
   */
  protected formatResponseData(data: any): any {
    if (!data) {
      return data;
    }

    // If data contains dates, format them consistently
    if (typeof data === 'object') {
      return this.formatObjectDates(data);
    }

    return data;
  }

  /**
   * Recursively formats Date objects in an object to ISO strings
   * @param obj - The object to process
   * @returns Object with formatted dates
   */
  private formatObjectDates(obj: any): any {
    if (obj instanceof Date) {
      return this.formattingService.formatDate(obj);
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.formatObjectDates(item));
    }

    if (obj && typeof obj === 'object') {
      const formatted: any = {};
      for (const [key, value] of Object.entries(obj)) {
        formatted[key] = this.formatObjectDates(value);
      }
      return formatted;
    }

    return obj;
  }

  /**
   * Utility method to generate operation metadata
   * @param operation - The operation name
   * @param additionalData - Additional metadata
   * @returns Metadata object
   */
  protected createOperationMetadata(
    operation: string,
    additionalData?: Record<string, any>,
  ): Record<string, any> {
    return {
      operation,
      agentType: this.getAgentType(),
      timestamp: this.formattingService.formatDate(new Date()),
      correlationId: this.logger.getCurrentCorrelationId(),
      ...additionalData,
    };
  }

  /**
   * Utility method to log agent-specific operations
   * @param operation - The operation name
   * @param metadata - Optional metadata
   */
  protected logOperation(
    operation: string,
    metadata?: Record<string, any>,
  ): void {
    this.logger.logOperationStart(operation, {
      agentType: this.getAgentType(),
      ...metadata,
    });
  }

  /**
   * Utility method to log successful operations
   * @param operation - The operation name
   * @param duration - Operation duration in milliseconds
   * @param metadata - Optional metadata
   */
  protected logOperationSuccess(
    operation: string,
    duration: number,
    metadata?: Record<string, any>,
  ): void {
    this.logger.logOperationComplete(operation, duration, {
      agentType: this.getAgentType(),
      success: true,
      ...metadata,
    });
  }

  /**
   * Utility method to log failed operations
   * @param operation - The operation name
   * @param error - The error that occurred
   * @param metadata - Optional metadata
   */
  protected logOperationFailure(
    operation: string,
    error: Error,
    metadata?: Record<string, any>,
  ): void {
    this.logger.logOperationError(operation, error, {
      agentType: this.getAgentType(),
      ...metadata,
    });
  }
}
