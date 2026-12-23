# Nature Walk – a walkable landscape of ink drawings

[![A walk through the forest, the lake, the rain slope and the night](docs/walk.webp)](docs/walk.mp4)

An endless walk through drawings by Shahar London, in black ink and nothing else. Every line on the screen is drawn by code, from strokes traced out of ink drawings and prints; there is no picture inside the page.

| | |
|---|---|
| ![The forest](docs/forest.webp) | ![The lake](docs/lake.webp) |
| ![The slope in the rain](docs/slope.webp) | ![The night, with a falling star](docs/night.webp) |

**[Walk in it in the browser](https://shaharlondon.github.io/nature-walk/)**, or open `bw.html`, one file that works offline. One is inside the landscape at once; there are no scenes to click. The [film of the walk](docs/walk.mp4) runs for 28 seconds.

## From the forest to the screen

### 1. Photographs

It starts outdoors, with three places that Shahar photographed: a birch forest, a lake under mountains, and a mossy slope with mushrooms.

### 2. Ink, by hand

Each photograph was printed and taken apart by hand into three layers, on tracing paper, with a brush and black ink. Every layer is a decision about what is line, what is mass and what stays paper.

<p>
<img src="docs/process/table-1.webp" width="32%" alt="First layer of the forest, wet ink on tracing paper, taped to a cutting mat">
<img src="docs/process/table-2.webp" width="32%" alt="Second layer: trunks and shadows">
<img src="docs/process/table-3.webp" width="32%" alt="Third layer: foliage dabbed with ink">
</p>

### 3. A landscape to walk in

The strokes were traced into vectors and became a space: trunks stand, shadows lie on the ground and run away from one low sun, water stays flat, and the wind moves all of it together.

#### The forest

<p>
<img src="docs/process/forest-photo.webp" height="230" alt="The forest: the photograph">
<img src="docs/forest.webp" height="230" alt="The forest: in the walk">
</p>
<p>
<img src="docs/process/forest-ink-1.webp" width="32%" alt="Ink layer 1: strokes of the ground and the crowns">
<img src="docs/process/forest-ink-2.webp" width="32%" alt="Ink layer 2: trunks and shadows">
<img src="docs/process/forest-ink-3.webp" width="32%" alt="Ink layer 3: foliage">
</p>

#### The lake

<p>
<img src="docs/process/lake-photo.webp" height="230" alt="The lake: the photograph">
<img src="docs/lake.webp" height="230" alt="The lake: in the walk">
</p>
<p>
<img src="docs/process/lake-ink-1.webp" width="32%" alt="Ink layer 1: sky and water">
<img src="docs/process/lake-ink-2.webp" width="32%" alt="Ink layer 2: grass">
<img src="docs/process/lake-ink-3.webp" width="32%" alt="Ink layer 3: mountains and stones">
</p>

#### The slope

<p>
<img src="docs/process/slope-photo.webp" height="230" alt="The slope: the photograph">
<img src="docs/slope.webp" height="230" alt="The slope: in the walk">
</p>
<p>
<img src="docs/process/slope-ink-1.webp" width="32%" alt="Ink layer 1: moss, bark and needles">
<img src="docs/process/slope-ink-2.webp" width="32%" alt="Ink layer 2: branches and trunks">
<img src="docs/process/slope-ink-3.webp" width="32%" alt="Ink layer 3: the mass of the hill">
</p>

#### The night, and the plants in the water

Two earlier works from Shahar's studies opened the way to the rest. The trails of fire in the first became the tails of the falling stars; the way the plants grow in the second gave the water plants their build.

<p>
<img src="ref/night.jpg" height="300" alt="Earlier work: a night sky over a spiral of fire">
<img src="docs/night.webp" height="300" alt="The night in the walk, with a falling star">
</p>
<p>
<img src="ref/plants.webp" height="300" alt="Earlier work: plants beside a railway">
<img src="docs/lake.webp" height="300" alt="Water plants in the walk">
</p>

The nine ink layers are in [`drawings/`](drawings) as they were scanned: black and white TIFF, 762 dpi, up to 40,852 pixels wide.

## How it works

- **Move:** the walk never stops. The cursor only sets the way: to the side turns off to that side, at the very edge one keeps turning, up and down lift and lower the gaze. When the cursor rests or leaves the window one goes on in the same direction. Holding the button walks faster; wheel and arrows / WASD change pace and turn.
- **Land:** forest, lake and mushroom slope (and, in `bw.html`, the night) follow each other without end (`phase`, `zone` in `src/main.js`), forward and sideways. The drawings mix at the borders.
- **No paper edges:** `edges.py` thins the strokes out where the sheet, or a cut, ended. No print is shown whole.
- **Ink** (`forest.html`): each drawing prints one colour of combination #135, multiplied on the paper. No lighting.
- **Wind and shadow:** the shadow is the same drawing laid on the ground, moved by the same wind function, printed with a fourth, darker ink (`SHADE`).

## Versions
- `forest.html`: three colours. `ink.html`: black, white and grey.
- In the ink version (`BRUSH=1`, `brush.py`) masses are cut with strokes made of separate hairs instead of noise, the greys of the dry brush in the sheets are kept, and inks go dry with distance.
- There the ground is a grey surface of broad strokes that follow the hills (`ground.py`), the lake and the sky are bare paper, so the horizon is where the two meet.

- `bw.html`: only black ink on transparent, and only code: no picture is inside it or loaded by it. The scans and photos (in `drawings/` and `ref/`) were a reference: `vectors.py` traced every stroke once into closed curves (`src/vectors.js`), and the page fills them when it opens (`plate`). Water is her two bands of strokes from the lake sheet, laid flat and still; the page places and bends them and lets their ink swell into masses. Between and around them lie single brush strokes traced from her horse print, turning together along the water (`current`). The short dashes behind the pines of the slope are falling rain, a layer of its own behind every tree (`rain`). Water plants stand on the banks and in the shallows, each with its reflection cut by the ripples (`reeds`); they are put together in `vectors.py` from her own brush strokes, in the way the plants of her railway print grow. They wind up in a soft zigzag, and a slow wave runs through them. After the slope comes a fourth landscape, the night (`nightSky`), by a clean cut from one frame to the next. Ground and sky are black, with a few fine white lines on the ground; trees keep their own black, and only the light on them shows. In the sky are her four planets, white stars, and falling stars, each drawing after it one of the trails of fire from her painting, straightened in `vectors.py` and bent along the path of the star. There is no colour. The cursor is a white dot (`DOT`, `glide`), always white: it glides after the hand, and the view follows it. Hills, forest floor and grass have no drawing behind them; they are computed the way Shahar draws them: strokes that run down from the ridge, black tongues of shade with bare paper between, short blades in rows. A tone is made of strokes that begin, swell and run out; solid black, broken strokes and paper each get large areas, without outlines; shadows run away from one low sun.

## Build
    BRUSH=1 python prepare.py; BRUSH=1 python prepare2.py; python ground.py; ./build.sh ink     (ink version)

    python prepare.py [folder with the first forest]
    python prepare2.py [Desktop]
    npm install && PY=<python with Pillow> ./build.sh

Python needs numpy, pillow, opencv.

### Keeping the black version smooth

The sheet is drawn at 1.5 pixels per point (1.4 on a slow machine) and its edges are hardened in the last pass (`ink`). The ground is two layers, because its two kinds of strokes in one program take five times as long. The hill map is made in strips over 12 frames, ahead of the walk (`renewRelief`). Blades, water strokes and water plants are sent only for what lies in front (`inFront`).
