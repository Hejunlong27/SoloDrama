<div align="center">
  <img src="./packages/assets/logo.svg" width="116" height="116" alt="SoloDrama" />
  <h1>SoloDrama</h1>
  <p><strong>A local-first AI workspace for short-drama creation and production</strong></p>
  <p>Script · Assets · Storyboard · Tela Workflow Video · First Frame · Long-Video Continuity · Takes · Sound · Timeline · Final Cut</p>
  <p><strong>English</strong> | <a href="./README.md">简体中文</a></p>
</div>

SoloDrama is a desktop AI production platform for vertical short dramas, comic dramas, and serialized content. It combines script understanding, character and location assets, storyboard design, image and video generation, Take management, voice production, timeline assembly, and final delivery in one local project workspace.

You can create a single short episode or maintain stable assets and production records across a full series. Project files, references, generated outputs, model parameters, task state, and human confirmations all remain in the workspace instead of depending on any single model call.

> Current version 2.2.0: adds the Tela accelerated video workflow, rebuilds the short-drama workbench, restores canvas upscale, crop, and grid-split tools, and unifies the light theme and style previews. Read the [SoloDrama 2.2.0 release article](./docs/updates/solodramaV220Update.md) for the full update notes.

## Release Focus

- **Tela workflow video**: adds `MiniMax H3 Balanced Accelerated (Tela)` with a default 768P profile and 480P / 768P / 1088P options. It reuses the 8-step configuration validated on ONEDRAMA cloud images and the balanced Hybrid INT8 base model, avoiding a second H3 base model in the image.
- **Full short-drama workbench**: structures production as Script → Characters → Props → Locations → Storyboard → Compose Video, with an interactive episode settings panel for aspect ratio, segment duration, shot count, generation mode, and global visual style.
- **Restored canvas tools**: a single upscale node handles both images and videos, plus new image crop and grid-split nodes. Node toolbars now use compact capsules instead of a full-width blank strip.
- **Shared style previews**: the home page, short-drama global style dialog, comic style library, and canvas style picker share 12 preview images and palettes.
- **Unified light theme**: short-drama, comic, home, task center, skill panel, timeline, and asset dialogs now share Studio light tokens while keeping the paper surface and video player areas distinct.
- **Continuous short-drama pipeline**: plugins supervise production and recovery while the Agent performs creation through `v118workflow`. Review checklists and pacing guidance remain advisory instead of blocking gates.
- **REST placeholder hidden by default**: `solodramaRest` only appears in model selectors after it is explicitly enabled with a service URL.

## Workspace Areas

| Area | Purpose |
| --- | --- |
| Canvas | Freely combine text, image, video, audio, generation nodes, and the 3D director stage |
| Workbench | Full short-drama production console for script, characters, props, locations, storyboard, video prompts, final assembly, and cost ledger |
| Documents | Edit project text, scripts, notes, and production records |
| Settings | Configure models, providers, ComfyUI, plugins, skills, visual styles, and UI |

## Story to Final Video

```text
Idea / novel / script
  → Script authoring and structured analysis
  → Characters, locations, props, voices, and global visual style
  → Director planning and storyboard
  → 25-panel storyboard sheet / individual first frames
  → Image, video, and reference generation
  → Take selection and continuity checks
  → Dialogue, narration, subtitles, and music
  → Timeline assembly
  → Upscale, subtitle burn-in, and final export
  → Jianying drafts or distribution assets
```

Every production entity has a stable ID. AI generation adds versions or Takes and does not automatically overwrite confirmed scripts, assets, or shots.

## Core Modules

### Short-Drama Workbench

- Short-drama projects open with the complete left-side sequence: 1 Script, 2 Characters, 3 Props, 4 Locations, 5 Storyboard, and 6 Compose Video. The main workspace only shows the active stage.
- The top bar keeps Tasks, Agent, AI Tools, Canvas, Save, and More actions. Stage changes update the URL so a refresh stays on the same stage.
- Episode Settings controls aspect ratio, segment duration, shot count, storyboard generation mode, and global visual style, and provides one-click completion for missing assets and storyboards.
- Comic Studio remains a separate workspace with its own chapters, panels, and motion-comic workflow.

### Script and Structured Understanding

