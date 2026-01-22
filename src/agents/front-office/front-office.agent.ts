import { Injectable } from '@nestjs/common';
import { BaseAgent } from '../base/base-agent.abstract';
import {
  AgentRequest,
  FrontOfficeRequest,
  ValidationService,
  LoggingService,
  FormattingService,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

/**
 * FrontOfficeAgent handles customer service operations, inquiries, and general support
 * Extends BaseAgent to provide standardized request processing and error handling
 */
@Injectable()
export class FrontOfficeAgent extends BaseAgent {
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
    return 'front-office';
  }

  /**
   * Determines if this agent can handle the given request type
   * @param requestType - The type of request to check
   * @returns True if this agent can handle the request type
   */
  canHandle(requestType: string): boolean {
    const supportedTypes = [
      'handle_inquiry',
      'escalate_issue',
      'get_customer_info',
      'update_preferences',
    ];
    return supportedTypes.includes(requestType);
  }

  /**
   * Processes front office-specific requests
   * @param request - The agent request to process
   * @returns Promise resolving to the processing result
   */
  protected async processRequest(request: AgentRequest): Promise<any> {
    const frontOfficeRequest = request.payload as FrontOfficeRequest;

    // Validate the front office request structure
    this.validateFrontOfficeRequest(frontOfficeRequest);

    this.logOperation('front_office_operation', {
      action: frontOfficeRequest.action,
      requestType: request.type,
    });

    const startTime = Date.now();

    try {
      let result: any;

      switch (frontOfficeRequest.action) {
        case 'handle_inquiry':
          result = await this.handleInquiry(frontOfficeRequest);
          break;
        case 'escalate':
          result = await this.escalateIssue(frontOfficeRequest);
          break;
        case 'get_customer':
          result = await this.getCustomerInfo(frontOfficeRequest);
          break;
        case 'update_preferences':
          result = await this.updatePreferences(frontOfficeRequest);
          break;
        default:
          throw new Error(
            `Unsupported front office action: ${frontOfficeRequest.action}`,
          );
      }

      this.logOperationSuccess(
        'front_office_operation',
        Date.now() - startTime,
        {
          action: frontOfficeRequest.action,
          success: true,
        },
      );

      return result;
    } catch (error) {
      this.logOperationFailure('front_office_operation', error as Error, {
        action: frontOfficeRequest.action,
      });
      throw error;
    }
  }

  /**
   * Validates the front office request structure
   * @param request - The front office request to validate
   * @throws Error if validation fails
   */
  private validateFrontOfficeRequest(request: FrontOfficeRequest): void {
    if (!request.action) {
      throw new Error('Front office action is required');
    }

    const validActions = [
      'handle_inquiry',
      'escalate',
      'get_customer',
      'update_preferences',
    ];
    if (!validActions.includes(request.action)) {
      throw new Error(`Invalid front office action: ${request.action}`);
    }

    // Validate action-specific data
    switch (request.action) {
      case 'handle_inquiry':
        this.validateInquiryData(request.inquiryData);
        break;
      case 'escalate':
        this.validateEscalationData(request.escalationData);
        break;
      case 'get_customer':
        this.validateCustomerData(request.customerData);
        break;
      case 'update_preferences':
        this.validatePreferencesData(request.customerData);
        break;
    }
  }

  /**
   * Validates inquiry data for handling
   */
  private validateInquiryData(data: any): void {
    if (!data) {
      throw new Error('Inquiry data is required for handling inquiries');
    }

    this.validationService.validateRequired(
      data.customerId,
      'inquiryData.customerId',
    );
    this.validationService.validateRequired(
      data.subject,
      'inquiryData.subject',
    );
    this.validationService.validateRequired(
      data.message,
      'inquiryData.message',
    );
    this.validationService.validateRequired(
      data.priority,
      'inquiryData.priority',
    );

    // Validate priority level
    const validPriorities = ['low', 'medium', 'high'];
    if (!validPriorities.includes(data.priority)) {
      throw new Error(
        `Invalid priority level: ${data.priority}. Must be one of: ${validPriorities.join(', ')}`,
      );
    }

    // Validate subject and message are non-empty strings
    if (typeof data.subject !== 'string' || data.subject.trim().length === 0) {
      throw new Error('inquiryData.subject must be a non-empty string');
    }

    if (typeof data.message !== 'string' || data.message.trim().length === 0) {
      throw new Error('inquiryData.message must be a non-empty string');
    }

    // Validate message length (reasonable limits)
    if (data.message.length > 5000) {
      throw new Error('inquiryData.message must be 5000 characters or less');
    }

    if (data.subject.length > 200) {
      throw new Error('inquiryData.subject must be 200 characters or less');
    }
  }

  /**
   * Validates escalation data for issue escalation
   */
  private validateEscalationData(data: any): void {
    if (!data) {
      throw new Error('Escalation data is required for issue escalation');
    }

    this.validationService.validateRequired(
      data.inquiryId,
      'escalationData.inquiryId',
    );
    this.validationService.validateRequired(
      data.reason,
      'escalationData.reason',
    );
    this.validationService.validateRequired(
      data.targetDepartment,
      'escalationData.targetDepartment',
    );

    // Validate target department
    const validDepartments = [
      'technical_support',
      'billing',
      'management',
      'legal',
      'compliance',
    ];
    if (!validDepartments.includes(data.targetDepartment)) {
      throw new Error(
        `Invalid target department: ${data.targetDepartment}. Must be one of: ${validDepartments.join(', ')}`,
      );
    }

    // Validate reason is a non-empty string
    if (typeof data.reason !== 'string' || data.reason.trim().length === 0) {
      throw new Error('escalationData.reason must be a non-empty string');
    }

    // Validate reason length
    if (data.reason.length > 1000) {
      throw new Error('escalationData.reason must be 1000 characters or less');
    }
  }

  /**
   * Validates customer data for retrieval
   */
  private validateCustomerData(data: any): void {
    if (!data) {
      throw new Error('Customer data is required for customer operations');
    }

    this.validationService.validateRequired(
      data.customerId,
      'customerData.customerId',
    );
  }

  /**
   * Validates preferences data for updates
   */
  private validatePreferencesData(data: any): void {
    if (!data) {
      throw new Error('Customer data is required for preference updates');
    }

    this.validationService.validateRequired(
      data.customerId,
      'customerData.customerId',
    );

    // Validate preferences if provided
    if (data.preferences !== undefined) {
      if (typeof data.preferences !== 'object' || data.preferences === null) {
        throw new Error('customerData.preferences must be a valid object');
      }

      // Validate preference values are serializable
      this.validateSerializableObject(data.preferences);
    }
  }

  /**
   * Validates that an object contains only serializable values
   * @param obj - The object to validate
   * @throws Error if object contains non-serializable values
   */
  private validateSerializableObject(obj: any): void {
    for (const [, value] of Object.entries(obj)) {
      if (typeof value === 'function') {
        throw new Error(
          'customerData.preferences must contain serializable values',
        );
      }
      if (typeof value === 'symbol') {
        throw new Error(
          'customerData.preferences must contain serializable values',
        );
      }
      if (typeof value === 'undefined') {
        throw new Error(
          'customerData.preferences must contain serializable values',
        );
      }
      if (typeof value === 'object' && value !== null) {
        this.validateSerializableObject(value);
      }
    }
  }

  /**
   * Handles a customer inquiry
   * @param request - The front office request
   * @returns Promise resolving to inquiry handling details
   */
  private async handleInquiry(request: FrontOfficeRequest): Promise<any> {
    const { inquiryData } = request;

    if (!inquiryData) {
      throw new Error('Inquiry data is required');
    }

    // Generate inquiry ID
    const inquiryId = this.generateInquiryId();

    // Determine response time based on priority
    const responseTime = this.calculateResponseTime(inquiryData.priority);

    // Simulate inquiry handling logic
    const inquiry = {
      inquiryId,
      customerId: inquiryData.customerId,
      subject: inquiryData.subject,
      message: inquiryData.message,
      priority: inquiryData.priority,
      status: 'received',
      assignedAgent: this.assignAgent(inquiryData.priority),
      expectedResponseTime: responseTime,
      createdAt: new Date(),
      category: this.categorizeInquiry(
        inquiryData.subject,
        inquiryData.message,
      ),
    };

    // Trigger background job for inquiry processing and customer notification
    const jobId = await this.backgroundJobService.publishJob(
      'customer_service',
      {
        type: 'inquiry_received',
        inquiryId,
        customerId: inquiryData.customerId,
        priority: inquiryData.priority,
        category: inquiry.category,
        expectedResponseTime: responseTime,
        recipient: `customer_${inquiryData.customerId}`,
      },
    );

    this.logger.debug(
      `Scheduled inquiry processing job: ${jobId}`,
      this.constructor.name,
    );

    return {
      inquiry,
      processingJobId: jobId,
      message: 'Inquiry received and being processed',
      estimatedResponseTime: this.formattingService.formatDate(responseTime),
    };
  }

  /**
   * Escalates an issue to a higher level or different department
   * @param request - The front office request
   * @returns Promise resolving to escalation details
   */
  private async escalateIssue(request: FrontOfficeRequest): Promise<any> {
    const { escalationData } = request;

    if (!escalationData) {
      throw new Error('Escalation data is required');
    }

    // Generate escalation ID
    const escalationId = this.generateEscalationId();

    // Simulate escalation logic
    const escalation = {
      escalationId,
      inquiryId: escalationData.inquiryId,
      reason: escalationData.reason,
      targetDepartment: escalationData.targetDepartment,
      status: 'escalated',
      escalatedAt: new Date(),
      escalatedBy: 'front-office-agent',
      priority: this.determineEscalationPriority(
        escalationData.targetDepartment,
      ),
      expectedResolution: this.calculateEscalationResolutionTime(
        escalationData.targetDepartment,
      ),
    };

    // Trigger background job for escalation notification
    const jobId = await this.backgroundJobService.publishJob(
      'escalation_processing',
      {
        type: 'issue_escalated',
        escalationId,
        inquiryId: escalationData.inquiryId,
        targetDepartment: escalationData.targetDepartment,
        reason: escalationData.reason,
        priority: escalation.priority,
        recipient: `department_${escalationData.targetDepartment}`,
      },
    );

    this.logger.debug(
      `Scheduled escalation processing job: ${jobId}`,
      this.constructor.name,
    );

    return {
      escalation,
      processingJobId: jobId,
      message: 'Issue escalated successfully',
      expectedResolution: this.formattingService.formatDate(
        escalation.expectedResolution,
      ),
    };
  }

  /**
   * Retrieves customer information
   * @param request - The front office request
   * @returns Promise resolving to customer information
   */
  private async getCustomerInfo(request: FrontOfficeRequest): Promise<any> {
    const { customerData } = request;

    if (!customerData) {
      throw new Error('Customer data is required');
    }

    // Simulate customer information retrieval
    const customerInfo = this.generateCustomerInfo(customerData.customerId);

    // Trigger background job for access logging
    const jobId = await this.backgroundJobService.publishJob('audit_logging', {
      type: 'customer_info_accessed',
      customerId: customerData.customerId,
      accessedBy: 'front-office-agent',
      accessTime: new Date(),
      dataFields: Object.keys(customerInfo.profile),
    });

    this.logger.debug(
      `Scheduled customer access audit job: ${jobId}`,
      this.constructor.name,
    );

    return {
      customer: customerInfo,
      auditJobId: jobId,
      message: 'Customer information retrieved successfully',
      lastUpdated: this.formattingService.formatDate(customerInfo.lastUpdated),
    };
  }

  /**
   * Updates customer preferences
   * @param request - The front office request
   * @returns Promise resolving to preference update details
   */
  private async updatePreferences(request: FrontOfficeRequest): Promise<any> {
    const { customerData } = request;

    if (!customerData) {
      throw new Error('Customer data is required');
    }

    // Generate update ID
    const updateId = this.generateUpdateId();

    // Simulate preference update logic
    const update = {
      updateId,
      customerId: customerData.customerId,
      previousPreferences: this.getCurrentPreferences(customerData.customerId),
      newPreferences: customerData.preferences || {},
      updatedAt: new Date(),
      updatedBy: 'front-office-agent',
      changesSummary: this.generateChangesSummary(
        this.getCurrentPreferences(customerData.customerId),
        customerData.preferences || {},
      ),
    };

    // Trigger background job for preference sync and notification
    const jobId = await this.backgroundJobService.publishJob(
      'preference_management',
      {
        type: 'preferences_updated',
        updateId,
        customerId: customerData.customerId,
        changes: update.changesSummary,
        updatedAt: update.updatedAt,
        recipient: `customer_${customerData.customerId}`,
      },
    );

    this.logger.debug(
      `Scheduled preference update job: ${jobId}`,
      this.constructor.name,
    );

    return {
      update,
      syncJobId: jobId,
      message: 'Customer preferences updated successfully',
      changesApplied: update.changesSummary.length,
    };
  }

  /**
   * Generates a unique inquiry ID
   * @returns Unique inquiry identifier
   */
  private generateInquiryId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `inq_${timestamp}_${random}`;
  }

  /**
   * Generates a unique escalation ID
   * @returns Unique escalation identifier
   */
  private generateEscalationId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `esc_${timestamp}_${random}`;
  }

  /**
   * Generates a unique update ID
   * @returns Unique update identifier
   */
  private generateUpdateId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `upd_${timestamp}_${random}`;
  }

  /**
   * Calculates expected response time based on priority
   * @param priority - The inquiry priority
   * @returns Expected response time
   */
  private calculateResponseTime(priority: string): Date {
    const now = new Date();
    const responseTime = new Date(now);

    switch (priority) {
      case 'high':
        responseTime.setHours(now.getHours() + 2); // 2 hours
        break;
      case 'medium':
        responseTime.setHours(now.getHours() + 8); // 8 hours
        break;
      case 'low':
        responseTime.setDate(now.getDate() + 1); // 24 hours
        break;
      default:
        responseTime.setHours(now.getHours() + 8); // Default to 8 hours
    }

    return responseTime;
  }

  /**
   * Assigns an agent based on inquiry priority
   * @param priority - The inquiry priority
   * @returns Assigned agent identifier
   */
  private assignAgent(priority: string): string {
    switch (priority) {
      case 'high':
        return 'senior_agent_001';
      case 'medium':
        return 'agent_002';
      case 'low':
        return 'agent_003';
      default:
        return 'agent_002';
    }
  }

  /**
   * Categorizes an inquiry based on subject and message content
   * @param subject - The inquiry subject
   * @param message - The inquiry message
   * @returns Inquiry category
   */
  private categorizeInquiry(subject: string, message: string): string {
    const content = `${subject} ${message}`.toLowerCase();

    // Check for cancellation first as it's more specific
    if (
      content.includes('cancel') ||
      content.includes('refund') ||
      content.includes('return')
    ) {
      return 'cancellation';
    }
    if (
      content.includes('billing') ||
      content.includes('payment') ||
      content.includes('invoice')
    ) {
      return 'billing';
    }
    if (
      content.includes('technical') ||
      content.includes('error') ||
      content.includes('bug')
    ) {
      return 'technical';
    }
    if (
      content.includes('account') ||
      content.includes('login') ||
      content.includes('password')
    ) {
      return 'account';
    }
    if (
      content.includes('feature') ||
      content.includes('request') ||
      content.includes('suggestion')
    ) {
      return 'feature_request';
    }

    return 'general';
  }

  /**
   * Determines escalation priority based on target department
   * @param department - The target department
   * @returns Escalation priority
   */
  private determineEscalationPriority(department: string): string {
    switch (department) {
      case 'legal':
      case 'compliance':
        return 'urgent';
      case 'management':
        return 'high';
      case 'technical_support':
      case 'billing':
        return 'medium';
      default:
        return 'medium';
    }
  }

  /**
   * Calculates expected resolution time for escalations
   * @param department - The target department
   * @returns Expected resolution time
   */
  private calculateEscalationResolutionTime(department: string): Date {
    const now = new Date();
    const resolutionTime = new Date(now);

    switch (department) {
      case 'legal':
      case 'compliance':
        resolutionTime.setDate(now.getDate() + 7); // 7 days
        break;
      case 'management':
        resolutionTime.setDate(now.getDate() + 3); // 3 days
        break;
      case 'technical_support':
        resolutionTime.setDate(now.getDate() + 2); // 2 days
        break;
      case 'billing':
        resolutionTime.setDate(now.getDate() + 1); // 1 day
        break;
      default:
        resolutionTime.setDate(now.getDate() + 2); // Default to 2 days
    }

    return resolutionTime;
  }

  /**
   * Generates simulated customer information
   * @param customerId - The customer ID
   * @returns Customer information
   */
  private generateCustomerInfo(customerId: string): any {
    return {
      customerId,
      profile: {
        name: `Customer ${customerId.slice(-4)}`,
        email: `customer${customerId.slice(-4)}@example.com`,
        phone: `+1-555-${Math.floor(Math.random() * 9000) + 1000}`,
        accountType: Math.random() > 0.5 ? 'premium' : 'standard',
        joinDate: new Date(
          Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000,
        ),
        status: 'active',
      },
      preferences: this.getCurrentPreferences(customerId),
      recentActivity: this.generateRecentActivity(customerId),
      supportHistory: this.generateSupportHistory(customerId),
      lastUpdated: new Date(
        Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
      ),
    };
  }

  /**
   * Gets current customer preferences
   * @param customerId - The customer ID
   * @returns Current preferences
   */
  private getCurrentPreferences(customerId: string): Record<string, any> {
    // Simulate current preferences based on customer ID
    const hash = customerId.split('').reduce((a, b) => {
      a = (a << 5) - a + b.charCodeAt(0);
      return a & a;
    }, 0);

    return {
      emailNotifications: Math.abs(hash) % 2 === 0,
      smsNotifications: Math.abs(hash) % 3 === 0,
      marketingEmails: Math.abs(hash) % 4 === 0,
      language: Math.abs(hash) % 2 === 0 ? 'en' : 'es',
      timezone: Math.abs(hash) % 3 === 0 ? 'EST' : 'PST',
      theme: Math.abs(hash) % 2 === 0 ? 'light' : 'dark',
    };
  }

  /**
   * Generates a summary of preference changes
   * @param oldPrefs - Previous preferences
   * @param newPrefs - New preferences
   * @returns Array of change descriptions
   */
  private generateChangesSummary(
    oldPrefs: Record<string, any>,
    newPrefs: Record<string, any>,
  ): string[] {
    const changes: string[] = [];

    for (const [key, newValue] of Object.entries(newPrefs)) {
      const oldValue = oldPrefs[key];
      if (oldValue !== newValue) {
        changes.push(`${key}: ${oldValue} → ${newValue}`);
      }
    }

    return changes;
  }

  /**
   * Generates simulated recent activity for a customer
   * @param customerId - The customer ID
   * @returns Recent activity data
   */
  private generateRecentActivity(customerId: string): Array<any> {
    const activities: Array<any> = [];
    const activityTypes = [
      'login',
      'purchase',
      'support_contact',
      'preference_update',
      'profile_update',
    ];

    for (let i = 0; i < 5; i++) {
      const activityType =
        activityTypes[Math.floor(Math.random() * activityTypes.length)];
      const timestamp = new Date(
        Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
      );

      activities.push({
        type: activityType,
        timestamp,
        description: this.generateActivityDescription(activityType!),
        metadata: {
          customerId,
          source: 'web_app',
        },
      });
    }

    return activities.sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime(),
    );
  }

  /**
   * Generates simulated support history for a customer
   * @param customerId - The customer ID
   * @returns Support history data
   */
  private generateSupportHistory(customerId: string): Array<any> {
    const history: Array<any> = [];
    const ticketTypes = ['billing', 'technical', 'account', 'general'];

    for (let i = 0; i < 3; i++) {
      const ticketType =
        ticketTypes[Math.floor(Math.random() * ticketTypes.length)];
      const createdAt = new Date(
        Date.now() - Math.random() * 90 * 24 * 60 * 60 * 1000,
      );
      const resolvedAt = new Date(
        createdAt.getTime() + Math.random() * 7 * 24 * 60 * 60 * 1000,
      );

      history.push({
        ticketId: `ticket_${Date.now()}_${i}`,
        type: ticketType,
        status: Math.random() > 0.2 ? 'resolved' : 'open',
        priority: ['low', 'medium', 'high'][Math.floor(Math.random() * 3)],
        createdAt,
        resolvedAt: Math.random() > 0.2 ? resolvedAt : null,
        subject: this.generateTicketSubject(ticketType!),
        customerId,
      });
    }

    return history.sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  /**
   * Generates activity description based on type
   * @param activityType - The type of activity
   * @returns Activity description
   */
  private generateActivityDescription(activityType: string): string {
    switch (activityType) {
      case 'login':
        return 'User logged into account';
      case 'purchase':
        return 'Completed purchase transaction';
      case 'support_contact':
        return 'Contacted customer support';
      case 'preference_update':
        return 'Updated account preferences';
      case 'profile_update':
        return 'Updated profile information';
      default:
        return 'Unknown activity';
    }
  }

  /**
   * Generates ticket subject based on type
   * @param ticketType - The type of ticket
   * @returns Ticket subject
   */
  private generateTicketSubject(ticketType: string): string {
    const subjects = {
      billing: ['Payment issue', 'Invoice question', 'Billing discrepancy'],
      technical: ['Login problem', 'Feature not working', 'System error'],
      account: ['Account access', 'Password reset', 'Account settings'],
      general: ['General inquiry', 'Product question', 'Service feedback'],
    };

    const typeSubjects =
      subjects[ticketType as keyof typeof subjects] || subjects.general;
    const selectedSubject =
      typeSubjects[Math.floor(Math.random() * typeSubjects.length)];
    return selectedSubject!;
  }
}
