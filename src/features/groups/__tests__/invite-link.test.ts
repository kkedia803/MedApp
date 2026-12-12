import { extractCode, inviteLink, inviteMessage } from '../invite-link';

it('links to the join screen with the code', () => {
  expect(inviteLink('abc123')).toBe('medapp://group/join?code=abc123');
});

it('puts the group, link and code in the message', () => {
  const message = inviteMessage('Fern family', 'abc123');

  expect(message).toContain('"Fern family"');
  expect(message).toContain(inviteLink('abc123'));
  expect(message).toContain('enter this code: abc123');
});

it.each([
  ['  abc123 ', 'abc123'],
  ['medapp://group/join?code=abc123', 'abc123'],
  [inviteMessage('Fern family', 'abc123'), 'abc123'],
  ['', ''],
])('finds the code in "%s"', (input, code) => {
  expect(extractCode(input)).toBe(code);
});
