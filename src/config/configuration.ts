/**
 * Application configuration
 * Centralizes environment variable management and provides type-safe configuration
 * Supports different environments (development, staging, production)
 */

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigin: string;
  logLevel: string;
  apiVersion: string;
  healthCheck: {
    enabled: boolean;
    timeout: number;
  };
  jobs: {
    maxRetries: number;
    defaultTimeout: number;
  };
  agents: {
    timeout: number;
    maxConcurrentRequests: number;
  };
}

export default (): AppConfig => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  logLevel: process.env.LOG_LEVEL ?? 'log',
  apiVersion: process.env.API_VERSION ?? '1',

  healthCheck: {
    enabled: process.env.HEALTH_CHECK_ENABLED !== 'false',
    timeout: parseInt(process.env.HEALTH_CHECK_TIMEOUT ?? '5000', 10),
  },

  jobs: {
    maxRetries: parseInt(process.env.JOBS_MAX_RETRIES ?? '3', 10),
    defaultTimeout: parseInt(process.env.JOBS_DEFAULT_TIMEOUT ?? '30000', 10),
  },

  agents: {
    timeout: parseInt(process.env.AGENTS_TIMEOUT ?? '10000', 10),
    maxConcurrentRequests: parseInt(
      process.env.AGENTS_MAX_CONCURRENT ?? '10',
      10,
    ),
  },
});
