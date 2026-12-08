import { Writable } from 'node:stream';
import type { LogSink } from './log-sink.js';

/** Forwards every serialized log line to all configured sinks. */
export class FanoutLogStream extends Writable {
  constructor(private readonly sinks: readonly LogSink[]) {
    super();
  }

  override _write(
    chunk: Buffer | string,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    const line = chunk.toString();
    try {
      for (const sink of this.sinks) sink.write(line);
      callback();
    } catch (error) {
      callback(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async close(): Promise<void> {
    await Promise.all(this.sinks.map((sink) => sink.close()));
  }
}
