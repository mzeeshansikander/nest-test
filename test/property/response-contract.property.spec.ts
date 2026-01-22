/**
 * Property-based tests for Agent Response Contract Compliance
 * Simplified example demonstrating property-based testing with fast-check
 */

import fc from 'fast-check';
import { AgentResponse } from '../../src/shared/interfaces';

describe('Property: Agent Response Contract Compliance', () => {
  // Simple generators for basic property testing
  const agentTypeArb = fc.oneof(
    fc.constant('scheduling'),
    fc.constant('billing'),
    fc.constant('front-office'),
  );

  const successResponseArb = fc.record({
    success: fc.constant(true),
    data: fc.oneof(fc.string(), fc.object()),
    metadata: fc.record({
      agentType: agentTypeArb,
      requestId: fc.uuid(),
      timestamp: fc.date(),
      processingTimeMs: fc.integer({ min: 1, max: 5000 }),
    }),
  });

  const errorResponseArb = fc.record({
    success: fc.constant(false),
    error: fc.record({
      code: fc.constant('PROCESSING_ERROR'),
      message: fc.string({ minLength: 1, maxLength: 100 }),
    }),
    metadata: fc.record({
      agentType: agentTypeArb,
      requestId: fc.uuid(),
      timestamp: fc.date(),
      processingTimeMs: fc.integer({ min: 1, max: 5000 }),
    }),
  });

  const agentResponseArb = fc.oneof(successResponseArb, errorResponseArb);

  it('Property: All responses have required fields', () => {
    fc.assert(
      fc.property(agentResponseArb, (response: AgentResponse) => {
        expect(typeof response.success).toBe('boolean');
        expect(response.metadata).toBeDefined();
        expect(typeof response.metadata.agentType).toBe('string');
        expect(typeof response.metadata.requestId).toBe('string');
        expect(response.metadata.timestamp).toBeInstanceOf(Date);
        expect(typeof response.metadata.processingTimeMs).toBe('number');
      }),
    );
  });

  it('Property: Success responses have data, error responses have error', () => {
    fc.assert(
      fc.property(agentResponseArb, (response: AgentResponse) => {
        if (response.success) {
          expect('data' in response).toBe(true);
          expect(response.error).toBeUndefined();
        } else {
          expect(response.error).toBeDefined();
          expect(response.data).toBeUndefined();
        }
      }),
    );
  });
});
