declare global {
  function describe(name: string, fn: () => void): void;
  function it(name: string, fn: () => Promise<void> | void): void;
  function beforeEach(fn: () => Promise<void> | void): void;
  function afterEach(fn: () => Promise<void> | void): void;
}

export {};
