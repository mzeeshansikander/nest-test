import { Test, TestingModule } from '@nestjs/testing';
import { HttpException } from '@nestjs/common';
import { OrchestratorController } from './orchestrator.controller';
import { AIOrchestrator } from './orchestrator.service';

describe('OrchestratorController', () => {
  let controller: OrchestratorController;
  let orchestrator: jest.Mocked<AIOrchestrator>;

  beforeEach(async () => {
    const mockOrchestrator = {
      processRequest: jest.fn(),
      getSystemInfo: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrchestratorController],
      providers: [
        {
          provide: AIOrchestrator,
          useValue: mockOrchestrator,
        },
      ],
    }).compile();

    controller = module.get<OrchestratorController>(OrchestratorController);
    orchestrator = module.get(AIOrchestrator);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('processRequest', () => {
    it('should process request successfully', async () => {
      const requestBody = {
        type: 'schedule_appointment',
        payload: { test: 'data' },
      };

      const mockResponse = {
        success: true,
        data: { result: 'success' },
        metadata: {
          agentType: 'scheduling',
          requestId: 'test-id',
          timestamp: new Date(),
          processingTimeMs: 100,
        },
      };

      orchestrator.processRequest.mockResolvedValue(mockResponse);

      const result = await controller.processRequest(requestBody);

      expect(result).toEqual(mockResponse);
      expect(orchestrator.processRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'schedule_appointment',
          payload: { test: 'data' },
          requestId: expect.any(String),
        }),
      );
    });

    it('should handle processing errors', async () => {
      const requestBody = {
        type: 'schedule_appointment',
        payload: { test: 'data' },
      };

      orchestrator.processRequest.mockRejectedValue(
        new Error('Processing failed'),
      );

      await expect(controller.processRequest(requestBody)).rejects.toThrow(
        HttpException,
      );
    });
  });

  describe('getSystemInfo', () => {
    it('should return system information', () => {
      const mockSystemInfo = {
        totalAgents: 3,
        supportedRequestTypes: ['schedule_appointment', 'process_payment'],
        agentDetails: [
          {
            agentType: 'scheduling',
            supportedRequestTypes: ['schedule_appointment'],
          },
        ],
      };

      orchestrator.getSystemInfo.mockReturnValue(mockSystemInfo);

      const result = controller.getSystemInfo();

      expect(result).toEqual(mockSystemInfo);
      expect(orchestrator.getSystemInfo).toHaveBeenCalled();
    });
  });
});
