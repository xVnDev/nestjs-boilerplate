import { describe, expect, it, vi } from 'vitest';
import { ForgotPasswordUseCase } from '/Users/vn.chemgio/WebstormProjects/nestjs-ddd/src/modules/auth/use-cases/forgot-password.use-case.js';

describe('min', () => {
  it('enqueue only', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = { issue: vi.fn().mockResolvedValue('token-1'), consume: vi.fn() } as any;
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    const result = await useCase.execute({ dto: { email: 'A@B.com ' } });
    console.log('RESULT', result);
    console.log('enqueue calls', queue.enqueue.mock.calls.length);
  });
});
