---
name: blender-3d
description: Make 3D pictures and clips for a video with Blender on this computer, free and offline - rebuild an object, a machine, a room, a ship, a planet or a crime scene, cutaways, exploded views, slow camera moves. Use when a shot needs real depth, when no archive has the picture, or when the request says 3D or Blender.
---

# Blender 3D shots

Blender: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` (if it is gone, take the newest `Blender *` folder beside it).
It runs without a window, from a Python file. Never open the Blender window, and never touch a `.blend` file the person made.

## Steps

1. Copy [scripts/scene.py](scripts/scene.py) into the film as `blender/<shot>.py` and replace the part between `MODEL` and `END MODEL`. Everything else (light, camera, output) works as it is.
2. Render one still and **look at it** before any clip:
   `& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup --python-exit-code 1 -P blender/<shot>.py -- <absolute film folder>/blender/<shot>.png`
3. Fix shape, light and framing until the still is good. Then render the clip: same command, output `<absolute film folder>/assets/<shot>.mp4`.
4. Check it with `ffprobe`, then place it in the composition as a muted `<video>` like any other clip.

The output path must be absolute. `.png` gives a still, `.mp4` gives the clip.

## What to expect

- 1920x1080 with Eevee takes about half a second a frame here, plus 10 s to start. Keep a shot to 3-8 s, and set a command time limit that fits (150 frames: 5 minutes).
- Use Cycles only for a hero still: `r.engine = "CYCLES"` with 64 samples and denoising.
- Set the frame rate to the film's own.

## Look

- One clear subject, dark ground, a warm key light and a cool rim light: this suits the case-file style. Bevel hard edges, since nothing real has a perfect corner.
- Move the camera or the subject slowly, not both. No bounce, no spin for its own sake.
- Put text in the composition, not in Blender: it stays sharp and can be edited.
- Build from sources: look up real sizes, counts and proportions first, and say which parts are guessed.
- Label the shot "Reconstruction" on screen.

## Blender 5.3 traps

- The engine is `BLENDER_EEVEE`; `BLENDER_EEVEE_NEXT` is gone.
- For a clip, set `image_settings.media_type = "VIDEO"` before `file_format = "FFMPEG"`.
- No downloads: add-ons, models and HDRIs from the web stay out. Build with primitives, modifiers, curves and procedural materials.
