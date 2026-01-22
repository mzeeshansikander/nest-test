import { Injectable, LoggerService } from '@nestjs/common';

/**
 * Log level enumeration
 */
export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug',
  VERBOSE = 'verbose',
}

/**
 * Log entry interface
 */
export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: Date;
  correlationId?: string;
  context?: string;
  metadata?: Record<string, any>;
}

/**
 * LoggingService provides structured logging with correlation IDs for all agents
 * Ensures consistent logging behavior across the system
 */
@Injectable()
export class LoggingService implements LoggerService {
  private context: string = 'LoggingService';
  private correlationId?: string;

  /**
   * Sets the context for subsequent log entries
   * @param context - The context name (usually class or module name)
   */
  setContext(context: string): void {
    this.context = context;
  }

  /**
   * Sets the correlation ID for request tracking
   * @param correlationId - The correlation ID to use
   */
  setCorrelationId(correlationId: string): void {
    this.correlationId = correlationId;
  }

  /**
   * Generates a new correlation ID
   * @returns New UUID correlation ID
   */
  generateCorrelationId(): string {
    // Simple UUID v4 implementation for testing purposes
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(
      /[xy]/g,
      function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      },
    );
  }

  /**
   * Gets the current correlation ID
   * @returns Current correlation ID or undefined
   */
  getCurrentCorrelationId(): string | undefined {
    return this.correlationId;
  }

  /**
   * Creates a new logging context with correlation ID
   * @param correlationId - Optional correlation ID (generates new if not provided)
   * @returns New LoggingService instance with correlation ID
   */
  createCorrelatedLogger(correlationId?: string): LoggingService {
    const logger = new LoggingService();
    logger.setContext(this.context);
    logger.setCorrelationId(correlationId || this.generateCorrelationId());
    return logger;
  }

  /**
   * Logs an error message
   * @param message - The error message
   * @param trace - Optional error stack trace
   * @param context - Optional context override
   */
  error(message: any, trace?: string, context?: string): void {
    this.log(LogLevel.ERROR, message, context, { trace });
  }

  /**
   * Logs a warning message
   * @param message - The warning message
   * @param context - Optional context override
   */
  warn(message: any, context?: string): void {
    this.log(LogLevel.WARN, message, context);
  }

  /**
   * Logs an info message
   * @param message - The info message
   * @param context - Optional context override
   */
  log(message: any, context?: string): void;
  log(
    level: LogLevel,
    message: any,
    context?: string,
    metadata?: Record<string, any>,
  ): void;
  log(
    levelOrMessage: any,
    messageOrContext?: any,
    contextOrMetadata?: any,
    metadata?: Record<string, any>,
  ): void {
    let level: LogLevel;
    let message: any;
    let context: string | undefined;
    let meta: Record<string, any> | undefined;

    // Handle overloaded signatures
    if (
      typeof levelOrMessage === 'string' &&
      Object.values(LogLevel).includes(levelOrMessage as LogLevel)
    ) {
      level = levelOrMessage as LogLevel;
      message = messageOrContext;
      context = contextOrMetadata;
      meta = metadata;
    } else {
      level = LogLevel.INFO;
      message = levelOrMessage;
      context = messageOrContext;
      meta = contextOrMetadata;
    }

    const logEntry = this.createLogEntry(level, message, context, meta);
    this.writeLog(logEntry);
  }

  /**
   * Logs a debug message
   * @param message - The debug message
   * @param context - Optional context override
   */
  debug(message: any, context?: string): void {
    this.log(LogLevel.DEBUG, message, context);
  }

  /**
   * Logs a verbose message
   * @param message - The verbose message
   * @param context - Optional context override
   */
  verbose(message: any, context?: string): void {
    this.log(LogLevel.VERBOSE, message, context);
  }

  /**
   * Logs the start of an operation
   * @param operation - The operation name
   * @param metadata - Optional metadata
   * @param context - Optional context override
   */
  logOperationStart(
    operation: string,
    metadata?: Record<string, any>,
    context?: string,
  ): void {
    this.log(LogLevel.INFO, `Starting operation: ${operation}`, context, {
      operation,
      phase: 'start',
      ...metadata,
    });
  }

  /**
   * Logs the completion of an operation
   * @param operation - The operation name
   * @param duration - Operation duration in milliseconds
   * @param metadata - Optional metadata
   * @param context - Optional context override
   */
  logOperationComplete(
    operation: string,
    duration: number,
    metadata?: Record<string, any>,
    context?: string,
  ): void {
    this.log(
      LogLevel.INFO,
      `Completed operation: ${operation} (${duration}ms)`,
      context,
      {
        operation,
        phase: 'complete',
        duration,
        ...metadata,
      },
    );
  }

  /**
   * Logs an operation error
   * @param operation - The operation name
   * @param error - The error that occurred
   * @param metadata - Optional metadata
   * @param context - Optional context override
   */
  logOperationError(
    operation: string,
    error: Error,
    metadata?: Record<string, any>,
    context?: string,
  ): void {
    this.log(
      LogLevel.ERROR,
      `Operation failed: ${operation} - ${error.message}`,
      context,
      {
        operation,
        phase: 'error',
        error: error.message,
        stack: error.stack,
        ...metadata,
      },
    );
  }

  /**
   * Logs a request start
   * @param method - HTTP method
   * @param url - Request URL
   * @param metadata - Optional metadata
   * @param context - Optional context override
   */
  logRequestStart(
    method: string,
    url: string,
    metadata?: Record<string, any>,
    context?: string,
  ): void {
    this.log(LogLevel.INFO, `${method} ${url}`, context, {
      type: 'request',
      phase: 'start',
      method,
      url,
      ...metadata,
    });
  }

  /**
   * Logs a request completion
   * @param method - HTTP method
   * @param url - Request URL
   * @param statusCode - Response status code
   * @param duration - Request duration in milliseconds
   * @param metadata - Optional metadata
   * @param context - Optional context override
   */
  logRequestComplete(
    method: string,
    url: string,
    statusCode: number,
    duration: number,
    metadata?: Record<string, any>,
    context?: string,
  ): void {
    this.log(
      LogLevel.INFO,
      `${method} ${url} ${statusCode} (${duration}ms)`,
      context,
      {
        type: 'request',
        phase: 'complete',
        method,
        url,
        statusCode,
        duration,
        ...metadata,
      },
    );
  }

  /**
   * Creates a structured log entry
   * @param level - Log level
   * @param message - Log message
   * @param context - Optional context override
   * @param metadata - Optional metadata
   * @returns Structured log entry
   */
  private createLogEntry(
    level: LogLevel,
    message: any,
    context?: string,
    metadata?: Record<string, any>,
  ): LogEntry {
    const entry: LogEntry = {
      level,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      timestamp: new Date(),
      context: context || this.context,
    };

    if (this.correlationId) {
      entry.correlationId = this.correlationId;
    }

    if (metadata) {
      entry.metadata = metadata;
    }

    return entry;
  }

  /**
   * Writes the log entry to the output
   * @param logEntry - The log entry to write
   */
  private writeLog(logEntry: LogEntry): void {
    const { level, message, timestamp, correlationId, context, metadata } =
      logEntry;

    // Create formatted log message
    const timestampStr = timestamp.toISOString();
    const correlationStr = correlationId ? ` [${correlationId}]` : '';
    const contextStr = context ? ` [${context}]` : '';
    const metadataStr = metadata ? ` ${JSON.stringify(metadata)}` : '';

    const formattedMessage = `${timestampStr}${correlationStr}${contextStr} ${level.toUpperCase()}: ${message}${metadataStr}`;

    // Output to console based on log level
    switch (level) {
      case LogLevel.ERROR:
        console.error(formattedMessage);
        break;
      case LogLevel.WARN:
        console.warn(formattedMessage);
        break;
      case LogLevel.DEBUG:
        console.debug(formattedMessage);
        break;
      case LogLevel.VERBOSE:
        console.log(formattedMessage);
        break;
      default:
        console.log(formattedMessage);
    }
  }
}
