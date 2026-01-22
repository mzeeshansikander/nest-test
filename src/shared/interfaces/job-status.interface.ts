/**
 * Interface representing the status and metadata of a background job
 * Used for tracking job lifecycle and providing status updates
 */
export interface JobStatus {
  /** Unique identifier for the job */
  id: string;

  /** Type of job being processed */
  type: string;

  /** Current status of the job */
  status: 'queued' | 'processing' | 'completed' | 'failed';

  /** Original job payload data */
  payload: any;

  /** Result data when job completes successfully */
  result?: any;

  /** Error message when job fails */
  error?: string;

  /** Timestamp when job was created */
  createdAt: Date;

  /** Timestamp when job was last updated */
  updatedAt: Date;

  /** Timestamp when job completed (success or failure) */
  completedAt?: Date;
}
