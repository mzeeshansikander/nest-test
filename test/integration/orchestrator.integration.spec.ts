import { Test, TestingModule } from '@nestjs/testing';
import { HttpStatus, INestApplication } from '@nestjs/common';
import supertest from 'supertest';
import { AIOrchestrator } from '../../src/orchestrator/orchestrator.service';
import { OrchestratorController } from '../../src/orchestrator/orchestrator.controller';
import { AgentRegistry } from '../../src/agents/registry/agent-registry.service';
import { SchedulingAgent } from '../../src/agents/scheduling/scheduling.agent';
import { BillingAgent } from '../../src/agents/billing/billing.agent';
import { FrontOfficeAgent } from '../../src/agents/front-office/front-office.agent';
import { SharedModule } from '../../src/shared/shared.module';
import { JobsModule } from '../../src/jobs/jobs.module';
import { Logger } from '@nestjs/common';

/**
 * Integration Tests for AI Orchestrator
 * **Validates: Requirements 3.1, 3.4**
 *
 * This test suite provides comprehensive integration testing for the orchestrator service,
 * covering end-to-end request processing, error scenarios, edge cases, and agent integration.
 * Tests the complete request flow through all agents and validates response handling.
 */
describe('Orchestrator Integration Tests', () => {
  let app: INestApplication;
  let module: TestingModule;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [SharedModule, JobsModule],
      controllers: [OrchestratorController],
      providers: [
        AIOrchestrator,
        AgentRegistry,
        SchedulingAgent,
        BillingAgent,
        FrontOfficeAgent,
        Logger,
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  beforeEach(async () => {
    // Get services and register agents fresh for each test
    const agentRegistry = module.get<AgentRegistry>(AgentRegistry);

    // Clear any existing registrations
    agentRegistry.getRegisteredAgentTypes().forEach(agentType => {
      agentRegistry.unregisterAgent(agentType);
    });

    const schedulingAgent = module.get<SchedulingAgent>(SchedulingAgent);
    const billingAgent = module.get<BillingAgent>(BillingAgent);
    const frontOfficeAgent = module.get<FrontOfficeAgent>(FrontOfficeAgent);

    agentRegistry.registerAgent(schedulingAgent);
    agentRegistry.registerAgent(billingAgent);
    agentRegistry.registerAgent(frontOfficeAgent);

    // Wait for registration to complete
    await new Promise(resolve => setTimeout(resolve, 10));
  });

  afterAll(async () => {
    await app.close();
    await module.close();
  });

  describe('End-to-End Request Processing', () => {
    it('should process schedule_appointment request end-to-end', async () => {
      const requestBody = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient-123',
            providerId: 'provider-456',
            datetime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
            duration: 60,
            type: 'consultation',
          },
        },
      };

      const response = await supertest(app.getHttpServer())
        .post('/orchestrator/process')
        .send(requestBody)
        .expect(HttpStatus.OK);

      // Validate response structure
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('metadata');
      expect(response.body.metadata).toHaveProperty('agentType', 'scheduling');
      expect(response.body.metadata).toHaveProperty('requestId');
      expect(response.body.metadata).toHaveProperty('timestamp');
      expect(response.body.metadata).toHaveProperty('processingTimeMs');
      expect(typeof response.body.metadata.processingTimeMs).toBe('number');
      expect(response.body.metadata.processingTimeMs).toBeGreaterThan(0);

      // Validate scheduling-specific response
      expect(response.body.data.appointment).toHaveProperty('appointmentId');
      expect(response.body.data.appointment).toHaveProperty(
        'status',
        'scheduled',
      );
      expect(response.body.data.appointment).toHaveProperty('datetime');
    });

    it('should process billing request end-to-end', async () => {
      const requestBody = {
        type: 'process_payment',
        payload: {
          action: 'process_payment',
          paymentData: {
            amount: 150.0,
            currency: 'USD',
            paymentMethod: 'credit_card',
            customerId: 'customer-123',
          },
        },
      };

      const response = await supertest(app.getHttpServer())
        .post('/orchestrator/process')
        .send(requestBody)
        .expect(HttpStatus.OK);

      expect(response.body.success).toBe(true);
      expect(response.body.metadata.agentType).toBe('billing');
      expect(response.body.data.payment).toHaveProperty('transactionId');
      expect(response.body.data.payment).toHaveProperty('status', 'completed');
      expect(response.body.data.payment).toHaveProperty('amount', 150.0);
    });

    it('should process front office request end-to-end', async () => {
      const requestBody = {
        type: 'handle_inquiry',
        payload: {
          action: 'handle_inquiry',
          inquiryData: {
            customerId: 'customer-123',
            subject: 'Appointment Question',
            message: 'Can I reschedule my appointment?',
            priority: 'medium',
          },
        },
      };

      const response = await supertest(app.getHttpServer())
        .post('/orchestrator/process')
        .send(requestBody)
        .expect(HttpStatus.OK);

      expect(response.body.success).toBe(true);
      expect(response.body.metadata.agentType).toBe('front-office');
      expect(response.body.data.inquiry).toHaveProperty('inquiryId');
      expect(response.body.data.inquiry).toHaveProperty('status', 'received');
    });
  });

  describe('Error Scenarios', () => {
    it('should handle unknown request type with proper error response', async () => {
      const requestBody = {
        type: 'unknown_operation',
        payload: { data: 'test' },
      };

      const response = await supertest(app.getHttpServer())
        .post('/orchestrator/process')
        .send(requestBody)
        .expect(HttpStatus.OK);

      expect(response.body.success).toBe(false);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('code', 'AGENT_NOT_FOUND');
      expect(response.body.error).toHaveProperty('message');
      expect(response.body.error.message).toContain('unknown_operation');
      expect(response.body.metadata).toHaveProperty(
        'agentType',
        'orchestrator',
      );
      expect(response.body.metadata).toHaveProperty('requestId');
      expect(response.body.metadata).toHaveProperty('timestamp');
      expect(response.body.metadata).toHaveProperty('processingTimeMs');
    });

    it('should handle missing request type', async () => {
      const requestBody = {
        payload: { data: 'test' },
      };

      const response = await supertest(app.getHttpServer())
        .post('/orchestrator/process')
        .send(requestBody)
        .expect(HttpStatus.OK);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toHaveProperty('code', 'PROCESSING_ERROR');
    });
  });

  describe('System Information Endpoints', () => {
    it('should return system information', async () => {
      const response = await supertest(app.getHttpServer())
        .get('/orchestrator/info')
        .expect(HttpStatus.OK);

      expect(response.body).toHaveProperty('totalAgents', 3);
      expect(response.body).toHaveProperty('supportedRequestTypes');
      expect(response.body).toHaveProperty('agentDetails');
      expect(Array.isArray(response.body.supportedRequestTypes)).toBe(true);
      expect(Array.isArray(response.body.agentDetails)).toBe(true);
      expect(response.body.supportedRequestTypes.length).toBe(12);
      expect(response.body.agentDetails.length).toBe(3);
    });

    it('should return health check status', async () => {
      const response = await supertest(app.getHttpServer())
        .get('/orchestrator/health')
        .expect(HttpStatus.OK);

      expect(response.body).toHaveProperty('status', 'healthy');
      expect(response.body).toHaveProperty('orchestrator', 'ok');
      expect(response.body).toHaveProperty('registry', 'ok');
      expect(response.body).toHaveProperty('agents', 3);
      expect(response.body).toHaveProperty('requestTypes', 12);
      expect(response.body).toHaveProperty('timestamp');
      expect(new Date(response.body.timestamp)).toBeInstanceOf(Date);
    });
  });

  describe('Response Contract Validation', () => {
    it('should ensure all successful responses conform to AgentResponse contract', async () => {
      const testRequests = [
        {
          type: 'schedule_appointment',
          payload: {
            action: 'schedule',
            appointmentData: {
              patientId: 'p1',
              providerId: 'pr1',
              datetime: new Date(),
              duration: 60,
              type: 'consultation',
            },
          },
        },
        {
          type: 'process_payment',
          payload: {
            action: 'process_payment',
            paymentData: {
              amount: 100,
              currency: 'USD',
              paymentMethod: 'credit_card',
              customerId: 'c1',
            },
          },
        },
        {
          type: 'handle_inquiry',
          payload: {
            action: 'handle_inquiry',
            inquiryData: {
              customerId: 'c1',
              subject: 'Test',
              message: 'Test message',
              priority: 'low',
            },
          },
        },
      ];

      for (const requestBody of testRequests) {
        const response = await supertest(app.getHttpServer())
          .post('/orchestrator/process')
          .send(requestBody)
          .expect(HttpStatus.OK);

        // Validate AgentResponse contract
        expect(response.body).toHaveProperty('success');
        expect(typeof response.body.success).toBe('boolean');

        if (response.body.success) {
          expect(response.body).toHaveProperty('data');
        } else {
          expect(response.body).toHaveProperty('error');
          expect(response.body.error).toHaveProperty('code');
          expect(response.body.error).toHaveProperty('message');
          expect(typeof response.body.error.code).toBe('string');
          expect(typeof response.body.error.message).toBe('string');
        }

        // Validate metadata
        expect(response.body).toHaveProperty('metadata');
        expect(response.body.metadata).toHaveProperty('agentType');
        expect(response.body.metadata).toHaveProperty('requestId');
        expect(response.body.metadata).toHaveProperty('timestamp');
        expect(response.body.metadata).toHaveProperty('processingTimeMs');

        expect(typeof response.body.metadata.agentType).toBe('string');
        expect(typeof response.body.metadata.requestId).toBe('string');
        expect(typeof response.body.metadata.processingTimeMs).toBe('number');
        expect(response.body.metadata.processingTimeMs).toBeGreaterThanOrEqual(
          0,
        );

        // Validate timestamp is a valid date
        expect(new Date(response.body.metadata.timestamp)).toBeInstanceOf(Date);
        expect(
          isNaN(new Date(response.body.metadata.timestamp).getTime()),
        ).toBe(false);
      }
    });
  });
});
