import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';

// Import all feature modules
import { SharedModule } from './shared/shared.module';
import { AgentsModule } from './agents/agents.module';
import { JobsModule } from './jobs/jobs.module';
import { OrchestratorModule } from './orchestrator/orchestrator.module';
import { HealthModule } from './health/health.module';

// Import configuration and filters
import configuration from './config/configuration';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

/**
 * AppModule - Root application module
 *
 * Wires together all feature modules and configures global application settings:
 * - Environment configuration management
 * - Global exception handling
 * - Module dependency injection
 * - Health monitoring endpoints
 *
 * Module Import Order:
 * 1. ConfigModule - Global configuration (must be first)
 * 2. SharedModule - Common services available globally
 * 3. JobsModule - Background job processing
 * 4. AgentsModule - AI agent implementations
 * 5. OrchestratorModule - Request routing and orchestration
 * 6. HealthModule - System monitoring and health checks
 */
@Module({
  imports: [
    // Global configuration module - must be imported first
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env.local', '.env'],
      cache: true, // Cache configuration for better performance
      expandVariables: true, // Allow variable expansion in env files
    }),

    // Shared module with common services (marked as @Global)
    SharedModule,

    // Background job processing module
    JobsModule,

    // AI agents module with all agent implementations
    AgentsModule,

    // Orchestrator module for AI request routing
    OrchestratorModule,

    // Health monitoring module
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,

    // Global exception filter for consistent error handling
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
