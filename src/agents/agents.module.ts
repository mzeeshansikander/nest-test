import { Module } from '@nestjs/common';
import { SharedModule } from '../shared/shared.module';
import { JobsModule } from '../jobs/jobs.module';

// Import all agent implementations
import { SchedulingAgent } from './scheduling/scheduling.agent';
import { BillingAgent } from './billing/billing.agent';
import { FrontOfficeAgent } from './front-office/front-office.agent';

// Import the agent registry
import { AgentRegistry } from './registry/agent-registry.service';

/**
 * Agents Module
 * Provides all AI agents and the agent registry service
 * Handles agent registration and management
 */
@Module({
  imports: [
    SharedModule, // For shared services like validation, logging, formatting
    JobsModule, // For background job processing
  ],
  providers: [
    // Agent Registry Service
    AgentRegistry,

    // All AI Agent implementations
    SchedulingAgent,
    BillingAgent,
    FrontOfficeAgent,
  ],
  exports: [
    // Export the registry for use by orchestrator
    AgentRegistry,

    // Export individual agents if needed
    SchedulingAgent,
    BillingAgent,
    FrontOfficeAgent,
  ],
})
export class AgentsModule {}
