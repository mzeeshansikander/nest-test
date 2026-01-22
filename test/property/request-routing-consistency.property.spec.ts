/**
 * Property-based tests for Request Routing Consistency
 * Simplified example demonstrating routing validation
 */

import fc from 'fast-check';
import { Test, TestingModule } from '@nestjs/testing';
import { AIOrchestrator } from '../../src/orchestrator/orchestrator.service';
import { AgentRegistry } from '../../src/agents/registry/agent-registry.service';
import { SharedModule } from '../../src/shared/shared.module';
import { JobsModule } from '../../src/jobs/jobs.module';
import { AgentsModule } from '../../src/agents/agents.module';

describe('Property: Request Routing Consistency', () => {
  let orchestrator: AIOrchestrator;
  let registry: AgentRegistry;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [SharedModule, JobsModule, AgentsModule],
      providers: [AIOrchestrator],
    }).compile();

    orchestrator = module.get<AIOrchestrator>(AIOrchestrator);
    registry = module.get<AgentRegistry>(AgentRegistry);
  });

  const requestTypeArb = fc.oneof(
    fc.constant('schedule_appointment'),
    fc.constant('process_payment'),
    fc.constant('handle_inquiry'),
    fc.constant('unknown_request'),
  );

  it('Property: Supported request types always route to an agent', () => {
    fc.assert(
      fc.property(requestTypeArb, (requestType: string) => {
        const isSupported = orchestrator.isRequestTypeSupported(requestType);
        const agentType = orchestrator.getAgentTypeForRequest(requestType);

        if (isSupported) {
          expect(agentType).toBeDefined();
          expect(typeof agentType).toBe('string');
        } else {
          expect(agentType).toBeUndefined();
        }
      }),
    );
  });

  it('Property: Registry and orchestrator have consistent view of supported types', () => {
    fc.assert(
      fc.property(requestTypeArb, (requestType: string) => {
        const orchestratorSupports =
          orchestrator.isRequestTypeSupported(requestType);
        const registrySupports = registry.isRequestTypeSupported(requestType);

        expect(orchestratorSupports).toBe(registrySupports);
      }),
    );
  });
});
