# LAIRA

A chat app that runs large language models locally in your browser with WebGPU, using [WebLLM](https://github.com/mlc-ai/web-llm). It builds to a single HTML file that opens from disk, with no server.

## Features

- Choose from WebLLM's prebuilt chat models, with downloaded ones marked
- Streaming Markdown replies, reasoning traces, copy buttons and token statistics
- Image input (Phi-3.5-vision, Gemma 4) and voice input (Gemma 4, up to 30 seconds)
- Read replies aloud with offline system voices
- Chat history, system message, per-model max tokens and model removal
- Light, dark and system themes

## Requirements

- A GPU and browser with WebGPU. Some models also need `shader-f16`.
- Enough GPU memory for the model (the picker shows an estimate)
- An internet connection to download each model the first time
- To build: Node.js 20.19+ or 22.12+

## Build

```bash
git clone https://github.com/kamal-manick/laira.git
cd laira
npm install
npm run build
mv dist/index.html dist/Laira.html
```

## Run

Keep `Laira.html` and the launcher in the same folder (`dist/` after a build).

| OS | Launcher | Browser | Notes |
|---|---|---|---|
| Windows | `Start_Laira.cmd` | Edge | Double-click |
| macOS | `Start_Laira.command` | Edge, Chrome or Chromium | Run `chmod +x Start_Laira.command` once if it won't open |
| Linux | `./Start_Laira.sh` | Edge, Chrome or Chromium | Run `chmod +x Start_Laira.sh` once if needed |

The macOS and Linux launchers have not been tested on real machines.

WebGPU support on Linux depends on your GPU and driver. If the app reports that WebGPU is unavailable, try:

```bash
./Start_Laira.sh --enable-unsafe-webgpu --enable-features=Vulkan
```

Sandboxed browser packages (Snap, Flatpak) may be unable to open the file or create the profile folder.

## Data and privacy

Inference runs on your machine. Chats, settings and downloaded models are stored in the launcher's browser profile:

| OS | Profile folder |
|---|---|
| Windows | `%LOCALAPPDATA%\LAIRA-Profile` |
| macOS | `~/Library/Application Support/LAIRA-Profile` |
| Linux | `~/.local/share/LAIRA-Profile` |

Deleting that folder deletes all of them. Models are downloaded from Hugging Face, and their runtime libraries from GitHub.

## Development

```bash
npm run dev    # local dev server
npm run lint
```

| Path | Contents |
|---|---|
| `src/App.tsx` | App state and reply generation |
| `src/components/` | UI components |
| `src/lib/` | Models, storage, media and prompt handling |
| `src/hooks.ts` | Model loading |
| `public/` | Launchers, copied into `dist/` |

## License

LAIRA is released under the [MIT License](LICENSE). Bundled dependencies are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); share that file and `LICENSE` along with any build.

Models are not part of this project. Each one (Llama, Gemma, Qwen, Mistral, Phi and others) has its own license or usage terms, so check them before use.
