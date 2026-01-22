import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { AgentsModule } from '../agents/agents.module';
import { JobsModule } from '../jobs/jobs.module';

/**
 * Health Module
 * Provides health check endpoints and monitoring capabilities
 */
@Module({
  imports: [
    AgentsModule, // For agent registry access
    JobsModule, // For job service health checks
  ],
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
