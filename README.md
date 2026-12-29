# Echoform

A minimal Windows system-tray visualizer that lights up synced song lyrics one word at a time. Works with Spotify, Apple Music, and any Windows media player.

[![Latest Release](https://img.shields.io/github/v/release/Vaibhav-alive/echoform?color=ca415e&label=download)](https://github.com/Vaibhav-alive/echoform/releases/latest)

![Windows 10 / 11](https://img.shields.io)
![License: MIT](https://img.shields.io)

---

## Preview

| ![Echoform Preview 1](docs/media/clip-1.gif) | ![Echoform Preview 2](docs/media/clip-2.gif) |



---

## Quick Start

1. Download **`echoform-<version>-win-x64.zip`** from the [Latest Release](https://github.com).
2. Extract the folder anywhere and run **`echoform.exe`** *(if Windows SmartScreen appears, click **More info → Run anyway**)*.
3. Play a track in **Spotify** or **Apple Music**, then press **`Ctrl + Alt + L`** (`Esc` to close).

---

## Features

- **4 Visual Styles:** Cinematic, Constellation, Code, and Code Visual.
- **Display Modes:** Full-screen standby/lock view (manual or auto-idle) or click-through desktop overlay.
- **Multi-Monitor Support:** Span Constellation across dual or triple displays.
- **Live Sync Controls:** Adjust timing offsets (`[` / `]`) for Bluetooth audio and use album-art Auto Sync colors.
- **Local-First & Private:** Uses LRCLIB, NetEase word-timing, and local `.lrc` files—no accounts or telemetry.

---

## System Requirements

- **OS:** Windows 10 (1809+) or Windows 11 (64-bit)
- **CPU / GPU:** Dual-core 64-bit processor; integrated graphics with DirectX 11 / WebGL2
- **RAM / Storage:** 4 GB RAM (8 GB recommended) • ~300 MB disk space

---

## Build from Source

```bash
git clone https://github.com
cd echoform
npm ci
npm run dev
```

*(Requires Node.js 22.12+ on Windows.)*

---

## Credits & License

Forked from [theaestheticslyrics](https://github.com) by darshanseenivasakumar (inspired by Verci for macOS).  
Licensed under the **MIT License** — see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
