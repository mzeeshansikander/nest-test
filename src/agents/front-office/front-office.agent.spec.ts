import { Test, TestingModule } from '@nestjs/testing';
import { FrontOfficeAgent } from './front-office.agent';
import {
  ValidationService,
  LoggingService,
  FormattingService,
  AgentRequest,
  FrontOfficeRequest,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

describe('FrontOfficeAgent', () => {
  let agent: FrontOfficeAgent;
  let validationService: jest.Mocked<ValidationService>;
  let loggingService: jest.Mocked<LoggingService>;
  let formattingService: jest.Mocked<FormattingService>;
  let backgroundJobService: jest.Mocked<BackgroundJobService>;

  beforeEach(async () => {
    const mockValidationService = {
      validateRequired: jest.fn(),
      validateUUID: jest.fn(),
      sanitizeString: jest.fn((str: string) => str),
      validateObject: jest.fn(),
    };

    const mockLoggingService = {
      createCorrelatedLogger: jest.fn().mockReturnThis(),
      setContext: jest.fn(),
      setCorrelationId: jest.fn(),
      getCurrentCorrelationId: jest.fn().mockReturnValue('test-correlation-id'),
      logOperationStart: jest.fn(),
      logOperationComplete: jest.fn(),
      logOperationError: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
    };

    const mockFormattingService = {
      formatDate: jest.fn((date: Date) => date.toISOString()),
      formatCurrency: jest.fn(
        (amount: number, currency: string) =>
          `${currency} ${amount.toFixed(2)}`,
      ),
    };

    const mockBackgroundJobService = {
      publishJob: jest.fn().mockResolvedValue('job-123'),
      getJobStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FrontOfficeAgent,
        { provide: ValidationService, useValue: mockValidationService },
        { provide: LoggingService, useValue: mockLoggingService },
        { provide: FormattingService, useValue: mockFormattingService },
        { provide: BackgroundJobService, useValue: mockBackgroundJobService },
      ],
    }).compile();

    agent = module.get<FrontOfficeAgent>(FrontOfficeAgent);
    validationService = module.get(ValidationService);
    loggingService = module.get(LoggingService);
    formattingService = module.get(FormattingService);
    backgroundJobService = module.get(BackgroundJobService);
  });

  describe('getAgentType', () => {
    it('should return front-office', () => {
      expect(agent.getAgentType()).toBe('front-office');
    });
  });

  describe('canHandle', () => {
    it('should handle supported front office request types', () => {
      expect(agent.canHandle('handle_inquiry')).toBe(true);
      expect(agent.canHandle('escalate_issue')).toBe(true);
      expect(agent.canHandle('get_customer_info')).toBe(true);
      expect(agent.canHandle('update_preferences')).toBe(true);
    });

    it('should not handle unsupported request types', () => {
      expect(agent.canHandle('process_payment')).toBe(false);
      expect(agent.canHandle('schedule_appointment')).toBe(false);
      expect(agent.canHandle('unknown_action')).toBe(false);
    });
  });

  describe('process - handle inquiry', () => {
    it('should handle a valid inquiry request', async () => {
      const inquiryData = {
        customerId: 'customer-123',
        subject: 'Account access issue',
        message: 'I cannot log into my account',
        priority: 'medium' as const,
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData,
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry).toBeDefined();
      expect(response.data.inquiry.customerId).toBe('customer-123');
      expect(response.data.inquiry.subject).toBe('Account access issue');
      expect(response.data.inquiry.priority).toBe('medium');
      expect(response.data.inquiry.status).toBe('received');
      expect(response.data.inquiry.category).toBe('account');
      expect(response.data.processingJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'customer_service',
        expect.any(Object),
      );
    });

    it('should validate inquiry priority', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'invalid' as any,
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Invalid priority level');
    });

    it('should validate subject is non-empty', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: '   ', // Empty subject
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'subject must be a non-empty string',
      );
    });

    it('should validate message length limits', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'x'.repeat(5001), // Too long message
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'message must be 5000 characters or less',
      );
    });

    it('should categorize billing inquiries correctly', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Billing question',
          message: 'I have a question about my invoice',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.category).toBe('billing');
    });

    it('should assign appropriate agent based on priority', async () => {
      const highPriorityRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Urgent issue',
          message: 'This is urgent',
          priority: 'high',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: highPriorityRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.assignedAgent).toBe('senior_agent_001');
    });
  });

  describe('process - escalate issue', () => {
    it('should escalate an issue successfully', async () => {
      const escalationData = {
        inquiryId: 'inq-123',
        reason: 'Customer is not satisfied with initial response',
        targetDepartment: 'management',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        escalationData,
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.escalation).toBeDefined();
      expect(response.data.escalation.inquiryId).toBe('inq-123');
      expect(response.data.escalation.targetDepartment).toBe('management');
      expect(response.data.escalation.status).toBe('escalated');
      expect(response.data.escalation.priority).toBe('high');
      expect(response.data.processingJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'escalation_processing',
        expect.any(Object),
      );
    });

    it('should validate target department', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        escalationData: {
          inquiryId: 'inq-123',
          reason: 'Test reason',
          targetDepartment: 'invalid_department',
        },
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Invalid target department');
    });

    it('should validate reason length', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        escalationData: {
          inquiryId: 'inq-123',
          reason: 'x'.repeat(1001), // Too long reason
          targetDepartment: 'management',
        },
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'reason must be 1000 characters or less',
      );
    });

    it('should set urgent priority for legal escalations', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        escalationData: {
          inquiryId: 'inq-123',
          reason: 'Legal issue',
          targetDepartment: 'legal',
        },
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.escalation.priority).toBe('urgent');
    });
  });

  describe('process - get customer info', () => {
    it('should retrieve customer information successfully', async () => {
      const customerData = {
        customerId: 'customer-123',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'get_customer',
        customerData,
      };

      const request: AgentRequest = {
        type: 'get_customer_info',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.customer).toBeDefined();
      expect(response.data.customer.customerId).toBe('customer-123');
      expect(response.data.customer.profile).toBeDefined();
      expect(response.data.customer.preferences).toBeDefined();
      expect(response.data.customer.recentActivity).toBeDefined();
      expect(response.data.customer.supportHistory).toBeDefined();
      expect(response.data.auditJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'audit_logging',
        expect.any(Object),
      );
    });

    it('should generate consistent customer data', async () => {
      const customerData = {
        customerId: 'customer-123',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'get_customer',
        customerData,
      };

      const request: AgentRequest = {
        type: 'get_customer_info',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response1 = await agent.process(request);
      const response2 = await agent.process(request);

      expect(response1.data.customer.profile.name).toBe(
        response2.data.customer.profile.name,
      );
      expect(response1.data.customer.preferences).toEqual(
        response2.data.customer.preferences,
      );
    });
  });

  describe('process - update preferences', () => {
    it('should update customer preferences successfully', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: {
          emailNotifications: false,
          smsNotifications: true,
          language: 'es',
        },
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.update).toBeDefined();
      expect(response.data.update.customerId).toBe('customer-123');
      expect(response.data.update.newPreferences).toEqual(
        customerData.preferences,
      );
      expect(response.data.update.changesSummary).toBeDefined();
      expect(response.data.syncJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'preference_management',
        expect.any(Object),
      );
    });

    it('should handle empty preferences update', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: {},
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.update.changesSummary).toEqual([]);
      expect(response.data.changesApplied).toBe(0);
    });

    it('should validate preferences are serializable', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: {
          invalidFunction: () => 'test', // Non-serializable value
        },
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('serializable values');
    });

    it('should validate preferences is an object', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: 'invalid_preferences',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'preferences must be a valid object',
      );
    });
  });

  describe('error handling', () => {
    it('should handle unsupported front office actions', async () => {
      const frontOfficeRequest = {
        action: 'unsupported_action',
      } as any;

      const request: AgentRequest = {
        type: 'unsupported_action',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('cannot handle request type');
    });

    it('should handle missing inquiry data', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        // Missing inquiryData
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Inquiry data is required');
    });

    it('should handle missing escalation data', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        // Missing escalationData
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Escalation data is required');
    });

    it('should handle missing customer data', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'get_customer',
        // Missing customerData
      };

      const request: AgentRequest = {
        type: 'get_customer_info',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Customer data is required');
    });

    it('should handle validation service errors', async () => {
      validationService.validateRequired.mockImplementation(() => {
        throw new Error('Validation failed');
      });

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('shared tools integration', () => {
    it('should use validation service for required field validation', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      await agent.process(request);

      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'customer-123',
        'inquiryData.customerId',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'Test subject',
        'inquiryData.subject',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'Test message',
        'inquiryData.message',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'medium',
        'inquiryData.priority',
      );
    });

    it('should use formatting service for date formatting', async () => {
      const customerData = {
        customerId: 'customer-123',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'get_customer',
        customerData,
      };

      const request: AgentRequest = {
        type: 'get_customer_info',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      await agent.process(request);

      expect(formattingService.formatDate).toHaveBeenCalled();
    });

    it('should handle validation service failures gracefully', async () => {
      validationService.validateRequired.mockImplementation(() => {
        throw new Error('Validation service error');
      });

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Validation service error');
    });

    it('should handle formatting service failures gracefully', async () => {
      formattingService.formatDate.mockImplementation(() => {
        throw new Error('Formatting service error');
      });

      const customerData = {
        customerId: 'customer-123',
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'get_customer',
        customerData,
      };

      const request: AgentRequest = {
        type: 'get_customer_info',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Formatting service error');
    });
  });

  describe('edge cases', () => {
    it('should handle very long inquiry messages', async () => {
      const longMessage = 'x'.repeat(4999); // Just under the limit

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: longMessage,
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.message).toBe(longMessage);
    });

    it('should handle very long inquiry subjects', async () => {
      const longSubject = 'x'.repeat(199); // Just under the limit

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: longSubject,
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.subject).toBe(longSubject);
    });

    it('should handle very long escalation reasons', async () => {
      const longReason = 'x'.repeat(999); // Just under the limit

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'escalate',
        escalationData: {
          inquiryId: 'inq-123',
          reason: longReason,
          targetDepartment: 'management',
        },
      };

      const request: AgentRequest = {
        type: 'escalate_issue',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.escalation.reason).toBe(longReason);
    });

    it('should handle complex nested preferences', async () => {
      const complexPreferences = {
        notifications: {
          email: {
            marketing: true,
            updates: false,
            alerts: {
              security: true,
              billing: false,
            },
          },
          sms: {
            enabled: true,
            frequency: 'daily',
          },
        },
        ui: {
          theme: 'dark',
          language: 'en',
          timezone: 'UTC',
        },
      };

      const customerData = {
        customerId: 'customer-123',
        preferences: complexPreferences,
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.update.newPreferences).toEqual(complexPreferences);
    });

    it('should handle background job service failures gracefully', async () => {
      backgroundJobService.publishJob.mockRejectedValueOnce(
        new Error('Job service unavailable'),
      );

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Job service unavailable');
    });

    it('should generate unique inquiry IDs', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Test subject',
          message: 'Test message',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response1 = await agent.process(request);
      const response2 = await agent.process(request);

      expect(response1.success).toBe(true);
      expect(response2.success).toBe(true);
      expect(response1.data.inquiry.inquiryId).not.toBe(
        response2.data.inquiry.inquiryId,
      );
    });

    it('should calculate appropriate response times for different priorities', async () => {
      const priorities = ['low', 'medium', 'high'];
      const responses: any[] = [];

      for (const priority of priorities) {
        const frontOfficeRequest: FrontOfficeRequest = {
          action: 'handle_inquiry',
          inquiryData: {
            customerId: 'customer-123',
            subject: 'Test subject',
            message: 'Test message',
            priority: priority as any,
          },
        };

        const request: AgentRequest = {
          type: 'handle_inquiry',
          payload: frontOfficeRequest,
          requestId: 'req-123',
        };

        const response = await agent.process(request);
        responses.push(response);
      }

      // High priority should have shortest response time
      const highPriorityTime = new Date(
        responses[2].data.inquiry.expectedResponseTime,
      ).getTime();
      const mediumPriorityTime = new Date(
        responses[1].data.inquiry.expectedResponseTime,
      ).getTime();
      const lowPriorityTime = new Date(
        responses[0].data.inquiry.expectedResponseTime,
      ).getTime();

      expect(highPriorityTime).toBeLessThan(mediumPriorityTime);
      expect(mediumPriorityTime).toBeLessThan(lowPriorityTime);
    });

    it('should handle preferences with null values', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: {
          emailNotifications: null,
          theme: 'dark',
        },
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.update.newPreferences.emailNotifications).toBeNull();
    });

    it('should handle preferences with undefined values', async () => {
      const customerData = {
        customerId: 'customer-123',
        preferences: {
          emailNotifications: undefined,
          theme: 'dark',
        },
      };

      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'update_preferences',
        customerData,
      };

      const request: AgentRequest = {
        type: 'update_preferences',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('serializable values');
    });
  });

  describe('inquiry categorization', () => {
    it('should categorize technical inquiries', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Technical error',
          message: 'I am getting a bug in the system',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.category).toBe('technical');
    });

    it('should categorize cancellation inquiries', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Cancel my subscription',
          message: 'I want to cancel my account',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.category).toBe('cancellation');
    });

    it('should categorize feature requests', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Feature suggestion',
          message: 'I would like to request a new feature',
          priority: 'low',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.category).toBe('feature_request');
    });

    it('should default to general category for unmatched content', async () => {
      const frontOfficeRequest: FrontOfficeRequest = {
        action: 'handle_inquiry',
        inquiryData: {
          customerId: 'customer-123',
          subject: 'Random question',
          message: 'This is a random question',
          priority: 'medium',
        },
      };

      const request: AgentRequest = {
        type: 'handle_inquiry',
        payload: frontOfficeRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.inquiry.category).toBe('general');
    });
  });
});
