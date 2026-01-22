import { Injectable } from '@nestjs/common';
import { BaseAgent } from '../base/base-agent.abstract';
import {
  AgentRequest,
  SchedulingRequest,
  ValidationService,
  LoggingService,
  FormattingService,
} from '../../shared';
import { BackgroundJobService } from '../../jobs';

/**
 * SchedulingAgent handles appointment scheduling, calendar management, and time-based operations
 * Extends BaseAgent to provide standardized request processing and error handling
 */
@Injectable()
export class SchedulingAgent extends BaseAgent {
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
    return 'scheduling';
  }

  /**
   * Determines if this agent can handle the given request type
   * @param requestType - The type of request to check
   * @returns True if this agent can handle the request type
   */
  canHandle(requestType: string): boolean {
    const supportedTypes = [
      'schedule_appointment',
      'cancel_appointment',
      'reschedule_appointment',
      'get_availability',
    ];
    return supportedTypes.includes(requestType);
  }

  /**
   * Processes scheduling-specific requests
   * @param request - The agent request to process
   * @returns Promise resolving to the processing result
   */
  protected async processRequest(request: AgentRequest): Promise<any> {
    const schedulingRequest = request.payload as SchedulingRequest;

    // Validate the scheduling request structure
    this.validateSchedulingRequest(schedulingRequest);

    this.logOperation('scheduling_operation', {
      action: schedulingRequest.action,
      requestType: request.type,
    });

    const startTime = Date.now();

    try {
      let result: any;

      switch (schedulingRequest.action) {
        case 'schedule':
          result = await this.scheduleAppointment(schedulingRequest);
          break;
        case 'cancel':
          result = await this.cancelAppointment(schedulingRequest);
          break;
        case 'reschedule':
          result = await this.rescheduleAppointment(schedulingRequest);
          break;
        case 'get_availability':
          result = await this.getAvailability(schedulingRequest);
          break;
        default:
          throw new Error(
            `Unsupported scheduling action: ${schedulingRequest.action}`,
          );
      }

      this.logOperationSuccess('scheduling_operation', Date.now() - startTime, {
        action: schedulingRequest.action,
        success: true,
      });

      return result;
    } catch (error) {
      this.logOperationFailure('scheduling_operation', error as Error, {
        action: schedulingRequest.action,
      });
      throw error;
    }
  }

  /**
   * Validates the scheduling request structure
   * @param request - The scheduling request to validate
   * @throws Error if validation fails
   */
  private validateSchedulingRequest(request: SchedulingRequest): void {
    if (!request.action) {
      throw new Error('Scheduling action is required');
    }

    const validActions = [
      'schedule',
      'cancel',
      'reschedule',
      'get_availability',
    ];
    if (!validActions.includes(request.action)) {
      throw new Error(`Invalid scheduling action: ${request.action}`);
    }

    // Validate action-specific data
    switch (request.action) {
      case 'schedule':
        this.validateAppointmentData(request.appointmentData);
        break;
      case 'cancel':
        this.validateCancelData(request.cancelData);
        break;
      case 'reschedule':
        this.validateRescheduleData(request.rescheduleData);
        break;
      case 'get_availability':
        this.validateAvailabilityData(request.availabilityData);
        break;
    }
  }

  /**
   * Validates appointment data for scheduling
   */
  private validateAppointmentData(data: any): void {
    if (!data) {
      throw new Error('Appointment data is required for scheduling');
    }

    this.validationService.validateRequired(
      data.patientId,
      'appointmentData.patientId',
    );
    this.validationService.validateRequired(
      data.providerId,
      'appointmentData.providerId',
    );
    this.validationService.validateRequired(
      data.datetime,
      'appointmentData.datetime',
    );
    this.validationService.validateRequired(
      data.duration,
      'appointmentData.duration',
    );
    this.validationService.validateRequired(data.type, 'appointmentData.type');

    // Validate datetime is a valid Date
    if (
      !(data.datetime instanceof Date) &&
      !this.isValidDateString(data.datetime)
    ) {
      throw new Error('appointmentData.datetime must be a valid Date');
    }

    // Validate duration is a positive number
    if (typeof data.duration !== 'number' || data.duration <= 0) {
      throw new Error('appointmentData.duration must be a positive number');
    }

    // Validate datetime is in the future
    const appointmentDate =
      data.datetime instanceof Date ? data.datetime : new Date(data.datetime);
    if (appointmentDate <= new Date()) {
      throw new Error('Appointment datetime must be in the future');
    }
  }

  /**
   * Validates cancel data
   */
  private validateCancelData(data: any): void {
    if (!data) {
      throw new Error('Cancel data is required for cancellation');
    }

    this.validationService.validateRequired(
      data.appointmentId,
      'cancelData.appointmentId',
    );
  }

  /**
   * Validates reschedule data
   */
  private validateRescheduleData(data: any): void {
    if (!data) {
      throw new Error('Reschedule data is required for rescheduling');
    }

    this.validationService.validateRequired(
      data.appointmentId,
      'rescheduleData.appointmentId',
    );
    this.validationService.validateRequired(
      data.newDatetime,
      'rescheduleData.newDatetime',
    );

    // Validate new datetime is a valid Date
    if (
      !(data.newDatetime instanceof Date) &&
      !this.isValidDateString(data.newDatetime)
    ) {
      throw new Error('rescheduleData.newDatetime must be a valid Date');
    }

    // Validate new datetime is in the future
    const newDate =
      data.newDatetime instanceof Date
        ? data.newDatetime
        : new Date(data.newDatetime);
    if (newDate <= new Date()) {
      throw new Error('New appointment datetime must be in the future');
    }
  }

  /**
   * Validates availability data
   */
  private validateAvailabilityData(data: any): void {
    if (!data) {
      throw new Error('Availability data is required for availability check');
    }

    this.validationService.validateRequired(
      data.providerId,
      'availabilityData.providerId',
    );
    this.validationService.validateRequired(
      data.startDate,
      'availabilityData.startDate',
    );
    this.validationService.validateRequired(
      data.endDate,
      'availabilityData.endDate',
    );

    // Validate dates
    if (
      !(data.startDate instanceof Date) &&
      !this.isValidDateString(data.startDate)
    ) {
      throw new Error('availabilityData.startDate must be a valid Date');
    }

    if (
      !(data.endDate instanceof Date) &&
      !this.isValidDateString(data.endDate)
    ) {
      throw new Error('availabilityData.endDate must be a valid Date');
    }

    // Validate date range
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
   * Schedules a new appointment
   * @param request - The scheduling request
   * @returns Promise resolving to appointment details
   */
  private async scheduleAppointment(request: SchedulingRequest): Promise<any> {
    const { appointmentData } = request;

    if (!appointmentData) {
      throw new Error('Appointment data is required');
    }

    // Generate appointment ID
    const appointmentId = this.generateAppointmentId();

    // Convert datetime to Date object if it's a string
    const appointmentDate =
      appointmentData.datetime instanceof Date
        ? appointmentData.datetime
        : new Date(appointmentData.datetime);

    // Simulate appointment scheduling logic
    const appointment = {
      appointmentId,
      patientId: appointmentData.patientId,
      providerId: appointmentData.providerId,
      datetime: appointmentDate,
      duration: appointmentData.duration,
      type: appointmentData.type,
      status: 'scheduled',
      createdAt: new Date(),
    };

    // Trigger background job for appointment confirmation notification
    const jobId = await this.backgroundJobService.publishJob('notification', {
      type: 'appointment_scheduled',
      appointmentId,
      patientId: appointmentData.patientId,
      providerId: appointmentData.providerId,
      datetime: appointmentDate,
      recipient: `patient_${appointmentData.patientId}`,
    });

    this.logger.debug(
      `Scheduled appointment notification job: ${jobId}`,
      this.constructor.name,
    );

    return {
      appointment,
      notificationJobId: jobId,
      message: 'Appointment scheduled successfully',
    };
  }

  /**
   * Cancels an existing appointment
   * @param request - The scheduling request
   * @returns Promise resolving to cancellation details
   */
  private async cancelAppointment(request: SchedulingRequest): Promise<any> {
    const { cancelData } = request;

    if (!cancelData) {
      throw new Error('Cancel data is required');
    }

    // Simulate appointment cancellation logic
    const cancellation = {
      appointmentId: cancelData.appointmentId,
      status: 'cancelled',
      reason: cancelData.reason || 'No reason provided',
      cancelledAt: new Date(),
    };

    // Trigger background job for cancellation notification
    const jobId = await this.backgroundJobService.publishJob('notification', {
      type: 'appointment_cancelled',
      appointmentId: cancelData.appointmentId,
      reason: cancelData.reason,
      recipient: `appointment_${cancelData.appointmentId}`,
    });

    this.logger.debug(
      `Scheduled cancellation notification job: ${jobId}`,
      this.constructor.name,
    );

    return {
      cancellation,
      notificationJobId: jobId,
      message: 'Appointment cancelled successfully',
    };
  }

  /**
   * Reschedules an existing appointment
   * @param request - The scheduling request
   * @returns Promise resolving to reschedule details
   */
  private async rescheduleAppointment(
    request: SchedulingRequest,
  ): Promise<any> {
    const { rescheduleData } = request;

    if (!rescheduleData) {
      throw new Error('Reschedule data is required');
    }

    // Convert datetime to Date object if it's a string
    const newDate =
      rescheduleData.newDatetime instanceof Date
        ? rescheduleData.newDatetime
        : new Date(rescheduleData.newDatetime);

    // Simulate appointment rescheduling logic
    const reschedule = {
      appointmentId: rescheduleData.appointmentId,
      newDatetime: newDate,
      status: 'rescheduled',
      rescheduledAt: new Date(),
    };

    // Trigger background job for reschedule notification
    const jobId = await this.backgroundJobService.publishJob('notification', {
      type: 'appointment_rescheduled',
      appointmentId: rescheduleData.appointmentId,
      newDatetime: newDate,
      recipient: `appointment_${rescheduleData.appointmentId}`,
    });

    this.logger.debug(
      `Scheduled reschedule notification job: ${jobId}`,
      this.constructor.name,
    );

    return {
      reschedule,
      notificationJobId: jobId,
      message: 'Appointment rescheduled successfully',
    };
  }

  /**
   * Gets availability for a provider within a date range
   * @param request - The scheduling request
   * @returns Promise resolving to availability details
   */
  private async getAvailability(request: SchedulingRequest): Promise<any> {
    const { availabilityData } = request;

    if (!availabilityData) {
      throw new Error('Availability data is required');
    }

    // Convert dates to Date objects if they're strings
    const startDate =
      availabilityData.startDate instanceof Date
        ? availabilityData.startDate
        : new Date(availabilityData.startDate);

    const endDate =
      availabilityData.endDate instanceof Date
        ? availabilityData.endDate
        : new Date(availabilityData.endDate);

    // Simulate availability checking logic
    const availableSlots = this.generateAvailableSlots(
      availabilityData.providerId,
      startDate,
      endDate,
    );

    // Trigger background job for availability report generation
    const jobId = await this.backgroundJobService.publishJob(
      'report_generation',
      {
        type: 'availability_report',
        providerId: availabilityData.providerId,
        startDate,
        endDate,
        slotCount: availableSlots.length,
      },
    );

    this.logger.debug(
      `Scheduled availability report job: ${jobId}`,
      this.constructor.name,
    );

    return {
      providerId: availabilityData.providerId,
      dateRange: {
        startDate,
        endDate,
      },
      availableSlots,
      reportJobId: jobId,
      message: 'Availability retrieved successfully',
    };
  }

  /**
   * Generates a unique appointment ID
   * @returns Unique appointment identifier
   */
  private generateAppointmentId(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `apt_${timestamp}_${random}`;
  }

  /**
   * Generates simulated available time slots for a provider
   * @param providerId - The provider ID
   * @param startDate - Start date for availability check
   * @param endDate - End date for availability check
   * @returns Array of available time slots
   */
  private generateAvailableSlots(
    providerId: string,
    startDate: Date,
    endDate: Date,
  ): Array<{ datetime: Date; duration: number; slotId: string }> {
    const slots: Array<{ datetime: Date; duration: number; slotId: string }> =
      [];
    const currentDate = new Date(startDate);

    // Generate slots for each day in the range
    while (currentDate <= endDate) {
      // Skip weekends for simplicity
      if (currentDate.getDay() !== 0 && currentDate.getDay() !== 6) {
        // Generate morning slots (9 AM - 12 PM)
        for (let hour = 9; hour < 12; hour++) {
          const slotTime = new Date(currentDate);
          slotTime.setHours(hour, 0, 0, 0);

          // Only include future slots
          if (slotTime > new Date()) {
            slots.push({
              datetime: slotTime,
              duration: 60, // 60-minute slots
              slotId: `slot_${providerId}_${slotTime.getTime()}`,
            });
          }
        }

        // Generate afternoon slots (2 PM - 5 PM)
        for (let hour = 14; hour < 17; hour++) {
          const slotTime = new Date(currentDate);
          slotTime.setHours(hour, 0, 0, 0);

          // Only include future slots
          if (slotTime > new Date()) {
            slots.push({
              datetime: slotTime,
              duration: 60, // 60-minute slots
              slotId: `slot_${providerId}_${slotTime.getTime()}`,
            });
          }
        }
      }

      // Move to next day
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return slots;
  }
}
