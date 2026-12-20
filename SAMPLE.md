# Media and test fixtures

## README screenshots

The [light](docs/images/goref-3d-light.jpg) and [dark](docs/images/goref-3d-dark.jpg) screenshots show two Sketchfab models under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The camera angles and lighting were adjusted in GoRef. The repository contains only the rendered screenshots of these models. Neither the source models nor the editable demonstration board are distributed.

- [Japanese Restaurant “Inakaya”](https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596) by [Jellepostma](https://sketchfab.com/Jellepostma)
- [Stylized Anime Female Head](https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2) by [Rodesqa](https://sketchfab.com/rodesqa)

The [light](docs/images/goref-light.jpg) and [dark](docs/images/goref-dark.jpg) coastal boards use the test media described below.

## Test fixtures

These fixtures are for tests and documentation. They are not bundled with the app or the installer.

- [tests/fixture.mjs](tests/fixture.mjs) builds a camera from geometric primitives with Three.js. Run `node tests/fixture.mjs` to generate `GoRef-35.glb` and `GoRef-35.goref` in the directory above the repository. The 3D tests do not require the Sketchfab models.
- [tests/audio.mjs](tests/audio.mjs) synthesizes eight seconds of 24 kHz mono PCM audio. The test board pairs it with the coastal images and selects roughly seconds two through six. After a desktop build, run `node tests/native.mjs --audio` to generate `../Audio.goref`, then `node tests/native.mjs --reopen-audio` to verify the saved file in a fresh test session.
- The WebP files in [tests/media](tests/media/) are crops from two original AI-generated contact sheets. The 12-second `surf.mp4` is a slow zoom out from the wave image.

<details>
<summary>Original image prompts</summary>

Create a single high resolution 3:2 landscape contact sheet of four stunning cinematic stills for a visual development reference board, as a strict grid of 2 columns by 2 rows of equal sized 3:2 landscape images. Absolutely edge to edge bleed touching at exact midpoint with NO gutters, NO lines, NO borders or text. Each image is an independent photo. Masterfully art directed, award-winning analog 70mm science fiction cinematography with subtle grain, atmospheric perspective and beautiful highlights, realistic details. The theme is a remote brutalist research station on an Icelandic coastline, muted deep petrol blue-green and ash charcoal with ivory mist, glowing vermilion orange accents. Top left: iconic ultra wide establishing shot, at right a HUGE elevated cantilevered pale raw concrete minimalist monumental rectangular building with one narrow glowing warm bright orange horizontal window slit perched on a very dark sheer volcanic cliff over turbulent teal ocean, on left you see distant mountainous coast fading into luminous cloudy overcast ivory sky, tiny orange raincoat traveler on black cliff facing the building. Strong sense of scale. Top right: directly overhead intimate aerial pure textural abstract shot of a dark rich teal ocean wave breaking with frothy lace white turbulent water diagonally across a charcoal black sand beach. Bottom left: medium close-up architectural photograph looking up at massive angular raw warm grey brutalist concrete walls, with a vivid bright burnt orange wall and black triangular shadows cut by sunlight, ultra graphic geometry, beautiful texture. Bottom right: ethereal pale desaturated misty blue landscape photograph of jagged sea stacks protruding from calm misty silver slate water with hazy mountains of many layers in the background and tiny flying birds, tranquil negative space, dreamy, poetic. No lettering whatsoever.

A 3:2 landscape diptych comprised of exactly two separate vertical 3:4 cinematic photographic stills, side by side equal width, both bleeding to the edge, touching at exact center, absolutely no gap, no border, no lettering. High production value speculative cinema about ocean field research. Left half: powerful medium close-up portrait of a single solitary expedition researcher SEEN FROM BEHIND in a vivid safety vermilion-orange waterproof technical shell hooded jacket, large hood UP covering the head completely, dark technical black harness and equipment straps with detailed stitching and small black radio, slight profile facing left, in the rain with a misty blue-grey cold ocean and pale silvery blurred sky behind, portrait framed from waist to head, person centered in left image with full hood in shot. Right half: wide architectural photo, full height of a tall mysterious monolithic angular concrete lighthouse tower standing on a black rocky Icelandic coastal hill, antenna and a single glowing small red-orange beacon light, pale foggy sky, windy dark gray teal sea. Beautiful muted teal, charcoal, ivory and orange color grade, elegant minimalist compositions, intricate tactile textures, subtle 35mm film grain, atmospheric, awe inspiring. No text or graphic overlays.

</details>
