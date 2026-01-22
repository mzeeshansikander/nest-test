/**
 * Jest setup file for property-based testing configuration
 * This file is executed before each test file
 */

// Configure fast-check for property-based testing
import fc from 'fast-check';

// Set global configuration for property-based tests
beforeAll(() => {
  // Configure fast-check with minimum 100 iterations as specified in design
  fc.configureGlobal({
    numRuns: 100, // Minimum iterations per property test
    verbose: true, // Enable verbose output for debugging
    seed: 42, // Fixed seed for reproducible tests (can be overridden)
  });
});

// Global test timeout for property-based tests
jest.setTimeout(10000);

// Add custom matchers or global test utilities here if needed
