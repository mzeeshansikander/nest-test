import { Module, Global } from '@nestjs/common';
import { ValidationService } from './services/validation.service';
import { FormattingService } from './services/formatting.service';
import { LoggingService } from './services/logging.service';

/**
 * SharedModule provides common services and utilities to all other modules
 * This module is marked as Global to make its providers available throughout the application
 */
@Global()
@Module({
  providers: [ValidationService, FormattingService, LoggingService],
  exports: [ValidationService, FormattingService, LoggingService],
})
export class SharedModule {}
