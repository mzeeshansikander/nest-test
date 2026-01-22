/**
 * Domain-specific request interfaces for different agent types
 * These provide type safety for agent-specific operations
 */

/** Scheduling agent request types */
export interface SchedulingRequest {
  action: 'schedule' | 'cancel' | 'reschedule' | 'get_availability';
  appointmentData?: {
    patientId: string;
    providerId: string;
    datetime: Date;
    duration: number;
    type: string;
  };
  rescheduleData?: {
    appointmentId: string;
    newDatetime: Date;
  };
  availabilityData?: {
    providerId: string;
    startDate: Date;
    endDate: Date;
  };
  cancelData?: {
    appointmentId: string;
    reason?: string;
  };
}

/** Billing agent request types */
export interface BillingRequest {
  action: 'process_payment' | 'generate_invoice' | 'refund' | 'get_history';
  paymentData?: {
    amount: number;
    currency: string;
    paymentMethod: string;
    customerId: string;
  };
  invoiceData?: {
    customerId: string;
    items: LineItem[];
    dueDate: Date;
  };
  refundData?: {
    paymentId: string;
    amount?: number;
    reason?: string;
  };
  historyData?: {
    customerId: string;
    startDate?: Date;
    endDate?: Date;
  };
}

/** Front office agent request types */
export interface FrontOfficeRequest {
  action: 'handle_inquiry' | 'escalate' | 'get_customer' | 'update_preferences';
  inquiryData?: {
    customerId: string;
    subject: string;
    message: string;
    priority: 'low' | 'medium' | 'high';
  };
  escalationData?: {
    inquiryId: string;
    reason: string;
    targetDepartment: string;
  };
  customerData?: {
    customerId: string;
    preferences?: Record<string, any>;
  };
}

/** Supporting interfaces */
export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}
