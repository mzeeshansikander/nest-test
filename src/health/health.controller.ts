import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { HealthService, HealthStatus } from './health.service';

/**
 * Health Controller - Basic health monitoring endpoints
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Basic health check
   */
  @Get()
  @ApiOperation({ summary: 'Basic health check' })
  @ApiOkResponse({ description: 'Service is healthy' })
  async getHealth(): Promise<HealthStatus> {
    return this.healthService.getBasicHealth();
  }
}
