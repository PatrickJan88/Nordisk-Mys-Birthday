# Nordic Eve — God Jul Birthday Cake

An interactive 3D WebGL Christmas evening birthday cake lighting experience built with React, TypeScript, Three.js, Tailwind CSS, and Framer Motion.

**Live Preview:** [https://god-jul-birthday.ai.studio](https://god-jul-birthday.ai.studio)

## Features

- **Four Interactive 3D Cake Designs**
  - **Reindeer & Tree** — Double-deck holiday cake with galloping reindeer carrying miniature Swedish flags and a waving Santa Claus beside a gift sack.
  - **Gustavus Crown** — Swedish Gustavus Winter Edition cake topped with a sculpted 3D rearing equestrian figure of King Gustavus Adolphus.
  - **Midnight Daisy** — Frosted blue floral cake adorned with sculpted daisies.
  - **Village (Gingerbread)** — Winter gingerbread village cake with a glossy berry drip, striped candy ribbon, and an animated 3D holiday snowplow driving around the cake board with a curved yellow blade, spinning tires, warm headlights, flashing amber roof beacon, and a mini pine tree in the bed.
- **Realistic Matchstick & Candle Lighting** — Strike a match to light individual candles (1, 5, 7, or 9), use **Light All** / **Blow Out**, and enjoy volumetric GLSL flames, ember glow, and subtle wax-pool shading.
- **Cozy Nordic Room & Tablescape** — Full 3D oak dining table dressed with pine-and-berry garland, festive dinnerware, glassware, taper candles, a stacked-stone fireplace with a knitted stocking, and a flocked Christmas tree.
- **Soundtrack & Ambience** — Hearth ambience paired with a looping Swedish birthday soundtrack (and an original music-box melody for the Village cake), with a one-click mute toggle.
- **Interactive 3D Foil Card** — Blowing out the candles reveals an animated gold-foil *Happy Birthmas* greeting card right inside the live scene with an editable inside note.
- **Builder Info Card** — Click the avatar button in the bottom dock to view the creator card with a live local clock, one-click email copy, dark-red status banner, and an Arrow Reveal portfolio button (`Say Hi`).

## Controls

| Control | Action |
| --- | --- |
| **Strike Match** | Ignite or put away the handheld matchstick to light individual candles |
| **Light All / Blow Out** | Light all candles or blow them out to reveal the greeting card |
| **Cake Switcher** | Switch between Reindeer, Gustavus, Daisy, and Village cakes |
| **Candles Slider** | Choose `1`, `5`, `7`, or `9` candles |
| **Camera Slider** | Switch viewpoints (`Table`, `Close-Up`, `Hearth`, `Window`) |
| **Sound Toggle** | Mute or unmute birthday music and fireplace ambience |
| **Avatar Button** | Open or close the builder info card (click outside or press `Esc` to close) |

Drag anywhere in the room to orbit and scroll to zoom.

## Tech Stack

- **React 19** + **TypeScript** + **Vite 8**
- **Three.js** (`WebGL`, custom GLSL shaders, procedural canvas textures, `LatheGeometry` / `ExtrudeGeometry`)
- **Tailwind CSS v4**
- **Framer Motion**
- **Lucide React**

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server on http://localhost:3000
npm run dev

# Type-check
npm run lint

# Build for production
npm run build
```

## Project Structure

```text
├── index.html
├── metadata.json
├── public/
│   └── assets/aistudio/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   ├── BuilderInfoPopover.tsx
│   │   ├── ControlDock.tsx
│   │   ├── FoilCardOverlay.tsx
│   │   └── ui/
│   │       ├── arrow-reveal-button.tsx
│   │       └── developer-card.tsx
│   └── scene/
│       ├── audio.ts
│       ├── cakeBuilder.ts
│       ├── createScene.ts
│       ├── environmentBuilder.ts
│       ├── fireyCore.ts
│       ├── particles.ts
│       ├── textures.ts
│       └── types.ts
├── LICENSE
└── README.md
```

## License

This project is licensed under the [MIT License](LICENSE).
