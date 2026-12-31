---
name: stick-3d
description: Build film scenes as light 3D sets inside the composition - painted 16:9 backgrounds, cut-out AI pictures standing in depth, vehicles, roads, houses, city, prehistoric camp, trees, fire, crashes, and drawn stick people with faces, talking and walking - with a camera that moves freely through them. Fast to export, nothing to pay, the same characters in every shot. Use for the look "Stick people in 3D", for cut-paper or painted worlds that need depth, and for any shot where the camera should travel or a machine should be shown working.
---

# Light 3D sets

Three.js draws the set in the page, so it is seekable, editable and exported by the graphics card. Blender stays better for one glossy hero shot; this is for whole films.

## Start

1. The tool use_3d_kit puts `three.min.js` and `stage3d.js` into the film's `lib/` (without it, copy them from [lib](lib)). Both are plain scripts; load them in that order. No other 3D library, no CDN.
2. Read [examples/index.html](examples/index.html): six shots, two places, one stage. Take its structure, not its story.
3. One canvas for the whole film. Put places far apart on x (0, 400, 800) and cut between them with the camera. Text, captions and labels are normal HTML above the canvas.

The root needs `data-width`, `data-height` and `data-duration`; 1080x1920 works as well as 1920x1080.

## The strongest look: made pictures standing in a set

Have a 16:9 background and the things made as pictures (one style line for all), run cut_out on the things, then:

```js
const S = Stage3D;
const set = S.create({ canvas, sky: "dusk" });          // day, dusk, night
set.backdrop({ src: "assets/valley.png", ground: "#6f7f3a" }); // ground: the colour at the picture's foot
set.add(S.picture({ src: "assets/hut-cut.png", width: 968, height: 819, tall: 3.1 }), [-3, 0, -2]);
```

`width` and `height` are the numbers cut_out returns, `tall` is metres. Place things at different depths (z from 2 to -12): a slow camera move does the rest. Fire, lamps, rocks and shadows from the kit tie the pictures to the ground. With a backdrop the camera looks towards -z.

A cut-out person cannot move limbs. For acting use `S.person`, or have two or three poses made and swap `visible` between them.

## What is in the kit

- Worlds: `set.road({ lanes })`, `set.land({ kind: "pine" | "round", color, trees, clear })`, `set.sky(a, b, mix)` inside `play` for a changing hour.
- Things: `vehicle({ kind: "car" | "pickup" | "van", color, name, plate })`, `house`, `building`, `hut`, `tree`, `rock`, `fire`, `lampPost`, `cone`, `arrowBoard`, `cushion`, `burst` (sparks, dust), `sign(text, w, h)`, `flare`.
- Anything else: build it from `box`, `tube`, `bar(from, to)`, `slab(sidePoints, width)`, `group`, with `paint(color)` and `glow(color, power)`. `slab` makes a boat, plane, sofa or machine from its side view. Give a thing that moves a `pose({...})` that sets everything from its arguments. Write each as its own file `lib/<thing>.js` (`window.makeSubmarine = (S) => ...`, returning the group), look at it alone from two sides before using it, and put it on the shelf with shelf_keep when it is good.
- People: `person({ hair: messy|spiky|long|grey|none, hat: helmet|cap|crown, clothes: shirt|vest|suit|fur|plain, color, tall, beard })`, then in `play`: `who.pose({ t, pose: stand|drive|shout|point|shrug|hold|sleep, walk: steps, eyes: open|wide|angry|sad|tired|closed|happy, look: [x, y], mouth: smile|flat|sad|o|shout|teeth, talk: S.talking(t), tilt, flip })`. In a vehicle: make them with `bust: true` and call `car.sit(who)`.
- Time: `S.during(t, from, to, "soft" | "out" | "in" | "hit" | "line")` gives 0 to 1.

Shots: `{ at, from: { eye, to, fov }, till, ease, shake, play(t, s, p) }`. `from` may be a function of time to follow a moving car. Units are metres, y is up, vehicles face +x.

## Rules

- `play` sets every moving part of its shot from `t`, never adds to what was there: frames are drawn in any order. Never `Math.random` or the clock; use `S.seeded(n)`.
- A character keeps the same hair, clothes and colour through the whole film. Make each once and use it in every shot.
- Every 2 to 4 seconds a new shot: wide to place it, close for the face, a detail for how a thing works. Keep the camera moving slowly inside a shot. Let faces react half a second after the event.
- Faces must be seen: look at every shot with a person; a pillar, wheel or roof must not cover the eyes. Move the camera, not the person.
- One light source tells the story: fire, headlights, a window. Night is blue, not black.
- Invent the characters and colours for this film. Never copy a known channel's figures.
- Cost: under about 60 trees, 6 lamps with light and 2 vehicles near the camera. Look at the slowest shot once before the final export.
- Characters played for laughs never stand for real victims.
