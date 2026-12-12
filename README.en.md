<div align="center">
  <img src="./packages/assets/logo.svg" width="116" height="116" alt="SoloDrama" />
  <h1>SoloDrama</h1>
  <p><strong>A local-first AI workspace for short-drama creation and production</strong></p>
  <p>Script · Assets · Storyboard · First Frame · Long-Video Continuity · Takes · Sound · Timeline · Final Cut</p>
  <p><strong>English</strong> | <a href="./README.md">简体中文</a></p>
</div>

SoloDrama is a desktop AI production platform for vertical short dramas, comic dramas, and serialized content. It combines script understanding, character and location assets, storyboard design, image and video generation, Take management, voice production, timeline assembly, and final delivery in one local project workspace.

You can create a single short episode or maintain stable assets and production records across a full series. Project files, references, generated outputs, model parameters, task state, and human confirmations all remain in the workspace instead of depending on any single model call.

> Current focus: one-click Windows startup, a visual production workbench, separate single-episode and long-form drama skills, local/cloud ComfyUI workflows, character variants, first-frame video generation, long-video continuity, and project cost tracking.

## Release Focus

- **One-click Windows launcher**: start `solodramaLauncher.exe` without opening a terminal; rebuild stale source automatically.
- **Unified workspace**: switch between Canvas, Workbench, Documents, and Settings while sharing the same project files.
- **Two production skills**: the Single-Episode Short Film Skill covers one episode or a focused sequence; the Long-Form Drama Skill covers serialized episode production.
- **Asset matrix**: characters, locations, and props use visual asset grids. Characters support master images, variants, four-view sheets, outfits, and voice design.
- **Storyboard submodules**: First-Frame Video and Long-Video Continuity are separate experimental modules inside the storyboard area.
- **ComfyUI workflow center**: one workflow library can run on local, LAN, or cloud instances with image, video, audio, and multi-reference mappings.
- **Project cost ledger**: track estimated cost, verified actual cost, budget, task totals, and discrepancies. Unknown prices are never treated as zero.
- **Recoverable tasks**: submitted cloud tasks retain task IDs and ProviderTaskData so they can be verified or resumed after a restart.

## Workspace Areas

| Area | Purpose |
| --- | --- |
| Canvas | Freely combine text, image, video, audio, generation nodes, and the 3D director stage |
| Workbench | Organize formal production by script, assets, storyboard, short video, and cost ledger |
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

## Drama Skills

SoloDrama includes two primary production skills to reduce overlap and keep model attention focused:

| Skill | Scope |
| --- | --- |
| Single-Episode Short Film Skill | One episode, short film, trailer, focused sequence, or rapid validation |
| Long-Form Drama Skill | Novel adaptation, serialized episodes, sequels, and multi-episode production |

Both skills read existing project content first and write each stage back to the canvas or Production. A chat summary cannot replace real project output.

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

## Providers and Models

| Type | Current support |
| --- | --- |
| Language models | OpenCode Go, Command Code, DeepSeek, OpenAI Chat Completions-compatible services, Ollama, and local models |
| ComfyUI | Local, LAN, and cloud instances; UI/API workflows; multi-instance scheduling; image, video, and audio tasks |
| RunningHub | AI Apps, closed-source models, China/international sites, task recovery, and balance queries |
| Zhenzhen AI | Image, Muse Video, MiniMax H3 ComfyUI Max, capability probing, and cost limits |
| CompShare | Image, video, multimodal models, and multiple provider channels |
| TTS | OpenAI TTS-compatible endpoints, local/self-hosted IndexTTS, and third-party speech APIs |
| Post-production | FFmpeg, NVIDIA RTX VSR, Jianying drafts, cover design, and pipeline rendering |

Provider registration links:

- [Xiangong Cloud](https://www.xiangongyun.com/register/PNLH4L)
- [CompShare](https://passport.compshare.cn/register?referral_code=2UZNw7j4pcEExqFlumDrU)
- [RunningHub China](https://www.runninghub.cn?inviteCode=cn-v1122)
- [RunningHub International](https://www.runninghub.ai/zh-cn?inviteCode=rh-v1727)

## Interface Preview

### Project Home

![SoloDrama project home](./docs/images/solodrama/home.png)

### Infinite Canvas

![SoloDrama infinite canvas](./docs/images/solodrama/canvas.png)

### Workspace Documents and Scripts

![SoloDrama workspace documents and scripts](./docs/images/solodrama/scriptStudio.png)

### Workbench

![SoloDrama workbench](./docs/images/solodrama/workbench.png)

### Asset Creation Records

![SoloDrama asset creation records](./docs/images/solodrama/assetStudio.png)

### Storyboard, First Frame, and Long-Video Continuity

![SoloDrama storyboard and continuity modules](./docs/images/solodrama/shotStudio.png)

### Timeline and Final Export

![SoloDrama timeline and final export](./docs/images/solodrama/timelineStudio.png)

### Project Cost Ledger

![SoloDrama project cost ledger](./docs/images/solodrama/costLedger.png)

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
