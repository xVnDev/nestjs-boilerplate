import { FileTemplateEngine } from '@nestjs/mail';

const engine = new FileTemplateEngine({
  dir: import.meta.dirname,
  layout: 'layout',
});

const render = (locale: string) =>
  engine.render(
    'verify-email',
    {
      url: 'https://app.test/verify-email?token=verify',
      expiresAt: '2026-01-02T00:00:00.000Z',
      preheader: 'Confirm your email address',
      lang: locale,
    },
    { locale },
  );

describe('mail layout', () => {
  it.each([
    ['en', 'You are receiving this transactional message'],
    ['vi', 'Bạn nhận được thư giao dịch này'],
    ['pl', 'Otrzymujesz tę wiadomość transakcyjną'],
  ])('renders the %s layout', async (locale, legal) => {
    const { html } = await render(locale);

    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain('width="600"');
    expect(html).toContain('max-width: 600px');
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain(legal);
    expect(html).toContain('email__body');
    expect(html).not.toContain('{{');
    expect(html).not.toContain('<img');
    expect(html).toMatchSnapshot();
  });
});
