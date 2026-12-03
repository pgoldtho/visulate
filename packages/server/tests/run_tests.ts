/// <reference path="./test_runner.d.ts" />
/**
 * Self-contained Test Runner for @visulate/server
 * Supports test filtering via CLI args (e.g. --grep "Accounting|Billing|Payment")
 * Works identically in standard Node.js without requiring external test runners.
 */

export {};

declare global {
  function describe(name: string, fn: () => void): void;
  function it(name: string, fn: () => Promise<void> | void): void;
  function beforeEach(fn: () => Promise<void> | void): void;
  function afterEach(fn: () => Promise<void> | void): void;
}

async function runTestSuite() {
  console.log('========================================================');
  console.log('Running @visulate/server Automated Test Suite');
  console.log('========================================================\n');

  const args = process.argv.slice(2);
  let grepPattern: RegExp | null = null;
  const grepIdx = args.indexOf('--grep');
  if (grepIdx !== -1 && args[grepIdx + 1]) {
    grepPattern = new RegExp(args[grepIdx + 1], 'i');
    console.log(`[Filter] Grep filter active: /${args[grepIdx + 1]}/i\n`);
  }

  let totalTests = 0;
  let passCount = 0;
  let failCount = 0;
  let skippedCount = 0;

  // Global test registry
  const suites: Array<{
    name: string;
    tests: Array<{ name: string; fn: () => Promise<void> | void }>;
    beforeEachFn?: () => void | Promise<void>;
    afterEachFn?: () => void | Promise<void>;
  }> = [];

  let currentSuite: (typeof suites)[0] | null = null;

  (global as any).describe = (name: string, fn: () => void) => {
    const suite = { name, tests: [], beforeEachFn: undefined, afterEachFn: undefined };
    suites.push(suite);
    currentSuite = suite;
    fn();
    currentSuite = null;
  };

  (global as any).it = (name: string, fn: () => Promise<void> | void) => {
    if (currentSuite) {
      currentSuite.tests.push({ name, fn });
    }
  };

  (global as any).beforeEach = (fn: () => void | Promise<void>) => {
    if (currentSuite) {
      currentSuite.beforeEachFn = fn;
    }
  };

  (global as any).afterEach = (fn: () => void | Promise<void>) => {
    if (currentSuite) {
      currentSuite.afterEachFn = fn;
    }
  };

  // Load test modules
  require('./property.service.test');
  require('./tenancy.service.test');
  require('./contact.service.test');
  require('./navigation.service.test');
  require('./api.test');
  require('./ai_copilot.test');
  require('./accounting_engine.test');

  for (const suite of suites) {
    console.log(`\n--- ${suite.name} ---`);
    for (const test of suite.tests) {
      totalTests++;
      const fullName = `${suite.name} ${test.name}`;

      if (grepPattern && !grepPattern.test(fullName)) {
        skippedCount++;
        continue;
      }

      try {
        if (suite.beforeEachFn) {
          await suite.beforeEachFn();
        }
        await test.fn();
        if (suite.afterEachFn) {
          await suite.afterEachFn();
        }
        console.log(`  [PASS] ${test.name}`);
        passCount++;
      } catch (err: any) {
        console.error(`  [FAIL] ${test.name}`);
        console.error(`         ${err.message || err}`);
        failCount++;
      }
    }
  }

  console.log('\n========================================================');
  console.log(`Test Execution Summary:`);
  console.log(`  Total:   ${totalTests}`);
  console.log(`  Passed:  ${passCount}`);
  console.log(`  Failed:  ${failCount}`);
  console.log(`  Skipped: ${skippedCount}`);
  console.log('========================================================\n');

  if (failCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
