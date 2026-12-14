import { FileTemplateEngine } from '@nestjs/mail';

const engine = new FileTemplateEngine({ dir: import.meta.dirname });

const locales = [
  ['en', 'Account notices', 'Security note:'],
  ['vi', 'Thông báo tài khoản', 'Lưu ý bảo mật:'],
  ['pl', 'Powiadomienia o koncie', 'Uwaga o bezpieczeństwie:'],
] as const;

describe('mail partials', () => {
  it.each(locales)(
    'renders the %s header and footer into the text layout',
    async (locale, header, _note) => {
      const { html, text } = await engine.render('layout', {}, { locale });

      expect(html).toContain(header);
      expect(html).toContain('email__footer');
      expect(text).toContain(`nestjs-boilerplate - ${header}`);
      expect(text).not.toContain('<');
      expect(text).toMatchSnapshot();
    },
  );

  it.each(locales)(
    'renders the %s security note in HTML and text',
    async (locale, _header, note) => {
      const { html, text } = await engine.render(
        'partials/security-note',
        {},
        { locale },
      );

      expect(html).toContain(note);
      expect(html).toContain('email__security-note');
      expect(text).toContain(note);
      expect(text).not.toContain('<');
      expect({ html, text }).toMatchSnapshot();
    },
  );
});
