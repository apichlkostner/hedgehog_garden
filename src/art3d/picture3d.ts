// How a frame gets onto the canvas: at high quality with light that spreads around whatever is brighter than white, such as lamps, fireflies
// and the glitter on the water. A device that is too slow for this gets a simpler picture.
import { type Camera, HalfFloatType, NeutralToneMapping, type Scene, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** Milliseconds per frame, on average over so many frames, above which the picture becomes simpler. The page draws one every 33 at best. */
const TOO_SLOW = 52;
const FRAMES = 90;
/** Frames at the start, while materials and models are still being made, and the longest one that counts: after that, the page was paused. */
const WARM_UP = 20;
const PAUSE = 600;

/** Notices when a device is too slow. Only while the page has the focus: without it fewer frames are drawn on purpose (pace.ts). */
export class Pace {
  private last = 0;
  private sum = 0;
  private count = -WARM_UP;

  /** `now` in milliseconds. Whether the frames have come too slowly for a while. */
  tooSlow(now: number, focused: boolean): boolean {
    const took = now - this.last;
    this.last = now;
    if (!focused || took > PAUSE) { this.sum = 0; this.count = Math.min(0, this.count); return false; }
    if (++this.count <= 0) return false;
    this.sum += took;
    if (this.count < FRAMES) return false;
    const slow = this.sum / this.count > TOO_SLOW;
    this.sum = this.count = 0;
    return slow;
  }
}

export class Picture {
  private composer: EffectComposer | null;

  constructor(private gl: WebGLRenderer, scene: Scene, camera: Camera) {
    gl.toneMapping = NeutralToneMapping; // leaves the colours of the drawings as they are, and only tames what is brighter than white
    const composer = this.composer = new EffectComposer(gl, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.35, 0.45, 1.05));
    composer.addPass(new OutputPass());
  }

  /** From now on without the light that spreads. */
  simplify(): void { this.composer?.dispose(); this.composer = null; }

  resize(width: number, height: number, ratio: number): void {
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(width, height);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
  }

  draw(scene: Scene, camera: Camera): void {
    this.gl.info.reset();
    if (this.composer) this.composer.render(); else this.gl.render(scene, camera);
  }
}
