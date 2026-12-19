# WebGL2 Wallpaper NewTab — Native Wallpaper Engine Scenes in Your Browser

**English** | [简体中文](README_zh.md)

> **A new proof-of-concept approach**: Almost every "live wallpaper" browser extension simply loops a heavy MP4 video — meaning **zero live scene customization and zero real-time mouse interaction**.  
> This project demonstrates an AI Agent workflow that **unpacks Wallpaper Engine `scene.pkg` layers, configs, and shaders and ports them natively to WebGL2 Manifest V3 extensions** — achieving 90%+ visual fidelity in just a few megabytes, paired with a minimalist bookmark dashboard and free-floating wallpaper shortcuts.

![P3R NewTab Preview](docs/preview_p3r.jpg)
![Swimming Kirby NewTab Preview](docs/preview_kirby.jpg)

---

## Included Standalone Extensions

Both extensions include **automatic English / Chinese UI detection** (matching your browser locale) plus an instant in-drawer language switcher.

| Extension | Inspiration | Size | Live WebGL2 Effects |
| --- | --- | --- | --- |
| [`p3r-newtab/`](./p3r-newtab) | *Persona 3 Reload [4K + Day/Night cycle]* | ~7.9 MB | 32×32×32 3D LUT Day / Sunset / Night auto-cycle, golden Tyndall rays, heavy rain + window streaks, snow + fog, cherry blossoms, motion-blurred scrolling train rails, swinging straps, birds / floating notes / sleep Zzz, mouse parallax & dust repulsion, original P3R Type 1 & Anurati Type 2 clocks |
| [`kirby-newtab/`](./kirby-newtab) | *Swimming Kirby [4K]* | ~3.6 MB | Native Voronoi dual-layer underwater caustics (`watercaustics`), **real-time 2D height-field wave simulation (glide or click for refractive ripples)**, 4 swimming Blippers & fish schools, rising bubbles, natural Kirby blinking & iris glance, drifting cloud shadows, corner sunbeams, Summer Lagoon & Coral Pink themed UI |

> Bonus utility: [`tools/unpack_pkg.py`](./tools/unpack_pkg.py) — lightweight reference unpacker for Wallpaper Engine `scene.pkg` / `.tex` assets.

---

## Shared New Tab Experience

- **Minimalist Centered Search Bar**: Keeps the live scene clean by default. Type normally to search the web, or prefix with `/keyword` to filter native browser bookmarks instantly (press `Enter` to open the top match).
- **144Hz GPU-Blurred Bookmark Drawer**: Click **Bookmarks ▾** (or press `B`) to glide the search pill upward and reveal grouped bookmark cards over a silky offscreen WebGL2 Gaussian blur.
- **DIY Wallpaper Pins**: Long-press and drag any bookmark directly onto any open spot on the wallpaper — pinned shortcuts remain one click away even when bookmarks are collapsed (right-click or drag to the bottom zone to unpin).
- **Live Scene & Performance Controls**: Click **⚙ Settings** in the bottom-right corner to tweak weather, time of day, particles, FPS cap, render resolution, language, and inspect the active WebGL2 GPU renderer.

---

## Installation (Edge / Chrome / Brave / Arc)

1. Clone or download this repository.
2. Open `edge://extensions` (or `chrome://extensions`).
3. Enable **Developer mode** in the corner.
4. Click **Load unpacked** and select either `p3r-newtab` or `kirby-newtab`.
5. Open a new tab and enjoy!

> Note: Chromium browsers allow one extension to override the New Tab page at a time — simply toggle which extension is enabled on the extensions page to switch wallpapers.

---

## GPU Assignment Note (Windows Dual-GPU Laptops)

Both extensions expose a **WebGL GPU Preference (`powerPreference`)** selector and display the active WebGL2 renderer string inside **Settings**.  
On Windows hybrid-GPU laptops (iGPU + dGPU), Chromium/Edge's GPU process assignment is primarily managed by Windows:
- To run Edge on your dedicated GPU: open **Windows Settings → System → Display → Graphics**, select **Microsoft Edge**, set it to **High Performance**, and fully restart Edge.
- Both extensions use zero-GC hot loops, instanced particles, and configurable FPS/resolution caps, so integrated GPUs handle them smoothly and efficiently out of the box.

---

## Future Vision: A True "Wallpaper Engine" Inside the Browser

Building two totally different scenes proved that **over 70% of the extension shell — bookmark UX, drag-to-pin, settings persistence, blur passes, and i18n — is directly reusable**.  
The logical next step is a **unified wallpaper rendering framework**:
- A single host browser extension handles the homepage UI, bookmarks, settings schema, and WebGL2 lifecycle;
- AI Agents unpack any Wallpaper Engine workshop scene and generate a standardized wallpaper module (shaders + layer config + theme tokens);
- Users simply import multiple interactive WebGL2 wallpapers into one extension — turning it into a lightweight, real-time **Wallpaper Engine inside the browser**.

---

## Credits & Disclaimer

- This repository is strictly for personal technical research, AI Agent workflow demonstration, and educational purposes (**non-commercial use only**).
- *Persona 3 Reload* artwork and characters belong to ATLUS / SEGA. *Kirby* characters and artwork belong to Nintendo / HAL Laboratory. Original dynamic wallpaper compositions belong to their respective Wallpaper Engine Workshop creators. Please open an issue if any asset needs to be removed.
