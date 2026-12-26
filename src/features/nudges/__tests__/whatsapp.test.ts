import { en } from '@/i18n/en';
import { whatsAppLink } from '../whatsapp';

it('links to the saved number with the generic message filled in', () => {
  expect(whatsAppLink('+919000000001')).toBe(
    'https://wa.me/919000000001?text=Could%20you%20check%20MedApp%20when%20you%20have%20a%20moment%3F',
  );
  expect(new URL(whatsAppLink('+10000000002')).searchParams.get('text')).toBe(en.nudge.whatsappText);
});
