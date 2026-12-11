import type { ExecutionContext } from '@nestjs/common';

/**
 * Reads one route parameter for `@Can()`. The guard runs it before pipes, so
 * it sees the raw string the transport delivered.
 */
export const routeParam = (name: string) => {
  return (context: ExecutionContext): readonly [string] => {
    const request = context
      .switchToHttp()
      .getRequest<{ params: Record<string, string> }>();

    return [request.params[name]];
  };
};
