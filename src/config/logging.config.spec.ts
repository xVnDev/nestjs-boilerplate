import { loggingConfig, type LoggingConfig } from './logging.config.js';

const loadConfig = () => loggingConfig() as LoggingConfig;

const originalEnv = process.env;

const envKeys = [
  'LOG_LEVEL',
  'LOG_SINKS',
  'LOG_FILE_PATH',
  'LOG_SEARCH_NODE',
  'LOG_SEARCH_INDEX',
  'LOG_SEARCH_USERNAME',
  'LOG_SEARCH_PASSWORD',
  'LOG_SEARCH_API_KEY',
  'LOG_SEARCH_FLUSH_BYTES',
  'LOG_SEARCH_FLUSH_INTERVAL_MS',
  'LOG_SEARCH_MAX_BUFFER_BYTES',
] as const;

describe('loggingConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to JSON logs on stdout', () => {
    expect(loadConfig()).toEqual({
      level: 'info',
      sinks: ['stdout'],
      file: { path: 'logs/app.log' },
      search: {
        node: 'http://localhost:9200',
        index: 'app-logs',
        username: undefined,
        password: undefined,
        apiKey: undefined,
        flushBytes: 1000,
        flushIntervalMs: 5000,
        maxBufferBytes: 5_000_000,
      },
    });
  });

  it('splits the enabled sinks and trims them', () => {
    process.env.LOG_SINKS = 'stdout, file, search';

    expect(loadConfig().sinks).toEqual(['stdout', 'file', 'search']);
  });

  it('reads every value from the environment', () => {
    process.env.LOG_LEVEL = 'debug';
    process.env.LOG_SINKS = 'file,search';
    process.env.LOG_FILE_PATH = '/var/log/acme/app.log';
    process.env.LOG_SEARCH_NODE = 'https://search.test:9200/';
    process.env.LOG_SEARCH_INDEX = 'acme-logs';
    process.env.LOG_SEARCH_USERNAME = 'elastic';
    process.env.LOG_SEARCH_PASSWORD = 'secret';
    process.env.LOG_SEARCH_API_KEY = 'api-key';
    process.env.LOG_SEARCH_FLUSH_BYTES = '2048';
    process.env.LOG_SEARCH_FLUSH_INTERVAL_MS = '1500';
    process.env.LOG_SEARCH_MAX_BUFFER_BYTES = '4096';

    expect(loadConfig()).toEqual({
      level: 'debug',
      sinks: ['file', 'search'],
      file: { path: '/var/log/acme/app.log' },
      search: {
        node: 'https://search.test:9200',
        index: 'acme-logs',
        username: 'elastic',
        password: 'secret',
        apiKey: 'api-key',
        flushBytes: 2048,
        flushIntervalMs: 1500,
        maxBufferBytes: 4096,
      },
    });
  });

  it.each(['verbose', 'nonsense'])('rejects the invalid level %s', (level) => {
    process.env.LOG_LEVEL = level;

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an unknown sink', () => {
    process.env.LOG_SINKS = 'stdout,logstash';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an invalid search node', () => {
    process.env.LOG_SEARCH_NODE = 'not-a-url';

    expect(() => loadConfig()).toThrow();
  });
});
