// The privacy text needs a contact before the game may be published, and Three.js and the fonts their licences.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CONTACT, EMAIL_PLACEHOLDER } from '../src/ui/contact';

it('names an email address (put yours into src/ui/contact.ts)', () => {
  expect(CONTACT.email).not.toBe(EMAIL_PLACEHOLDER);
  expect(CONTACT.email).toMatch(/^\S+@\S+\.\S+$/);
});

it.each([
  ['three', 'three'],
  ['nunito', '@fontsource-variable/nunito'],
  ['fredoka', '@fontsource-variable/fredoka'],
  ['caveat', '@fontsource-variable/caveat'],
])('comes with the licence of the installed %s (copy it to public/)', (name, packageName) => {
  expect(readFileSync(`public/${name}-licence.txt`, 'utf8')).toBe(
    readFileSync(`node_modules/${packageName}/LICENSE`, 'utf8'),
  );
});
