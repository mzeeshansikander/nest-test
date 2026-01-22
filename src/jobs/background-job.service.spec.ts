import { Test, TestingModule } from '@nestjs/testing';
import { BackgroundJobService } from './background-job.service';
import { JobStatus } from '../shared/interfaces';

describe('BackgroundJobService', () => {
  let service: BackgroundJobService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BackgroundJobService],
    }).compile();

    service = module.get<BackgroundJobService>(BackgroundJobService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('publishJob', () => {
    it('should publish a job and return a job ID', async () => {
      const jobType = 'notification';
      const payload = { message: 'Test notification' };

      const jobId = await service.publishJob(jobType, payload);

      expect(jobId).toBeDefined();
      expect(typeof jobId).toBe('string');
      expect(jobId).toMatch(/^job_\d+_\d+$/);
    });

    it('should create a job with correct initial status', async () => {
      const jobType = 'payment_processing';
      const payload = { amount: 100 };

      const jobId = await service.publishJob(jobType, payload);
      const jobStatus = await service.getJobStatus(jobId);

      expect(jobStatus.id).toBe(jobId);
      expect(jobStatus.type).toBe(jobType);
      expect(jobStatus.status).toBe('queued');
      expect(jobStatus.payload).toEqual(payload);
      expect(jobStatus.createdAt).toBeInstanceOf(Date);
      expect(jobStatus.updatedAt).toBeInstanceOf(Date);
      expect(jobStatus.result).toBeUndefined();
      expect(jobStatus.error).toBeUndefined();
      expect(jobStatus.completedAt).toBeUndefined();
    });

    it('should generate unique job IDs for multiple jobs', async () => {
      const jobId1 = await service.publishJob('test', { data: 1 });
      const jobId2 = await service.publishJob('test', { data: 2 });
      const jobId3 = await service.publishJob('test', { data: 3 });

      expect(jobId1).not.toBe(jobId2);
      expect(jobId2).not.toBe(jobId3);
      expect(jobId1).not.toBe(jobId3);
    });
  });

  describe('getJobStatus', () => {
    it('should return job status for existing job', async () => {
      const jobType = 'data_sync';
      const payload = { source: 'database' };

      const jobId = await service.publishJob(jobType, payload);
      const jobStatus = await service.getJobStatus(jobId);

      expect(jobStatus).toBeDefined();
      expect(jobStatus.id).toBe(jobId);
      expect(jobStatus.type).toBe(jobType);
      expect(jobStatus.payload).toEqual(payload);
    });

    it('should throw error for non-existent job', async () => {
      const nonExistentJobId = 'job_999999_999';

      await expect(service.getJobStatus(nonExistentJobId)).rejects.toThrow(
        `Job with ID ${nonExistentJobId} not found`,
      );
    });

    it('should return a copy of job status to prevent external modification', async () => {
      const jobId = await service.publishJob('test', { data: 'test' });
      const jobStatus1 = await service.getJobStatus(jobId);
      const jobStatus2 = await service.getJobStatus(jobId);

      expect(jobStatus1).not.toBe(jobStatus2); // Different object references
      expect(jobStatus1).toEqual(jobStatus2); // Same content
    });
  });

  describe('job processing', () => {
    it('should process notification jobs correctly', async () => {
      const payload = { recipient: 'user@example.com', message: 'Test' };
      const jobId = await service.publishJob('notification', payload);

      // Wait for job to complete
      await new Promise(resolve => setTimeout(resolve, 150));

      const jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('completed');
      expect(jobStatus.result).toBeDefined();
      expect(jobStatus.result.type).toBe('notification');
      expect(jobStatus.result.recipient).toBe(payload.recipient);
      expect(jobStatus.completedAt).toBeInstanceOf(Date);
    });

    it('should process payment jobs correctly', async () => {
      const payload = { amount: 250.5 };
      const jobId = await service.publishJob('payment_processing', payload);

      // Wait for job to complete
      await new Promise(resolve => setTimeout(resolve, 600));

      const jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('completed');
      expect(jobStatus.result).toBeDefined();
      expect(jobStatus.result.type).toBe('payment_processing');
      expect(jobStatus.result.amount).toBe(payload.amount);
      expect(jobStatus.result.transactionId).toMatch(/^txn_\d+$/);
    });

    it('should process generic jobs correctly', async () => {
      const payload = { customData: 'test data' };
      const jobId = await service.publishJob('unknown_type', payload);

      // Wait for job to complete
      await new Promise(resolve => setTimeout(resolve, 300));

      const jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('completed');
      expect(jobStatus.result).toBeDefined();
      expect(jobStatus.result.type).toBe('generic');
      expect(jobStatus.result.payload).toEqual(payload);
    });

    it('should update job status from queued to processing to completed', async () => {
      const jobId = await service.publishJob('report_generation', {
        reportType: 'sales',
      });

      // Check initial status
      let jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('queued');

      // Wait a bit and check if it's processing
      await new Promise(resolve => setTimeout(resolve, 50));
      jobStatus = await service.getJobStatus(jobId);
      expect(['queued', 'processing']).toContain(jobStatus.status);

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 1100));
      jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('completed');
      expect(jobStatus.completedAt).toBeInstanceOf(Date);
    });
  });

  describe('queue management', () => {
    it('should track multiple jobs correctly', async () => {
      const jobId1 = await service.publishJob('notification', { msg: '1' });
      const jobId2 = await service.publishJob('payment_processing', {
        amount: 100,
      });
      const jobId3 = await service.publishJob('email_send', {
        to: 'test@example.com',
      });

      const allJobs = service.getAllJobs();
      expect(allJobs).toHaveLength(3);

      const jobIds = allJobs.map(job => job.id);
      expect(jobIds).toContain(jobId1);
      expect(jobIds).toContain(jobId2);
      expect(jobIds).toContain(jobId3);
    });

    it('should provide accurate queue statistics', async () => {
      // Start with empty queue
      let stats = service.getQueueStats();
      expect(stats.total).toBe(0);

      // Add some jobs
      await service.publishJob('notification', { msg: '1' });
      await service.publishJob('payment_processing', { amount: 100 });

      stats = service.getQueueStats();
      expect(stats.total).toBe(2);
      expect(stats.queued).toBeGreaterThanOrEqual(0);
      expect(stats.processing).toBeGreaterThanOrEqual(0);
      expect(stats.completed).toBeGreaterThanOrEqual(0);
      expect(stats.failed).toBe(0);
    });

    it('should clear completed jobs', async () => {
      // Add and complete some jobs
      await service.publishJob('notification', { msg: '1' });
      await service.publishJob('notification', { msg: '2' });

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 200));

      const initialCount = service.getAllJobs().length;
      const clearedCount = service.clearCompletedJobs();

      expect(clearedCount).toBeGreaterThan(0);
      expect(service.getAllJobs().length).toBeLessThan(initialCount);
    });
  });

  describe('error handling', () => {
    it('should handle job processing errors gracefully', async () => {
      // Mock a processing error by overriding the private method
      const originalExecuteJobLogic = (service as any).executeJobLogic;
      (service as any).executeJobLogic = jest
        .fn()
        .mockRejectedValue(new Error('Processing failed'));

      const jobId = await service.publishJob('test', { data: 'test' });

      // Wait for processing to complete
      await new Promise(resolve => setTimeout(resolve, 300));

      const jobStatus = await service.getJobStatus(jobId);
      expect(jobStatus.status).toBe('failed');
      expect(jobStatus.error).toBe('Processing failed');
      expect(jobStatus.completedAt).toBeInstanceOf(Date);

      // Restore original method
      (service as any).executeJobLogic = originalExecuteJobLogic;
    });
  });

  describe('edge cases', () => {
    it('should handle empty payload', async () => {
      const jobId = await service.publishJob('notification', null);
      const jobStatus = await service.getJobStatus(jobId);

      expect(jobStatus.payload).toBeNull();
      expect(jobStatus.status).toBe('queued');
    });

    it('should handle undefined payload', async () => {
      const jobId = await service.publishJob('notification', undefined);
      const jobStatus = await service.getJobStatus(jobId);

      expect(jobStatus.payload).toBeUndefined();
      expect(jobStatus.status).toBe('queued');
    });

    it('should handle complex payload objects', async () => {
      const complexPayload = {
        nested: {
          data: {
            array: [1, 2, 3],
            boolean: true,
            null_value: null,
          },
        },
        date: new Date(),
        function: () => 'test', // Functions won't be preserved but shouldn't break
      };

      const jobId = await service.publishJob('data_sync', complexPayload);
      const jobStatus = await service.getJobStatus(jobId);

      expect(jobStatus.payload.nested.data.array).toEqual([1, 2, 3]);
      expect(jobStatus.payload.nested.data.boolean).toBe(true);
      expect(jobStatus.payload.nested.data.null_value).toBeNull();
    });
  });
});
