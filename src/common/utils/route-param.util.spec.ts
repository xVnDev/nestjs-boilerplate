import type { ExecutionContext } from '@nestjs/common';
import { routeParam } from './route-param.util.js';

describe('routeParam', () => {
  it('reads the named route parameter', () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ params: { id: 'user' } }),
      }),
    } as unknown as ExecutionContext;

    expect(routeParam('id')(context)).toEqual(['user']);
  });
});
