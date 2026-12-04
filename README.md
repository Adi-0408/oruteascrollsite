# Orū Tea

A scroll-driven tea story built with React, TypeScript, GSAP, native scrolling, and locally stored video frames. Screens 601 px wide and above use the supplied 1920×1080 landscape tea sequence. Phone widths of 600 px and below use the portrait sequence. Both clips run through the pour, biscuit, rollers, and jar, with an opening animation that adapts to the selected format.

## Run

```bash
npm install
npm run dev
```

Open **http://localhost:5187/**. Port 5187 is intentional.

## Build

```bash
npm run build
npm run preview
```

The production output is in `dist/` and can be served by any static host at the site root. Each complete 14.93-second source video is sampled into 299 scroll frames at 20 fps, including its exact final frame. Desktop frames in `public/flow/desktop/frames/` are 1280×720 (about 9.1 MB); mobile frames in `public/flow/frames/` are 540×960 (about 6.9 MB). The fixed Gemini mark in the lower-right of both clips is retouched from nearby scene pixels before export. Desktop warms 12 opening frames and caches at most 28 decoded frames; mobile warms 16 and caches at most 40. Only the selected device's sequence is requested. Runtime assets and fonts are local. No 3D model or CDN is used.

## Sequence

1. A tea-pour brand splash plays once the first frame is ready. Its leaf-textured panels part sideways on larger screens and vertically on phones, revealing the selected video's first frame.
2. Scrolling advances the selected video frames in order through chai pouring, the biscuit dip, tea rollers, and the finished jar.
3. On desktop, the landscape footage fills the viewport behind the text. On mobile, lightweight preblurred stills fill the viewport while the full portrait frame stays sharp in front; the glass cutout briefly travels into the third scene.
4. After the last video frame, the page scrolls to the footer.

`src/components/FrameFlow.tsx` controls the 601 px source breakpoint, splash, frame loading, scene timing, panel motion, and direct mapping from page scroll position to video frame. Each sequence's beat times are in its `manifest.json`. Wheel, touch, and keyboard input is paced in both directions by `minTraverseSeconds` (5 seconds for a full story traversal); reversing direction discards the old queued travel. The scene stays in view with a CSS sticky track. Change `.film-track` height in `src/styles.css` to tune total scroll length; colours, typography, and responsive positions are there too.

## Regenerate frames

Install Pillow and provide FFmpeg, then run the current five-second export:

```powershell
python scripts\prepare_five_second_flow.py --desktop-input "C:\Users\JEEVAN\Downloads\Tea_pouring_and_processing_sequence_c9bd7492_1080p.mp4" --ffmpeg "C:\path\to\ffmpeg.exe"
```

The supplied video is only needed for regeneration. The site runs offline from files in `public/flow/`. Order buttons open an email draft to `hello@orutea.com` until real checkout details are available.
