import { NestFactory } from '@nestjs/core';
import {
  ValidationPipe,
  Logger,
  VersioningType,
  RequestMethod,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

/**
 * Bootstrap function - Application entry point
 *
 * Configures and starts the NestJS AI Orchestrator System with:
 * - Global validation pipes for request validation
 * - CORS configuration for cross-origin requests
 * - API versioning support
 * - Comprehensive logging
 * - Environment-based configuration
 * - Graceful shutdown handling
 */
async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  try {
    // Create NestJS application instance
    const app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
      cors: false, // We'll configure CORS manually for more control
    });

    // Get configuration service for environment-based settings
    const configService = app.get(ConfigService);
    const port = configService.get<number>('port', 3000);
    const nodeEnv = configService.get<string>('nodeEnv', 'development');
    const corsOrigin = configService.get<string>(
      'corsOrigin',
      'http://localhost:3000',
    );

    // Enable global validation pipe for request validation
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true, // Strip properties that don't have decorators
        forbidNonWhitelisted: true, // Throw error if non-whitelisted properties are present
        transform: true, // Automatically transform payloads to DTO instances
        transformOptions: {
          enableImplicitConversion: true, // Allow implicit type conversion
        },
        disableErrorMessages: nodeEnv === 'production', // Hide detailed validation errors in production
      }),
    );

    // Configure CORS based on environment
    app.enableCors({
      origin: nodeEnv === 'production' ? corsOrigin : true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    });

    // Enable API versioning
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    // Set global prefix for all routes
    app.setGlobalPrefix('api', {
      exclude: [
        { path: 'health', method: RequestMethod.GET },
        { path: 'health/detailed', method: RequestMethod.GET },
        { path: 'health/ready', method: RequestMethod.GET },
        { path: 'health/live', method: RequestMethod.GET },
      ],
    });

    // Configure graceful shutdown
    app.enableShutdownHooks();

    // Setup Swagger/OpenAPI documentation
    if (nodeEnv !== 'production') {
      const config = new DocumentBuilder()
        .setTitle('NestJS AI Orchestrator System')
        .setVersion('1.0.0')
        .addServer('http://localhost:3000', 'Development server')
        .build();

      const document = SwaggerModule.createDocument(app, config, {
        operationIdFactory: (_controllerKey: string, methodKey: string) =>
          methodKey,
        deepScanRoutes: true,
      });

      SwaggerModule.setup('api/docs', app, document, {
        customSiteTitle: 'AI Orchestrator API Documentation',
        customfavIcon: '/favicon.ico',
        customCss: `
          .swagger-ui .topbar { display: none }
          .swagger-ui .info .title { color: #3b82f6 }
        `,
        swaggerOptions: {
          persistAuthorization: true,
          displayRequestDuration: true,
          docExpansion: 'list',
          filter: true,
          showRequestHeaders: true,
          tryItOutEnabled: true,
        },
      });

      logger.log(`📖 Swagger Documentation: http://localhost:${port}/api/docs`);
    }

    // Start the application
    await app.listen(port);

    // Log startup information
    logger.log(`NestJS AI Orchestrator System is running on port ${port}`);
    logger.log(`Environment: ${nodeEnv}`);
    logger.log(`CORS Origin: ${corsOrigin}`);
    logger.log(`API Base URL: http://localhost:${port}/api`);

    // Log available endpoints in development
    if (nodeEnv === 'development') {
      logger.log(`🤖 Orchestrator: http://localhost:${port}/api/orchestrator`);
      logger.log(`📋 Available Agents: scheduling, billing, front-office`);
    }
  } catch (error) {
    logger.error('❌ Error starting application', error);
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', reason => {
  const logger = new Logger('UnhandledRejection');
  logger.error('Unhandled Promise Rejection:', reason);
  // In production, you might want to exit the process
  // process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', error => {
  const logger = new Logger('UncaughtException');
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  const logger = new Logger('SIGTERM');
  logger.log('Received SIGTERM signal, shutting down gracefully...');
});

process.on('SIGINT', () => {
  const logger = new Logger('SIGINT');
  logger.log('Received SIGINT signal, shutting down gracefully...');
});

void bootstrap();
