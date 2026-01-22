import { IsString, IsNotEmpty, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProcessRequestDto {
  @ApiProperty({
    description: 'The type of request to process',
    example: 'schedule_appointment',
    enum: [
      'schedule_appointment',
      'cancel_appointment',
      'reschedule_appointment',
      'get_availability',
      'process_payment',
      'generate_invoice',
      'refund_payment',
      'get_billing_history',
      'handle_inquiry',
      'escalate_issue',
      'get_customer_info',
      'update_preferences',
    ],
  })
  @IsString()
  @IsNotEmpty()
  type!: string;

  @ApiProperty({
    description: 'The payload data for the request',
    example: {
      action: 'schedule',
      appointmentData: {
        patientId: 'patient_123',
        providerId: 'provider_456',
        datetime: '2026-01-23T10:00:00.000Z',
        duration: 60,
        type: 'consultation',
      },
    },
    examples: {
      schedule_appointment: {
        summary: 'Schedule Appointment',
        value: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: '2026-01-23T10:00:00.000Z',
            duration: 60,
            type: 'consultation'
          }
        }
      },
      cancel_appointment: {
        summary: 'Cancel Appointment',
        value: {
          action: 'cancel',
          cancelData: {
            appointmentId: 'apt_12345',
            reason: 'Patient request'
          }
        }
      },
      reschedule_appointment: {
        summary: 'Reschedule Appointment',
        value: {
          action: 'reschedule',
          rescheduleData: {
            appointmentId: 'apt_12345',
            newDatetime: '2026-01-25T14:00:00.000Z'
          }
        }
      },
      get_availability: {
        summary: 'Get Availability',
        value: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate: '2026-01-23T00:00:00.000Z',
            endDate: '2026-01-30T00:00:00.000Z'
          }
        }
      },
      process_payment: {
        summary: 'Process Payment',
        value: {
          action: 'process_payment',
          paymentData: {
            amount: 150.00,
            currency: 'USD',
            paymentMethod: 'credit_card',
            customerId: 'customer_123'
          }
        }
      },
      refund_payment: {
        summary: 'Process Refund',
        value: {
          action: 'refund',
          refundData: {
            paymentId: 'pay_12345',
            amount: 75.00,
            reason: 'Partial refund'
          }
        }
      },
      generate_invoice: {
        summary: 'Generate Invoice',
        value: {
          action: 'generate_invoice',
          invoiceData: {
            customerId: 'customer_123',
            items: [
              {
                description: 'Consultation',
                quantity: 1,
                unitPrice: 150.00,
                total: 150.00
              }
            ],
            dueDate: '2026-02-15T00:00:00.000Z'
          }
        }
      },
      get_billing_history: {
        summary: 'Get Billing History',
        value: {
          action: 'get_history',
          historyData: {
            customerId: 'customer_123',
            startDate: '2026-01-01T00:00:00.000Z',
            endDate: '2026-01-31T23:59:59.000Z'
          }
        }
      },
      handle_inquiry: {
        summary: 'Handle Customer Inquiry',
        value: {
          action: 'handle_inquiry',
          inquiryData: {
            customerId: 'customer_123',
            subject: 'Appointment Question',
            message: 'Can I reschedule my appointment?',
            priority: 'medium'
          }
        }
      },
      escalate_issue: {
        summary: 'Escalate Issue',
        value: {
          action: 'escalate',
          escalationData: {
            inquiryId: 'inq_12345',
            reason: 'Complex billing issue',
            targetDepartment: 'billing'
          }
        }
      },
      get_customer_info: {
        summary: 'Get Customer Info',
        value: {
          action: 'get_customer',
          customerData: {
            customerId: 'customer_123'
          }
        }
      },
      update_preferences: {
        summary: 'Update Customer Preferences',
        value: {
          action: 'update_preferences',
          customerData: {
            customerId: 'customer_123',
            preferences: {
              emailNotifications: true,
              smsNotifications: false,
              language: 'en'
            }
          }
        }
      }
    }
  })
  @IsObject()
  payload!: any;

  @ApiPropertyOptional({
    description: 'Optional metadata for the request',
    example: { source: 'web_app', userId: 'user_123' },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
