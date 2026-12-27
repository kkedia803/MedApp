import { strings } from '@/i18n';
/** Opens a chat with `phone` (international, as saved: "+…") with the text filled in. */
export function whatsAppLink(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(strings().nudge.whatsappText)}`;
}
