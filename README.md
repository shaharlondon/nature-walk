# Nature Walk – a walkable landscape of ink drawings

[![A walk through the forest, the lake, the rain slope and the night](docs/walk.webp)](docs/walk.mp4)

An endless walk through drawings by Shahar London, in black ink and nothing else. Every line on the screen is drawn by code, from strokes traced out of ink drawings and prints; there is no picture inside the page.

| | |
|---|---|
| ![The forest](docs/forest.webp) | ![The lake](docs/lake.webp) |
| ![The slope in the rain](docs/slope.webp) | ![The night, with a falling star](docs/night.webp) |

Open `bw.html` (one file, works offline). One is inside the landscape at once; there are no scenes to click. The [film of the walk](docs/walk.mp4) runs for 28 seconds.

- **Move:** the walk never stops. The cursor only sets the way: to the side turns off to that side, at the very edge one keeps turning, up and down lift and lower the gaze. When the cursor rests or leaves the window one goes on in the same direction. Holding the button walks faster; wheel and arrows / WASD change pace and turn.
- **Land:** forest, lake and mushroom slope (and, in `bw.html`, the night) follow each other without end (`phase`, `zone` in `src/main.js`), forward and sideways. The drawings mix at the borders.
- **No paper edges:** `edges.py` thins the strokes out where the sheet, or a cut, ended. No print is shown whole.
- **Ink** (`forest.html`): each drawing prints one colour of combination #135, multiplied on the paper. No lighting.
- **Wind and shadow:** the shadow is the same drawing laid on the ground, moved by the same wind function, printed with a fourth, darker ink (`SHADE`).

## Versions
- `forest.html`: three colours. `ink.html`: black, white and grey.
- In the ink version (`BRUSH=1`, `brush.py`) masses are cut with strokes made of separate hairs instead of noise, the greys of the dry brush in the sheets are kept, and inks go dry with distance.
- There the ground is a grey surface of broad strokes that follow the hills (`ground.py`), the lake and the sky are bare paper, so the horizon is where the two meet.

- `bw.html`: only black ink on transparent, and only code: no picture is inside it or loaded by it. The scans and photos (two of them in `ref/`) were a reference: `vectors.py` traced every stroke once into closed curves (`src/vectors.js`), and the page fills them when it opens (`plate`). Water is her two bands of strokes from the lake sheet, laid flat and still; the page places and bends them and lets their ink swell into masses. Between and around them lie single brush strokes traced from her horse print, turning together along the water (`current`). The short dashes behind the pines of the slope are falling rain, a layer of its own behind every tree (`rain`). Water plants stand on the banks and in the shallows, each with its reflection cut by the ripples (`reeds`); they are put together in `vectors.py` from her own brush strokes, in the way the plants of her railway print grow. They wind up in a soft zigzag, and a slow wave runs through them. After the slope comes a fourth landscape, the night (`nightSky`), by a clean cut from one frame to the next. Ground and sky are black, with a few fine white lines on the ground; trees keep their own black, and only the light on them shows. In the sky are her four planets, white stars, and falling stars, each drawing after it one of the trails of fire from her painting, straightened in `vectors.py` and bent along the path of the star. There is no colour. The cursor is a white dot (`DOT`, `glide`), always white: it glides after the hand, and the view follows it. Hills, forest floor and grass have no drawing behind them; they are computed the way Shahar draws them: strokes that run down from the ridge, black tongues of shade with bare paper between, short blades in rows. A tone is made of strokes that begin, swell and run out; solid black, broken strokes and paper each get large areas, without outlines; shadows run away from one low sun.

## Build
    BRUSH=1 python prepare.py; BRUSH=1 python prepare2.py; python ground.py; ./build.sh ink     (ink version)

    python prepare.py [folder with the first forest]
    python prepare2.py [Desktop]
    npm install && PY=<python with Pillow> ./build.sh

Python needs numpy, pillow, opencv.

### Keeping the black version smooth

The sheet is drawn at 1.5 pixels per point (1.4 on a slow machine) and its edges are hardened in the last pass (`ink`). The ground is two layers, because its two kinds of strokes in one program take five times as long. The hill map is made in strips over 12 frames, ahead of the walk (`renewRelief`). Blades, water strokes and water plants are sent only for what lies in front (`inFront`).