- Start from a one-line idea, outline, novel, or complete script.
- Import TXT, Markdown, DOCX, PDF, EPUB, and other long-form sources.
- Detect chapters and structure before segmented analysis instead of submitting an entire novel at once.
- Generate synopsis, worldbuilding, character relationships, timeline, episodes, scenes, and shot structure.
- Support manual editing, partial regeneration, source traceability, and confirmation state.

### Characters, Locations, and Props

- Character profiles cover face, hair, body, age, clothing, accessories, and identifying features.
- Assets are presented as visual matrices; open an item to inspect its master image, prompts, variants, and related content.
- Character variants use the master image as an edit reference to preserve appearance and costume continuity.
- Character image generation adds the standard four-view composition automatically without a separate visible preset menu.
- Locations maintain spatial structure, time, lighting, palette, and atmosphere. Props maintain structure, materials, and multi-view references.
- Voice design is bound directly to a character through real TTS tasks.

### Storyboard and Shots

- Break scenes into shots or manually merge, split, and reorder them.
- Each shot can retain references, visual description, video prompt, first frame, last frame, and multiple Takes.
- Storyboards, blocking diagrams, first-frame images, and video segments remain separate assets.
- Only the selected official Take flows into the timeline; older Takes remain available.
- Extract the last frame from a previous video and continue it into the next shot.

### First-Frame Video (Experimental)

- Generate a 4K storyboard sheet per episode, using a 16:9 5×5 twenty-five-panel layout by default.
- Choose the image model, including Zhenzhen AI, RunningHub, and local/cloud ComfyUI workflows.
- Slice the sheet automatically and bind each panel to the corresponding shot first frame.
- Configure references, video prompts, models, and parameters per shot.
- Designed for workflows that lock the first frame before each video generation.

### Long-Video Continuity (Experimental)

- A separate interface from First-Frame Video, not mixed into the same shot configuration.
- Bind references and video prompts for each continuous segment.
- Use standard 22-frame or short 5-frame continuity context so the previous ending frame anchors the next segment.
- Submit a sequence of segments for videos of one minute or longer.
- Compatible with the included MiniMax H3 workflow.

### Sound and Post-Production

- Route dialogue, narration, music, and sound effects onto shared audio tracks.
- Generate subtitles and edit text or duration manually.
- Use video Takes, images, audio, and pre-rendered clips on the timeline.
- Export MP4/MOV, apply NVIDIA RTX VSR upscaling, burn subtitles, and generate Jianying drafts.
- Pipeline mode produces delivery masters through clip assembly, upscaling, and subtitle burn-in.

### Cost Ledger

- The Workbench includes a dedicated Cost Ledger tab.
- Review budget, estimated cost, verified actual cost, task count, and variance per project.
- Link individual generation tasks to specific cost records.
- Unknown provider prices remain unknown rather than becoming zero or a fabricated amount.
- Cost entries are additive and are not automatically deleted or silently rolled back.

### Canvas Tools

- `Upscale (Image / Video)` accepts either an image or a video and exposes the corresponding upscaled output.
- `Image Crop` supports original ratio, 9:16, 16:9, 1:1, 3:4, 4:3, crop coverage, and anchor position.
- `Grid Split` supports 2×2, 3×3, 4×4, 5×5, and custom rows/columns, creating image nodes row by row while preserving the original image passthrough.
- Node toolbars use compact capsules that fit their content and show a thin scrollbar when actions overflow.

## Drama Skills

SoloDrama includes two primary production skills to reduce overlap and keep model attention focused:

| Skill | Scope |
| --- | --- |
| Single-Episode Short Film Skill | One episode, short film, trailer, focused sequence, or rapid validation |
| Long-Form Drama Skill | Novel adaptation, serialized episodes, sequels, and multi-episode production |

Both skills read existing project content first and write each stage back to the canvas or Production. A chat summary cannot replace real project output.

## Continuous Short-Drama Pipeline

- The pipeline starts from the user-provided script text, file, or directory, then the Agent reads `v118workflow` to create the plan. The plugin does not replace Agent creation or start production before the plan is saved.
- After the Agent completes scripts, episodes, assets, storyboards, and video prompts, the pipeline manages scheduling, Tela / ComfyUI media execution, retries, checkpoint recovery, workbench synchronization, and delivery.
- Review checklists and pacing guidance are advisory rather than blocking gates: roughly 65 seconds per episode, no more than 6 seconds per shot, a 2–3 second average, and 8–12 second video task groups.
- Each tool response returns the next action. A single failed task does not stop other executable tasks; only configuration, permission, or user-stop conditions block the loop.

