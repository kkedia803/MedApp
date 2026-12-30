import { strings } from '@/i18n';
/** Opens the app's join screen (the `medapp` scheme is set in app.json). */
export function inviteLink(code: string): string {
  return `medapp://group/join?code=${encodeURIComponent(code)}`;
}

/** Many chat apps do not make `medapp://` links tappable, so the code is there too. */
export function inviteMessage(groupName: string, code: string): string {
  return strings().invite.message(groupName, inviteLink(code), code);
}

/** Accepts a code, or a pasted invite link or message containing one. */
export function extractCode(input: string): string {
  const inLink = /medapp:\/\/group\/join\?code=([0-9a-z-]+)/i.exec(input);
  // A code copied as it is shown has spaces between its groups of letters.
  return (inLink ? inLink[1] : input.replace(/\s+/g, '')).trim();
}
