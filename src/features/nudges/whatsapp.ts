/** Never names a medicine or a person: the draft leaves the app. */
export const WHATSAPP_TEXT = 'Could you check MedApp when you have a moment?';

/** Opens a chat with `phone` (international, as saved: "+…") with the text filled in. */
export function whatsAppLink(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(WHATSAPP_TEXT)}`;
}
