# Nexa AI Edit — Zero-API Browser Video Studio

**100% browser-side, zero-API, ₹0-cost AI video editor built for YouTube creators.**

No backend servers, no paid API keys, no cloud video uploads — everything runs locally inside the user's browser using Web Audio API, Whisper WASM, and FFmpeg WASM.

## Key Features

- **Studio Editor**
  - Built-in Tanglish Demo YouTube clip + local MP4/WebM upload (stays on device)
  - Real `Web Audio API` waveform decoding & silence detection with adjustable threshold, duration, and padding
  - Live cut skipping during playback (`Skip cuts live`)
  - Text-based editing (inline caption edits + Cut/Restore segments directly from transcript)
  - **4 Caption Presets**: *Hormozi Pop*, *Cyber Pill*, *Minimal Dark*, *Tamil Crisp* (with `Noto Sans Tamil` fallback) + karaoke word highlight + `16:9 ↔ 9:16` reframe pan
  - Keyboard shortcuts: `Space` (play/pause), `J`/`L` (±5s), `M` (mark cut)
- **Zero-API Caption Engines**
  - **Offline Whisper WASM** (`@huggingface/transformers` running in a dedicated ES Web Worker — supports `whisper-tiny` / `whisper-base` cached right in browser storage)
  - **Live Mic Dictation** (`Web Speech API` — `en-IN`, `ta-IN`, `en-US`)
  - **Import `.SRT` / `.VTT`** & **Paste Script Auto-Sync**
- **Viral Clipper (Long-to-Shorts)**
  - Local heuristic virality scorer combining English + Tanglish hook keywords, audio energy peaks, and speaking pace
  - One-click 9:16 Shorts preview & export
- **Prompt → Short (Zero-API Motion Graphics)**
  - Generates editable 9:16 kinetic typography Shorts with 4 themes, optional `speechSynthesis` voiceover preview, and `.webm` download
- **Real Client-Side Export**
  - **MP4 export** via lazy-loaded `@ffmpeg/ffmpeg` WASM (H.264/AAC) with automatic fallback to instant **`.webm`**
  - `.SRT`, `.VTT`, and `.JSON` project export + multi-project `localStorage` saving
- **Phase 3 Creator Power Features (Pro Kit Tab)**
  - **Dynamic Auto Punch-In Zoom** driven by smoothed audio energy peaks (adjustable intensity)
  - **Local Background Music (BGM) Mixer** — load any royalty-free MP3/WAV with volume, loop, and real-time **auto-ducking** while speaking
  - **Brand Kit & Logo Watermark** — custom PNG logo overlay (4 corner positions + scale), custom watermark text, font picker (System/Tamil, Impact, Serif, Mono), and accent highlight color
  - **1-Click YouTube Thumbnail Frame Grabber** — exports a sharp `1280×720` PNG thumbnail with bold title typography & badge pill
- **Phase 4 Launch & Creator Growth**
  - **BGM Mixed Into Export** — `Web Audio API` `MediaStreamDestination` + `GainNode` auto-ducking baked directly into exported `.mp4`/`.webm`
  - **Multi-Clip Intro / Outro Joiner** — attach optional local Intro & Outro video clips inside the Export modal
  - **Local YouTube SEO Pack Generator** — transcript-based clickable titles, chaptered description, hashtags & tags with 1-click Copy (zero API)
  - **Installable Offline PWA** — `manifest.webmanifest`, vector app icon, same-origin service worker & `Install App` button

## Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Free Static Hosting (₹0 / month)

Pre-configured with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` headers for `SharedArrayBuffer` / FFmpeg WASM support:

- **Vercel**: Connect repo (`vercel.json` is already configured)
- **Cloudflare Pages / Netlify**: Build command `npm run build`, output `dist/` (`public/_headers` is already configured)
