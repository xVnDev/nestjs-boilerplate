/**
 * @file Narrow resilience executor port for wrapping outbound operations.
 */

export interface ResilienceExecutor {
  execute<T>(operation: () => Promise<T>, key: string): Promise<T>;
}

export type ResilienceExecutorPort = ResilienceExecutor;