## ComfyUI Workflow Center

The ComfyUI center manages instances, workflows, node capabilities, model dependencies, and task recovery.

- Supports local, LAN, and cloud ComfyUI.
- Supports UI Workflow JSON and API Workflow.
- A workflow can use automatic instance selection or a specified running instance; both image and video nodes can use saved workflows.
- Supports reference-image, first-frame, last-frame, video, and audio input mappings.
- Video workflows expose duration, resolution, and sampler steps in the node.
- Resolution is converted from the selected ratio and aligned to 64-pixel multiples for compatible video dimensions.
- Built-in workflows include MiniMax H3 Image, Moss, Qwen Image, SeedVR2, RTX VSR, and MiniMax H3 short-drama video.
- `MiniMax H3 短剧视频 Pika 6步加速（种子锁定版）` uses nine image slots, editable resolution and sampler steps, a locked seed, and an output prefix.

Instance health checks inspect available nodes and models. Queued tasks can be cancelled precisely; when a running task has no reliable targeted cancellation capability, SoloDrama only stops local waiting and does not issue a global interrupt without a target ID.


## Tela Workflow Video

Tela is available as an optional Workflow Video engine in canvas video nodes, storyboard shot groups, episode first-frame generation, and continuous video flows. Its default resolution is 768P.

- Display name: `MiniMax H3 Balanced Accelerated (Tela)`, category `Workflow Video`.
- Resolutions: default `768P`, with `480P / 768P / 1088P`.
- Preset: reuses the ONEDRAMA cloud-image configuration with 8-step turbo, Spark, 24fps, `sampler=euler`, `cfg=1.0`, `shift=6/3`, `dit=int8`, and `vae-video-dec=int8`.
- Base model: prefers the balanced `minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors`, avoiding an additional H3 base model in the Xiangong Cloud image.
- Inputs: text, first frame, up to 9 reference images, 3 video references, and 3 audio references as declared by the model. The primary workflow currently uses storyboard images, characters, locations, props, and voice references.
- Deployment: `TELA_HOME`, `TELA_MODELS`, `TELA_CACHE`, and `TELA_QUANT_TEXT` configure installation, model, cache, and text-encoder quantization paths.
- Next step: video-reference input is reserved; video editing, re-creation, and reproduction workflows will build on this foundation.

## Providers and Models

| Type | Current support |
| --- | --- |
| Language models | OpenCode Go, Command Code, DeepSeek, OpenAI Chat Completions-compatible services, Ollama, and local models |
| ComfyUI | Local, LAN, and cloud instances; UI/API workflows; multi-instance scheduling; image, video, and audio tasks |
| Tela | Local MiniMax H3 balanced accelerated workflow; 480P / 768P / 1088P; image, video, and voice references |
| RunningHub | AI Apps, closed-source models, China/international sites, task recovery, and balance queries |
| Zhenzhen AI | Image, Muse Video, MiniMax H3 ComfyUI Max, capability probing, and cost limits |
| CompShare | Image, video, multimodal models, and multiple provider channels |
| TTS | OpenAI TTS-compatible endpoints, local/self-hosted IndexTTS, and third-party speech APIs |
| Post-production | FFmpeg, NVIDIA RTX VSR, Jianying drafts, cover design, and pipeline rendering |

`REST Video Model` / `REST Image Model` is the built-in `solodramaRest` declarative REST adapter placeholder, not a specific model. It is disabled by default and stays out of model selectors until explicitly enabled with a `baseUrl`.

Provider registration links:

