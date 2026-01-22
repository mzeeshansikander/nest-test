import { Injectable, Logger } from '@nestjs/common';
import { IBackgroundJobService, JobStatus } from '../shared/interfaces';

/**
 * BackgroundJobService provides async job processing capabilities
 * Simulates SQS-style message publishing with Map-based queue storage
 */
@Injectable()
export class BackgroundJobService implements IBackgroundJobService {
  private readonly logger = new Logger(BackgroundJobService.name);
  private readonly jobQueue: Map<string, JobStatus> = new Map();
  private jobCounter = 0;

  /**
   * Publishes a job to the background processing queue
   * @param jobType - Type of job to process
   * @param payload - Job data payload
   * @returns Promise resolving to unique job ID for tracking
   */
  async publishJob(jobType: string, payload: any): Promise<string> {
    const jobId = this.generateJobId();
    const job: JobStatus = {
      id: jobId,
      type: jobType,
      status: 'queued',
      payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.jobQueue.set(jobId, job);
    this.logger.log(`Job ${jobId} of type ${jobType} queued for processing`);

    // Start async processing
    this.processJobAsync(jobId);

    return jobId;
  }

  /**
   * Retrieves the current status of a background job
   * @param jobId - Unique identifier of the job
   * @returns Promise resolving to current job status
   */
  async getJobStatus(jobId: string): Promise<JobStatus> {
    const job = this.jobQueue.get(jobId);
    if (!job) {
      throw new Error(`Job with ID ${jobId} not found`);
    }
    return { ...job }; // Return a copy to prevent external modification
  }

  /**
   * Generates a unique job ID
   * @returns Unique job identifier
   */
  private generateJobId(): string {
    this.jobCounter++;
    const timestamp = Date.now();
    return `job_${timestamp}_${this.jobCounter}`;
  }

  /**
   * Processes a job asynchronously using setTimeout to simulate async processing
   * @param jobId - ID of the job to process
   */
  private processJobAsync(jobId: string): void {
    // Simulate async processing with setTimeout
    setTimeout(async () => {
      try {
        await this.processJob(jobId);
      } catch (error) {
        this.logger.error(`Error processing job ${jobId}:`, error);
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        await this.updateJobStatus(jobId, 'failed', undefined, errorMessage);
      }
    }, 0); // Use 0 to ensure it's processed in the next tick
  }

  /**
   * Processes a job based on its type
   * @param jobId - ID of the job to process
   */
  private async processJob(jobId: string): Promise<void> {
    const job = this.jobQueue.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found in queue`);
    }

    this.logger.log(`Starting processing of job ${jobId} (type: ${job.type})`);
    await this.updateJobStatus(jobId, 'processing');

    // Simulate processing time based on job type
    const processingTime = this.getProcessingTime(job.type);

    await new Promise(resolve => setTimeout(resolve, processingTime));

    // Simulate job processing logic based on type
    const result = await this.executeJobLogic(job);

    await this.updateJobStatus(jobId, 'completed', result);
    this.logger.log(`Job ${jobId} completed successfully`);
  }

  /**
   * Updates the status of a job
   * @param jobId - ID of the job to update
   * @param status - New status
   * @param result - Result data (for completed jobs)
   * @param error - Error message (for failed jobs)
   */
  private async updateJobStatus(
    jobId: string,
    status: JobStatus['status'],
    result?: any,
    error?: string,
  ): Promise<void> {
    const job = this.jobQueue.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found in queue`);
    }

    job.status = status;
    job.updatedAt = new Date();

    if (result !== undefined) {
      job.result = result;
    }

    if (error) {
      job.error = error;
    }

    if (status === 'completed' || status === 'failed') {
      job.completedAt = new Date();
    }

