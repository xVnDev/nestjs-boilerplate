import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileLogSink } from './file-log-sink.js';

describe('FileLogSink', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nestjs-log-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('creates the directory and appends JSON lines', async () => {
    const path = join(directory, 'nested', 'app.log');
    const sink = new FileLogSink(path);

    sink.write('{"message":"first"}\n');
    sink.write('{"message":"second"}\n');
    await sink.close();

    expect(await readFile(path, 'utf8')).toBe(
      '{"message":"first"}\n{"message":"second"}\n',
    );
  });
});
