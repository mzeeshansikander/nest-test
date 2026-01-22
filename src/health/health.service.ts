import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentRegistry } from '../agents/registry/agent-registry.service';
import { BackgroundJobService } from '../jobs/background-job.service';

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
  uptime: number;
  version: string;
  environment: string;
}

export interface DetailedHealthStatus extends HealthStatus {
  components: {
    agents: ComponentHealth;
    jobs: ComponentHealth;
    memory: ComponentHealth;
  };
}

export interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  message?: string;
  details?: any;
}

export interface ReadinessStatus {
  ready: boolean;
  timestamp: Date;
  checks: {
    agents: boolean;
    jobs: boolean;
    configuration: boolean;
  };
}

export interface LivenessStatus {
  alive: boolean;
  timestamp: Date;
  uptime: number;
}

/**
 * Health Service
 * Provides comprehensive health checking capabilities for the system
 * Monitors various components and dependencies
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startTime = Date.now();

  constructor(
    private readonly configService: ConfigService,
    private readonly agentRegistry: AgentRegistry,
    private readonly backgroundJobService: BackgroundJobService,
  ) {}

  /**
   * Get basic health status
   */
  async getBasicHealth(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      timestamp: new Date(),
      uptime: this.getUptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: this.configService.get<string>('nodeEnv', 'development'),
    };
  }

  /**
   * Get detailed health status including component checks
   */
  async getDetailedHealth(): Promise<DetailedHealthStatus> {
    const [agentsHealth, jobsHealth, memoryHealth] = await Promise.all([
      this.checkAgentsHealth(),
      this.checkJobsHealth(),
      this.checkMemoryHealth(),
    ]);

    const overallStatus = this.determineOverallStatus([
      agentsHealth.status,
      jobsHealth.status,
      memoryHealth.status,
    ]);

    return {
      status: overallStatus,
      timestamp: new Date(),
      uptime: this.getUptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: this.configService.get<string>('nodeEnv', 'development'),
      components: {
        agents: agentsHealth,
        jobs: jobsHealth,
        memory: memoryHealth,
      },
    };
  }

  /**
   * Get readiness status - indicates if app is ready to serve traffic
   */
  async getReadiness(): Promise<ReadinessStatus> {
    const [agentsReady, jobsReady, configReady] = await Promise.all([
      this.checkAgentsReadiness(),
      this.checkJobsReadiness(),
      this.checkConfigurationReadiness(),
    ]);

    return {
      ready: agentsReady && jobsReady && configReady,
      timestamp: new Date(),
      checks: {
        agents: agentsReady,
        jobs: jobsReady,
        configuration: configReady,
      },
    };
  }

  /**
   * Get liveness status - indicates if app is alive
   */
  async getLiveness(): Promise<LivenessStatus> {
    return {
      alive: true,
      timestamp: new Date(),
      uptime: this.getUptime(),
    };
  }

  /**
   * Generate a unique request ID for health check responses
   */
  generateRequestId(): string {
    return `health-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private getUptime(): number {
    return Date.now() - this.startTime;
  }

  private async checkAgentsHealth(): Promise<ComponentHealth> {
    try {
      const registeredAgentTypes = this.agentRegistry.getRegisteredAgentTypes();
      const agentCount = registeredAgentTypes.length;

      if (agentCount === 0) {
        return {
          status: 'unhealthy',
          message: 'No agents registered',
          details: { agentCount: 0 },
        };
      }

      // Check if all expected agents are registered
      const expectedAgents = [
        'scheduling-agent',
        'billing-agent',
        'front-office-agent',
      ];
      const missingAgents = expectedAgents.filter(
        type => !registeredAgentTypes.includes(type),
      );

      if (missingAgents.length > 0) {
        return {
          status: 'degraded',
          message: 'Some expected agents are missing',
          details: {
            agentCount,
            registeredTypes: registeredAgentTypes,
            missingAgents,
          },
        };
      }

      return {
        status: 'healthy',
        message: 'All agents registered and available',
        details: {
          agentCount,
          registeredTypes: registeredAgentTypes,
        },
      };
    } catch (error) {
      this.logger.error('Error checking agents health', error);
      return {
        status: 'unhealthy',
        message: 'Error checking agents',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      };
    }
  }

  private async checkJobsHealth(): Promise<ComponentHealth> {
    try {
      // Test job service by checking if it can accept a test job
      const testJobId = await this.backgroundJobService.publishJob(
        'health-check',
        {
          timestamp: new Date(),
          test: true,
        },
      );

      if (!testJobId) {
        return {
          status: 'unhealthy',
          message: 'Job service not responding',
        };
      }

      // Check job status to ensure it's being processed
      const jobStatus = await this.backgroundJobService.getJobStatus(testJobId);

      return {
        status: 'healthy',
        message: 'Job service operational',
        details: {
          testJobId,
          testJobStatus: jobStatus?.status,
        },
      };
    } catch (error) {
      this.logger.error('Error checking jobs health', error);
      return {
        status: 'unhealthy',
        message: 'Job service error',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      };
    }
  }

  private async checkMemoryHealth(): Promise<ComponentHealth> {
    try {
      const memoryUsage = process.memoryUsage();
      const memoryUsageMB = {
        rss: Math.round(memoryUsage.rss / 1024 / 1024),
        heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
        heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
        external: Math.round(memoryUsage.external / 1024 / 1024),
      };

      // Define memory thresholds (in MB)
      const WARNING_THRESHOLD = 512; // 512MB
      const CRITICAL_THRESHOLD = 1024; // 1GB

      if (memoryUsageMB.heapUsed > CRITICAL_THRESHOLD) {
        return {
          status: 'unhealthy',
          message: 'Critical memory usage',
          details: memoryUsageMB,
        };
      }

      if (memoryUsageMB.heapUsed > WARNING_THRESHOLD) {
        return {
          status: 'degraded',
          message: 'High memory usage',
          details: memoryUsageMB,
        };
      }

      return {
        status: 'healthy',
        message: 'Memory usage normal',
        details: memoryUsageMB,
      };
    } catch (error) {
      this.logger.error('Error checking memory health', error);
      return {
        status: 'unhealthy',
        message: 'Error checking memory',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      };
    }
  }

  private async checkAgentsReadiness(): Promise<boolean> {
    try {
      const registeredAgentTypes = this.agentRegistry.getRegisteredAgentTypes();
      return registeredAgentTypes.length >= 3; // Expect at least 3 agents
    } catch {
      return false;
    }
  }

  private async checkJobsReadiness(): Promise<boolean> {
    try {
      // Simple check - if we can create the service, it's ready
      return this.backgroundJobService !== null;
    } catch {
      return false;
    }
  }

  private async checkConfigurationReadiness(): Promise<boolean> {
    try {
      // Check if essential configuration is available
      const port = this.configService.get<number>('port');
      const nodeEnv = this.configService.get<string>('nodeEnv');
      return port !== undefined && nodeEnv !== undefined;
    } catch {
      return false;
    }
  }

  private determineOverallStatus(
    statuses: Array<'healthy' | 'degraded' | 'unhealthy'>,
  ): 'healthy' | 'degraded' | 'unhealthy' {
    if (statuses.includes('unhealthy')) {
      return 'unhealthy';
    }
    if (statuses.includes('degraded')) {
      return 'degraded';
    }
    return 'healthy';
  }
}
