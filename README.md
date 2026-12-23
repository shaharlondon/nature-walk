# Nature Walk – a walkable landscape of ink drawings

Open `forest.html` (one file, works offline). One is inside the landscape at once; there are no scenes to click.

- **Move:** the cursor sets the way: up walks forward, to the side walks off to that side, at the very edge one keeps turning, down steps back. Holding the button walks faster. Wheel and arrows / WASD also work.
- **Land:** forest, lake and mushroom slope follow each other without end (`phase`, `zone` in `src/main.js`), forward and sideways. The drawings mix at the borders.
- **No paper edges:** `edges.py` thins the strokes out where the sheet, or a cut, ended. No print is shown whole.
- **Ink:** each drawing prints one colour of combination #135, multiplied on the paper. No lighting.
- **Wind and shadow:** the shadow is the same drawing laid on the ground, moved by the same wind function, printed with a fourth, darker ink (`SHADE`).

## Build
    python prepare.py [folder with the first forest]
    python prepare2.py [Desktop]
    npm install && PY=<python with Pillow> ./build.sh

Python needs numpy, pillow, opencv.
