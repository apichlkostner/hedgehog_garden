// How a frame gets onto the canvas: at high quality with light that spreads around whatever is brighter than white, such as lamps, fireflies
// and the glitter on the water. A device that is too slow for this gets a simpler picture.
import {
  type Camera,
  HalfFloatType,
  NeutralToneMapping,
  type Scene,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** Milliseconds per frame, on average over so many frames, above which the picture becomes simpler. The page draws one every 33 at best. */
const TOO_SLOW = 52;
const FRAMES = 90;
/** On a very slow device so many frames would take minutes. There fewer are enough, once they have taken this long. */
const FEW = 8;
const LONG = 8000;
/** Frames at the start, while materials and models are still being made, or milliseconds if they are over sooner. */
const WARM_UP = 20;
const WARM_UP_TIME = 5000;
/** A single frame longer than this was a pause of the page, for example an open window. Several in a row are a slow device. */
const PAUSE = 600;

/** Notices when a device is too slow. Only while the page has the focus: without it fewer frames are drawn on purpose (pace.ts). */
export class Pace {
  private last = 0;
  private warmed = 0;
  private warmedFor = 0;
  private sum = 0;
  private count = 0;
  /** Whether the frame before was as long as a pause. */
  private paused = false;

  /** `now` in milliseconds. Whether the frames have come too slowly for a while. */
  tooSlow(now: number, focused: boolean): boolean {
    const before = this.last;
    const took = now - before;
    this.last = now;
    const long = took > PAUSE;
    const pause = long && !this.paused;
    this.paused = long && focused;
    if (!focused || pause || !before) {
      this.sum = this.count = 0;
      return false;
    }
    if (this.warmed < WARM_UP && this.warmedFor < WARM_UP_TIME) {
      this.warmed++;
      this.warmedFor += took;
      return false;
    }
    this.sum += took;
    this.count++;
    if (this.count < FRAMES && (this.count < FEW || this.sum < LONG)) return false;
    const slow = this.sum / this.count > TOO_SLOW;
    this.sum = this.count = 0;
    return slow;
  }
}

export class Picture {
  private composer: EffectComposer | null;

  constructor(
    private gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
  ) {
    gl.toneMapping = NeutralToneMapping; // leaves the colours of the drawings as they are, and only tames what is brighter than white
    const composer = (this.composer = new EffectComposer(
      gl,
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }),
    ));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.35, 0.45, 1.05));
    composer.addPass(new OutputPass());
  }

  /** From now on without the light that spreads. */
  simplify(): void {
    for (const pass of this.composer?.passes ?? []) pass.dispose(); // the composer frees only its own memory
    this.composer?.dispose();
    this.composer = null;
  }

  resize(width: number, height: number, ratio: number): void {
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(width, height);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
  }

  draw(scene: Scene, camera: Camera): void {
    this.gl.info.reset();
    if (this.composer) this.composer.render();
    else this.gl.render(scene, camera);
  }
}
