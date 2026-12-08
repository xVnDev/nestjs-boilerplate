/** A destination that receives one serialized JSON log line at a time. */
export interface LogSink {
  write(chunk: string): void;
  close(): Promise<void>;
}
