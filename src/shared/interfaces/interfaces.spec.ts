import {
  AgentResponse,
  AgentRequest,
  JobStatus,
  SchedulingRequest,
  BillingRequest,
  FrontOfficeRequest,
} from './index';

describe('Core Interfaces', () => {
  describe('AgentResponse', () => {
    it('should define a valid success response structure', () => {
      const successResponse: AgentResponse<string> = {
        success: true,
        data: 'test data',
        metadata: {
          agentType: 'test-agent',
          requestId: 'req-123',
          timestamp: new Date(),
          processingTimeMs: 100,
        },
      };

      expect(successResponse.success).toBe(true);
      expect(successResponse.data).toBe('test data');
      expect(successResponse.metadata.agentType).toBe('test-agent');
    });

    it('should define a valid error response structure', () => {
      const errorResponse: AgentResponse = {
        success: false,
        error: {
          code: 'TEST_ERROR',
          message: 'Test error message',
          details: { field: 'value' },
        },
        metadata: {
          agentType: 'test-agent',
          requestId: 'req-123',
          timestamp: new Date(),
          processingTimeMs: 50,
        },
      };

      expect(errorResponse.success).toBe(false);
      expect(errorResponse.error?.code).toBe('TEST_ERROR');
      expect(errorResponse.error?.message).toBe('Test error message');
    });
  });

  describe('AgentRequest', () => {
    it('should define a valid request structure', () => {
      const request: AgentRequest = {
        type: 'test_operation',
        payload: { data: 'test' },
        requestId: 'req-456',
        metadata: { source: 'unit-test' },
      };

      expect(request.type).toBe('test_operation');
      expect(request.requestId).toBe('req-456');
      expect(request.payload).toHaveProperty('data', 'test');
    });
  });

  describe('JobStatus', () => {
    it('should define a valid job status structure', () => {
      const jobStatus: JobStatus = {
        id: 'job-123',
        type: 'test-job',
        status: 'queued',
        payload: { data: 'test' },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(jobStatus.id).toBe('job-123');
      expect(jobStatus.status).toBe('queued');
      expect(jobStatus.type).toBe('test-job');
    });

    it('should support all job status values', () => {
      const statuses: JobStatus['status'][] = [
        'queued',
        'processing',
        'completed',
        'failed',
      ];

      statuses.forEach(status => {
        const jobStatus: JobStatus = {
          id: 'job-123',
          type: 'test-job',
          status,
          payload: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        expect(jobStatus.status).toBe(status);
      });
    });
  });

  describe('Domain Request Interfaces', () => {
    it('should define valid scheduling request structure', () => {
      const schedulingRequest: SchedulingRequest = {
        action: 'schedule',
        appointmentData: {
          patientId: 'patient-123',
          providerId: 'provider-456',
          datetime: new Date(),
          duration: 30,
          type: 'consultation',
        },
      };

      expect(schedulingRequest.action).toBe('schedule');
      expect(schedulingRequest.appointmentData?.patientId).toBe('patient-123');
    });

    it('should define valid billing request structure', () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100.5,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-789',
        },
      };

      expect(billingRequest.action).toBe('process_payment');
      expect(billingRequest.paymentData?.amount).toBe(100.5);
    });

    it('should define valid front office request structure', () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test inquiry',
          message: 'This is a test message',
          priority: 'medium',
        },
      };

      expect(frontOfficeRequest.action).toBe('handle_inquiry');
      expect(frontOfficeRequest.inquiryData?.priority).toBe('medium');
    });
  });
});
