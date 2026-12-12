/** Opens the app's join screen (the `medapp` scheme is set in app.json). */
export function inviteLink(code: string): string {
  return `medapp://group/join?code=${encodeURIComponent(code)}`;
}

/** Many chat apps do not make `medapp://` links tappable, so the code is there too. */
export function inviteMessage(groupName: string, code: string): string {
  return [
    `Join "${groupName}" on MedApp.`,
    `Open this link on your phone: ${inviteLink(code)}`,
    `Or in MedApp go to Group, tap Join group and enter this code: ${code}`,
  ].join('\n');
}

/** Accepts a code, or a pasted invite link or message containing one. */
export function extractCode(input: string): string {
  const inLink = /medapp:\/\/group\/join\?code=([0-9a-z-]+)/i.exec(input);
  return (inLink ? inLink[1] : input).trim();
}
