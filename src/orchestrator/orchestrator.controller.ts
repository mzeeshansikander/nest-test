import {
  Controller,
  Post,
  Get,
  Body,
  HttpStatus,
  HttpException,
  Logger,
  HttpCode,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiInternalServerErrorResponse,
} from '@nestjs/swagger';
import { AIOrchestrator } from './orchestrator.service';
import { AgentRequest, AgentResponse } from '../shared/interfaces';
import { ProcessRequestDto } from './dto';
import { v4 as uuidv4 } from 'uuid';

/**
 * Orchestrator Controller - REST API endpoints for AI agent orchestration
 */
@ApiTags('orchestrator')
@Controller('orchestrator')
export class OrchestratorController {
  private readonly logger = new Logger(OrchestratorController.name);

  constructor(private readonly orchestrator: AIOrchestrator) {}

  /**
   * Process agent requests
   */
  @Post('process')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Process agent request' })
  @ApiOkResponse({
    description: 'Request processed successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        data: { type: 'object' },
        metadata: {
          type: 'object',
          properties: {
            agentType: { type: 'string', example: 'scheduling' },
            requestId: {
              type: 'string',
              example: '123e4567-e89b-12d3-a456-426614174000',
            },
            timestamp: { type: 'string', format: 'date-time' },
            processingTimeMs: { type: 'number', example: 150 },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid request format or missing required fields',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: false },
        error: {
          type: 'object',
          properties: {
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string', example: 'Request type is required' },
          },
        },
      },
    },
  })
  @ApiInternalServerErrorResponse({
    description: 'Internal server error',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: false },
        error: {
          type: 'object',
          properties: {
            code: { type: 'string', example: 'CONTROLLER_ERROR' },
            message: {
              type: 'string',
              example: 'An unexpected error occurred',
            },
          },
        },
      },
    },
  })
  async processRequest(
    @Body() body: ProcessRequestDto,
  ): Promise<AgentResponse> {
    try {
      const requestId = uuidv4();
      const request: AgentRequest = {
        type: body.type,
        payload: body.payload,
        requestId,
        ...(body.metadata && { metadata: body.metadata }),
      };

      this.logger.log(`Received request ${requestId} of type '${body.type}'`);
      const response = await this.orchestrator.processRequest(request);

      if (response.success) {
        this.logger.log(
          `Request ${requestId} processed successfully by ${response.metadata.agentType}`,
        );
      } else {
        this.logger.warn(
          `Request ${requestId} failed with error: ${response.error?.code}`,
        );
      }

      return response;
    } catch (error) {
      this.logger.error(
        `Error processing request: ${(error as Error).message}`,
      );
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'CONTROLLER_ERROR',
            message: 'An unexpected error occurred',
          },
          metadata: {
            agentType: 'orchestrator-controller',
            requestId: uuidv4(),
            timestamp: new Date(),
            processingTimeMs: 0,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get system information
   */
  @Get('info')
  @ApiOperation({ summary: 'Get system information' })
  @ApiOkResponse({ description: 'System information retrieved successfully' })
  getSystemInfo(): {
    totalAgents: number;
    supportedRequestTypes: string[];
    agentDetails: Array<{
      agentType: string;
      supportedRequestTypes: string[];
    }>;
  } {
    this.logger.log('System info requested');
    return this.orchestrator.getSystemInfo();
  }

  /**
   * Health check endpoint
   */
  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  @ApiOkResponse({ description: 'Health status retrieved successfully' })
  getHealth(): {
    status: string;
    orchestrator: string;
    registry: string;
    agents: number;
    requestTypes: number;
    timestamp: string;
  } {
    this.logger.log('Health check requested');
    const systemInfo = this.orchestrator.getSystemInfo();
    return {
      status: 'healthy',
      orchestrator: 'ok',
      registry: 'ok',
      agents: systemInfo.totalAgents,
      requestTypes: systemInfo.supportedRequestTypes.length,
      timestamp: new Date().toISOString(),
    };
  }
}