- [Xiangong Cloud](https://www.xiangongyun.com/register/PNLH4L)
- [CompShare](https://passport.compshare.cn/register?referral_code=2UZNw7j4pcEExqFlumDrU)
- [RunningHub China](https://www.runninghub.cn?inviteCode=cn-v1122)
- [RunningHub International](https://www.runninghub.ai/zh-cn?inviteCode=rh-v1727)

## Interface Preview

### Project Home

![SoloDrama project home](./docs/images/solodrama/home.png)

### Short-Drama Workbench: Script and Episode Settings

![SoloDrama short-drama workbench](./docs/images/solodrama/scriptStudio.png)

### Storyboard and Video Prompts

![SoloDrama storyboard and video prompts](./docs/images/solodrama/workbench.png)

### Tela Workflow Video and Resolution Selection

![SoloDrama Tela workflow video](./docs/images/solodrama/shotStudio.png)

### Characters and Asset Design

![SoloDrama characters and asset design](./docs/images/solodrama/assetStudio.png)

### Asset Creation Records

![SoloDrama asset creation records](./docs/images/solodrama/assetRecords.png)

### Video Assembly and Final Export

![SoloDrama video assembly and final export](./docs/images/solodrama/timelineStudio.png)

### Project Cost Ledger

![SoloDrama project cost ledger](./docs/images/solodrama/costLedger.png)

### Infinite Canvas and Restored Tools

![SoloDrama infinite canvas and restored tools](./docs/images/solodrama/canvas.png)

### Style Library Previews

![SoloDrama style library previews](./docs/images/solodrama/styleLibrary.png)

### Comic Studio

![SoloDrama Comic Studio](./docs/images/solodrama/comicStudio.png)

## Quick Start

### One-Click Windows Launch

From the repository root, double-click:

```text
solodramaLauncher.exe
```

`launch.cmd` is also available. The launcher checks dependencies and build outputs, then opens:

```text
http://127.0.0.1:3000
```

The launcher does not clear projects, configuration, assets, or saved workflows.

### Installed Desktop Client

Download the package for your platform from GitHub Releases. After installation, double-click the SoloDrama icon. Open the launch control center on first launch or after a startup failure to inspect state and logs.

### Run from Source

Requirements:

- Bun 1.4.3
- Optional FFmpeg for audio processing, video assembly, and final rendering

```powershell
bun install --frozen-lockfile
bun run dev
```

Build and start the standalone server:

```powershell
bun install --frozen-lockfile
bun run build
bun run start:server
```

`start:server` runs in local-workspace mode and can access user-selected project directories. For a server deployment, use `bun --cwd apps/server run start:deploy`; in that mode only workspaces under `data/workspaces` are accessible.

## Data and Upgrades

- Project domain data: `.solodrama/production.json`
- Budget and verified cost: `.solodrama/budget.json`
- Generated media: `assets/production/*` by default
- User projects: managed by the selected workspace, never stored in replaceable application resources
- ComfyUI configuration: `comfyHub/*` under the data directory
- Runtime logs: written by the launcher to a separate log directory
- Provider configuration and credentials: stored through the settings and secret-management mechanisms

Upgrades, repairs, and restarts do not remove projects, workflows, provider configuration, assets, or logs. Submitted cloud tasks retain task identity and can be verified or resumed after the next launch.

## Documentation

- [SoloDrama 2.2.0 Release Article (Chinese)](./docs/updates/solodramaV220Update.md)
- [Short-Drama Production Guide](./docs/guides/SOLODRAMA-PRODUCTION-GUIDE.md)
- [ComfyUI Connection Guide](./docs/guides/CLOUD-COMFYUI-CONNECTION-GUIDE.md)
- [Workflow Import and Sync Guide](./docs/guides/WORKFLOW-IMPORT-AND-SYNC-GUIDE.md)
- [Launcher User Guide](./docs/guides/SOLODRAMA-LAUNCHER-USER-GUIDE.md)
- [Provider Integration Reference](./docs/SOLODRAMA-PROVIDERS.md)
- [Production Architecture](./docs/architecture/SOLODRAMA-3.0-PRODUCTION-DESIGN.md)
- [Acceptance Report](./docs/quality/SOLODRAMA-3.0-ACCEPTANCE-REPORT.md)

## Importing Legacy Projects

Legacy SoloDrama projects can be imported into a new canvas project while preserving scripts, storyboards, characters, locations, props, shot images, videos, and reference relationships.

```powershell
python migration/import-solodrama-project.py `
  --source "D:\path\to\old-solodrama" `
  --output "D:\path\to\new-solodrama-project"
```

Migration is one-way and does not write back to the legacy project.

## License

Apache-2.0
