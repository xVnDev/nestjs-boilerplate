import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { finished } from 'node:stream/promises';
import type { LogSink } from '../log-sink.js';

/** Appends JSON lines to a file, creating its directory when needed. */
export class FileLogSink implements LogSink {
  private readonly stream: WriteStream;

  constructor(path: string) {
    const target = resolve(path);
    mkdirSync(dirname(target), { recursive: true });
    this.stream = createWriteStream(target, { flags: 'a' });
  }

  write(chunk: string): void {
    this.stream.write(chunk);
  }

  async close(): Promise<void> {
    this.stream.end();
    await finished(this.stream);
  }
}
