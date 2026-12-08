import { SearchLogSink, type SearchLogSinkOptions } from './search-log-sink.js';

const options = (
  overrides: Partial<SearchLogSinkOptions> = {},
): SearchLogSinkOptions => ({
  node: 'http://search.test:9200',
  index: 'app-logs',
  flushBytes: 1000,
  flushIntervalMs: 60_000,
  maxBufferBytes: 1_000_000,
  ...overrides,
});

const okResponse = () =>
  new Response(JSON.stringify({ errors: false }), { status: 200 });

describe('SearchLogSink', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends a bulk batch as soon as the byte limit is reached', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
      okResponse(),
    );
    const onError = vi.fn();
    const sink = new SearchLogSink(
      options({
        username: 'elastic',
        password: 'secret',
        flushBytes: 1,
        onError,
      }),
      fetchImpl,
    );

    sink.write('{"message":"first"}\n');
    await sink.close();

    expect(onError).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('http://search.test:9200/app-logs/_bulk');
    expect(init).toMatchObject({
      method: 'POST',
      headers: {
        'content-type': 'application/x-ndjson',
        authorization: `Basic ${Buffer.from('elastic:secret').toString('base64')}`,
      },
      body: '{"index":{"_index":"app-logs"}}\n{"message":"first"}\n',
    });
  });

  it('flushes on the interval and uses an API key', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
      okResponse(),
    );
    const sink = new SearchLogSink(
      options({ apiKey: 'api-key', flushIntervalMs: 1000 }),
      fetchImpl,
    );

    sink.write('{"message":"later"}\n');
    expect(fetchImpl).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({
      headers: { authorization: 'ApiKey api-key' },
    });

    await sink.close();
  });

  it('reports a failed bulk request without throwing', async () => {
    const fetchImpl = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response('denied', { status: 403 }),
    );
    const onError = vi.fn();
    const sink = new SearchLogSink(options({ onError }), fetchImpl);

    sink.write('{"message":"first"}\n');
    await sink.close();

    expect(onError).toHaveBeenCalledWith(
      new Error('Bulk request failed with 403: denied'),
    );
  });

  it('reports indexing errors returned with a successful response', async () => {
    const fetchImpl = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(JSON.stringify({ errors: true }), { status: 200 }),
    );
    const onError = vi.fn();
    const sink = new SearchLogSink(options({ onError }), fetchImpl);

    sink.write('{"message":"first"}\n');
    await sink.close();

    expect(onError).toHaveBeenCalledWith(
      new Error('Bulk request reported indexing errors.'),
    );
  });

  it('drops a line that does not fit in the buffer', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) =>
      okResponse(),
    );
    const onError = vi.fn();
    const sink = new SearchLogSink(
      options({ maxBufferBytes: 5, onError }),
      fetchImpl,
    );

    sink.write('{"message":"too large"}\n');
    await sink.close();

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      new Error('Dropped a log line because the buffer passed 5 bytes.'),
    );
  });

  it('writes failures to stderr when no handler is configured', async () => {
    const stderr = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => {
      throw 'offline';
    });
    const sink = new SearchLogSink(options(), fetchImpl);

    sink.write('{"message":"first"}\n');
    await sink.close();

    expect(stderr).toHaveBeenCalledWith('[logging] offline\n');
  });
});
