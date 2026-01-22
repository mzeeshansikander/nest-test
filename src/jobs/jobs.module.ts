import { Module } from '@nestjs/common';
import { BackgroundJobService } from './background-job.service';

/**
 * JobsModule provides background job processing capabilities
 * Exports BackgroundJobService for use by other modules
 */
@Module({
  providers: [BackgroundJobService],
  exports: [BackgroundJobService],
})
export class JobsModule {}
