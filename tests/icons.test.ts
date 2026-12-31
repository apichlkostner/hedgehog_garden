// The drawn icons take the place of emojis, which look different on every system.
import { describe, expect, it, vi } from 'vitest';
import { ICON_NAMES, icon } from '../src/art/icons';
import { messageHtml } from '../src/ui/message-html';
import { type Msg, msg } from '../src/model/messages';

// The real formatMsg(), in English whatever the computer's language is.
vi.hoisted(() => {
  vi.stubGlobal('navigator', { languages: ['en'] });
});

/** The text of index.html and of every source file. */
const files = import.meta.glob<string>(['../index.html', '../src/**/*.{ts,css}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

it('leaves no emoji in the page and the code', () => {
  expect(Object.keys(files).length).toBeGreaterThan(40);
  for (const [file, text] of Object.entries(files)) {
    expect(text.match(/\p{Emoji_Presentation}|\uFE0F/gu), file).toBeNull();
  }
});

it('has a drawing for every icon in index.html and style.css', () => {
  const used = [
    ...files['../index.html'].matchAll(/icon icon-(\w+)/g),
    ...files['../src/style.css'].matchAll(/--icon-(\w+)/g),
  ].map((m) => m[1]);
  expect(used).toContain('sun');
  for (const name of used) expect(ICON_NAMES).toContain(name);
});

describe('messageHtml', () => {
  it('puts an icon before the text', () => {
    expect(messageHtml(msg('visitor', { name: 'Pip' }))).toBe(`${icon('hedgehog')} Pip is back for a visit.`);
    expect(messageHtml(msg('forecast', { weather: 'dry' }))).toContain(icon('dry'));
    expect(messageHtml(msg('forecast', { weather: 'rain' }))).toContain(icon('rain'));
    expect(messageHtml(msg('quiet', {}))).not.toContain('icon');
  });

  it('shows nothing for a broken message of an imported garden', () => {
    expect(messageHtml({ key: 'nonsense', params: {} } as unknown as Msg)).toBe('');
    expect(messageHtml({ key: 'toString', params: {} } as unknown as Msg)).toBe('');
    expect(messageHtml({ key: 'litter', params: {} } as unknown as Msg)).toBe('');
  });
});
