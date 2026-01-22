import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { LoggingService } from '../../shared/services/logging.service';

/**
 * Global Exception Filter
 * Handles all unhandled exceptions and provides consistent error responses
 * Integrates with the logging service for proper error tracking
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(private readonly loggingService: LoggingService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Determine HTTP status code
    const status = this.getHttpStatus(exception);

    // Extract error message and details
    const errorResponse = this.buildErrorResponse(exception, status);

    // Generate correlation ID for tracking
    const correlationId = this.loggingService.generateCorrelationId();

    // Log the error with context
    this.logError(exception, request, correlationId, status);

    // Send standardized error response
    response.status(status).json({
      success: false,
      error: {
        code: this.getErrorCode(exception, status),
        message: errorResponse.message,
        details: errorResponse.details,
      },
      metadata: {
        agentType: 'system',
        requestId: correlationId,
        timestamp: new Date(),
        processingTimeMs: 0,
        path: request.url,
        method: request.method,
      },
    });
  }

  private getHttpStatus(exception: unknown): number {
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private buildErrorResponse(
    exception: unknown,
    status: number,
  ): { message: string; details?: any } {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        return { message: response };
      }
      if (typeof response === 'object' && response !== null) {
        return {
          message: (response as any).message || exception.message,
          details: response,
        };
      }
    }

    // For non-HTTP exceptions, provide generic messages based on status
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return { message: 'Bad Request' };
      case HttpStatus.UNAUTHORIZED:
        return { message: 'Unauthorized' };
      case HttpStatus.FORBIDDEN:
        return { message: 'Forbidden' };
      case HttpStatus.NOT_FOUND:
        return { message: 'Not Found' };
      case HttpStatus.INTERNAL_SERVER_ERROR:
      default:
        return {
          message: 'Internal Server Error',
          details:
            process.env.NODE_ENV === 'development' ? exception : undefined,
        };
    }
  }

  private getErrorCode(exception: unknown, status: number): string {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (
        typeof response === 'object' &&
        response !== null &&
        'code' in response
      ) {
        return (response as any).code;
      }
    }

    // Generate error codes based on HTTP status
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'VALIDATION_ERROR';
      case HttpStatus.INTERNAL_SERVER_ERROR:
      default:
        return 'INTERNAL_ERROR';
    }
  }

  private logError(
    exception: unknown,
    request: Request,
    correlationId: string,
    status: number,
  ): void {
    const errorMessage =
      exception instanceof Error ? exception.message : 'Unknown error';
    const stack = exception instanceof Error ? exception.stack : undefined;

    const logContext = {
      correlationId,
      method: request.method,
      url: request.url,
      userAgent: request.get('User-Agent'),
      ip: request.ip,
      status,
      error: errorMessage,
      stack: process.env.NODE_ENV === 'development' ? stack : undefined,
    };

    if (status >= 500) {
      this.logger.error(`Internal Server Error: ${errorMessage}`, logContext);
    } else if (status >= 400) {
      this.logger.warn(`Client Error: ${errorMessage}`, logContext);
    } else {
      this.logger.log(`Request processed with status ${status}`, logContext);
    }
  }
}
