// The change between the flat view and the one in three dimensions, with stand-ins for both.
import { beforeEach, expect, it, vi } from 'vitest';

/** What goes wrong with the view in three dimensions. */
let trouble: 'connection' | 'webgl' | null = null;
const stored = new Map<string, string>();

class FakeView {
  dirty = false;
  snowed = false;
  debug = null;
  draw = vi.fn();
  clearSparkles = vi.fn();
  prepare = vi.fn(async () => {});
}
const flat = new FakeView();
const solid = new FakeView();

const fakeCanvas = () => ({ hidden: false, after: vi.fn(), remove: vi.fn() }) as unknown as HTMLCanvasElement;

beforeEach(() => {
  vi.resetModules();
  trouble = null;
  stored.clear();
  vi.stubGlobal('document', { createElement: fakeCanvas });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => stored.set(k, v),
    removeItem: (k: string) => stored.delete(k),
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.doMock('../src/art/render', () => ({
    Renderer: function () {
      return flat;
    },
  }));
  vi.doMock('../src/art3d/view3d', () => {
    if (trouble === 'connection') throw new Error('not loaded');
    return {
      View3d: function () {
        if (trouble === 'webgl') throw new Error('no WebGL');
        return solid;
      },
    };
  });
});

async function open(remember = true) {
  const { ViewSwitch } = await import('../src/ui/view-switch');
  return new ViewSwitch(fakeCanvas(), () => {}, remember);
}

it('changes to three dimensions and back, and remembers it', async () => {
  const views = await open();
  const first = views.canvas;
  expect(views.wants3d()).toBe(false);
  expect(await views.change()).toBe(true);
  expect([views.is3d, first.hidden, views.canvas.hidden, views.dirty, views.wants3d()]).toEqual([
    true,
    true,
    false,
    true,
    true,
  ]);
  expect(await views.change()).toBe(true);
  expect([views.is3d, first.hidden, views.wants3d()]).toEqual([false, false, false]);
});

it('tells both views that the garden has changed', async () => {
  const views = await open();
  await views.change();
  flat.dirty = solid.dirty = false;
  views.dirty = true;
  expect([flat.dirty, solid.dirty]).toEqual([true, true]);
});

it('keeps the choice if only the connection failed', async () => {
  const views = await open();
  stored.set('hedgehog-garden-view', '3d');
  trouble = 'connection';
  expect(await views.change()).toBe(false);
  expect([views.is3d, views.wants3d()]).toEqual([false, true]);
});

it('forgets the choice without WebGL', async () => {
  const views = await open();
  stored.set('hedgehog-garden-view', '3d');
  trouble = 'webgl';
  expect(await views.change()).toBe(false);
  expect([views.is3d, views.wants3d()]).toEqual([false, false]);
});

it('saves nothing in the demo', async () => {
  await (await open(false)).change();
  expect(stored.size).toBe(0);
});
