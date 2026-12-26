---
name: check-visuals
description: Look at the game in a browser with screenshots of the demo mode. Use after any change to drawing, layout or styles, or to see a certain situation (night, month, weather, accident, family, winter).
---

# Checking how the game looks

1. The dev server must run on port 5173. If it doesn't, start `npm run dev` in the background, and stop only a server you started.
2. Choose a demo URL from *Demo mode* in `README.md`. The picture is the same on every load, so take one before and one after the change.
3. Take the screenshot (quote the URL):

   ```bash
   mkdir -p ~/hedgehog-shots
   chromium --headless --disable-gpu --window-size=1400,850 --virtual-time-budget=3000 \
     --screenshot="$HOME/hedgehog-shots/night.png" 'http://localhost:5173/?demo&night=0.4'
   ```

4. Look at the image, and delete the folder at the end.

- On the PC, Chromium is a snap and can't write to `/tmp`; hence the folder in the home directory.
- `requestAnimationFrame` doesn't advance in headless mode, so a running night can't be captured. Use `&night=`.
- For details, add `--force-device-scale-factor=2` and crop with `magick in.png -crop WxH+X+Y +repage out.png`. But judge at game size,
  where a hedgehog is about 45 px long: finer detail turns into noise. Items stay calmer than the hedgehogs, so that these stand out.
- Sounds can't be judged this way. After a change to `synth.ts`, ask the user to listen at `/sounds.html`.
