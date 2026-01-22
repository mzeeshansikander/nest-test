import { Test, TestingModule } from '@nestjs/testing';
import { SchedulingAgent } from './scheduling.agent';
import {
  ValidationService,
  LoggingService,
  FormattingService,
  IBackgroundJobService,
  AgentRequest,
  SchedulingRequest,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

// Mock implementation of IBackgroundJobService
class MockBackgroundJobService implements IBackgroundJobService {
  private jobCounter = 0;

  async publishJob(_jobType: string, _payload: any): Promise<string> {
    this.jobCounter++;
    return `mock_job_${this.jobCounter}`;
  }

  async getJobStatus(jobId: string): Promise<any> {
    return {
      id: jobId,
      type: 'notification',
      status: 'completed',
      payload: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}

describe('SchedulingAgent', () => {
  let schedulingAgent: SchedulingAgent;
  let backgroundJobService: MockBackgroundJobService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ValidationService,
        LoggingService,
        FormattingService,
        SchedulingAgent,
        {
          provide: BackgroundJobService,
          useClass: MockBackgroundJobService,
        },
      ],
    }).compile();

    schedulingAgent = module.get<SchedulingAgent>(SchedulingAgent);
    backgroundJobService = module.get<BackgroundJobService>(
      BackgroundJobService,
    ) as unknown as MockBackgroundJobService;
  });

  describe('Basic Functionality', () => {
    it('should be defined', () => {
      expect(schedulingAgent).toBeDefined();
    });

    it('should return correct agent type', () => {
      expect(schedulingAgent.getAgentType()).toBe('scheduling');
    });

    it('should correctly identify handleable requests', () => {
      expect(schedulingAgent.canHandle('schedule_appointment')).toBe(true);
      expect(schedulingAgent.canHandle('cancel_appointment')).toBe(true);
      expect(schedulingAgent.canHandle('reschedule_appointment')).toBe(true);
      expect(schedulingAgent.canHandle('get_availability')).toBe(true);
      expect(schedulingAgent.canHandle('unsupported_operation')).toBe(false);
    });
  });

  describe('Schedule Appointment', () => {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // Tomorrow

    const validScheduleRequest: AgentRequest = {
      type: 'schedule_appointment',
      payload: {
        action: 'schedule',
        appointmentData: {
          patientId: 'patient_123',
          providerId: 'provider_456',
          datetime: futureDate,
          duration: 60,
          type: 'consultation',
        },
      } as SchedulingRequest,
      requestId: '123e4567-e89b-12d3-a456-426614174000',
    };

    it('should schedule appointment successfully', async () => {
      const response = await schedulingAgent.process(validScheduleRequest);

      expect(response.success).toBe(true);
      expect(response.data.appointment).toBeDefined();
      expect(response.data.appointment.appointmentId).toBeDefined();
      expect(response.data.appointment.patientId).toBe('patient_123');
      expect(response.data.appointment.providerId).toBe('provider_456');
      expect(response.data.appointment.status).toBe('scheduled');
      expect(response.data.notificationJobId).toBeDefined();
      expect(response.data.message).toBe('Appointment scheduled successfully');
    });

    it('should handle datetime as string', async () => {
      const requestWithStringDate = {
        ...validScheduleRequest,
        payload: {
          ...validScheduleRequest.payload,
          appointmentData: {
            ...(validScheduleRequest.payload as SchedulingRequest)
              .appointmentData,
            datetime: futureDate.toISOString(),
          },
        },
      };

      const response = await schedulingAgent.process(requestWithStringDate);

      expect(response.success).toBe(true);
      expect(typeof response.data.appointment.datetime).toBe('string');
      expect(response.data.appointment.datetime).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    });

    it('should reject appointment with missing data', async () => {
      const invalidRequest = {
        ...validScheduleRequest,
        payload: {
          action: 'schedule',
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('PROCESSING_ERROR');
      expect(response.error?.message).toContain('Appointment data is required');
    });

    it('should reject appointment with past datetime', async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // Yesterday
      const invalidRequest = {
        ...validScheduleRequest,
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: pastDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be in the future');
    });

    it('should reject appointment with invalid duration', async () => {
      const invalidRequest = {
        ...validScheduleRequest,
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: -30, // Invalid negative duration
            type: 'consultation',
          },
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be a positive number');
    });
  });

  describe('Cancel Appointment', () => {
    const validCancelRequest: AgentRequest = {
      type: 'cancel_appointment',
      payload: {
        action: 'cancel',
        cancelData: {
          appointmentId: 'apt_123456789_001',
          reason: 'Patient request',
        },
      } as SchedulingRequest,
      requestId: '123e4567-e89b-12d3-a456-426614174001',
    };

    it('should cancel appointment successfully', async () => {
      const response = await schedulingAgent.process(validCancelRequest);

      expect(response.success).toBe(true);
      expect(response.data.cancellation).toBeDefined();
      expect(response.data.cancellation.appointmentId).toBe(
        'apt_123456789_001',
      );
      expect(response.data.cancellation.status).toBe('cancelled');
      expect(response.data.cancellation.reason).toBe('Patient request');
      expect(response.data.notificationJobId).toBeDefined();
      expect(response.data.message).toBe('Appointment cancelled successfully');
    });

    it('should handle cancellation without reason', async () => {
      const requestWithoutReason = {
        ...validCancelRequest,
        payload: {
          action: 'cancel',
          cancelData: {
            appointmentId: 'apt_123456789_001',
          },
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(requestWithoutReason);

      expect(response.success).toBe(true);
      expect(response.data.cancellation.reason).toBe('No reason provided');
    });

    it('should reject cancellation with missing appointment ID', async () => {
      const invalidRequest = {
        ...validCancelRequest,
        payload: {
          action: 'cancel',
          cancelData: {},
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('appointmentId is required');
    });
  });

  describe('Reschedule Appointment', () => {
    const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000); // Day after tomorrow

    const validRescheduleRequest: AgentRequest = {
      type: 'reschedule_appointment',
      payload: {
        action: 'reschedule',
        rescheduleData: {
          appointmentId: 'apt_123456789_001',
          newDatetime: futureDate,
        },
      } as SchedulingRequest,
      requestId: '123e4567-e89b-12d3-a456-426614174002',
    };

    it('should reschedule appointment successfully', async () => {
      const response = await schedulingAgent.process(validRescheduleRequest);

      expect(response.success).toBe(true);
      expect(response.data.reschedule).toBeDefined();
      expect(response.data.reschedule.appointmentId).toBe('apt_123456789_001');
      expect(response.data.reschedule.status).toBe('rescheduled');
      expect(typeof response.data.reschedule.newDatetime).toBe('string');
      expect(response.data.reschedule.newDatetime).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(response.data.notificationJobId).toBeDefined();
      expect(response.data.message).toBe(
        'Appointment rescheduled successfully',
      );
    });

    it('should handle new datetime as string', async () => {
      const requestWithStringDate = {
        ...validRescheduleRequest,
        payload: {
          ...validRescheduleRequest.payload,
          rescheduleData: {
            appointmentId: 'apt_123456789_001',
            newDatetime: futureDate.toISOString(),
          },
        },
      };

      const response = await schedulingAgent.process(requestWithStringDate);

      expect(response.success).toBe(true);
      expect(typeof response.data.reschedule.newDatetime).toBe('string');
      expect(response.data.reschedule.newDatetime).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    });

    it('should reject reschedule with past datetime', async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // Yesterday
      const invalidRequest = {
        ...validRescheduleRequest,
        payload: {
          action: 'reschedule',
          rescheduleData: {
            appointmentId: 'apt_123456789_001',
            newDatetime: pastDate,
          },
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be in the future');
    });
  });

  describe('Get Availability', () => {
    const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // Tomorrow
    const endDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // Next week

    const validAvailabilityRequest: AgentRequest = {
      type: 'get_availability',
      payload: {
        action: 'get_availability',
        availabilityData: {
          providerId: 'provider_456',
          startDate,
          endDate,
        },
      } as SchedulingRequest,
      requestId: '123e4567-e89b-12d3-a456-426614174003',
    };

    it('should get availability successfully', async () => {
      const response = await schedulingAgent.process(validAvailabilityRequest);

      expect(response.success).toBe(true);
      expect(response.data.providerId).toBe('provider_456');
      expect(response.data.dateRange).toBeDefined();
      expect(typeof response.data.dateRange.startDate).toBe('string');
      expect(response.data.dateRange.startDate).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(typeof response.data.dateRange.endDate).toBe('string');
      expect(response.data.dateRange.endDate).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(response.data.availableSlots).toBeDefined();
      expect(Array.isArray(response.data.availableSlots)).toBe(true);
      expect(response.data.reportJobId).toBeDefined();
      expect(response.data.message).toBe('Availability retrieved successfully');
    });

    it('should handle dates as strings', async () => {
      const requestWithStringDates = {
        ...validAvailabilityRequest,
        payload: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          },
        } as unknown as SchedulingRequest,
      };

      const response = await schedulingAgent.process(requestWithStringDates);

      expect(response.success).toBe(true);
      expect(typeof response.data.dateRange.startDate).toBe('string');
      expect(response.data.dateRange.startDate).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(typeof response.data.dateRange.endDate).toBe('string');
      expect(response.data.dateRange.endDate).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    });

    it('should generate available slots correctly', async () => {
      const response = await schedulingAgent.process(validAvailabilityRequest);

      expect(response.success).toBe(true);
      expect(response.data.availableSlots.length).toBeGreaterThan(0);

      // Check slot structure
      const firstSlot = response.data.availableSlots[0];
      expect(typeof firstSlot.datetime).toBe('string');
      expect(firstSlot.datetime).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(firstSlot.duration).toBe(60);
      expect(firstSlot.slotId).toBeDefined();
      expect(firstSlot.slotId).toContain('provider_456');
    });

    it('should reject availability request with invalid date range', async () => {
      const invalidRequest = {
        ...validAvailabilityRequest,
        payload: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate: endDate, // Start date after end date
            endDate: startDate,
          },
        } as SchedulingRequest,
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'Start date must be before end date',
      );
    });
  });

  describe('Request Validation', () => {
    it('should reject request with missing action', async () => {
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {} as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'Scheduling action is required',
      );
    });

    it('should reject request with invalid action', async () => {
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'invalid_action',
        } as any,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Invalid scheduling action');
    });

    it('should reject unsupported request type', async () => {
      const invalidRequest: AgentRequest = {
        type: 'unsupported_operation',
        payload: {
          action: 'schedule',
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.code).toBe('UNSUPPORTED_REQUEST_TYPE');
    });
  });

  describe('Background Job Integration', () => {
    it('should publish notification jobs for scheduling operations', async () => {
      const publishJobSpy = jest.spyOn(backgroundJobService, 'publishJob');

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await schedulingAgent.process(scheduleRequest);

      expect(publishJobSpy).toHaveBeenCalledWith(
        'notification',
        expect.objectContaining({
          type: 'appointment_scheduled',
          patientId: 'patient_123',
          providerId: 'provider_456',
        }),
      );
    });

    it('should publish report jobs for availability requests', async () => {
      const publishJobSpy = jest.spyOn(backgroundJobService, 'publishJob');

      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const availabilityRequest: AgentRequest = {
        type: 'get_availability',
        payload: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate,
            endDate,
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174003',
      };

      await schedulingAgent.process(availabilityRequest);

      expect(publishJobSpy).toHaveBeenCalledWith(
        'report_generation',
        expect.objectContaining({
          type: 'availability_report',
          providerId: 'provider_456',
        }),
      );
    });
  });

  describe('Error Handling', () => {
    it('should handle background job service errors gracefully', async () => {
      // Mock the background job service to throw an error
      jest
        .spyOn(backgroundJobService, 'publishJob')
        .mockRejectedValueOnce(new Error('Job service unavailable'));

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(scheduleRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Job service unavailable');
    });

    it('should handle invalid date strings gracefully', async () => {
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: 'invalid-date-string',
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be a valid Date');
    });

    it('should handle missing required fields in appointment data', async () => {
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            // Missing providerId, datetime, duration, type
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('is required');
    });

    it('should handle zero duration gracefully', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 0, // Invalid zero duration
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be a positive number');
    });

    it('should handle non-numeric duration', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const invalidRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 'sixty' as any, // Invalid non-numeric duration
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('must be a positive number');
    });

    it('should handle missing cancel data', async () => {
      const invalidRequest: AgentRequest = {
        type: 'cancel_appointment',
        payload: {
          action: 'cancel',
          // Missing cancelData
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174001',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Cancel data is required');
    });

    it('should handle missing reschedule data', async () => {
      const invalidRequest: AgentRequest = {
        type: 'reschedule_appointment',
        payload: {
          action: 'reschedule',
          // Missing rescheduleData
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174002',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Reschedule data is required');
    });

    it('should handle missing availability data', async () => {
      const invalidRequest: AgentRequest = {
        type: 'get_availability',
        payload: {
          action: 'get_availability',
          // Missing availabilityData
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174003',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'Availability data is required',
      );
    });
  });

  describe('Shared Tools Integration', () => {
    it('should use validation service for input validation', async () => {
      const validationSpy = jest.spyOn(
        schedulingAgent['validationService'],
        'validateRequired',
      );

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await schedulingAgent.process(scheduleRequest);

      expect(validationSpy).toHaveBeenCalledWith(
        'patient_123',
        'appointmentData.patientId',
      );
      expect(validationSpy).toHaveBeenCalledWith(
        'provider_456',
        'appointmentData.providerId',
      );
      expect(validationSpy).toHaveBeenCalledWith(
        futureDate,
        'appointmentData.datetime',
      );
      expect(validationSpy).toHaveBeenCalledWith(
        60,
        'appointmentData.duration',
      );
      expect(validationSpy).toHaveBeenCalledWith(
        'consultation',
        'appointmentData.type',
      );
    });

    it('should use logging service for operation tracking', async () => {
      const logSpy = jest.spyOn(schedulingAgent['logger'], 'debug');

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      await schedulingAgent.process(scheduleRequest);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scheduled appointment notification job:'),
        'SchedulingAgent',
      );
    });

    it('should handle validation service failures gracefully', async () => {
      // Mock validation service to throw an error
      jest
        .spyOn(schedulingAgent['validationService'], 'validateRequired')
        .mockImplementation(() => {
          throw new Error('Validation service error');
        });

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(scheduleRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain('Validation service error');
    });
  });

  describe('Edge Cases', () => {
    it('should handle appointment scheduling at exact future boundary', async () => {
      // Schedule appointment 1 second in the future to avoid timing issues
      const futureDate = new Date(Date.now() + 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response = await schedulingAgent.process(scheduleRequest);

      expect(response.success).toBe(true);
      expect(response.data.appointment).toBeDefined();
    });

    it('should generate unique appointment IDs', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduleRequest: AgentRequest = {
        type: 'schedule_appointment',
        payload: {
          action: 'schedule',
          appointmentData: {
            patientId: 'patient_123',
            providerId: 'provider_456',
            datetime: futureDate,
            duration: 60,
            type: 'consultation',
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const response1 = await schedulingAgent.process(scheduleRequest);
      const response2 = await schedulingAgent.process(scheduleRequest);

      expect(response1.success).toBe(true);
      expect(response2.success).toBe(true);
      expect(response1.data.appointment.appointmentId).not.toBe(
        response2.data.appointment.appointmentId,
      );
    });

    it('should handle availability requests with same start and end dates', async () => {
      const sameDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const invalidRequest: AgentRequest = {
        type: 'get_availability',
        payload: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate: sameDate,
            endDate: sameDate, // Same as start date
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174003',
      };

      const response = await schedulingAgent.process(invalidRequest);

      expect(response.success).toBe(false);
      expect(response.error?.message).toContain(
        'Start date must be before end date',
      );
    });

    it('should generate appropriate number of slots for availability', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // Tomorrow
      const endDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000); // 3 days from now

      const availabilityRequest: AgentRequest = {
        type: 'get_availability',
        payload: {
          action: 'get_availability',
          availabilityData: {
            providerId: 'provider_456',
            startDate,
            endDate,
          },
        } as SchedulingRequest,
        requestId: '123e4567-e89b-12d3-a456-426614174003',
      };

      const response = await schedulingAgent.process(availabilityRequest);

      expect(response.success).toBe(true);
      expect(response.data.availableSlots).toBeDefined();
      expect(Array.isArray(response.data.availableSlots)).toBe(true);

      // Should have slots for weekdays only (excluding weekends)
      // Each weekday should have morning (9-12) and afternoon (14-17) slots
      const slots = response.data.availableSlots;
      expect(slots.length).toBeGreaterThan(0);

      // Verify all slots are in the future
      slots.forEach((slot: any) => {
        const slotDate = new Date(slot.datetime);
        expect(slotDate.getTime()).toBeGreaterThan(Date.now());
      });
    });
  });
});
