import { FanoutLogStream } from './fanout-log-stream.js';

describe('FanoutLogStream', () => {
  it('forwards each line to every sink', async () => {
    const first = { write: vi.fn(), close: vi.fn(async () => {}) };
    const second = { write: vi.fn(), close: vi.fn(async () => {}) };
    const stream = new FanoutLogStream([first, second]);

    stream.write('{"message":"hello"}\n');
    await stream.close();

    expect(first.write).toHaveBeenCalledWith('{"message":"hello"}\n');
    expect(second.write).toHaveBeenCalledWith('{"message":"hello"}\n');
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).toHaveBeenCalledOnce();
  });

  it('emits the error of a failing sink', async () => {
    const stream = new FanoutLogStream([
      {
        write: () => {
          throw new Error('sink failed');
        },
        close: vi.fn(async () => {}),
      },
    ]);

    const error = await new Promise<Error>((resolve) => {
      stream.once('error', resolve);
      stream.write('{"message":"hello"}\n');
    });

    expect(error.message).toBe('sink failed');
  });
});
