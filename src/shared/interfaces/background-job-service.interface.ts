import { JobStatus } from './job-status.interface';

/**
 * Interface for background job service that simulates SQS-style message publishing
 * Provides async job processing capabilities for long-running operations
 */
export interface IBackgroundJobService {
  /**
   * Publishes a job to the background processing queue
   * @param jobType - Type of job to process
   * @param payload - Job data payload
   * @returns Promise resolving to unique job ID for tracking
   */
  publishJob(jobType: string, payload: any): Promise<string>;

  /**
   * Retrieves the current status of a background job
   * @param jobId - Unique identifier of the job
   * @returns Promise resolving to current job status
   */
  getJobStatus(jobId: string): Promise<JobStatus>;
}
