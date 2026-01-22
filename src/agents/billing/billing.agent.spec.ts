import { Test, TestingModule } from '@nestjs/testing';
import { BillingAgent } from './billing.agent';
import {
  ValidationService,
  LoggingService,
  FormattingService,
  AgentRequest,
  BillingRequest,
  LineItem,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

describe('BillingAgent', () => {
  let agent: BillingAgent;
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
        BillingAgent,
        { provide: ValidationService, useValue: mockValidationService },
        { provide: LoggingService, useValue: mockLoggingService },
        { provide: FormattingService, useValue: mockFormattingService },
        { provide: BackgroundJobService, useValue: mockBackgroundJobService },
      ],
    }).compile();

    agent = module.get<BillingAgent>(BillingAgent);
    validationService = module.get(ValidationService);
    loggingService = module.get(LoggingService);
    formattingService = module.get(FormattingService);
    backgroundJobService = module.get(BackgroundJobService);
  });

  describe('getAgentType', () => {
    it('should return billing', () => {
      expect(agent.getAgentType()).toBe('billing');
    });
  });

  describe('canHandle', () => {
    it('should handle supported billing request types', () => {
      expect(agent.canHandle('process_payment')).toBe(true);
      expect(agent.canHandle('generate_invoice')).toBe(true);
      expect(agent.canHandle('refund_payment')).toBe(true);
      expect(agent.canHandle('get_billing_history')).toBe(true);
    });

    it('should not handle unsupported request types', () => {
      expect(agent.canHandle('schedule_appointment')).toBe(false);
      expect(agent.canHandle('unknown_action')).toBe(false);
    });
  });

  describe('process - payment processing', () => {
    it('should process a valid payment request', async () => {
      const paymentData = {
        amount: 100.5,
        currency: 'USD',
        paymentMethod: 'credit_card',
        customerId: 'customer-123',
      };

      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData,
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.payment).toBeDefined();
      expect(response.data.payment.customerId).toBe('customer-123');
      expect(response.data.payment.amount).toBe(100.5);
      expect(response.data.payment.status).toBe('completed');
      expect(response.data.confirmationJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'payment_processing',
        expect.any(Object),
      );
    });

    it('should validate payment data', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: -50, // Invalid negative amount
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'amount must be a positive number',
      );
    });

    it('should validate currency format', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'INVALID', // Invalid currency format
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('3-letter ISO currency code');
    });

    it('should validate payment method', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'USD',
          paymentMethod: 'invalid_method',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Invalid payment method');
    });
  });

  describe('process - invoice generation', () => {
    it('should generate a valid invoice', async () => {
      const lineItems: LineItem[] = [
        {
          description: 'Service A',
          quantity: 2,
          unitPrice: 50.0,
          total: 100.0,
        },
        {
          description: 'Service B',
          quantity: 1,
          unitPrice: 25.0,
          total: 25.0,
        },
      ];

      const invoiceData = {
        customerId: 'customer-123',
        items: lineItems,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
      };

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData,
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.invoice).toBeDefined();
      expect(response.data.invoice.customerId).toBe('customer-123');
      expect(response.data.invoice.items).toEqual(lineItems);
      expect(response.data.invoice.status).toBe('pending');
      expect(response.data.deliveryJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'invoice_processing',
        expect.any(Object),
      );
    });

    it('should validate line item totals', async () => {
      const lineItems: LineItem[] = [
        {
          description: 'Service A',
          quantity: 2,
          unitPrice: 50.0,
          total: 90.0, // Incorrect total (should be 100.00)
        },
      ];

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'total must equal quantity * unitPrice',
      );
    });

    it('should validate due date is in the future', async () => {
      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: [
            {
              description: 'Service A',
              quantity: 1,
              unitPrice: 50.0,
              total: 50.0,
            },
          ],
          dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'due date must be in the future',
      );
    });
  });

  describe('process - refund processing', () => {
    it('should process a valid refund request', async () => {
      const refundData = {
        paymentId: 'pay-123',
        amount: 50.0,
        reason: 'Customer request',
      };

      const billingRequest: BillingRequest = {
        action: 'refund',
        refundData,
      };

      const request: AgentRequest = {
        type: 'refund_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.refund).toBeDefined();
      expect(response.data.refund.paymentId).toBe('pay-123');
      expect(response.data.refund.amount).toBe(50.0);
      expect(response.data.refund.status).toBe('processed');
      expect(response.data.confirmationJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'refund_processing',
        expect.any(Object),
      );
    });

    it('should process full refund when amount not specified', async () => {
      const refundData = {
        paymentId: 'pay-123',
        reason: 'Customer request',
      };

      const billingRequest: BillingRequest = {
        action: 'refund',
        refundData,
      };

      const request: AgentRequest = {
        type: 'refund_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.refund.amount).toBe('full_refund');
    });

    it('should validate refund amount is positive', async () => {
      const billingRequest: BillingRequest = {
        action: 'refund',
        refundData: {
          paymentId: 'pay-123',
          amount: -10, // Invalid negative amount
        },
      };

      const request: AgentRequest = {
        type: 'refund_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'amount must be a positive number',
      );
    });
  });

  describe('process - billing history', () => {
    it('should retrieve billing history for a customer', async () => {
      const historyData = {
        customerId: 'customer-123',
        startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // 90 days ago
        endDate: new Date(),
      };

      const billingRequest: BillingRequest = {
        action: 'get_history',
        historyData,
      };

      const request: AgentRequest = {
        type: 'get_billing_history',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.customerId).toBe('customer-123');
      expect(response.data.transactions).toBeDefined();
      expect(response.data.summary).toBeDefined();
      expect(response.data.summary.totalPayments).toBeDefined();
      expect(response.data.summary.totalRefunds).toBeDefined();
      expect(response.data.summary.totalInvoices).toBeDefined();
      expect(response.data.summary.outstandingBalance).toBeDefined();
      expect(response.data.reportJobId).toBe('job-123');
      expect(backgroundJobService.publishJob).toHaveBeenCalledWith(
        'report_generation',
        expect.any(Object),
      );
    });

    it('should use default date range when not provided', async () => {
      const historyData = {
        customerId: 'customer-123',
      };

      const billingRequest: BillingRequest = {
        action: 'get_history',
        historyData,
      };

      const request: AgentRequest = {
        type: 'get_billing_history',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.dateRange.startDate).toBeDefined();
      expect(response.data.dateRange.endDate).toBeDefined();
    });

    it('should validate date range', async () => {
      const billingRequest: BillingRequest = {
        action: 'get_history',
        historyData: {
          customerId: 'customer-123',
          startDate: new Date(),
          endDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday (invalid range)
        },
      };

      const request: AgentRequest = {
        type: 'get_billing_history',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'Start date must be before end date',
      );
    });
  });

  describe('error handling', () => {
    it('should handle unsupported billing actions', async () => {
      const billingRequest = {
        action: 'unsupported_action',
      } as any;

      const request: AgentRequest = {
        type: 'unsupported_action',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('cannot handle request type');
    });

    it('should handle missing billing data', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        // Missing paymentData
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Payment data is required');
    });

    it('should handle validation service errors', async () => {
      validationService.validateRequired.mockImplementation(() => {
        throw new Error('Validation failed');
      });

      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('shared tools integration', () => {
    it('should use validation service for required field validation', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      await agent.process(request);

      expect(validationService.validateRequired).toHaveBeenCalledWith(
        100,
        'paymentData.amount',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'USD',
        'paymentData.currency',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'credit_card',
        'paymentData.paymentMethod',
      );
      expect(validationService.validateRequired).toHaveBeenCalledWith(
        'customer-123',
        'paymentData.customerId',
      );
    });

    it('should use formatting service for currency formatting', async () => {
      const lineItems: LineItem[] = [
        {
          description: 'Service A',
          quantity: 1,
          unitPrice: 100.0,
          total: 100.0,
        },
      ];

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      await agent.process(request);

      expect(formattingService.formatCurrency).toHaveBeenCalledWith(100, 'USD');
      expect(formattingService.formatCurrency).toHaveBeenCalledWith(8, 'USD'); // Tax
      expect(formattingService.formatCurrency).toHaveBeenCalledWith(108, 'USD'); // Total
    });

    it('should handle formatting service errors gracefully', async () => {
      formattingService.formatCurrency.mockImplementation(() => {
        throw new Error('Formatting service error');
      });

      const lineItems: LineItem[] = [
        {
          description: 'Service A',
          quantity: 1,
          unitPrice: 100.0,
          total: 100.0,
        },
      ];

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Formatting service error');
    });
  });

  describe('edge cases', () => {
    it('should handle very small payment amounts', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 0.01, // Very small amount
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.payment.amount).toBe(0.01);
    });

    it('should handle very large payment amounts', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 999999.99, // Very large amount
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.payment.amount).toBe(999999.99);
    });

    it('should handle invoices with many line items', async () => {
      const lineItems: LineItem[] = [];
      for (let i = 1; i <= 100; i++) {
        lineItems.push({
          description: `Service ${i}`,
          quantity: 1,
          unitPrice: 10.0,
          total: 10.0,
        });
      }

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(true);
      expect(response.data.invoice.items).toHaveLength(100);
    });

    it('should handle zero quantity line items', async () => {
      const lineItems: LineItem[] = [
        {
          description: 'Free service',
          quantity: 0,
          unitPrice: 100.0,
          total: 0.0,
        },
      ];

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'quantity must be a positive number',
      );
    });

    it('should handle negative unit prices', async () => {
      const lineItems: LineItem[] = [
        {
          description: 'Discount',
          quantity: 1,
          unitPrice: -50.0,
          total: -50.0,
        },
      ];

      const billingRequest: BillingRequest = {
        action: 'generate_invoice',
        invoiceData: {
          customerId: 'customer-123',
          items: lineItems,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      const request: AgentRequest = {
        type: 'generate_invoice',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'unitPrice must be a non-negative number',
      );
    });

    it('should handle background job service failures gracefully', async () => {
      backgroundJobService.publishJob.mockRejectedValueOnce(
        new Error('Job service unavailable'),
      );

      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response = await agent.process(request);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Job service unavailable');
    });

    it('should generate unique payment IDs', async () => {
      const billingRequest: BillingRequest = {
        action: 'process_payment',
        paymentData: {
          amount: 100,
          currency: 'USD',
          paymentMethod: 'credit_card',
          customerId: 'customer-123',
        },
      };

      const request: AgentRequest = {
        type: 'process_payment',
        payload: billingRequest,
        requestId: 'req-123',
      };

      const response1 = await agent.process(request);
      const response2 = await agent.process(request);

      expect(response1.success).toBe(true);
      expect(response2.success).toBe(true);
      expect(response1.data.payment.paymentId).not.toBe(
        response2.data.payment.paymentId,
      );
    });

    it('should calculate processing fees correctly for different payment methods', async () => {
      const paymentMethods = [
        'credit_card',
        'debit_card',
        'bank_transfer',
        'paypal',
        'stripe',
      ];

      for (const method of paymentMethods) {
        const billingRequest: BillingRequest = {
          action: 'process_payment',
          paymentData: {
            amount: 100,
            currency: 'USD',
            paymentMethod: method,
            customerId: 'customer-123',
          },
        };

        const request: AgentRequest = {
          type: 'process_payment',
          payload: billingRequest,
          requestId: 'req-123',
        };

        const response = await agent.process(request);

        expect(response.success).toBe(true);
        expect(response.data.payment.fees).toBeGreaterThan(0);
        expect(typeof response.data.payment.fees).toBe('number');
      }
    });
  });
});
