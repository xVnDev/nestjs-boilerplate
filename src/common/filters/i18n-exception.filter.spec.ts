import type { ArgumentsHost } from '@nestjs/common';
import { HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { I18nContext, I18nModule } from '@nestjs/i18n';
import { i18nOptions } from '../../config/i18n.config.js';
import { ErrorCode } from '../constants/error-codes.js';
import { I18nExceptionFilter } from './i18n-exception.filter.js';

/** The response the filter writes to, with its assertions. */
interface Host {
  host: ArgumentsHost;
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
}

function hostFor(requestId?: string): Host {
  const json = vi.fn();
  const status = vi.fn().mockReturnThis();
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ requestId }),
      getResponse: () => ({ status, json }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

const translated: readonly [number, string, string][] = [
  [HttpStatus.BAD_REQUEST, ErrorCode.badRequest, 'Không thể xử lý yêu cầu'],
  [
    HttpStatus.UNAUTHORIZED,
    ErrorCode.unauthorized,
    'Hãy đăng nhập để tiếp tục',
  ],
  [
    HttpStatus.FORBIDDEN,
    ErrorCode.forbidden,
    'Bạn không có quyền thực hiện thao tác này',
  ],
  [HttpStatus.NOT_FOUND, ErrorCode.notFound, 'Không tìm thấy tài nguyên'],
  [
    HttpStatus.CONFLICT,
    ErrorCode.conflict,
    'Yêu cầu xung đột với trạng thái hiện tại',
  ],
  [
    HttpStatus.TOO_MANY_REQUESTS,
    ErrorCode.rateLimited,
    'Quá nhiều yêu cầu, vui lòng thử lại sau',
  ],
];

describe('I18nExceptionFilter', () => {
  let filter: I18nExceptionFilter;
  let context: I18nContext;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions())],
      providers: [I18nExceptionFilter],
    }).compile();

    filter = moduleRef.get(I18nExceptionFilter);
    context = moduleRef.get(I18nContext);
  });

  it.each(translated)(
    'answers status %i with code %s and a translated message',
    (status, errorCode, message) => {
      const { host, status: reply, json } = hostFor('request-1');

      context.run('vi', () =>
        filter.catch(new HttpException('English detail', status), host),
      );

      expect(reply).toHaveBeenCalledWith(status);
      expect(json).toHaveBeenCalledWith({
        statusCode: status,
        errorCode,
        message,
        requestId: 'request-1',
      });
    },
  );

  it('answers in the language of another request', () => {
    const { host, json } = hostFor('request-2');

    context.run('en', () =>
      filter.catch(new HttpException('hidden', HttpStatus.NOT_FOUND), host),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'The resource was not found' }),
    );
  });

  it('translates a catalog key the exception names', () => {
    const { host, json } = hostFor('request-3');

    context.run('pl', () =>
      filter.catch(
        new HttpException('errors.http.409', HttpStatus.CONFLICT),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: ErrorCode.conflict,
        message: 'Żądanie jest sprzeczne z bieżącym stanem',
      }),
    );
  });

  it('translates a key an object body carries', () => {
    const { host, json } = hostFor('request-3b');

    context.run('vi', () =>
      filter.catch(
        new HttpException({ message: 'errors.http.403' }, HttpStatus.FORBIDDEN),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: ErrorCode.forbidden,
        message: 'Bạn không có quyền thực hiện thao tác này',
      }),
    );
  });

  it('answers the status message for an object body that names no key', () => {
    const { host, json } = hostFor('request-3c');

    context.run('en', () =>
      filter.catch(
        new HttpException(
          { message: 'An English sentence' },
          HttpStatus.BAD_REQUEST,
        ),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: ErrorCode.badRequest,
        message: 'The request could not be understood',
      }),
    );
  });

  it('keeps the envelope the validation pipe built', () => {
    const { host, json } = hostFor('request-4');
    const details = [{ field: 'email', code: 'validation.email.invalid' }];

    context.run('vi', () =>
      filter.catch(
        new HttpException(
          {
            statusCode: HttpStatus.BAD_REQUEST,
            errorCode: ErrorCode.validationFailed,
            message: 'Yêu cầu không hợp lệ',
            details,
          },
          HttpStatus.BAD_REQUEST,
        ),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith({
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.validationFailed,
      message: 'Yêu cầu không hợp lệ',
      details,
      requestId: 'request-4',
    });
  });

  it('leaves out anything that is not a detail list', () => {
    const { host, json } = hostFor('request-5');

    context.run('en', () =>
      filter.catch(
        new HttpException(
          {
            errorCode: ErrorCode.conflict,
            message: 'Kept',
            details: 'nope',
          },
          HttpStatus.CONFLICT,
        ),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith({
      statusCode: HttpStatus.CONFLICT,
      errorCode: ErrorCode.conflict,
      message: 'Kept',
      requestId: 'request-5',
    });
  });

  it('answers a status without a catalog entry with the generic message', () => {
    const { host, json } = hostFor('request-6');

    context.run('en', () =>
      filter.catch(new HttpException('short and stout', 418), host),
    );

    expect(json).toHaveBeenCalledWith({
      statusCode: 418,
      errorCode: 'http_418',
      message: 'The request failed',
      requestId: 'request-6',
    });
  });

  it('answers the default code of a server error', () => {
    const { host, json } = hostFor('request-7');

    context.run('en', () =>
      filter.catch(
        new HttpException('boom', HttpStatus.INTERNAL_SERVER_ERROR),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: ErrorCode.internalError,
        message: 'Something went wrong on our side',
      }),
    );
  });

  it('ignores the message list Nest builds for some exceptions', () => {
    const { host, json } = hostFor('request-8');

    context.run('en', () =>
      filter.catch(
        new HttpException(
          {
            message: ['email must be an email', 'password is too short'],
            error: 'Bad Request',
            statusCode: HttpStatus.BAD_REQUEST,
          },
          HttpStatus.BAD_REQUEST,
        ),
        host,
      ),
    );

    expect(json).toHaveBeenCalledWith({
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.badRequest,
      message: 'The request could not be understood',
      requestId: 'request-8',
    });
  });

  it('answers an empty request id when the middleware did not run', () => {
    const { host, json } = hostFor();

    context.run('en', () =>
      filter.catch(new HttpException('gone', HttpStatus.NOT_FOUND), host),
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: '' }),
    );
  });
});
