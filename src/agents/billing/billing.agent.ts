import { Injectable } from '@nestjs/common';
import { BaseAgent } from '../base/base-agent.abstract';
import {
  AgentRequest,
  BillingRequest,
  LineItem,
  ValidationService,
  LoggingService,
  FormattingService,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

/**
 * BillingAgent handles payment processing, invoice generation, and financial operations
 * Extends BaseAgent to provide standardized request processing and error handling
 */
@Injectable()
export class BillingAgent extends BaseAgent {
  constructor(
    protected override readonly validationService: ValidationService,
    protected override readonly loggingService: LoggingService,
    protected override readonly formattingService: FormattingService,
    private readonly backgroundJobService: BackgroundJobService,
  ) {
    super(validationService, loggingService, formattingService);
  }

  /**
   * Returns the agent type identifier
   */
  getAgentType(): string {
    return 'billing';
  }

  /**
   * Determines if this agent can handle the given request type
   * @param requestType - The type of request to check
   * @returns True if this agent can handle the request type
   */
  canHandle(requestType: string): boolean {
    const supportedTypes = [
      'process_payment',
      'generate_invoice',
      'refund_payment',
      'get_billing_history',
    ];
    return supportedTypes.includes(requestType);
  }

  /**
   * Processes billing-specific requests
   * @param request - The agent request to process
   * @returns Promise resolving to the processing result
   */
  protected async processRequest(request: AgentRequest): Promise<any> {
    const billingRequest = request.payload as BillingRequest;

    // Validate the billing request structure
    this.validateBillingRequest(billingRequest);

    this.logOperation('billing_operation', {
      action: billingRequest.action,
      requestType: request.type,
    });

    const startTime = Date.now();

    try {
      let result: any;

      switch (billingRequest.action) {
        case 'process_payment':
          result = await this.processPayment(billingRequest);
          break;
        case 'generate_invoice':
          result = await this.generateInvoice(billingRequest);
          break;
        case 'refund':
          result = await this.processRefund(billingRequest);
          break;
        case 'get_history':
          result = await this.getBillingHistory(billingRequest);
          break;
        default:
          throw new Error(
            `Unsupported billing action: ${billingRequest.action}`,
          );
      }

      this.logOperationSuccess('billing_operation', Date.now() - startTime, {
        action: billingRequest.action,
        success: true,
      });

      return result;
    } catch (error) {
      this.logOperationFailure('billing_operation', error as Error, {
        action: billingRequest.action,
      });
      throw error;
    }
  }

  /**
   * Validates the billing request structure
   * @param request - The billing request to validate
   * @throws Error if validation fails
   */
  private validateBillingRequest(request: BillingRequest): void {
    if (!request.action) {
      throw new Error('Billing action is required');
    }

    const validActions = [
      'process_payment',
      'generate_invoice',
      'refund',
      'get_history',
    ];
    if (!validActions.includes(request.action)) {
      throw new Error(`Invalid billing action: ${request.action}`);
    }

    // Validate action-specific data
    switch (request.action) {
      case 'process_payment':
        this.validatePaymentData(request.paymentData);
        break;
      case 'generate_invoice':
        this.validateInvoiceData(request.invoiceData);
        break;
      case 'refund':
        this.validateRefundData(request.refundData);
        break;
      case 'get_history':
        this.validateHistoryData(request.historyData);
        break;
    }
  }

  /**
   * Validates payment data for processing
   */
  private validatePaymentData(data: any): void {
    if (!data) {
      throw new Error('Payment data is required for payment processing');
    }

    this.validationService.validateRequired(data.amount, 'paymentData.amount');
    this.validationService.validateRequired(
      data.currency,
      'paymentData.currency',
    );
    this.validationService.validateRequired(
      data.paymentMethod,
      'paymentData.paymentMethod',
    );
    this.validationService.validateRequired(
      data.customerId,
      'paymentData.customerId',
    );

    // Validate amount is a positive number
    if (typeof data.amount !== 'number' || data.amount <= 0) {
      throw new Error('paymentData.amount must be a positive number');
    }

    // Validate currency format (3-letter ISO code)
    if (typeof data.currency !== 'string' || data.currency.length !== 3) {
      throw new Error(
        'paymentData.currency must be a 3-letter ISO currency code',
      );
    }

    // Validate payment method
    const validPaymentMethods = [
      'credit_card',
      'debit_card',
      'bank_transfer',
      'paypal',
      'stripe',
    ];
    if (!validPaymentMethods.includes(data.paymentMethod)) {
      throw new Error(`Invalid payment method: ${data.paymentMethod}`);
    }
  }

  /**
   * Validates invoice data for generation
   */
  private validateInvoiceData(data: any): void {
    if (!data) {
      throw new Error('Invoice data is required for invoice generation');
    }

    this.validationService.validateRequired(
      data.customerId,
      'invoiceData.customerId',
    );
    this.validationService.validateRequired(data.items, 'invoiceData.items');
    this.validationService.validateRequired(
      data.dueDate,
      'invoiceData.dueDate',
    );

    // Validate items array
    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new Error('invoiceData.items must be a non-empty array');
    }

    // Validate each line item
    data.items.forEach((item: LineItem, index: number) => {
      this.validateLineItem(item, index);
    });

    // Validate due date
    if (
      !(data.dueDate instanceof Date) &&
      !this.isValidDateString(data.dueDate)
    ) {
      throw new Error('invoiceData.dueDate must be a valid Date');
    }

    // Validate due date is in the future
    const dueDate =
      data.dueDate instanceof Date ? data.dueDate : new Date(data.dueDate);
    if (dueDate <= new Date()) {
      throw new Error('Invoice due date must be in the future');
    }
  }

  /**
   * Validates refund data for processing
   */
  private validateRefundData(data: any): void {
    if (!data) {
      throw new Error('Refund data is required for refund processing');
    }

    this.validationService.validateRequired(
      data.paymentId,
      'refundData.paymentId',
    );

    // Validate refund amount if provided
    if (data.amount !== undefined) {
      if (typeof data.amount !== 'number' || data.amount <= 0) {
        throw new Error('refundData.amount must be a positive number');
      }
    }
  }

  /**
   * Validates history data for retrieval
   */
  private validateHistoryData(data: any): void {
    if (!data) {
      throw new Error('History data is required for billing history retrieval');
    }

    this.validationService.validateRequired(
      data.customerId,
      'historyData.customerId',
    );

    // Validate date range if provided
    if (data.startDate && data.endDate) {
      if (
        !(data.startDate instanceof Date) &&
        !this.isValidDateString(data.startDate)
      ) {
        throw new Error('historyData.startDate must be a valid Date');
      }

      if (
        !(data.endDate instanceof Date) &&
        !this.isValidDateString(data.endDate)
      ) {
        throw new Error('historyData.endDate must be a valid Date');
      }

      const startDate =
        data.startDate instanceof Date
          ? data.startDate
          : new Date(data.startDate);
      const endDate =
        data.endDate instanceof Date ? data.endDate : new Date(data.endDate);

      if (startDate >= endDate) {
        throw new Error('Start date must be before end date');
      }
    }
  }

  /**
   * Validates a line item structure
   */
  private validateLineItem(item: LineItem, index: number): void {
    const prefix = `invoiceData.items[${index}]`;

    this.validationService.validateRequired(
      item.description,
      `${prefix}.description`,
    );
    this.validationService.validateRequired(
      item.quantity,
      `${prefix}.quantity`,
    );
    this.validationService.validateRequired(
      item.unitPrice,
      `${prefix}.unitPrice`,
    );
    this.validationService.validateRequired(item.total, `${prefix}.total`);

    // Validate numeric fields
    if (typeof item.quantity !== 'number' || item.quantity <= 0) {
      throw new Error(`${prefix}.quantity must be a positive number`);
    }

    if (typeof item.unitPrice !== 'number' || item.unitPrice < 0) {
      throw new Error(`${prefix}.unitPrice must be a non-negative number`);
    }

    if (typeof item.total !== 'number' || item.total < 0) {
      throw new Error(`${prefix}.total must be a non-negative number`);
    }

    // Validate total calculation
    const expectedTotal = item.quantity * item.unitPrice;
    if (Math.abs(item.total - expectedTotal) > 0.01) {
      throw new Error(`${prefix}.total must equal quantity * unitPrice`);
    }
  }

  /**
   * Utility method to check if a string is a valid date
   */
  private isValidDateString(dateString: any): boolean {
    if (typeof dateString !== 'string') {
      return false;
    }
    const date = new Date(dateString);
    return !isNaN(date.getTime());
  }

  /**
   * Processes a payment transaction
   * @param request - The billing request
   * @returns Promise resolving to payment details
   */
  private async processPayment(request: BillingRequest): Promise<any> {
    const { paymentData } = request;

    if (!paymentData) {
      throw new Error('Payment data is required');
    }

    // Generate payment ID
    const paymentId = this.generatePaymentId();

    // Simulate payment processing logic
    const payment = {
      paymentId,
      customerId: paymentData.customerId,
      amount: paymentData.amount,
      currency: paymentData.currency,
      paymentMethod: paymentData.paymentMethod,
      status: 'completed',
      transactionId: this.generateTransactionId(),
      processedAt: new Date(),
      fees: this.calculateProcessingFees(
        paymentData.amount,
        paymentData.paymentMethod,
      ),
    };

    // Trigger background job for payment confirmation and receipt generation
    const jobId = await this.backgroundJobService.publishJob(
      'payment_processing',
      {
        type: 'payment_confirmation',
        paymentId,
        customerId: paymentData.customerId,
        amount: paymentData.amount,
        currency: paymentData.currency,
        recipient: `customer_${paymentData.customerId}`,
      },
    );

    this.logger.debug(
      `Scheduled payment confirmation job: ${jobId}`,
      this.constructor.name,
    );

    return {
      payment,
      confirmationJobId: jobId,
      message: 'Payment processed successfully',
    };
  }

  /**
   * Generates an invoice for a customer
   * @param request - The billing request
   * @returns Promise resolving to invoice details
   */
  private async generateInvoice(request: BillingRequest): Promise<any> {
    const { invoiceData } = request;

    if (!invoiceData) {
      throw new Error('Invoice data is required');
    }

    // Generate invoice ID
    const invoiceId = this.generateInvoiceId();

    // Convert due date to Date object if it's a string
    const dueDate =
      invoiceData.dueDate instanceof Date
        ? invoiceData.dueDate
        : new Date(invoiceData.dueDate);

    // Calculate totals
    const subtotal = invoiceData.items.reduce(
      (sum, item) => sum + item.total,
      0,
    );
    const tax = this.calculateTax(subtotal);
    const total = subtotal + tax;

    // Simulate invoice generation logic
    const invoice = {
      invoiceId,
      customerId: invoiceData.customerId,
      items: invoiceData.items,
      subtotal: this.formattingService.formatCurrency(subtotal, 'USD'),
      tax: this.formattingService.formatCurrency(tax, 'USD'),
      total: this.formattingService.formatCurrency(total, 'USD'),
      dueDate,
      status: 'pending',
      createdAt: new Date(),
      invoiceNumber: this.generateInvoiceNumber(),
    };

    // Trigger background job for invoice delivery
    const jobId = await this.backgroundJobService.publishJob(
      'invoice_processing',
      {
        type: 'invoice_delivery',
        invoiceId,
        customerId: invoiceData.customerId,
        total,
        dueDate,
        recipient: `customer_${invoiceData.customerId}`,
      },
    );

    this.logger.debug(
      `Scheduled invoice delivery job: ${jobId}`,
      this.constructor.name,
    );

    return {
      invoice,
      deliveryJobId: jobId,
      message: 'Invoice generated successfully',
    };
  }

  /**
   * Processes a refund for a payment
   * @param request - The billing request
   * @returns Promise resolving to refund details
   */
  private async processRefund(request: BillingRequest): Promise<any> {
    const { refundData } = request;

    if (!refundData) {
      throw new Error('Refund data is required');
    }

    // Generate refund ID
    const refundId = this.generateRefundId();

    // Simulate refund processing logic
    const refund = {
      refundId,
      paymentId: refundData.paymentId,
      amount: refundData.amount || 'full_refund',
      reason: refundData.reason || 'Customer request',
      status: 'processed',
      processedAt: new Date(),
      refundTransactionId: this.generateTransactionId(),
    };

    // Trigger background job for refund confirmation
    const jobId = await this.backgroundJobService.publishJob(
      'refund_processing',
      {
        type: 'refund_confirmation',
        refundId,
        paymentId: refundData.paymentId,
        amount: refundData.amount,
        reason: refundData.reason,
        recipient: `payment_${refundData.paymentId}`,
      },
    );

    this.logger.debug(
      `Scheduled refund confirmation job: ${jobId}`,
      this.constructor.name,
    );

    return {
      refund,
      confirmationJobId: jobId,
      message: 'Refund processed successfully',
    };
  }

  /**
   * Retrieves billing history for a customer
   * @param request - The billing request
   * @returns Promise resolving to billing history
   */
  private async getBillingHistory(request: BillingRequest): Promise<any> {
    const { historyData } = request;

    if (!historyData) {
      throw new Error('History data is required');
    }

    // Convert dates to Date objects if they're strings
    const startDate = historyData.startDate
      ? historyData.startDate instanceof Date
        ? historyData.startDate
        : new Date(historyData.startDate)
      : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // Default to 90 days ago

    const endDate = historyData.endDate
      ? historyData.endDate instanceof Date
        ? historyData.endDate
        : new Date(historyData.endDate)
      : new Date(); // Default to now

    // Simulate billing history retrieval
    const history = this.generateBillingHistory(
      historyData.customerId,
      startDate,
      endDate,
    );

    // Trigger background job for history report generation
    const jobId = await this.backgroundJobService.publishJob(
      'report_generation',
      {
        type: 'billing_history_report',
        customerId: historyData.customerId,
        startDate,
        endDate,
        recordCount: history.transactions.length,
      },
    );

    this.logger.debug(
      `Scheduled billing history report job: ${jobId}`,
      this.constructor.name,
    );

    return {
      customerId: historyData.customerId,
      dateRange: {
        startDate,
        endDate,
      },
      ...history,
      reportJobId: jobId,
      message: 'Billing history retrieved successfully',
    };
  }

  /**
   * Generates a unique payment ID
   * @returns Unique payment identifier
   */
  private generatePaymentId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `pay_${timestamp}_${random}`;
  }

  /**
   * Generates a unique invoice ID
   * @returns Unique invoice identifier
   */
  private generateInvoiceId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `inv_${timestamp}_${random}`;
  }

  /**
   * Generates a unique refund ID
   * @returns Unique refund identifier
   */
  private generateRefundId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `ref_${timestamp}_${random}`;
  }

  /**
   * Generates a unique transaction ID
   * @returns Unique transaction identifier
   */
  private generateTransactionId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 10000);
    return `txn_${timestamp}_${random}`;
  }

  /**
   * Generates a human-readable invoice number
   * @returns Invoice number
   */
  private generateInvoiceNumber(): string {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 10000);
    return `INV-${year}${month}-${String(random).padStart(4, '0')}`;
  }

  /**
   * Calculates processing fees based on amount and payment method
   * @param amount - Payment amount
   * @param paymentMethod - Payment method
   * @returns Processing fees
   */
  private calculateProcessingFees(
    amount: number,
    paymentMethod: string,
  ): number {
    const feeRates = {
      credit_card: 0.029, // 2.9%
      debit_card: 0.015, // 1.5%
      bank_transfer: 0.005, // 0.5%
      paypal: 0.034, // 3.4%
      stripe: 0.029, // 2.9%
    };

    const rate = feeRates[paymentMethod as keyof typeof feeRates] || 0.025;
    return Math.round(amount * rate * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Calculates tax on a subtotal
   * @param subtotal - Subtotal amount
   * @returns Tax amount
   */
  private calculateTax(subtotal: number): number {
    const taxRate = 0.08; // 8% tax rate
    return Math.round(subtotal * taxRate * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Generates simulated billing history for a customer
   * @param customerId - The customer ID
   * @param startDate - Start date for history
   * @param endDate - End date for history
   * @returns Billing history data
   */
  private generateBillingHistory(
    _customerId: string,
    startDate: Date,
    endDate: Date,
  ): {
    transactions: Array<any>;
    summary: {
      totalPayments: number;
      totalRefunds: number;
      totalInvoices: number;
      outstandingBalance: number;
    };
  } {
    const transactions: Array<any> = [];
    const currentDate = new Date(startDate);

    // Generate sample transactions
    while (currentDate <= endDate && transactions.length < 20) {
      // Generate a payment
      if (Math.random() > 0.3) {
        const amount = Math.round((Math.random() * 500 + 50) * 100) / 100;
        transactions.push({
          id: this.generatePaymentId(),
          type: 'payment',
          amount,
          currency: 'USD',
          status: 'completed',
          date: new Date(currentDate),
          description: 'Service payment',
        });
      }

      // Generate an invoice
      if (Math.random() > 0.7) {
        const amount = Math.round((Math.random() * 300 + 100) * 100) / 100;
        transactions.push({
          id: this.generateInvoiceId(),
          type: 'invoice',
          amount,
          currency: 'USD',
          status: Math.random() > 0.8 ? 'pending' : 'paid',
          date: new Date(currentDate),
          description: 'Monthly service invoice',
        });
      }

      // Generate a refund (less common)
      if (Math.random() > 0.9) {
        const amount = Math.round((Math.random() * 100 + 20) * 100) / 100;
        transactions.push({
          id: this.generateRefundId(),
          type: 'refund',
          amount,
          currency: 'USD',
          status: 'processed',
          date: new Date(currentDate),
          description: 'Service refund',
        });
      }

      // Move to next day (with some randomness)
      currentDate.setDate(
        currentDate.getDate() + Math.floor(Math.random() * 7) + 1,
      );
    }

    // Calculate summary
    const payments = transactions.filter(t => t.type === 'payment');
    const refunds = transactions.filter(t => t.type === 'refund');
    const invoices = transactions.filter(t => t.type === 'invoice');
    const pendingInvoices = invoices.filter(i => i.status === 'pending');

    const summary = {
      totalPayments: payments.reduce((sum, p) => sum + p.amount, 0),
      totalRefunds: refunds.reduce((sum, r) => sum + r.amount, 0),
      totalInvoices: invoices.reduce((sum, i) => sum + i.amount, 0),
      outstandingBalance: pendingInvoices.reduce((sum, i) => sum + i.amount, 0),
    };

    return {
      transactions: transactions.sort(
        (a, b) => b.date.getTime() - a.date.getTime(),
      ),
      summary,
    };
  }
}
