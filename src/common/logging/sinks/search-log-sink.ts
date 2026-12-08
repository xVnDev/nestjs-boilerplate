import type { LogSink } from '../log-sink.js';

export interface SearchLogSinkOptions {
  node: string;
  index: string;
  username?: string;
  password?: string;
  apiKey?: string;
  flushBytes: number;
  flushIntervalMs: number;
  maxBufferBytes: number;
  onError?: (error: Error) => void;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const reportToStderr = (error: Error): void => {
  process.stderr.write(`[logging] ${error.message}\n`);
};

/**
 * Buffers JSON lines and ships them to the `_bulk` API shared by Elasticsearch
 * and OpenSearch. A failed batch is reported and dropped so logging never takes
 * the application down.
 */
export class SearchLogSink implements LogSink {
  private buffer: string[] = [];
  private bufferedBytes = 0;
  private flushChain: Promise<void> = Promise.resolve();
  private readonly timer: NodeJS.Timeout;

  constructor(
    private readonly options: SearchLogSinkOptions,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.timer = setInterval(
      () => void this.flush(),
      this.options.flushIntervalMs,
    );
    this.timer.unref();
  }

  write(chunk: string): void {
    const size = Buffer.byteLength(chunk);
    if (this.bufferedBytes + size > this.options.maxBufferBytes) {
      this.report(
        new Error(
          `Dropped a log line because the buffer passed ${this.options.maxBufferBytes} bytes.`,
        ),
      );
      return;
    }

    this.buffer.push(chunk);
    this.bufferedBytes += size;

    if (this.bufferedBytes >= this.options.flushBytes) {
      void this.flush();
    }
  }

  flush(): Promise<void> {
    this.flushChain = this.flushChain.then(() => this.send());
    return this.flushChain;
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }

  private async send(): Promise<void> {
    if (this.buffer.length === 0) return;

    const lines = this.buffer;
    this.buffer = [];
    this.bufferedBytes = 0;

    const action = `${JSON.stringify({ index: { _index: this.options.index } })}\n`;
    const body = lines.map((line) => `${action}${line.trimEnd()}\n`).join('');

    try {
      const response = await this.fetchImpl(this.url(), {
        method: 'POST',
        headers: this.headers(),
        body,
      });

      if (!response.ok) {
        throw new Error(
          `Bulk request failed with ${response.status}: ${await response.text()}`,
        );
      }

      const result = (await response.json()) as { errors?: boolean };
      if (result.errors) {
        throw new Error('Bulk request reported indexing errors.');
      }
    } catch (error) {
      this.report(error);
    }
  }

  private url(): string {
    return `${this.options.node}/${encodeURIComponent(this.options.index)}/_bulk`;
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      'content-type': 'application/x-ndjson',
    };

    if (this.options.apiKey) {
      headers.authorization = `ApiKey ${this.options.apiKey}`;
    } else if (this.options.username) {
      const credentials = Buffer.from(
        `${this.options.username}:${this.options.password ?? ''}`,
      ).toString('base64');
      headers.authorization = `Basic ${credentials}`;
    }

    return headers;
  }

  private report(error: unknown): void {
    const normalized =
      error instanceof Error ? error : new Error(String(error));
    (this.options.onError ?? reportToStderr)(normalized);
  }
}
