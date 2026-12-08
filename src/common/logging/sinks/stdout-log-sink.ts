import type { LogSink } from '../log-sink.js';

/** Writes JSON lines to the process output Nest and containers read. */
export class StdoutLogSink implements LogSink {
  write(chunk: string): void {
    process.stdout.write(chunk);
  }

  async close(): Promise<void> {}
}
