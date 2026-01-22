import { Module } from '@nestjs/common';
import { AIOrchestrator } from './orchestrator.service';
import { OrchestratorController } from './orchestrator.controller';
import { AgentsModule } from '../agents/agents.module';

/**
 * Orchestrator Module - Provides AI request orchestration capabilities
 * Handles routing requests to appropriate agents and managing responses
 */
@Module({
  imports: [
    // Import agents module to access AgentRegistry
    AgentsModule,
  ],
  controllers: [OrchestratorController],
  providers: [AIOrchestrator],
  exports: [AIOrchestrator],
})
export class OrchestratorModule {}