    this.jobQueue.set(jobId, job);
  }

  /**
   * Gets processing time based on job type (simulation)
   * @param jobType - Type of job
   * @returns Processing time in milliseconds
   */
  private getProcessingTime(jobType: string): number {
    const processingTimes: Record<string, number> = {
      notification: 100,
      payment_processing: 500,
      report_generation: 1000,
      data_sync: 300,
      email_send: 200,
      default: 250,
    };

    return processingTimes[jobType] ?? 250; // Default fallback
  }

  /**
   * Executes job-specific logic based on job type
   * @param job - Job to execute
   * @returns Result of job execution
   */
  private async executeJobLogic(job: JobStatus): Promise<any> {
    switch (job.type) {
      case 'notification':
        return this.processNotificationJob(job.payload);
      case 'payment_processing':
        return this.processPaymentJob(job.payload);
      case 'report_generation':
        return this.processReportJob(job.payload);
      case 'data_sync':
        return this.processDataSyncJob(job.payload);
      case 'email_send':
        return this.processEmailJob(job.payload);
      default:
        return this.processGenericJob(job.payload);
    }
  }

  /**
   * Processes notification jobs
   */
  private async processNotificationJob(payload: any): Promise<any> {
    return {
      type: 'notification',
      message: 'Notification sent successfully',
      recipient: payload?.recipient || 'unknown',
      timestamp: new Date(),
    };
  }

  /**
   * Processes payment jobs
   */
  private async processPaymentJob(payload: any): Promise<any> {
    return {
      type: 'payment_processing',
      transactionId: `txn_${Date.now()}`,
      amount: payload?.amount || 0,
      status: 'processed',
      timestamp: new Date(),
    };
  }

  /**
   * Processes report generation jobs
   */
  private async processReportJob(payload: any): Promise<any> {
    return {
      type: 'report_generation',
      reportId: `rpt_${Date.now()}`,
      reportType: payload?.reportType || 'general',
      recordCount: Math.floor(Math.random() * 1000) + 1,
      timestamp: new Date(),
    };
  }

  /**
   * Processes data sync jobs
   */
  private async processDataSyncJob(payload: any): Promise<any> {
    return {
      type: 'data_sync',
      syncId: `sync_${Date.now()}`,
      recordsSynced: Math.floor(Math.random() * 500) + 1,
      source: payload?.source || 'unknown',
      timestamp: new Date(),
    };
  }

  /**
   * Processes email jobs
   */
  private async processEmailJob(payload: any): Promise<any> {
    return {
      type: 'email_send',
      messageId: `msg_${Date.now()}`,
      recipient: payload?.recipient || 'unknown',
      subject: payload?.subject || 'No subject',
      timestamp: new Date(),
    };
  }

  /**
   * Processes generic jobs
   */
  private async processGenericJob(payload: any): Promise<any> {
    return {
      type: 'generic',
      processed: true,
      payload,
      timestamp: new Date(),
    };
  }

  /**
   * Gets all jobs (for debugging/monitoring purposes)
   * @returns Array of all jobs in the queue
   */
  getAllJobs(): JobStatus[] {
    return Array.from(this.jobQueue.values());
  }

  /**
   * Clears all completed and failed jobs from the queue
   * @returns Number of jobs cleared
   */
  clearCompletedJobs(): number {
    let clearedCount = 0;
    for (const [jobId, job] of this.jobQueue.entries()) {
      if (job.status === 'completed' || job.status === 'failed') {
        this.jobQueue.delete(jobId);
        clearedCount++;
      }
    }
    this.logger.log(`Cleared ${clearedCount} completed/failed jobs from queue`);
    return clearedCount;
  }

  /**
   * Gets queue statistics
   * @returns Queue statistics
   */
  getQueueStats(): {
    total: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
  } {
    const jobs = Array.from(this.jobQueue.values());
    return {
      total: jobs.length,
      queued: jobs.filter(j => j.status === 'queued').length,
      processing: jobs.filter(j => j.status === 'processing').length,
      completed: jobs.filter(j => j.status === 'completed').length,
      failed: jobs.filter(j => j.status === 'failed').length,
    };
  }
}
