// The privacy text needs a contact before the game may be published, and Three.js its licence.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CONTACT, EMAIL_PLACEHOLDER } from '../src/ui/contact';

it('names an email address (put yours into src/ui/contact.ts)', () => {
  expect(CONTACT.email).not.toBe(EMAIL_PLACEHOLDER);
  expect(CONTACT.email).toMatch(/^\S+@\S+\.\S+$/);
});

it('comes with the licence of the installed Three.js (copy it to public/three-licence.txt)', () => {
  expect(readFileSync('public/three-licence.txt', 'utf8')).toBe(readFileSync('node_modules/three/LICENSE', 'utf8'));
});
