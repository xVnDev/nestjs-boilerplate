import { describe, expect, it } from 'vitest';
import { AlertMessage } from './alert-message.js';

describe('AlertMessage', () => {
  it('normalizes fields', () => {
    const msg = new AlertMessage({
      severity: 'warning',
      title: '  Hi  ',
      body: '  Body  ',
      target: '  t  ',
    });
    expect(msg).toMatchObject({
      severity: 'warning',
      title: 'Hi',
      body: 'Body',
      target: 't',
    });
  });

  it('rejects invalid severity', () => {
    expect(
      () =>
        new AlertMessage({ severity: 'nope' as any, title: 'T', body: 'B' }),
    ).toThrow('Invalid alert severity');
  });

  it('rejects missing title/body', () => {
    expect(
      () => new AlertMessage({ severity: 'info', title: ' ', body: 'B' }),
    ).toThrow('Alert title is required');
    expect(
      () => new AlertMessage({ severity: 'info', title: 'T', body: '   ' }),
    ).toThrow('Alert body is required');
  });

  it('omits empty target', () => {
    const msg = new AlertMessage({
      severity: 'info',
      title: 'T',
      body: 'B',
      target: '   ',
    });
    expect(msg.target).toBeUndefined();
  });
});
