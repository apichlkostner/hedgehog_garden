// The privacy text needs a contact before the game may be published.
import { expect, it } from 'vitest';
import { CONTACT, EMAIL_PLACEHOLDER } from '../src/ui/contact';

it('names an email address (put yours into src/ui/contact.ts)', () => {
  expect(CONTACT.email).not.toBe(EMAIL_PLACEHOLDER);
  expect(CONTACT.email).toMatch(/^\S+@\S+\.\S+$/);
});
