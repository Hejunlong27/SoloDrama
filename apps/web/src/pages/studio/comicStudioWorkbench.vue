<template>
  <div class="studioWorkbench" :class="{ agentOpen: agentVisible }" :inert="taskCenterVisible">
    <aside class="studioRail" aria-label="工作室工具">
      <button class="railLogo" type="button" aria-label="返回全部项目" @click="goStudio"><img class="railLogoImage" :src="logoUrl" alt="SoloDrama" draggable="false" /></button>
      <nav class="railNav">
        <button v-for="item in railItems" :key="item.value" class="railButton" :class="{ active: section === item.value }" type="button" :aria-label="item.label" :aria-current="section === item.value ? 'page' : undefined" @click="selectSection(item.value)">
          <component :is="item.icon" :size="20" aria-hidden="true" /><span>{{ item.label }}</span>
        </button>
      </nav>
      <div class="railFooter">
        <button class="railButton" type="button" :class="{ active: agentVisible }" aria-label="Agent 对话" @click="agentVisible = !agentVisible"><icon-message-chatbot :size="20" aria-hidden="true" /><span>Agent</span></button>
        <button class="railButton" type="button" aria-label="设置" @click="settingsVisible = true"><icon-settings :size="20" aria-hidden="true" /><span>设置</span></button>
      </div>
    </aside>
    <main class="studioMain">
      <header class="studioTopbar">
        <div class="projectIdentity">
          <button type="button" class="projectBack" aria-label="返回全部项目" @click="goStudio"><icon-chevron-left :size="18" /></button>
          <h1>{{ project?.name || "正在打开项目" }}</h1><span class="projectKind">{{ studioKind === "comic" ? "漫画" : "短剧" }}</span><span class="projectSection">{{ sectionLabel }}</span>
        </div>
        <div class="topbarActions">
          <button type="button" class="topbarButton" @click="selectSection('assets')"><icon-layout-grid :size="16" />资产库</button>
          <button v-if="studioKind === 'shortDrama' && productionDocument?.characters.length" type="button" class="topbarButton" @click="openVoiceDesigner(productionDocument.characters[0].id)"><icon-wave-sine :size="16" />音色库</button><button v-if="studioKind === 'shortDrama'" type="button" class="topbarButton" @click="videoDubbingVisible = true"><icon-microphone :size="16" />视频配音</button>
          <button type="button" class="topbarButton" @click="styleLibraryVisible = true"><icon-wand :size="16" />风格库</button>
          <span class="ratioBadge">{{ projectSettings?.aspectRatio || "9:16" }}</span>
          <button type="button" class="topbarButton" @click="taskCenterVisible = true"><icon-receipt :size="16" />任务</button>
          <button type="button" class="agentToggle" aria-label="切换 Agent 对话" title="切换 Agent 对话" :aria-pressed="agentVisible" @click="agentVisible = !agentVisible"><icon-message-chatbot :size="17" /></button>
        </div>
      </header>
      <div class="studioBody">
        <section class="studioCanvas" :class="{ dotGrid: section === 'assets' }">
          <div v-if="loading" class="loadingState" v-loading="true">正在读取项目</div>
          <div v-else-if="error" class="loadingState errorState">
            <strong>无法打开项目</strong><p>{{ error }}</p>
            <div><button type="button" @click="goStudio">返回全部项目</button><button type="button" class="primary" @click="loadProject">重试</button></div>
          </div>
          <template v-else>
            <canvasHost
              v-if="section === 'assets'"
              ref="canvasHostRef"
              v-model:selectedTool="selectedTool"
              class="studioCanvasRuntime"
              :active="section === 'assets'"
              :settingsVisible="settingsVisible" />
            <div v-if="section === 'assets'" class="assetCanvas">

              <header v-if="assetView === 'design' && assetGuideVisible" class="canvasHeading"><h2>{{ studioKind === "comic" ? "选择起点，开启漫画创作" : "选择起点，开启短剧创作" }}</h2><p>角色、场景与镜头资产会作为整个项目的统一参考。</p></header>
              <div v-if="assetView === 'design' && assetGuideVisible" class="startColumns">
                <article class="startCard"><h3>创建角色</h3><button v-for="action in characterActions" :key="action.label" type="button" @click="action.run()"><component :is="action.icon" :size="16" /><span>{{ action.label }}</span></button><div class="cardPreview characterPreview" aria-hidden="true"><span /><span /><span /></div></article>
                <article class="startCard"><h3>创建场景</h3><button v-for="action in sceneActions" :key="action.label" type="button" @click="action.run()"><component :is="action.icon" :size="16" /><span>{{ action.label }}</span></button><div class="cardPreview scenePreview" aria-hidden="true"><span /><span /></div></article>
                <article class="quickColumn"><button v-for="action in productionActions" :key="action.label" type="button" @click="action.run()"><component :is="action.icon" :size="17" /><span>{{ action.label }}</span><em v-if="action.isNew">New</em></button></article>
              </div>
              <section v-if="assetView === 'design' && assetGuideVisible" class="toolSection">
                <header><h3>试试这些工具</h3><div><button type="button" :disabled="quickToolPage === 0" aria-label="上一页工具" @click="quickToolPage--"><icon-chevron-left :size="16" /></button><button type="button" :disabled="quickToolPage >= quickToolPages - 1" aria-label="下一页工具" @click="quickToolPage++"><icon-chevron-right :size="16" /></button></div></header>
                <div class="toolGrid"><button v-for="tool in visibleQuickTools" :key="tool.id" type="button" class="toolCard" @click="askAgent(`请使用「${tool.label}」技能。${tool.description}`)"><span class="toolVisual"><icon-wand :size="19" /></span><span><strong>{{ tool.label }}</strong><small>{{ tool.description }}</small></span></button></div>
                <div class="toolPager" aria-label="工具分页"><button v-for="page in quickToolPages" :key="page" type="button" :class="{ active: quickToolPage === page - 1 }" :aria-label="`第 ${page} 页工具，共 ${quickToolPages} 页`" @click="quickToolPage = page - 1" /></div>
              </section>
              <p v-if="assetView === 'design' && assetGuideVisible" class="canvasHint"><icon-pointer :size="14" />你也可以双击画布，直接创建节点</p>
              <section v-if="assetView === 'design' && assetGuideVisible" class="assetRecords" aria-label="项目资产">
                <button v-for="item in assetRecords" :key="`${item.kind}-${item.id}`" type="button" class="assetRecord" @click="openAssetDesigner(item.kind, item.id)">
                  <span class="assetRecordKind">{{ item.kind === "character" ? "角色" : item.kind === "location" ? "场景" : "道具" }}</span>
                  <strong>{{ item.name }}</strong>
                  <small>{{ item.confirmed ? "已确认" : "待设计" }} · {{ item.referenceCount }} 张参考图</small>
                </button>
                <div v-if="!assetRecords.length" class="assetRecordEmpty">还没有资产，使用上方按钮新建角色、场景或道具。</div>
              </section>
              <creationProcess v-if="assetView === 'creation' && productionDocument" :directory="project?.directory ?? ''" :document="productionDocument" section="assets" />
            </div>
            <div v-if="section === 'assets'" class="canvasDock" role="toolbar" aria-label="画布与资产工具">
              <div class="assetViewSwitch"><button type="button" :class="{ active: assetView === 'design' }" @click="assetView = 'design'">资产设计</button><button type="button" :class="{ active: assetView === 'creation' }" @click="assetView = 'creation'">创作记录</button></div>
              <span class="dockDivider" />
              <button type="button" class="assetGuideToggle" @click="assetGuideVisible = !assetGuideVisible">{{ assetGuideVisible ? "收起创作起点" : "展开创作起点" }}</button>
              <div class="assetQuickCreate"><button type="button" @click="addAssetEntity('character')"><icon-plus :size="14" />角色</button><button type="button" @click="addAssetEntity('location')"><icon-plus :size="14" />场景</button><button type="button" @click="addAssetEntity('prop')"><icon-plus :size="14" />道具</button></div>
            </div>
            <section v-else class="sectionPage">
              <header class="sectionHeader"><div><h2>{{ sectionLabel }}</h2><p>{{ sectionDescription }}</p></div><div class="sectionHeaderActions"><span>{{ sectionCountText }}</span><button type="button" @click="askAgent(sectionAgentPrompt)">交给 Agent</button></div></header>
              <comicStudioEditor
                v-if="section === 'script' && studioKind === 'comic' && productionDocument?.comic"
                :comic="productionDocument.comic"
                :directory="project?.directory ?? ''"
                :projectName="project?.name || productionDocument.name"
                :styleName="projectSettings?.comic?.styleName"
                :defaultRatio="projectSettings?.aspectRatio || '9:16'"
                :assets="productionDocument.assets"
                :characters="productionDocument.characters"
                :locations="productionDocument.locations"
                :projectProps="productionDocument.props"
                :imageModels="comicImageModels"
                :defaultImageModelKey="defaultComicImageModelKey"
                :generatingPanelIds="comicGeneratingPanelIds"
                :generationJobs="comicGenerationJobs"
                :generationBusy="comicGenerationBusy"
                :audioModels="comicAudioModels"
                :defaultAudioModelKey="defaultComicAudioModelKey"
                :defaultVoice="projectSettings?.tts.voice || ''"
                :defaultLanguage="projectSettings?.language || 'zh-CN'"
                :generatingBubbleIds="comicGeneratingBubbleIds"
                :revisions="productionDocument.revisions"
                mode="script"
                @update:comic="updateComicDocument"
                @save="saveComicDocument"
                @askAgent="askAgent"
                @generatePanel="generateComicPanel"
                @cancelPanelGeneration="cancelComicPanelGeneration"
                @restoreRevision="restoreComicRevision"
                @generateVoice="generateComicVoice" />
              <div v-else-if="section === 'script'" class="scriptWorkspace">
                <nav class="scriptModeBar" aria-label="剧本创作模式"><button v-for="mode in scriptModes" :key="mode.value" type="button" :class="{ active: scriptMode === mode.value }" @click="scriptMode = mode.value">{{ mode.label }}</button></nav>
                <div v-if="scriptMode === 'upload' || scriptMode === 'novel' || scriptMode === 'idea'" class="scriptIntake">
                  <scriptSegmenter v-model="scriptDraft" />
                  <div class="scriptIntakeActions"><button type="button" :disabled="!scriptDraft.trim()" @click="applyScriptDraft">应用当前集</button><button type="button" class="primary" :disabled="!scriptDraft.trim()" @click="runScriptIntake">{{ scriptMode === 'novel' ? '交给小说改编 Agent' : scriptMode === 'idea' ? '用创意生成剧本' : '交给剧本 Agent' }}</button></div>
                </div>
                <div v-else class="scriptLayout">
                  <aside class="scriptList"><button v-for="episode in episodes" :key="episode.id" type="button" :class="{ active: selectedEpisodeId === episode.id }" @click="selectedEpisodeId = episode.id"><strong>第{{ episode.number }}集</strong><span>{{ episode.title || "未命名" }}</span><small>{{ episode.script.length.toLocaleString() }} 字</small></button><div v-if="!episodes.length" class="smallEmpty">暂无剧本，可在右侧 Agent 中开始创作。</div></aside>
                  <article class="scriptPaper">
                    <template v-if="selectedEpisode">
                      <header class="scriptPaperHeader">
                        <h3>第{{ selectedEpisode.number }}集 · {{ selectedEpisode.title || "未命名" }}</h3>
                        <div class="scriptActions">
                          <button v-if="scriptMode === 'doctor'" type="button" @click="runScriptDoctor">剧本医生</button>
                          <template v-if="scriptEditing"><button type="button" @click="cancelEditScript">取消</button><button type="button" class="primary" :disabled="scriptSaving" @click="saveScript">{{ scriptSaving ? "保存中" : "保存" }}</button></template>
                          <button v-else type="button" @click="startEditScript">编辑</button>
                        </div>
                      </header>
                      <textarea v-if="scriptEditing" v-model="scriptDraft" class="scriptEditor" aria-label="剧本正文" placeholder="输入本集剧本正文" />
                      <div v-else class="scriptText">{{ selectedEpisode.script || "本集尚未填写剧本正文。" }}</div>
                    </template>
                    <div v-else class="largeEmpty"><icon-file-text :size="34" /><strong>{{ studioKind === "comic" ? "暂无漫画剧本" : "暂无剧本" }}</strong><p>{{ studioKind === "comic" ? "使用 漫剧编剧台 从一个点子、章节梗概或已有剧本开始漫画创作。" : "你可以和 AI 聊聊剧本思路或直接向 AI 上传已有剧本。" }}</p><button type="button" @click="askAgent(scriptIdeaPrompt)">{{ studioKind === "comic" ? "用 漫剧编剧台 写漫画剧本" : "从一个点子写剧本" }}</button></div>
                  </article>
                </div>
              </div>
              <comicStudioEditor
                v-else-if="section === 'storyboard' && studioKind === 'comic' && productionDocument?.comic"
                :comic="productionDocument.comic"
                :directory="project?.directory ?? ''"
                :projectName="project?.name || productionDocument.name"
                :styleName="projectSettings?.comic?.styleName"
                :defaultRatio="projectSettings?.aspectRatio || '9:16'"
                :assets="productionDocument.assets"
                :characters="productionDocument.characters"
                :locations="productionDocument.locations"
                :projectProps="productionDocument.props"
                :imageModels="comicImageModels"
                :defaultImageModelKey="defaultComicImageModelKey"
                :generatingPanelIds="comicGeneratingPanelIds"
                :generationJobs="comicGenerationJobs"
                :generationBusy="comicGenerationBusy"
                :audioModels="comicAudioModels"
                :defaultAudioModelKey="defaultComicAudioModelKey"
                :defaultVoice="projectSettings?.tts.voice || ''"
                :defaultLanguage="projectSettings?.language || 'zh-CN'"
                :generatingBubbleIds="comicGeneratingBubbleIds"
                :revisions="productionDocument.revisions"
                mode="pages"
                @update:comic="updateComicDocument"
                @save="saveComicDocument"
                @askAgent="askAgent"
                @generatePanel="generateComicPanel"
                @cancelPanelGeneration="cancelComicPanelGeneration"
                @restoreRevision="restoreComicRevision"
                @generateVoice="generateComicVoice" />
              <template v-else-if="section === 'storyboard'">
                <shotStoryboard
                  v-if="productionDocument && selectedShot && selectedShotContext?.scene && selectedShotContext?.episode"
                  :directory="project?.directory ?? ''"
                  :document="productionDocument"
                  :shot="selectedShot"
                  :scene="selectedShotContext.scene"
                  :episode="selectedShotContext.episode"
                  :languageModels="languageModels"
                  :mediaModels="mediaModels"
                  :shotOptions="shotOptions"
                  :defaultImageModelKey="defaultModelKey('image')"
                  :defaultVideoModelKey="defaultModelKey('video')"
                  :showBlocking="studioKind === 'comic'"
                  :generating="generating"
                  @dirty="markStudioDirty"
                  @changed="reloadAfterMutation"
                  @refresh="loadProject"
                  @confirm="confirmEntity('shot', selectedShot.id, $event)"
                  @move="moveShot"
                  @split="splitShot"
                  @merge="mergeNextShot"
                  @sync="syncGeneration(true)"
                  @selectShot="selectShot"
                  @selectTake="selectTake"
                  @selectGroupTake="selectShotTake"
                  @cancelTask="cancelTask"
                  @generateShot="handleStudioGenerate"
                  @generateArtifact="handleStudioGenerate"
                  @analyzeEpisode="analyzeEpisode" />
                <div v-else class="largeEmpty"><icon-photo :size="34" /><strong>暂无分镜视频</strong><p>从剧本拆分镜头后，这里会显示逐镜分镜、参考图、视频任务和 Take 版本。</p><button type="button" @click="askAgent(storyboardPrompt)">用 Agent 拆分镜</button></div>
              </template>
              <comicStudioEditor
                v-else-if="section === 'timeline' && studioKind === 'comic' && productionDocument?.comic"
                :comic="productionDocument.comic"
                :directory="project?.directory ?? ''"
                :projectName="project?.name || productionDocument.name"
                :styleName="projectSettings?.comic?.styleName"
                :defaultRatio="projectSettings?.aspectRatio || '9:16'"
                :assets="productionDocument.assets"
                :characters="productionDocument.characters"
                :locations="productionDocument.locations"
                :projectProps="productionDocument.props"
                :imageModels="comicImageModels"
                :defaultImageModelKey="defaultComicImageModelKey"
                :generatingPanelIds="comicGeneratingPanelIds"
                :generationJobs="comicGenerationJobs"
                :generationBusy="comicGenerationBusy"
                :audioModels="comicAudioModels"
                :defaultAudioModelKey="defaultComicAudioModelKey"
                :defaultVoice="projectSettings?.tts.voice || ''"
                :defaultLanguage="projectSettings?.language || 'zh-CN'"
                :generatingBubbleIds="comicGeneratingBubbleIds"
                :revisions="productionDocument.revisions"
                mode="timeline"
                @update:comic="updateComicDocument"
                @save="saveComicDocument"
                @askAgent="askAgent"
                @generatePanel="generateComicPanel"
                @cancelPanelGeneration="cancelComicPanelGeneration"
                @restoreRevision="restoreComicRevision"
                @generateVoice="generateComicVoice" />
              <productionTimeline
                v-else-if="section === 'timeline' && productionDocument"
                :document="productionDocument"
                :directory="project?.directory ?? ''"
                :generating="generating"
                :exporting="exporting"
                :exportingDraft="exportingDraft"
                :exportResult="exportResult"
                :jianyingResult="jianyingResult"
                :episodeNumber="selectedEpisode?.number"
                :flushSave="() => saveStudio(true)"
                @dirty="markStudioDirty"
                @addSubtitle="addSubtitle"
                @sync="syncGeneration(true)"
                @generateSound="generateTimelineSound"
                @exportMovie="exportTimelineMovie"
                @exportRoughCut="exportTimelineRoughCut"
                @exportDraft="exportTimelineDraft" />
              <studioSkillPanel v-else-if="section === 'skills'" :studioKind="studioKind" :scene="section === 'skills' ? undefined : currentSkillScene" :runs="skillRuns" :refreshing="skillRunsLoading" @execute="executeStudioSkill" @refreshRuns="loadSkillRuns" />
              <costLedger v-else-if="section === 'cost'" :directory="project?.directory ?? ''" />
              <reviewPackagePanel v-else-if="section === 'review'" :directory="project?.directory ?? ''" :documentName="productionDocument?.name || project?.name || ''" />
            </section>
          </template>
        </section>
        <aside v-if="agentVisible" class="agentDock" aria-label="项目 Agent"><button class="agentCollapse" type="button" aria-label="收起 Agent" @click="agentVisible = false"><icon-layout-sidebar-right :size="17" /></button><agent v-model="agentVisible" :studioKind="studioKind" :studioScene="currentSkillScene" @event="handleAgentEvent" /></aside>
      </div>
      <footer class="canvasFooter"><div class="footerStatus"><span :class="{ online: !!project }" />{{ project ? "项目已连接" : "正在连接" }}</div><div class="footerCenter"><span>{{ sectionLabel }}</span><small>{{ projectSettings?.resolution || "1080P" }} · {{ projectSettings?.fps || 30 }} fps</small></div><div class="footerActions"><button type="button" @click="taskCenterVisible = true"><icon-receipt :size="16" />任务</button><button type="button" @click="settingsVisible = true"><icon-settings :size="16" />设置</button></div></footer>
    </main>
    <el-dialog v-model="assetDesignerDialog" class="assetDesignerDialog" width="min(1500px, 96vw)" top="3vh" alignCenter appendToBody destroyOnClose>
      <assetDesigner
        v-if="productionDocument && designerId"
        :directory="project?.directory ?? ''"
        :kind="designerKind"
        :document="productionDocument"
        :character="designerCharacter"
        :variantOwner="designerVariantOwner"
        :location="designerLocation"
        :prop="designerProp"
        :generating="generating"
        :imageModels="imageModels"
        :defaultImageModelKey="defaultModelKey('image')"
        @dirty="markStudioDirty"
        @confirm="confirmEntity"
        @voiceDesign="openVoiceDesigner"
        @generateReference="generateDesignerReference"
        @generateVariant="generateDesignerVariant"
        @generateVariantSource="generateDesignerVariantSource"
        @openOwner="openAssetDesigner('character', $event)"
        @attachReference="attachDesignerReference"
        @sendToCanvas="sendAssetToCanvas"
        @queryImpact="showImpact" />
    </el-dialog>
    <voiceDesignDialog v-if="productionDocument" v-model="voiceDesignerVisible" :directory="project?.directory ?? ''" :document="productionDocument" :characterId="voiceDesignerCharacterId" :audioModels="audioModels" :generating="generating" @dirty="markStudioDirty" @generate="generateVoiceDesign" />
    <videoDubbingDialog v-if="productionDocument && studioKind === 'shortDrama'" v-model="videoDubbingVisible" :directory="project?.directory ?? ''" :document="productionDocument" :audioModels="audioModels" :defaultAudioModelKey="defaultModelKey('audio')" :generating="generating" @generate="generateVideoDubbing" />
    <globalStyleDialog v-if="studioKind === 'shortDrama'" v-model="styleLibraryVisible" :directory="project?.directory ?? ''" @saved="handleProjectSettingsSaved" />
    <comicStyleDialog v-else v-model="styleLibraryVisible" :directory="project?.directory ?? ''" @saved="handleProjectSettingsSaved" />
    <studioTaskCenter v-model="taskCenterVisible" :directory="project?.directory ?? ''" />
    <settings v-model="settingsVisible" />
  </div>
</template>
<script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, onScopeDispose, provide, ref, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconBox, IconChevronLeft, IconChevronRight, IconFileText, IconLayoutGrid, IconLayoutSidebarRight, IconMessageChatbot, IconMicrophone, IconMovie, IconPhoto, IconPlus, IconPointer, IconReceipt, IconSettings, IconSparkles, IconUser, IconWand, IconWaveSine } from "@tabler/icons-vue";
import logoUrl from "@solodrama/assets/logo.svg";
import { emptyComicDocument, episodeDeliverablePath, type ComicDocument, type ProductionAsset, type ProductionCharacter, type ProductionDocument, type ProductionEpisode, type ProductionLocation, type ProductionProp, type ProductionScene, type ProductionShot } from "@solodrama/production";
import type { ProjectGenerationModel, SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { projectSettingsPath, readSoloDramaProject } from "@solodrama/node-shared/projectSettings";
import { shortDramaQuickTools, type StudioKind, type StudioQuickToolOption } from "@solodrama/node-shared/studioCatalog";
import { filterGenerationModels } from "@solodrama/node-shared/mediaModelFilter";
import { findStudioSkill, normalizeStudioSkillRun, studioSkillRunsPath, type StudioSkillRegistryEntry, type StudioSkillRun, type StudioSkillScene } from "@solodrama/node-shared/studioSkills";
import type { AgentEvent } from "@solodrama/server/agent/types";
import { useWorkspaceStore, type Project } from "@/stores/workspace";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { openStudioProject } from "@/lib/studioProject";
import http from "@/lib/http";
import agent from "@/components/agent/index.vue";
import globalStyleDialog from "@/pages/workspace/panels/production/globalStyleDialog.vue";
import assetDesigner from "@/pages/workspace/panels/production/assetDesigner.vue";
import creationProcess from "@/pages/workspace/panels/production/creationProcess.vue";
import shotStoryboard from "@/pages/workspace/panels/production/shotStoryboard.vue";
import productionTimeline from "@/pages/workspace/panels/production/productionTimeline.vue";
import voiceDesignDialog from "@/pages/workspace/panels/production/voiceDesignDialog.vue";
import videoDubbingDialog from "./videoDubbingDialog.vue";
import costLedger from "@/pages/workspace/panels/production/costLedger.vue";
import reviewPackagePanel from "@/pages/workspace/panels/production/reviewPackagePanel.vue";
import scriptSegmenter from "@/pages/workspace/panels/production/scriptSegmenter.vue";
import comicStyleDialog from "./comicStyleDialog.vue";
import comicStudioEditor from "./comicStudioEditor.vue";
import studioTaskCenter from "./studioTaskCenter.vue";
import studioSkillPanel from "./studioSkillPanel.vue";
import settings from "@/components/settings/index.vue";
import canvasHost from "@/pages/workspace/panels/canvas/canvasHost.vue";
import type { CanvasPublishResult } from "@/pages/workspace/panels/production/canvasSourceTypes";

type StudioSection = "overview" | "script" | "assets" | "storyboard" | "timeline" | "skills" | "cost" | "review" | "canvas";
type RailItem = { value: StudioSection; label: string; icon: Component };
type StartAction = { label: string; icon: Component; run: () => unknown; isNew?: boolean };
type MediaModel = { providerId: string; providerLabel?: string; modelId: string; label: string; type: "image" | "video" | "audio"; category?: string; imageSizes?: string[]; imageRatios?: string[]; durationResolutionMap?: { duration: number[]; resolution: string[] }[]; voices?: { title: string; voice: string }[] };
type LanguageModel = { providerId: string; providerLabel: string; modelId: string; label: string };
type AssetKind = "character" | "location" | "prop";
type AssetRecord = { id: string; kind: AssetKind; name: string; confirmed: boolean; referenceCount: number };
type ComicPanelGenerationPayload = { panelId: string; providerId: string; modelId: string; prompt?: string; negativePrompt?: string; ratio?: string; size?: string };
type ComicVoiceGenerationPayload = { bubbleId: string; providerId: string; modelId: string; voice?: string; speed?: number; language?: string; format?: string };
type GenerationResult = { itemId: string; taskId: string };
type ExportResult = { outputPath: string; bytes: number; assetId?: string; mode?: "draft" | "formal" };
type JianyingResult = { draftPath: string; metaPath?: string; readmePath?: string; durationSeconds?: number; clips?: number; subtitles?: number; hasNarration?: boolean; hasBgm?: boolean };
const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();
const project = ref<Project>();
const projectSettings = ref<SoloDramaProjectSettings>();
const productionDocument = ref<ProductionDocument>();
const selectedEpisodeId = ref("");
const scriptEditing = ref(false);
const scriptDraft = ref("");
type ScriptMode = "edit" | "upload" | "novel" | "doctor" | "idea";
const scriptMode = ref<ScriptMode>("edit");
const scriptModes: readonly { value: ScriptMode; label: string }[] = [
  { value: "edit", label: "剧本创作" },
  { value: "upload", label: "上传剧本" },
  { value: "novel", label: "小说改编" },
  { value: "doctor", label: "剧本医生" },
  { value: "idea", label: "创意生成" },
];
const scriptSaving = ref(false);
const loading = ref(true);
const error = ref("");
const agentVisible = ref(window.matchMedia("(min-width: 901px)").matches);
const settingsVisible = ref(false);
const taskCenterVisible = ref(false);
const styleLibraryVisible = ref(false);
const quickToolPage = ref(0);
const selectedTool = ref<"move" | "hand">("move");
const canvasHostRef = ref<InstanceType<typeof canvasHost>>();
const mediaModels = ref<MediaModel[]>([]);
const languageModels = ref<LanguageModel[]>([]);
const studioDirty = ref(false);
const studioSaving = ref(false);
const assetView = ref<"design" | "creation">("design");
const assetGuideVisible = ref(true);
const assetDesignerDialog = ref(false);
const designerKind = ref<AssetKind>("character");
const designerId = ref("");
const designerVariantOwnerId = ref("");
const voiceDesignerVisible = ref(false);
const videoDubbingVisible = ref(false);
const voiceDesignerCharacterId = ref("");
const selectedShotId = ref("");
const generating = ref(false);
const exporting = ref(false);
const exportingDraft = ref(false);
const exportResult = ref<ExportResult>();
const jianyingResult = ref<JianyingResult>();
const exportPath = ref("");
const skillRuns = ref<StudioSkillRun[]>([]);
const skillRunsLoading = ref(false);
const activeSkillRunId = ref("");
let skillRunsWrite = Promise.resolve();
const skillArtifactBaselines = new Map<string, { directory: string; values: Record<string, string | undefined> }>();
const comicDirty = ref(false);
const comicGenerationBusy = ref(false);
let comicPollTimer: ReturnType<typeof setInterval> | undefined;
provide("canvas", () => canvasHostRef.value?.getCanvasContext());
provide("mentionCanvas", () => canvasHostRef.value?.mentionSource);
provide("activateCanvasPanel", () => selectSection("assets"));
provide("performWorkspaceFileAction", (directory: string, action: "copy" | "rename" | "move" | "delete", path: string, target?: string, entryType: "canvas" | "directory" = "canvas") =>
  canvasHostRef.value?.performFileAction(directory, action, path, target, entryType) ?? Promise.reject(new Error("画布尚未就绪")));
const studioKind = computed<StudioKind>(() => projectSettings.value?.studioKind === "comic" || project.value?.studioKind === "comic" ? "comic" : "shortDrama");
const studioModule = computed<"shortDrama" | "comic">(() => studioKind.value === "comic" ? "comic" : "shortDrama");
const episodes = computed(() => [...(productionDocument.value?.episodes ?? [])].sort((left, right) => left.number - right.number));
const comicChapters = computed(() => productionDocument.value?.comic?.chapters ?? []);
const comicImageModels = computed(() => mediaModels.value.filter((model): model is MediaModel & { type: "image" } => model.type === "image"));
const comicAudioModels = computed(() => mediaModels.value.filter((model): model is MediaModel & { type: "audio" } => model.type === "audio"));
const defaultComicImageModelKey = computed(() => defaultModelKey("image"));
const defaultComicAudioModelKey = computed(() => defaultModelKey("audio") || (comicAudioModels.value[0] ? modelKey(comicAudioModels.value[0]) : ""));
const comicGeneratingPanelIds = computed(() => (productionDocument.value?.generationJobs ?? []).filter(job => job.kind === "comicPanelImage" && job.status === "generating").map(job => job.targetId));
const comicGeneratingBubbleIds = computed(() => (productionDocument.value?.generationJobs ?? []).filter(job => job.kind === "comicVoice" && job.status === "generating").map(job => job.targetId));
const comicPendingGeneration = computed(() => (productionDocument.value?.generationJobs ?? []).some(job => (job.kind === "comicPanelImage" || job.kind === "comicVoice") && job.status === "generating"));
const comicGenerationJobs = computed(() => (productionDocument.value?.generationJobs ?? []).filter(job => job.kind === "comicPanelImage" || job.kind === "comicVoice"));
const selectedEpisode = computed(() => episodes.value.find(item => item.id === selectedEpisodeId.value));
const imageModels = computed(() => filterGenerationModels(mediaModels.value.filter((model): model is MediaModel & { type: "image" } => model.type === "image")));
const videoModels = computed(() => filterGenerationModels(mediaModels.value.filter((model): model is MediaModel & { type: "video" } => model.type === "video")));
const audioModels = computed(() => mediaModels.value.filter((model): model is MediaModel & { type: "audio" } => model.type === "audio").map(model => ({ ...model, providerLabel: model.providerLabel ?? model.label })));
const shotContexts = computed(() => episodes.value.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot })))));
const shotRows = computed(() => shotContexts.value.map(item => ({ ...item.shot, episodeNumber: item.episode.number, sceneTitle: item.scene.title })));
const shotOptions = computed(() => shotContexts.value.map(item => ({
  id: item.shot.id,
  label: `第${item.episode.number}集 · 场${item.scene.number} · 镜头${item.shot.number} · ${item.shot.title || item.shot.description.slice(0, 18)}`,
  sceneTitle: item.scene.title,
  episodeId: item.episode.id,
  episodeNumber: item.episode.number,
  episodeTitle: item.episode.title,
  shotNumber: item.shot.number,
})));
const selectedShotContext = computed(() => shotContexts.value.find(item => item.shot.id === selectedShotId.value));
const selectedShot = computed(() => selectedShotContext.value?.shot);
const assetRecords = computed<AssetRecord[]>(() => [
  ...(productionDocument.value?.characters ?? []).map(item => ({ id: item.id, kind: "character" as const, name: item.name, confirmed: item.confirmed, referenceCount: item.referenceImages.length })),
  ...(productionDocument.value?.locations ?? []).map(item => ({ id: item.id, kind: "location" as const, name: item.name, confirmed: item.confirmed, referenceCount: item.referenceImages.length })),
  ...(productionDocument.value?.props ?? []).map(item => ({ id: item.id, kind: "prop" as const, name: item.name, confirmed: item.confirmed, referenceCount: item.referenceImages.length })),
]);
const designerCharacter = computed(() => designerKind.value === "character" ? productionDocument.value?.characters.find(item => item.id === designerId.value) : undefined);
const designerVariantOwner = computed(() => designerKind.value === "character" ? productionDocument.value?.characters.find(item => item.id === designerVariantOwnerId.value) : undefined);
const designerLocation = computed(() => designerKind.value === "location" ? productionDocument.value?.locations.find(item => item.id === designerId.value) : undefined);
const designerProp = computed(() => designerKind.value === "prop" ? productionDocument.value?.props.find(item => item.id === designerId.value) : undefined);
function modelKey(model: LanguageModel | MediaModel) { return JSON.stringify([model.providerId, model.modelId]); }
function defaultModelKey(type: "image" | "video" | "audio" | "text") {
  const selection: ProjectGenerationModel | undefined = projectSettings.value?.generationModels?.[type];
  if (!selection) return "";
  const models: Array<LanguageModel | MediaModel> = type === "text" ? languageModels.value : mediaModels.value.filter(model => model.type === type);
  const providerIds = new Set(models.map(model => model.providerId));
  const providerId = resolveMediaProviderId(selection.providerId, providerIds);
  const model = models.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === selection.modelId);
  return model ? modelKey(model) : "";
}
function defaultMediaModel(type: "image" | "video" | "audio") {
  const selected = mediaModels.value.find(model => model.type === type && modelKey(model) === defaultModelKey(type));
  return selected ?? mediaModels.value.find(model => model.type === type);
}
const railItems = computed<RailItem[]>(() => [
  { value: "script", label: studioKind.value === "comic" ? "漫画剧本" : "剧本", icon: IconFileText },
  { value: "assets", label: studioKind.value === "comic" ? "角色与场景" : "制作资产库", icon: IconLayoutGrid },
  { value: "storyboard", label: studioKind.value === "comic" ? "画格与分镜" : "分镜", icon: IconPhoto },
  { value: "skills", label: "技能", icon: IconSparkles },
  { value: "timeline", label: studioKind.value === "comic" ? "动态漫画" : "剪辑", icon: IconMovie },
  { value: "review", label: "交付", icon: IconBox },
]);
const section = computed<StudioSection>(() => {
  const value = String(route.params.section || "assets") as StudioSection;
  if (value === "overview" || value === "canvas") return "assets";
  return railItems.value.some(item => item.value === value) || value === "cost" ? value : "assets";
});
const currentSkillScene = computed<StudioSkillScene>(() => {
  if (studioKind.value === "comic") return "comic";
  if (section.value === "assets") return "assets";
  if (section.value === "storyboard") return "storyboard";
  if (section.value === "timeline") return "production";
  return "script";
});
const currentSceneLabel = computed(() => sceneLabelOf(currentSkillScene.value));
const sectionLabel = computed(() => railItems.value.find(item => item.value === section.value)?.label ?? (section.value === "cost" ? "成本任务" : "制作资产库"));
const sectionDescription = computed(() => {
  return ({ script: studioKind.value === "comic" ? "使用 漫剧编剧台 从灵感、章节梗概或已有剧本建立漫画剧本。" : "从一个点子、已有剧本或小说开始创作。", assets: "角色、场景、道具与一致性资产。", storyboard: studioKind.value === "comic" ? "拆分章节、页面、画格与对白。" : "拆分镜头、建立分镜与版本。", timeline: studioKind.value === "comic" ? "编排动态漫画时间轴。" : "配音、字幕、音乐与成片剪辑。", skills: "发现、配置并执行当前工作室的技能。", cost: "生成任务、成本与执行记录。", review: "确认交付状态并整理提审内容。", overview: "", canvas: "" } as Record<StudioSection, string>)[section.value];
});
const sectionCountText = computed(() => section.value === "script" ? `${studioKind.value === "comic" ? comicChapters.value.length : episodes.value.length} ${studioKind.value === "comic" ? "章" : "集"}` : section.value === "storyboard" ? `${studioKind.value === "comic" ? comicChapters.value.reduce((total, chapter) => total + chapter.pages.reduce((pageTotal, page) => pageTotal + page.panels.length, 0), 0) : shotRows.value.length} ${studioKind.value === "comic" ? "个画格" : "个镜头"}` : section.value === "timeline" ? `${studioKind.value === "comic" ? productionDocument.value?.comic?.motionItems.length ?? 0 : productionDocument.value?.timeline.length ?? 0} 个${studioKind.value === "comic" ? "动态片段" : "片段"}` : section.value === "skills" ? `${skillRuns.value.length} 次执行记录` : section.value === "cost" ? `${productionDocument.value?.generationJobs.length ?? 0} 个任务` : "");
const sectionAgentPrompt = computed(() => `请分析当前${studioKind.value === "comic" ? "漫画" : "短剧"}项目的${sectionLabel.value}，指出缺失项、风险与下一步可执行操作。`);
const scriptIdeaPrompt = computed(() => studioKind.value === "comic"
  ? "请使用漫画工作室的 漫剧编剧台 流程，从一个点子开始创作漫画剧本；先建立章节、页面和画格结构，不要按短剧分集剧本流程处理。"
  : "请使用短剧工作室的剧本创作流程，从一个点子开始创作短剧剧本，并整理分集、场次和镜头。");
const storyboardPrompt = computed(() => studioKind.value === "comic"
  ? "请使用漫画工作室流程，根据当前漫画剧本拆分章节、页面和画格，补齐页面布局、对白、旁白和拟声词；不要创建短剧分集分镜。"
  : "请使用短剧工作室流程，根据当前剧本拆分镜头，并建立分镜故事板。");
function sceneLabelOf(scene: StudioSkillScene) {
  return ({ script: "剧本创作", assets: "制作资产库", storyboard: "画格/分镜", director: "3D导演", production: "剪辑与成片", promotion: "宣发", comic: "漫画工作室" } as Record<StudioSkillScene, string>)[scene];
}
function studioContextFor(scene: StudioSkillScene) {
  const studio = studioKind.value === "comic" ? "当前项目是漫画工作室。请始终使用 漫剧编剧台、章节、页面、画格、对白、旁白和拟声词的漫画工作流，不要引导用户去创作短剧剧本。" : "当前项目是短剧工作室。请使用剧本、分集、场次、镜头、分镜和 Take 的短剧工作流。";
  return `${studio} 当前场景=${sceneLabelOf(scene)}；当前技能作用域=${scene}。项目、场景和 Skill 必须隔离：不得因为用户输入相似关键词而切换到另一工作室或场景；如果用户要求其他场景，先明确要求用户切换场景。`;
}
const studioContext = computed(() => studioContextFor(currentSkillScene.value));
const comicQuickTools: StudioQuickToolOption[] = [
  { id: "comic漫剧编剧台", label: "漫剧编剧台", description: "从一个点子或梗概生成漫画剧本、章节与页面结构。" },
  { id: "comicPageLayout", label: "页面布局", description: "为章节页面选择版式、画格形状、尺寸和阅读顺序。" },
  { id: "comicPanelPrompt", label: "画格生成", description: "根据画格描述、角色和场景资产准备一致性画面提示词。" },
  { id: "comicDialogue", label: "对白与旁白", description: "整理画格对白、旁白、气泡和拟声词，并检查阅读顺序。" },
  { id: "comicConsistency", label: "角色一致性", description: "检查同一角色跨章节的外形、服装、配色和参考图一致性。" },
  { id: "comicDynamic", label: "动态漫画", description: "把页面画格编排成镜头、时间轴和动态漫画预览。" },
];
const quickTools = computed(() => studioKind.value === "comic" ? comicQuickTools : shortDramaQuickTools);
const quickToolPages = computed(() => Math.max(1, Math.ceil(quickTools.value.length / 3)));
const visibleQuickTools = computed(() => quickTools.value.slice(quickToolPage.value * 3, quickToolPage.value * 3 + 3));
const reviewItems = computed(() => studioKind.value === "comic" ? [
  { label: "剧本", value: comicChapters.value.some(chapter => chapter.confirmed) ? "已确认" : "待确认", hint: `${comicChapters.value.filter(chapter => chapter.confirmed).length}/${comicChapters.value.length} 章已确认` },
  { label: "资产", value: `${productionDocument.value?.assets.length ?? 0} 项`, hint: `${productionDocument.value?.characters.length ?? 0} 个角色 · ${productionDocument.value?.locations.length ?? 0} 个场景` },
  { label: "画格", value: `${comicChapters.value.flatMap(chapter => chapter.pages.flatMap(page => page.panels)).filter(panel => panel.confirmed).length}/${comicChapters.value.flatMap(chapter => chapter.pages.flatMap(page => page.panels)).length}`, hint: "已确认画格 / 全部画格" },
  { label: "动态漫画", value: `${productionDocument.value?.comic?.motionItems.length ?? 0} 个片段`, hint: "动态漫画时间轴片段数" },
] : [
  { label: "剧本", value: episodes.value.some(episode => episode.confirmed) ? "已确认" : "待确认", hint: `${episodes.value.filter(episode => episode.confirmed).length}/${episodes.value.length} 集已确认` },
  { label: "资产", value: `${productionDocument.value?.assets.length ?? 0} 项`, hint: `${productionDocument.value?.characters.length ?? 0} 个角色 · ${productionDocument.value?.locations.length ?? 0} 个场景` },
  { label: "分镜", value: `${shotRows.value.filter(shot => shot.confirmed).length}/${shotRows.value.length}`, hint: "已确认镜头 / 全部镜头" },
  { label: "时间线", value: `${productionDocument.value?.timeline.length ?? 0} 个片段`, hint: "成片时间线片段数" },
]);
const characterActions: StartAction[] = [
  { label: "用 Agent 新建角色", icon: IconPlus, run: () => askAgent("请为当前项目新建一个角色，先与我确认角色定位与视觉方向。") },
  { label: "用 Agent 生成角色设定卡", icon: IconUser, run: () => askAgent("请为当前项目创建角色设定卡，整理外貌、性格、服装和一致性提示词。") },
  { label: "用 Agent 设计服化道", icon: IconWand, run: () => askAgent("请为当前角色设计服化道方案，并生成可执行的一致性资产提示词。") },
  { label: "用 Agent 参考图建角色", icon: IconPhoto, run: () => askAgent("我想用参考图创建角色，请引导我上传参考图并提取角色设定。") },
];
const sceneActions: StartAction[] = [
  { label: "用 Agent 新建场景", icon: IconPlus, run: () => askAgent("请为当前项目新建一个场景节点，并询问我场景用途。") },
  { label: "用 Agent 生成场景设定板", icon: IconLayoutGrid, run: () => askAgent("请为当前项目生成场景设定板，整理空间、光线、色彩和时代质感。") },
  { label: "用 Agent 生成昼夜天气变体", icon: IconSparkles, run: () => askAgent("请使用昼夜天气调整工具，为当前场景生成不同时间和天气版本。") },
  { label: "用 Agent 制作无人物空镜", icon: IconPhoto, run: () => askAgent("请为当前场景制作无人物空镜，保持原有空间结构和风格。") },
];
const productionActions = computed<StartAction[]>(() => studioKind.value === "comic" ? [
  { label: "创作漫画剧本", icon: IconFileText, run: () => selectSection("script"), isNew: true },
  { label: "章节与画格", icon: IconPhoto, run: () => selectSection("storyboard"), isNew: true },
  { label: "用 Agent 检查角色一致性", icon: IconUser, run: () => askAgent("请检查当前漫画项目的角色跨章节一致性，整理角色设定、参考图和需要修正的画格。"), isNew: true },
  { label: "动态漫画时间轴", icon: IconMovie, run: () => selectSection("timeline"), isNew: true },
  { label: "用 Agent 规划画格图片", icon: IconPhoto, run: () => askAgent("请根据当前漫画项目的章节、页面和画格，规划下一批需要生成的画格图片并准备一致性提示词。") },
  { label: "用 Agent 规划页面排版", icon: IconLayoutGrid, run: () => askAgent("请根据当前漫画剧本规划章节页面布局、画格形状、阅读顺序和对白位置。") },
] : [
  { label: "创作剧本", icon: IconFileText, run: () => selectSection("script"), isNew: true },
  { label: "分镜故事板", icon: IconPhoto, run: () => selectSection("storyboard"), isNew: true },
  { label: "3D 导演台", icon: IconBox, run: () => openDirectorStage(), isNew: true },
  { label: "多轨剪辑器", icon: IconMovie, run: () => selectSection("timeline"), isNew: true },
  { label: "用 Agent 规划图片生成", icon: IconPhoto, run: () => askAgent("请根据当前项目资产，规划下一张需要生成的图片并准备提示词。") },
  { label: "用 Agent 规划视频生成", icon: IconMovie, run: () => askAgent("请根据当前分镜，规划下一段需要生成的视频并准备提示词。") },
]);
async function loadProject() {
  loading.value = true;
  error.value = "";
  try {
    const projectId = String(route.params.projectId || "");
    project.value = await openStudioProject(projectId);
    const files = useWorkspaceFiles(project.value.directory);
    projectSettings.value = await readSoloDramaProject(files);
    const [document, availableLanguageModels, availableMediaModels] = await Promise.all([
      http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } }),
      http<LanguageModel[]>({ method: "GET", url: "/api/ai/models" }).catch(() => []),
      http<MediaModel[]>({ method: "GET", url: "/api/ai/media/models" }).catch(() => []),
    ]);
    const isComic = projectSettings.value?.studioKind === "comic" || project.value.studioKind === "comic";
    if (!isComic) {
      const creationMode = projectSettings.value?.shortDrama?.creationMode;
      if (route.params.section === "script" && creationMode === "uploadScript") scriptMode.value = "upload";
    }
    if (isComic && !document.comic) document.comic = emptyComicDocument();
    productionDocument.value = document;
    void loadSkillRuns();
    languageModels.value = availableLanguageModels;
    mediaModels.value = availableMediaModels;
    studioDirty.value = false;
    comicDirty.value = false;
    startComicGenerationPolling();
    if (!episodes.value.some(item => item.id === selectedEpisodeId.value)) selectedEpisodeId.value = episodes.value[0]?.id ?? "";
    if (!shotContexts.value.some(item => item.shot.id === selectedShotId.value)) selectedShotId.value = shotContexts.value[0]?.shot.id ?? "";
    exportPath.value = episodeDeliverablePath(selectedEpisode.value?.number ?? document.episodes[0]?.number ?? 1, document.output.format === "mov" ? "mov" : "mp4");
    scriptDraft.value = selectedEpisode.value?.script ?? "";
    if (route.params.section === "overview" || route.params.section === "canvas") await router.replace(`/studio/project/${projectId}/assets`);
  } catch (cause) {
    project.value = undefined;
    projectSettings.value = undefined;
    productionDocument.value = undefined;
    error.value = cause instanceof Error ? cause.message : "项目打开失败";
  } finally { loading.value = false; }
}
function goStudio() { void router.push("/studio"); }
function selectSection(value: StudioSection) {
  if (value === section.value) return;
  void router.push(`/studio/project/${project.value?.id || route.params.projectId}/${value}`);
}
function handleProjectSettingsSaved(value: SoloDramaProjectSettings) { projectSettings.value = value; }
function askAgent(prompt: string, scene: StudioSkillScene = currentSkillScene.value) {
  if (!project.value) { ElMessage.warning("项目尚未加载完成"); return; }
  const textModel = projectSettings.value?.generationModels?.text;
  const contextualPrompt = `${studioContextFor(scene)}

${prompt}`;
  workspaceStore.pendingAgentMessage = { directory: project.value.directory, prompt: contextualPrompt, model: textModel ? JSON.stringify([textModel.providerId, textModel.modelId]) : "", reasoningEffort: "", studioScene: scene };
  agentVisible.value = true;
}
function markStudioDirty() {
  studioDirty.value = true;
}
async function saveStudio(quiet = false) {
  const document = productionDocument.value;
  if (!project.value || !document || studioSaving.value) return false;
  if (!studioDirty.value) return true;
  studioSaving.value = true;
  try {
    if (projectSettings.value) await useWorkspaceFiles(project.value.directory).writeJson(projectSettingsPath, projectSettings.value);
    const saved = await http<ProductionDocument>({
      method: "PUT", url: "/api/production/save",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, document },
    });
    productionDocument.value = saved;
    studioDirty.value = false;
    if (!quiet) ElMessage.success("工作室数据已保存");
    return true;
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "保存失败");
    return false;
  } finally {
    studioSaving.value = false;
  }
}
function reloadAfterMutation(value: ProductionDocument) {
  productionDocument.value = value;
  if (!value.episodes.some(episode => episode.scenes.some(scene => scene.shots.some(shot => shot.id === selectedShotId.value)))) {
    selectedShotId.value = value.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots))[0]?.id ?? "";
  }
  studioDirty.value = false;
}
function selectShot(id: string) {
  selectedShotId.value = id;
}
function analyzeEpisode(episodeId: string) {
  const episode = episodes.value.find(item => item.id === episodeId);
  askAgent(`请使用短剧工作室的分镜分析流程，分析第${episode?.number ?? "当前"}集的剧本节奏、场次、镜头、对白和可执行视频提示词；先给出诊断，再给出可应用的修改建议。`);
}
async function confirmEntity(targetType: string, targetId: string, confirmed: boolean) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/entity/confirm",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, targetType, targetId, confirmed },
    }));
    ElMessage.success(confirmed ? "已确认" : "已取消确认");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "确认失败");
  }
}
async function startGeneration(targetType: string, targetId: string, mediaType: "image" | "video" | "audio", model: MediaModel, extra: Record<string, unknown> = {}) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  generating.value = true;
  try {
    await http<GenerationResult>({
      method: "POST", url: "/api/production/generation/start",
      data: {
        directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision,
        targetType, targetId, mediaType, providerId: model.providerId, modelId: model.modelId,
        ...extra,
      },
    });
    productionDocument.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } });
    studioDirty.value = false;
    ElMessage.success("任务已提交，可在任务中心查看进度");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "任务提交失败");
  } finally {
    generating.value = false;
  }
}
async function handleStudioGenerate(payload: Record<string, unknown>) {
  const providerIds = new Set(mediaModels.value.map(model => model.providerId));
  const providerId = resolveMediaProviderId(String(payload.providerId ?? ""), providerIds);
  const model = mediaModels.value.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === payload.modelId);
  if (!model) return ElMessage.warning("所选媒体模型不存在，请刷新后重试");
  const { targetType, targetId, mediaType, providerId: _providerId, modelId: _modelId, ...extra } = payload;
  await startGeneration(String(targetType), String(targetId), mediaType as "image" | "video" | "audio", model, extra);
}
function pickMediaModel(key?: string) {
  if (!key) return undefined;
  const providerIds = new Set(mediaModels.value.map(model => model.providerId));
  try {
    const [providerId, modelId] = JSON.parse(key) as [string, string];
    const resolvedProviderId = resolveMediaProviderId(providerId, providerIds);
    return mediaModels.value.find(model => resolveMediaProviderId(model.providerId, providerIds) === resolvedProviderId && model.modelId === modelId);
  } catch { return undefined; }
}
async function generateDesignerReference(kind: AssetKind, id: string, modelKeyValue?: string) {
  const targetType = kind === "character" ? "characterReference" : kind === "location" ? "locationReference" : "propReference";
  const model = pickMediaModel(modelKeyValue) ?? defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  await startGeneration(targetType, id, "image", model);
}
async function generateDesignerVariant(kind: AssetKind, id: string, variantId: string, modelKeyValue?: string) {
  const entity = kind === "character" ? productionDocument.value?.characters.find(item => item.id === id)
    : kind === "location" ? productionDocument.value?.locations.find(item => item.id === id)
      : productionDocument.value?.props.find(item => item.id === id);
  const variant = entity?.variants?.find(item => item.id === variantId);
  if (!entity?.masterImageAssetId && !entity?.referenceImages.length) return ElMessage.warning("请先把一张参考图设为主图");
  if (!variant?.prompt.trim()) return ElMessage.warning("请先填写变体提示词");
  const targetType = kind === "character" ? "characterReference" : kind === "location" ? "locationReference" : "propReference";
  const model = pickMediaModel(modelKeyValue) ?? defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  await startGeneration(targetType, id, "image", model, { variantId, prompt: variant.prompt.trim() });
}
async function generateDesignerVariantSource(id: string, ownerId: string, prompt: string, modelKeyValue?: string) {
  const owner = productionDocument.value?.characters.find(item => item.id === ownerId);
  const masterImageAssetId = owner?.masterImageAssetId ?? owner?.referenceImages[0]?.assetId;
  if (!owner) return ElMessage.warning("所属主角色不存在，请刷新后重试");
  if (!masterImageAssetId || !productionDocument.value?.assets.some(asset => asset.id === masterImageAssetId && asset.type === "image")) return ElMessage.warning("请先为主角色生成或关联一张主图");
  if (!prompt.trim()) return ElMessage.warning("请先填写变体提示词");
  const model = pickMediaModel(modelKeyValue) ?? defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  await startGeneration("characterReference", id, "image", model, { prompt: prompt.trim(), referenceAssetIds: [masterImageAssetId] });
}
async function attachDesignerReference(kind: AssetKind, id: string, assetId: string) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/asset/reference",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, targetType: kind, targetId: id, assetId, confirmed: false },
    }));
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "关联参考图失败");
  }
}
async function showImpact(kind: AssetKind, id: string) {
  if (!project.value) return;
  try {
    const result = await http<{ count: number; shots: { episodeNumber: number; sceneNumber: number; shotNumber: number }[] }>({
      method: "GET", url: "/api/production/impact", params: { directory: project.value.directory, targetType: kind, targetId: id },
    });
    ElMessage.info(result.count ? `该设定影响 ${result.count} 个镜头：${result.shots.map(item => `${item.episodeNumber}-${item.sceneNumber}-${item.shotNumber}`).join("、")}` : "当前没有镜头引用该设定");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "影响查询失败");
  }
}
async function sendAssetToCanvas(assetId: string) {
  const asset = productionDocument.value?.assets.find(item => item.id === assetId);
  if (!asset || !project.value || !canvasHostRef.value?.canvasReady) return ElMessage.warning("画布尚未就绪，无法送入素材");
  if (!await saveStudio(true)) return;
  const directory = project.value.directory;
  const canvasPath = canvasHostRef.value.canvasId;
  if (!canvasPath) return ElMessage.warning("请先打开一个画布");
  await canvasHostRef.value.flushSave();
  let result: CanvasPublishResult;
  try {
    result = await http<CanvasPublishResult>({
      method: "POST", url: "/api/production/canvas/publish",
      data: { directory, expectedRevision: productionDocument.value?.revision ?? 0, canvasPath, targets: [{ entityType: "asset", entityId: asset.id }] },
    });
  } catch (cause) {
    await canvasHostRef.value.reloadCanvas(directory, canvasPath).catch(() => undefined);
    return ElMessage.error(cause instanceof Error ? cause.message : "送入画布失败");
  }
  reloadAfterMutation(result.document);
  await canvasHostRef.value.reloadCanvas(directory, canvasPath);
  const nodeId = result.bindings[0]?.nodeId;
  if (nodeId) await canvasHostRef.value.focusDocumentNode(directory, canvasPath, nodeId).catch(() => undefined);
  ElMessage.success(result.created ? "已送入画布并创建素材节点" : "该素材已在画布同步");
}
function openAssetDesigner(kind: AssetKind, id: string, variantOwnerId = "") {
  designerKind.value = kind;
  designerId.value = id;
  designerVariantOwnerId.value = kind === "character" ? variantOwnerId : "";
  assetDesignerDialog.value = true;
}
function openVoiceDesigner(characterId: string) {
  voiceDesignerCharacterId.value = characterId;
  voiceDesignerVisible.value = true;
}
function addAssetEntity(kind: AssetKind) {
  const document = productionDocument.value;
  if (!document) return;
  const now = Date.now();
  if (kind === "character") {
    const entity: ProductionCharacter = { id: crypto.randomUUID(), name: "新角色", description: "", appearance: "", visualDescription: "", personality: "", age: "", clothingVersions: [], visualProfile: { face: "", hair: "", body: "", style: "" }, referenceImages: [], voice: {}, relationships: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.characters.push(entity);
    openAssetDesigner(kind, entity.id);
  } else if (kind === "location") {
    const entity: ProductionLocation = { id: crypto.randomUUID(), name: "新场景", description: "", spatialStructure: "", lighting: "", colorPalette: "", timeOfDay: "", atmosphere: "", referenceImages: [], propIds: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.locations.push(entity);
    openAssetDesigner(kind, entity.id);
  } else {
    const entity: ProductionProp = { id: crypto.randomUUID(), name: "新道具", description: "", referenceImages: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.props.push(entity);
    openAssetDesigner(kind, entity.id);
  }
  markStudioDirty();
}
async function generateVideoDubbing(payload: Record<string, unknown>) {
  const providerIds = new Set(audioModels.value.map(item => item.providerId));
  const providerId = resolveMediaProviderId(String(payload.providerId ?? ""), providerIds);
  const model = audioModels.value.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === payload.modelId);
  if (!model) return ElMessage.warning("所选音频模型不存在，请刷新后重试");
  const { providerId: _providerId, modelId: _modelId, ...extra } = payload;
  await startGeneration("videoDubbing", String(payload.targetId), "audio", model, extra);
}
async function generateVoiceDesign(payload: Record<string, unknown>) {
  const providerIds = new Set(audioModels.value.map(item => item.providerId));
  const providerId = resolveMediaProviderId(String(payload.providerId ?? ""), providerIds);
  const model = audioModels.value.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === payload.modelId);
  if (!model) return ElMessage.warning("所选语音模型不存在，请刷新后重试");
  if (!voiceDesignerCharacterId.value) return ElMessage.warning("请选择角色");
  const { providerId: _providerId, modelId: _modelId, ...extra } = payload;
  await startGeneration("voiceDesign", voiceDesignerCharacterId.value, "audio", model, extra);
}
async function syncGeneration(resume = true) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  const pending = document.generationJobs.some(job => job.status === "generating")
    || shotContexts.value.some(item => item.shot.takes.some(take => take.status === "generating"));
  if (!pending) return;
  if (studioDirty.value && !await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/status",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, resume },
    }));
  } catch (cause) {
    if ((cause as { status?: number }).status === 409) await loadProject();
  }
}
async function cancelTask(taskId: string) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/cancel",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, taskIds: [taskId] },
    }));
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "取消失败");
  }
}
async function selectTake(takeId: string) {
  const shot = selectedShot.value;
  const document = productionDocument.value;
  if (!shot || !document || !project.value) return;
  if (!await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/take/select",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, shotId: shot.id, takeId },
    }));
    ElMessage.success("已设为正式 Take，并更新视频时间轴");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "选择失败");
  }
}
async function selectShotTake(shotId: string, takeId: string) {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  try {
    reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/take/select",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, shotId, takeId },
    }));
    ElMessage.success("已设为正式 Take，并更新视频时间轴");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "选择失败");
  }
}
function splitShot() {
  const context = selectedShotContext.value;
  if (!context) return;
  const index = context.scene.shots.findIndex(item => item.id === context.shot.id);
  const now = Date.now();
  const next: ProductionShot = {
    ...structuredClone(context.shot), id: crypto.randomUUID(), number: context.shot.number + 1,
    title: `${context.shot.title || "镜头"}（拆分）`, takes: [], selectedTakeId: undefined, storyboardAssetId: undefined,
    confirmed: false, revision: 0, createdAt: now, updatedAt: now,
  };
  for (const shot of context.scene.shots.slice(index + 1)) shot.number += 1;
  context.scene.shots.splice(index + 1, 0, next);
  selectedShotId.value = next.id;
  markStudioDirty();
}
function mergeNextShot() {
  const context = selectedShotContext.value;
  if (!context) return;
  const index = context.scene.shots.findIndex(item => item.id === context.shot.id);
  const next = context.scene.shots[index + 1];
  if (!next) return ElMessage.warning("当前已经是最后一个镜头");
  const current = context.shot;
  current.title = [current.title, next.title].filter(Boolean).join(" / ");
  current.description = [current.description, next.description].filter(Boolean).join("\n");
  current.action = [current.action, next.action].filter(Boolean).join("\n");
  current.dialogue = [current.dialogue, next.dialogue].filter(Boolean).join("\n");
  for (const take of next.takes) { take.shotId = current.id; take.selected = false; current.takes.push(take); }
  // ACT: 合并后由用户通过 Take 采用接口重新选择正式 Take；完整保存不得自动采用。
  current.updatedAt = Date.now();
  current.revision += 1;
  context.scene.shots.splice(index + 1, 1);
  context.scene.shots.forEach((shot, shotIndex) => { shot.number = shotIndex + 1; });
  markStudioDirty();
}
function moveShot(direction: -1 | 1) {
  const context = selectedShotContext.value;
  if (!context) return;
  const shots = context.scene.shots;
  const index = shots.findIndex(item => item.id === context.shot.id);
  const target = index + direction;
  if (target < 0 || target >= shots.length) return;
  [shots[index], shots[target]] = [shots[target]!, shots[index]!];
  shots.forEach((shot, shotIndex) => { shot.number = shotIndex + 1; });
  markStudioDirty();
}
function addSubtitle() {
  const document = productionDocument.value;
  const shot = selectedShot.value;
  if (!document || !shot) return;
  const start = shotContexts.value.slice(0, shotContexts.value.findIndex(item => item.shot.id === shot.id)).reduce((sum, item) => sum + item.shot.duration, 0);
  document.timeline.push({ id: crypto.randomUUID(), kind: "subtitle", shotId: shot.id, start, duration: shot.duration, track: "subtitle", text: shot.dialogue, volume: 1, muted: false, transition: "cut" });
  markStudioDirty();
}
async function generateTimelineSound(payload?: { kind: "music" | "sfx"; prompt: string }) {
  const document = productionDocument.value;
  if (!document) return;
  const model = defaultMediaModel("audio");
  if (!model) return ElMessage.warning("请先配置音频模型");
  const prompt = payload?.prompt?.trim();
  if (!prompt) return ElMessage.warning("请描述音乐或音效");
  await startGeneration(payload?.kind ?? "music", document.id, "audio", model, { prompt });
}
async function exportTimelineMovie(path?: string) {
  if (path?.trim()) exportPath.value = path.trim();
  await exportTimelineFile("formal");
}
async function exportTimelineRoughCut(path?: string) {
  if (path?.trim()) exportPath.value = path.trim();
  await exportTimelineFile("draft");
}
async function exportTimelineDraft(path?: string) {
  if (path?.trim()) exportPath.value = path.trim();
  await exportJianyingDraft();
}
async function exportJianyingDraft() {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  exportingDraft.value = true;
  jianyingResult.value = undefined;
  try {
    jianyingResult.value = await http<JianyingResult>({ method: "POST", url: "/api/production/timeline/jianying", data: { directory: project.value.directory }, timeout: 30 * 60 * 1000 });
    ElMessage.success("剪映草稿已生成");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "剪映草稿导出失败");
  } finally {
    exportingDraft.value = false;
  }
}
async function exportTimelineFile(mode: "draft" | "formal") {
  const document = productionDocument.value;
  if (!document || !project.value) return;
  if (!await saveStudio(true)) return;
  exporting.value = true;
  try {
    exportResult.value = await http<ExportResult>({
      method: "POST", url: "/api/production/timeline/export",
      data: { directory: project.value.directory, outputPath: exportPath.value, mode, width: document.output.width, height: document.output.height, fps: document.output.fps },
      timeout: 30 * 60 * 1000,
    });
    productionDocument.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } });
    studioDirty.value = false;
    ElMessage.success(mode === "formal" ? "正式成片导出完成" : "粗剪已导出（草稿）");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : mode === "formal" ? "正式成片导出失败" : "粗剪导出失败");
  } finally {
    exporting.value = false;
  }
}
async function loadSkillRuns() {
  const directory = project.value?.directory;
  if (!directory) return;
  skillRunsLoading.value = true;
  try {
    const files = useWorkspaceFiles(directory);
    const { entries } = await files.list(".solodrama").catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
    if (!entries.some(entry => entry.name === "studioSkillRuns.json" && entry.type === "file")) {
      skillRuns.value = [];
      return;
    }
    const value = await files.readJson<{ runs?: StudioSkillRun[] }>(studioSkillRunsPath);
    skillRuns.value = Array.isArray(value.runs) ? value.runs.slice(0, 200).map(normalizeStudioSkillRun) : [];
  } catch {
    skillRuns.value = [];
  } finally {
    skillRunsLoading.value = false;
  }
}
async function persistSkillRuns() {
  const directory = project.value?.directory;
  if (!directory) return;
  const snapshot = skillRuns.value.map(run => ({ ...run }));
  skillRunsWrite = skillRunsWrite.catch(() => undefined).then(async () => {
    await useWorkspaceFiles(directory).writeJson(studioSkillRunsPath, { runs: snapshot });
  });
  await skillRunsWrite;
}
async function openDirectorStage() {
  const context = canvasHostRef.value?.getCanvasContext();
  if (!context) return ElMessage.warning("请先打开制作资产库画布");
  try {
    await context.call({ name: "addNode", args: { type: "remote-director3dNode", label: "3D导演台" } });
    ElMessage.success("已创建 3D 导演台节点");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "3D 导演台创建失败");
  }
}
async function executeStudioSkill(payload: { skill: StudioSkillRegistryEntry; parameters: Record<string, string | number>; scene?: StudioSkillScene; prompt: string }) {
  const scene = payload.scene ?? (section.value === "skills" ? payload.skill.sceneScopes[0] : currentSkillScene.value) ?? currentSkillScene.value;
  if (!payload.skill.sceneScopes.includes(scene)) return ElMessage.warning(`当前场景是${currentSceneLabel.value}，不能执行「${payload.skill.displayName}」；请切换到对应场景`);
  const now = Date.now();
  const run: StudioSkillRun = {
    id: crypto.randomUUID(),
    skillId: payload.skill.id,
    skillName: payload.skill.name,
    displayName: payload.skill.displayName,
    studioKind: studioKind.value,
    scene,
    state: "queued",
    prompt: payload.prompt,
    parameters: payload.parameters,
    createdAt: now,
    updatedAt: now,
  };
  skillRuns.value = [run, ...skillRuns.value].slice(0, 200);
  activeSkillRunId.value = run.id;
  const directory = project.value?.directory;
  if (directory) {
    const files = useWorkspaceFiles(directory);
    const values: Record<string, string | undefined> = {};
    for (const path of payload.skill.outputContract.persistTo ?? []) values[path] = await files.readText(path).catch(() => undefined);
    skillArtifactBaselines.set(run.id, { directory, values });
  }
  await persistSkillRuns();
  askAgent(payload.prompt, scene);
  run.state = "running";
  run.updatedAt = Date.now();
  await persistSkillRuns();
}
function handleAgentEvent(event: AgentEvent) {
  const run = skillRuns.value.find(item => item.id === activeSkillRunId.value);
  if (!run) return;
  if (event.type === "session") {
    run.conversationFile = event.file;
    run.runId = event.runId;
    run.state = "running";
  } else if (event.type === "done") {
    run.state = "verifying";
    activeSkillRunId.value = "";
    void verifySkillRun(run);
  } else if (event.type === "error") {
    run.state = "failed";
    run.error = event.message;
    activeSkillRunId.value = "";
    skillArtifactBaselines.delete(run.id);
  } else if (["userMessage", "text", "thinking", "tool", "canvasCall", "question", "accepted", "queue"].includes(event.type)) {
    run.state = "running";
  } else {
    return;
  }
  run.updatedAt = Date.now();
  void persistSkillRuns();
}

async function verifySkillRun(run: StudioSkillRun) {
  const skill = findStudioSkill(run.skillId);
  const baseline = skillArtifactBaselines.get(run.id);
  const expectedPaths = skill?.outputContract.persistTo ?? [];
  const changedPaths: string[] = [];
  const missingPaths: string[] = [];
  if (baseline) {
    const files = useWorkspaceFiles(baseline.directory);
    for (const path of expectedPaths) {
      const current = await files.readText(path).catch(() => undefined);
      if (current === undefined) missingPaths.push(path);
      else if (baseline.values[path] !== current) changedPaths.push(path);
    }
  } else {
    missingPaths.push(...expectedPaths);
  }
  const verified = expectedPaths.length > 0 && missingPaths.length === 0 && changedPaths.length > 0;
  const reason = expectedPaths.length === 0
    ? "该技能没有声明可校验的项目产物，Agent 结束不等于功能完成。"
    : missingPaths.length
      ? `缺少预期产物：${missingPaths.join("、")}`
      : changedPaths.length === 0
        ? "Agent 已结束，但项目文件没有发生可验证的变化。"
        : undefined;
  run.verification = { verified, checkedAt: Date.now(), changedPaths, missingPaths, ...(reason ? { reason } : {}) };
  run.state = verified ? "completed" : "awaitingArtifacts";
  run.updatedAt = Date.now();
  skillArtifactBaselines.delete(run.id);
  await persistSkillRuns();
}

function formatTime(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
function updateComicDocument(value: ComicDocument) {
  if (!productionDocument.value) return;
  productionDocument.value = { ...productionDocument.value, comic: value };
  comicDirty.value = true;
}
async function saveComicDocument(showSuccess = true) {
  const document = productionDocument.value;
  if (!project.value || !document?.comic) return false;
  try {
    const comic = { ...document.comic, revision: document.comic.revision + 1, updatedAt: Date.now() };
    const nextDocument = { ...document, comic };
    const saved = await http<ProductionDocument>({ method: "PUT", url: "/api/production/save", data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, document: nextDocument } });
    productionDocument.value = saved;
    comicDirty.value = false;
    if (showSuccess) ElMessage.success("漫画已保存");
    return true;
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "漫画保存失败");
    return false;
  }
}
function stopComicGenerationPolling() {
  if (comicPollTimer) clearInterval(comicPollTimer);
  comicPollTimer = undefined;
}
function startComicGenerationPolling() {
  if (comicPollTimer || !comicPendingGeneration.value) return;
  comicPollTimer = setInterval(() => { void pollComicGeneration(); }, 3000);
}
async function pollComicGeneration() {
  if (!project.value || !productionDocument.value || comicDirty.value) {
    if (!comicPendingGeneration.value) stopComicGenerationPolling();
    return;
  }
  try {
    const document = await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/status",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value.revision, resume: true },
    });
    if (!comicDirty.value) productionDocument.value = document;
  } catch (cause) {
    if ((cause as { status?: number }).status === 409) {
      const document = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } }).catch(() => undefined);
      if (document && !comicDirty.value) productionDocument.value = document;
    }
  } finally {
    if (!comicPendingGeneration.value) stopComicGenerationPolling();
  }
}
async function generateComicPanel(payload: ComicPanelGenerationPayload) {
  if (!project.value || !productionDocument.value?.comic || comicGenerationBusy.value) return;
  comicGenerationBusy.value = true;
  try {
    if (!await saveComicDocument(false)) return;
    await http<{ itemId: string; taskId: string }>({
      method: "POST", url: "/api/production/generation/start",
      data: {
        directory: project.value.directory,
        expectedRevision: productionDocument.value.revision,
        targetType: "comicPanelImage",
        targetId: payload.panelId,
        mediaType: "image",
        providerId: payload.providerId,
        modelId: payload.modelId,
        prompt: payload.prompt || undefined,
        negativePrompt: payload.negativePrompt || undefined,
        ratio: payload.ratio || undefined,
        size: payload.size || undefined,
      },
    });
    productionDocument.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } });
    comicDirty.value = false;
    startComicGenerationPolling();
    ElMessage.success("画格图片已提交生成");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "画格生成提交失败");
  } finally {
    comicGenerationBusy.value = false;
  }
}
async function restoreComicRevision(revision: number) {
  if (!project.value || !productionDocument.value) return;
  try {
    await ElMessageBox.confirm(`确定恢复到 R${revision}？当前状态会先保存为新的历史快照。`, "恢复漫画版本", {
      confirmButtonText: "恢复", cancelButtonText: "取消", type: "warning",
    });
  } catch { return; }
  if (comicDirty.value && !await saveComicDocument(false)) return;
  try {
    productionDocument.value = await http<ProductionDocument>({
      method: "POST", url: "/api/production/revision/restore",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value.revision, revision },
    });
    comicDirty.value = false;
    ElMessage.success(`已恢复到 R${revision}`);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "恢复漫画版本失败");
  }
}
async function generateComicVoice(payload: ComicVoiceGenerationPayload) {
  if (!project.value || !productionDocument.value?.comic || comicGenerationBusy.value) return;
  comicGenerationBusy.value = true;
  try {
    if (!await saveComicDocument(false)) return;
    await http<{ itemId: string; taskId: string }>({
      method: "POST", url: "/api/production/generation/start",
      data: {
        directory: project.value.directory,
        expectedRevision: productionDocument.value.revision,
        targetType: "comicVoice",
        targetId: payload.bubbleId,
        mediaType: "audio",
        providerId: payload.providerId,
        modelId: payload.modelId,
        voice: payload.voice || undefined,
        speed: payload.speed || undefined,
        language: payload.language || undefined,
        format: payload.format || undefined,
      },
    });
    productionDocument.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: project.value.directory } });
    comicDirty.value = false;
    startComicGenerationPolling();
    ElMessage.success("画格配音已提交生成");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "画格配音提交失败");
  } finally {
    comicGenerationBusy.value = false;
  }
}
async function cancelComicPanelGeneration(taskId: string) {
  if (!project.value || !productionDocument.value) return;
  try {
    productionDocument.value = await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/cancel",
      data: { directory: project.value.directory, expectedRevision: productionDocument.value.revision, taskIds: [taskId] },
    });
    ElMessage.success("画格生成任务已取消");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "取消画格生成失败");
  }
}
onScopeDispose(stopComicGenerationPolling);
watch(selectedEpisode, episode => {
  scriptEditing.value = false;
  scriptDraft.value = episode?.script ?? "";
}, { immediate: true });
async function applyScriptDraft() {
  const document = productionDocument.value;
  if (!document || !scriptDraft.value.trim()) return;
  let episode = selectedEpisode.value;
  if (!episode) {
    const now = Date.now();
    episode = { id: crypto.randomUUID(), number: document.episodes.length + 1, title: `第${document.episodes.length + 1}集`, synopsis: "", script: "", status: "draft", scenes: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.episodes.push(episode);
    selectedEpisodeId.value = episode.id;
  }
  episode.script = scriptDraft.value;
  episode.revision += 1;
  episode.updatedAt = Date.now();
  markStudioDirty();
  if (!await saveStudio(true)) return;
  scriptMode.value = "edit";
  scriptDraft.value = episode.script;
  ElMessage.success("剧本已应用并保存");
}
function runScriptIntake() {
  const prompt = scriptMode.value === "novel"
    ? "请使用「小说改编」技能，把下面的小说或故事素材改编为可制作的短剧剧本，整理分集、场次、角色、场景和镜头，并写回当前 Production。"
    : scriptMode.value === "idea"
      ? scriptIdeaPrompt.value
      : "请解析并整理下面的剧本素材，识别剧集、场次、角色、场景和镜头，先给出结构化结果，再写回当前 Production。";
  askAgent(`${prompt}

素材：
${scriptDraft.value}`);
}
function runScriptDoctor() {
  const text = selectedEpisode.value?.script.trim() || scriptDraft.value.trim();
  if (!text) return ElMessage.warning("当前集没有可诊断的剧本正文");
  askAgent(`请使用「剧本医生」技能诊断并优化当前剧本，重点检查节奏、钩子、人设、逻辑漏洞和可执行修改建议。诊断后给出可直接应用的修改稿。

剧本正文：
${text}`);
}function startEditScript() { if (!selectedEpisode.value || scriptSaving.value) return; scriptDraft.value = selectedEpisode.value.script; scriptEditing.value = true; }
function cancelEditScript() { scriptEditing.value = false; scriptDraft.value = selectedEpisode.value?.script ?? ""; }
async function saveScript() {
  const episode = selectedEpisode.value;
  const document = productionDocument.value;
  if (!episode || !document || !project.value || scriptSaving.value) return;
  const previous = { script: episode.script, revision: episode.revision, updatedAt: episode.updatedAt };
  scriptSaving.value = true;
  episode.script = scriptDraft.value;
  episode.revision += 1;
  episode.updatedAt = Date.now();
  try {
    const saved = await http<ProductionDocument>({ method: "PUT", url: "/api/production/save", data: { directory: project.value.directory, expectedRevision: productionDocument.value?.revision ?? document.revision, document } });
    productionDocument.value = saved;
    scriptEditing.value = false;
    scriptDraft.value = selectedEpisode.value?.script ?? scriptDraft.value;
    ElMessage.success("剧本已保存");
  } catch (cause) {
    Object.assign(episode, previous);
    ElMessage.error(cause instanceof Error ? cause.message : "剧本保存失败");
  } finally { scriptSaving.value = false; }
}
let studioAutosaveTimer: ReturnType<typeof setTimeout> | undefined;
let comicAutosaveTimer: ReturnType<typeof setTimeout> | undefined;
watch(studioDirty, dirty => {
  if (studioAutosaveTimer) clearTimeout(studioAutosaveTimer);
  studioAutosaveTimer = undefined;
  if (!dirty || loading.value) return;
  studioAutosaveTimer = setTimeout(() => { void saveStudio(true); }, 1400);
});
watch(comicDirty, dirty => {
  if (comicAutosaveTimer) clearTimeout(comicAutosaveTimer);
  comicAutosaveTimer = undefined;
  if (!dirty || loading.value || !productionDocument.value?.comic) return;
  comicAutosaveTimer = setTimeout(() => { void saveComicDocument(false); }, 1400);
});
onScopeDispose(() => {
  if (studioAutosaveTimer) clearTimeout(studioAutosaveTimer);
  if (comicAutosaveTimer) clearTimeout(comicAutosaveTimer);
});watch(() => route.params.projectId, () => { void loadProject(); }, { immediate: true });
</script>
<style scoped lang="scss">
.studioWorkbench { --railWidth: 64px; --agentWidth: 400px; display: grid; grid-template-columns: var(--railWidth) minmax(0, 1fr); height: 100dvh; overflow: hidden; color: #f4f4f5; background: #0b0b0d; }
.studioRail { display: flex; min-height: 0; flex-direction: column; align-items: center; gap: 18px; padding: 12px 0; border-right: 1px solid #202024; background: #0c0c0e; }
.railLogo { width: 38px; height: 38px; padding: 6px; overflow: hidden; border: 0; border-radius: 10px; background: transparent; cursor: pointer; }.railLogoImage { width: 100%; height: 100%; object-fit: contain; }
.railNav, .railFooter { display: grid; gap: 5px; }.railFooter { margin-top: auto; }
.railButton { position: relative; display: grid; width: 44px; height: 44px; place-items: center; border: 0; border-radius: 10px; color: #a8a8ad; background: transparent; cursor: pointer; }
.railButton > span { position: absolute; left: 52px; z-index: 8; padding: 5px 9px; border: 1px solid #303036; border-radius: 7px; color: #f4f4f5; background: #18181b; font-size: 11px; white-space: nowrap; opacity: 0; pointer-events: none; transform: translateX(-4px); transition: opacity .15s, transform .15s; }
.railButton:hover > span, .railButton:focus-visible > span { opacity: 1; transform: translateX(0); }
.railButton:hover { color: #f4f4f5; background: #1a1a1e; }.railButton.active { color: #fff; background: #242429; box-shadow: inset 0 0 0 1px #34343b; }
.studioMain { display: flex; min-width: 0; min-height: 0; flex-direction: column; }
.studioTopbar { display: flex; flex: 0 0 auto; min-height: 48px; align-items: center; justify-content: space-between; gap: 16px; padding: 0 16px; border-bottom: 1px solid #202024; background: rgba(12, 12, 14, .92); }
.projectIdentity { display: flex; min-width: 0; align-items: center; gap: 9px; }.projectBack { display: grid; width: 28px; height: 28px; place-items: center; border: 0; border-radius: 7px; color: #a8a8ad; background: transparent; cursor: pointer; }.projectBack:hover { color: #fff; background: #1a1a1e; }.projectIdentity h1 { max-width: 320px; overflow: hidden; margin: 0; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }.projectKind, .projectSection { padding: 3px 7px; border-radius: 5px; color: #a7a7ad; background: #1b1b1f; font-size: 10px; }.projectSection { color: #d7d7db; background: #25252a; }
.topbarActions { display: flex; align-items: center; gap: 5px; }.topbarButton, .agentToggle { display: inline-flex; height: 30px; align-items: center; gap: 6px; padding: 0 10px; border: 0; border-radius: 7px; color: #c5c5ca; background: transparent; font: inherit; font-size: 11px; cursor: pointer; }.topbarButton:hover, .agentToggle:hover, .agentToggle[aria-pressed="true"] { color: #fff; background: #202025; }.ratioBadge { padding: 5px 8px; border: 1px solid #2a2a30; border-radius: 6px; color: #b9b9be; font-size: 10px; }.agentToggle { width: 30px; padding: 0; justify-content: center; }
.studioBody { display: grid; min-width: 0; min-height: 0; flex: 1 1 auto; grid-template-columns: minmax(0, 1fr); }.studioWorkbench.agentOpen .studioBody { grid-template-columns: minmax(0, 1fr) var(--agentWidth); }
.studioCanvas { position: relative; min-width: 0; min-height: 0; overflow: auto; background: #0e0e10; }.studioCanvas.dotGrid { background-color: #0e0e10; background-image: radial-gradient(#2a2a2e 1px, transparent 1px); background-size: 18px 18px; }
.studioCanvasRuntime { position: absolute; inset: 0; z-index: 0; }
.assetCanvas { position: relative; z-index: 1; width: min(1120px, calc(100% - 64px)); min-height: 100%; margin: 0 auto; padding: 24px 0 90px; pointer-events: none; }.assetCanvas button, .assetCanvas [role="button"], .assetCanvas .el-dropdown, .assetCanvas input, .assetCanvas textarea, .assetCanvas select { pointer-events: auto; }.assetViewBar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 34px; pointer-events: auto; }.assetViewBar > div:first-child { display: inline-flex; padding: 3px; border: 1px solid #29292f; border-radius: 9px; background: #17171a; }.assetViewBar > div:first-child button { min-height: 30px; padding: 0 12px; border: 0; border-radius: 6px; color: #85858b; background: transparent; font: inherit; font-size: 11px; cursor: pointer; }.assetViewBar > div:first-child button.active { color: #111; background: #f0f0f2; }.assetQuickCreate { display: flex; gap: 6px; }.assetQuickCreate button { display: inline-flex; align-items: center; gap: 5px; min-height: 30px; padding: 0 10px; border: 1px solid #303037; border-radius: 7px; color: #dedee2; background: #1b1b1f; font: inherit; font-size: 10px; cursor: pointer; }.assetQuickCreate button:hover { border-color: #45454e; background: #242429; }.canvasHeading { text-align: center; pointer-events: none; }.canvasHeading h2 { margin: 0; font-size: 28px; font-weight: 700; letter-spacing: -.03em; }.canvasHeading p { margin: 9px 0 0; color: #86868c; font-size: 12px; }.assetRecords { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-top: 28px; pointer-events: auto; }.assetRecord { display: grid; min-height: 92px; gap: 6px; padding: 13px; border: 1px solid #29292f; border-radius: 10px; color: #e6e6e9; background: #17171a; text-align: left; cursor: pointer; }.assetRecord:hover { border-color: #4c7fa1; background: #1d2328; }.assetRecordKind { color: #7fb6db; font-size: 10px; }.assetRecord strong { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }.assetRecord small { color: #85858b; font-size: 10px; }.assetRecordEmpty { grid-column: 1 / -1; padding: 18px; border: 1px dashed #303037; border-radius: 10px; color: #85858b; font-size: 11px; text-align: center; }
.startColumns { display: grid; grid-template-columns: 280px 280px minmax(280px, 1fr); gap: 18px; align-items: stretch; margin-top: 38px; }.startCard, .quickColumn { padding: 16px; border: 1px solid #25252a; border-radius: 14px; background: #17171a; }.startCard { display: flex; min-height: 360px; flex-direction: column; }.startCard h3 { margin: 0 0 12px; color: #a7a7ad; font-size: 12px; font-weight: 500; }.startCard > button { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 0 11px; border: 0; border-radius: 8px; color: #dedee2; background: transparent; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }.startCard > button:hover { background: #222227; }.cardPreview { position: relative; min-height: 180px; margin-top: auto; overflow: hidden; border-radius: 10px; background: #131316; }.characterPreview span { position: absolute; bottom: -18px; width: 70px; height: 150px; border-radius: 38px 38px 8px 8px; background: linear-gradient(180deg, #4e5962, #23262a); transform: rotate(-15deg); }.characterPreview span:nth-child(1) { left: 34px; opacity: .48; }.characterPreview span:nth-child(2) { left: 82px; background: linear-gradient(180deg, #a6b8c2, #30363b); transform: rotate(-6deg); }.characterPreview span:nth-child(3) { left: 138px; background: linear-gradient(180deg, #d4e1e7, #3c4247); }.scenePreview span { position: absolute; bottom: 0; height: 105px; background: linear-gradient(180deg, #354555, #161b20); }.scenePreview span:first-child { left: 22px; width: 110px; transform: skewY(-7deg); }.scenePreview span:last-child { right: 22px; width: 100px; background: linear-gradient(180deg, #5a6e7f, #202832); transform: skewY(6deg); }
.quickColumn { display: flex; flex-direction: column; gap: 7px; }.quickColumn button { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 9px; min-height: 44px; padding: 0 12px; border: 1px solid #29292f; border-radius: 9px; color: #e1e1e5; background: #1d1d21; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }.quickColumn button:hover { border-color: #3b3b43; background: #242429; }.quickColumn em { color: #57b6ff; font-size: 9px; font-style: normal; }
.toolSection { margin-top: 52px; }.toolSection > header { display: flex; align-items: center; justify-content: space-between; }.toolSection h3 { margin: 0; font-size: 13px; }.toolSection header div { display: flex; gap: 7px; }.toolSection header button { display: grid; width: 28px; height: 28px; place-items: center; border: 0; border-radius: 50%; color: #c5c5ca; background: #1d1d21; cursor: pointer; }.toolSection header button:disabled { opacity: .28; cursor: default; }.toolGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 12px; }.toolCard { display: flex; min-width: 0; align-items: center; gap: 12px; padding: 9px; border: 0; border-radius: 10px; color: inherit; background: transparent; text-align: left; cursor: pointer; }.toolCard:hover { background: #17171a; }.toolVisual { display: grid; width: 84px; height: 58px; flex: 0 0 auto; place-items: center; border-radius: 7px; color: #9ed2ff; background: linear-gradient(135deg, #304c60, #1a252d); }.toolCard > span:last-child { display: grid; min-width: 0; gap: 5px; }.toolCard strong { font-size: 11px; }.toolCard small { display: -webkit-box; overflow: hidden; color: #85858b; font-size: 9px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }.toolPager { display: flex; justify-content: center; gap: 7px; margin-top: 28px; }.toolPager button { width: 5px; height: 5px; padding: 0; border: 0; border-radius: 50%; background: #47474e; cursor: pointer; }.toolPager button.active { background: #e5e5e8; }.canvasHint { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 28px 0 0; color: #77777e; font-size: 10px; }
.sectionPage { min-height: 100%; padding: 28px 32px 70px; }.sectionHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }.sectionHeader h2 { margin: 0; font-size: 24px; letter-spacing: -.03em; }.sectionHeader p { margin: 7px 0 0; color: #85858b; font-size: 11px; }.sectionHeaderActions { display: flex; align-items: center; gap: 12px; color: #8e8e94; font-size: 11px; }.sectionHeaderActions button, .largeEmpty button { min-height: 34px; padding: 0 12px; border: 1px solid #303037; border-radius: 7px; color: #e7e7ea; background: #1b1b1f; font: inherit; font-size: 11px; cursor: pointer; }
.scriptLayout { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 16px; min-height: 560px; margin-top: 24px; }.scriptList { display: flex; flex-direction: column; gap: 5px; padding: 8px; border: 1px solid #242429; border-radius: 12px; background: #151518; }.scriptList button { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 4px 8px; padding: 10px; border: 0; border-radius: 8px; color: #d3d3d7; background: transparent; text-align: left; cursor: pointer; }.scriptList button:hover, .scriptList button.active { background: #242429; }.scriptList strong { font-size: 11px; }.scriptList span { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.scriptList small { grid-column: 2; color: #85858b; font-size: 9px; }.scriptPaper { min-width: 0; padding: 26px; border: 1px solid #242429; border-radius: 12px; background: #151518; }.scriptPaper h3 { margin: 0 0 20px; font-size: 16px; }.scriptText { color: #c9c9ce; font-size: 13px; line-height: 2; white-space: pre-wrap; }.smallEmpty { padding: 20px 10px; color: #7f7f85; font-size: 11px; line-height: 1.6; }
.storyboardList, .timelineList, .reviewList { display: grid; gap: 8px; margin-top: 22px; }.shotRow, .timelineRow, .reviewRow { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 58px; padding: 10px 12px; border: 1px solid #242429; border-radius: 10px; background: #151518; }.shotThumb { display: grid; width: 46px; height: 38px; place-items: center; border-radius: 6px; color: #7cbbe6; background: #202932; }.shotRow strong, .reviewRow strong { display: block; font-size: 12px; }.shotRow small, .reviewRow small, .timelineRow small { display: block; margin-top: 4px; color: #85858b; font-size: 10px; }.shotState { padding: 3px 7px; border-radius: 5px; color: #9d9da3; background: #242429; font-size: 9px; }.timelineRow span { color: #7fb6db; font-size: 10px; text-transform: uppercase; }.timelineRow strong { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.dataGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; margin-top: 22px; }.dataCard { display: grid; gap: 6px; padding: 14px; border: 1px solid #242429; border-radius: 10px; background: #151518; }.dataCard span { color: #85858b; font-size: 10px; }.dataCard strong { font-size: 14px; }.dataCard small { color: #85858b; font-size: 9px; }.largeEmpty { display: grid; min-height: 420px; place-items: center; align-content: center; gap: 9px; color: #8b8b91; text-align: center; }.largeEmpty strong { color: #dedee2; font-size: 14px; }.largeEmpty p { max-width: 340px; margin: 0 0 7px; font-size: 11px; line-height: 1.7; }
.agentDock { position: relative; min-width: 0; min-height: 0; overflow: hidden; border-left: 1px solid #242429; background: #17171a; }.agentDock :deep(.agent) { width: 100%; height: 100%; border: 0; border-radius: 0; background: #17171a; }.agentCollapse { position: absolute; z-index: 4; top: 14px; right: 14px; display: grid; width: 24px; height: 24px; place-items: center; border: 0; border-radius: 6px; color: #9f9fa5; background: transparent; cursor: pointer; }.agentCollapse:hover { color: #fff; background: #26262b; }
.canvasFooter { display: flex; flex: 0 0 auto; min-height: 36px; align-items: center; justify-content: space-between; gap: 18px; padding: 0 16px; border-top: 1px solid #202024; color: #85858b; background: #0c0c0e; font-size: 10px; }.footerStatus { display: flex; align-items: center; gap: 6px; }.footerStatus span { width: 6px; height: 6px; border-radius: 50%; background: #525258; }.footerStatus span.online { background: #43c98b; }.footerCenter { display: flex; align-items: center; gap: 8px; }.footerActions { display: flex; gap: 4px; }.footerActions button { display: flex; align-items: center; gap: 5px; border: 0; color: #98989e; background: transparent; font: inherit; cursor: pointer; }.footerActions button:hover { color: #fff; }
.loadingState { display: grid; min-height: 100%; place-items: center; align-content: center; gap: 10px; color: #8e8e94; text-align: center; }.errorState strong { color: #fff; font-size: 16px; }.errorState p { max-width: 520px; margin: 0 0 8px; line-height: 1.7; overflow-wrap: anywhere; }.errorState div { display: flex; gap: 8px; }.errorState button { min-height: 34px; padding: 0 12px; border: 1px solid #303037; border-radius: 7px; color: #dedee2; background: #1b1b1f; cursor: pointer; }.errorState button.primary { color: #111; background: #f0f0f2; }
/* 工作室浅色壳层：与首页保持同一套冷白背景、灰蓝边框和深色主操作。 */
.studioWorkbench { color: #20242a; background: #f4f6f9; --el-bg-color: #fff; --el-bg-color-overlay: #fff; --el-fill-color-lighter: #f5f7fa; --el-fill-color-light: #eef2f6; --el-text-color-primary: #20242a; --el-text-color-regular: #515862; --el-text-color-secondary: #7d858f; --el-border-color-lighter: #e8ebf0; --el-border-color-light: #dfe4ec; }
.studioRail { border-color: #e5e8ee; background: #fff; }
.railButton { color: #7b828d; }.railButton:hover { color: #20242a; background: #eef2f6; }.railButton.active { color: #fff; background: #202226; box-shadow: none; }
.railButton > span { border-color: #dfe4ec; color: #30343b; background: #fff; box-shadow: 0 8px 24px rgb(30 40 60 / 12%); }
.studioTopbar { border-color: #e8ebf0; background: rgb(255 255 255 / 94%); }
.projectBack { color: #707783; }.projectBack:hover { color: #20242a; background: #eef2f6; }
.projectIdentity h1 { color: #20242a; }.projectKind { color: #6d7b89; background: #eef3f7; }.projectSection { color: #365c7f; background: #eaf3fb; }
.topbarButton, .agentToggle { color: #59616c; }.topbarButton:hover, .agentToggle:hover, .agentToggle[aria-pressed="true"] { color: #20242a; background: #edf1f5; }.ratioBadge { border-color: #dfe4eb; color: #5f6872; background: #fff; }
.studioCanvas { background: #f7f9fc; }.studioCanvas.dotGrid { background-color: #f7f9fc; background-image: radial-gradient(#dbe2eb 1px, transparent 1px); }
.assetViewBar > div:first-child { border-color: #e2e6ed; background: #fff; }.assetViewBar > div:first-child button { color: #737b86; }.assetViewBar > div:first-child button.active { color: #20242a; background: #eef2f6; }
.assetQuickCreate button { border-color: #dfe4eb; color: #4f5965; background: #fff; }.assetQuickCreate button:hover { border-color: #bfd0e0; background: #f5f9fd; }
.canvasHeading h2 { color: #20242a; }.canvasHeading p, .assetRecord small, .assetRecordEmpty { color: #7d858f; }.assetRecord { border-color: #e2e6ed; color: #30343b; background: #fff; }.assetRecord:hover { border-color: #b8cadc; background: #f6faff; }.assetRecordKind { color: #4f84ae; }
.startCard, .quickColumn { border-color: #e2e6ed; background: #fff; }.startCard h3 { color: #6f7782; }.startCard > button { color: #4c5560; }.startCard > button:hover { background: #f1f5f8; }.cardPreview { background: #eef2f6; }
.agentDock { border-color: #e5e8ee; background: #fff; }.agentDock :deep(.agent) { color: #30343b; background: #fff; }.agentCollapse { color: #69727d; }.agentCollapse:hover { color: #20242a; background: #eef2f6; }
.canvasFooter { border-color: #e5e8ee; color: #737b86; background: #fff; }.footerActions button { color: #66707b; }.footerActions button:hover { color: #20242a; }
.loadingState { color: #737b86; }.errorState strong { color: #20242a; }.errorState button { border-color: #dfe4eb; color: #4f5965; background: #fff; }.errorState button.primary { color: #fff; background: #202226; }
@media (max-width: 1150px) { .studioWorkbench.agentOpen .studioBody { grid-template-columns: minmax(0, 1fr) 340px; }.startColumns { grid-template-columns: 240px 240px minmax(240px, 1fr); }.assetCanvas { width: calc(100% - 36px); } }
@media (max-width: 900px) { .studioWorkbench { grid-template-columns: 54px minmax(0, 1fr); }.studioWorkbench.agentOpen .studioBody { grid-template-columns: minmax(0, 1fr); }.agentDock { position: absolute; z-index: 12; top: 48px; right: 0; bottom: 36px; width: min(400px, 92vw); box-shadow: -18px 0 40px #0008; }.startColumns { grid-template-columns: 1fr; }.startCard { min-height: 280px; }.toolGrid { grid-template-columns: 1fr; }.assetCanvas { padding-top: 52px; }.topbarButton { display: none; } }
@media (max-width: 620px) { .studioWorkbench { grid-template-columns: 48px minmax(0, 1fr); }.railButton { width: 38px; height: 38px; }.sectionPage { padding: 20px 16px 60px; }.scriptLayout { grid-template-columns: 1fr; }.scriptList { max-height: 220px; overflow: auto; }.studioTopbar { padding: 0 10px; }.projectKind, .projectSection, .footerCenter { display: none; }.canvasFooter { padding: 0 10px; } }
@media (prefers-reduced-motion: reduce) { .railButton > span { transition: none; } }
.scriptPaperHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }.scriptPaperHeader h3 { margin: 0; }.scriptActions { display: flex; gap: 6px; }.scriptActions button { min-height: 30px; padding: 0 11px; border: 1px solid #303037; border-radius: 7px; color: #d5d5da; background: #202025; font: inherit; font-size: 10px; cursor: pointer; }.scriptActions button.primary { border-color: #e7e7eb; color: #111; background: #f0f0f2; }.scriptActions button:disabled { opacity: .55; cursor: wait; }.scriptEditor { width: 100%; min-height: 520px; resize: vertical; padding: 18px; border: 1px solid #303037; border-radius: 10px; outline: none; color: #e7e7ea; background: #101013; font: inherit; font-size: 13px; line-height: 2; }.scriptEditor:focus { border-color: #579ed0; box-shadow: 0 0 0 2px #579ed022; }
.assetBarActions { display: flex; align-items: center; gap: 6px; }.assetGuideToggle { min-height: 30px; padding: 0 10px; border: 1px solid #303037; border-radius: 7px; color: #b9b9be; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }.assetGuideToggle:hover { color: #fff; border-color: #45454e; background: #202025; }
.scriptWorkspace { display: grid; gap: 14px; min-height: 100%; }.scriptModeBar { display: flex; flex-wrap: wrap; gap: 5px; padding: 4px; border: 1px solid #28282e; border-radius: 9px; background: #151518; }.scriptModeBar button { min-height: 30px; padding: 0 11px; border: 0; border-radius: 6px; color: #929299; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }.scriptModeBar button:hover, .scriptModeBar button.active { color: #fff; background: #29292f; }.scriptIntake { display: grid; gap: 10px; }.scriptIntake :deep(.scriptSegmenter) { min-height: 0; }.scriptIntakeActions { display: flex; justify-content: flex-end; gap: 8px; }.scriptIntakeActions button { min-height: 32px; padding: 0 12px; border: 1px solid #303037; border-radius: 7px; color: #dedee2; background: #1b1b1f; font: inherit; font-size: 11px; cursor: pointer; }.scriptIntakeActions button.primary { color: #111; border-color: #f0f0f2; background: #f0f0f2; }.scriptIntakeActions button:disabled { opacity: .5; cursor: not-allowed; }
.canvasDock { position: absolute; z-index: 7; left: 50%; bottom: 52px; display: flex; max-width: calc(100% - 32px); align-items: center; gap: 6px; padding: 6px; border: 1px solid #303038; border-radius: 12px; color: #d8d8dd; background: #17171be8; box-shadow: 0 12px 30px #0008, inset 0 0 0 1px #ffffff08; backdrop-filter: blur(16px); transform: translateX(-50%); }.canvasDock button { display: inline-flex; min-height: 30px; align-items: center; gap: 5px; padding: 0 9px; border: 0; border-radius: 7px; color: #a9a9b0; background: transparent; font: inherit; font-size: 10px; white-space: nowrap; cursor: pointer; }.canvasDock button:hover { color: #fff; background: #29292f; }.assetViewSwitch { display: flex; padding: 2px; border-radius: 8px; background: #0f0f12; }.assetViewSwitch button.active { color: #111; background: #f0f0f2; }.dockDivider { width: 1px; height: 20px; background: #303038; }.canvasDock .assetQuickCreate { display: flex; gap: 1px; }.canvasDock .assetGuideToggle { border: 1px solid #34343b; background: #1e1e23; }.canvasDock .assetGuideToggle:hover { border-color: #4c4c56; background: #29292f; }
@media (max-width: 900px) { .canvasDock { bottom: 48px; max-width: calc(100% - 16px); overflow-x: auto; justify-content: flex-start; }.canvasDock .assetQuickCreate button { padding-inline: 7px; } }
@media (max-width: 620px) { .canvasDock { left: 8px; right: 8px; bottom: 44px; max-width: none; transform: none; }.canvasDock .assetGuideToggle { display: none; }.canvasDock .assetQuickCreate button span { display: none; } }

.studioWorkbench { color: var(--studio-text); background: var(--studio-bg); --el-bg-color: var(--studio-surface); --el-bg-color-overlay: var(--studio-surface); --el-fill-color-lighter: var(--studio-surface-soft); --el-fill-color-light: var(--studio-surface-muted); --el-text-color-primary: var(--studio-text); --el-text-color-regular: var(--studio-text-soft); --el-text-color-secondary: var(--studio-text-muted); --el-border-color-lighter: var(--studio-border-soft); --el-border-color-light: var(--studio-border); }
.studioRail { border-color: var(--studio-border-soft); background: var(--studio-surface); }
.railButton { color: var(--studio-text-muted); }
.railButton:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.railButton.active { color: #fff; background: var(--el-color-primary); box-shadow: none; }
.railButton > span { border-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); box-shadow: var(--studio-shadow); }
.studioTopbar { border-color: var(--studio-border-soft); background: var(--studio-surface); }
.projectBack, .topbarButton, .agentToggle { color: var(--studio-text-soft); }
.projectBack:hover, .topbarButton:hover, .agentToggle:hover, .agentToggle[aria-pressed="true"] { color: var(--studio-text); background: var(--studio-surface-muted); }
.projectKind { color: var(--studio-text-muted); background: var(--studio-surface-muted); }
.projectSection { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.ratioBadge { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface); }
.studioCanvas { background: var(--studio-bg); }
.studioCanvas.dotGrid { background-color: var(--studio-bg); background-image: radial-gradient(var(--studio-border) 1px, transparent 1px); }
.toolSection header button { border: 1px solid var(--studio-border-soft); color: var(--studio-text-soft); background: var(--studio-surface); }
.toolCard:hover { background: var(--studio-surface-soft); }
.toolVisual { color: var(--el-color-primary); background: var(--studio-primary-soft); }
.toolCard small, .canvasHint, .sectionHeader p, .sectionHeaderActions { color: var(--studio-text-muted); }
.toolPager button { background: var(--studio-border); }
.toolPager button.active { background: var(--studio-text-soft); }
.sectionHeaderActions button, .largeEmpty button, .scriptActions button, .scriptIntakeActions button, .assetGuideToggle { border: 1px solid var(--studio-border); border-radius: 8px; color: var(--studio-text-soft); background: var(--studio-surface); }
.sectionHeaderActions button:hover, .largeEmpty button:hover, .scriptActions button:hover, .scriptIntakeActions button:hover, .assetGuideToggle:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.scriptActions button.primary, .scriptIntakeActions button.primary { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
.scriptModeBar { border: 1px solid var(--studio-border-soft); background: var(--studio-surface-soft); }
.scriptModeBar button { color: var(--studio-text-muted); }
.scriptModeBar button:hover, .scriptModeBar button.active { color: var(--el-color-primary); background: var(--studio-surface); }
.scriptList, .scriptPaper { border-color: var(--studio-border); background: var(--studio-surface); }
.scriptList button { color: var(--studio-text-soft); }
.scriptList button:hover, .scriptList button.active { color: var(--studio-text); background: var(--el-color-primary-light-9); }
.scriptList small, .smallEmpty { color: var(--studio-text-muted); }
.scriptText { color: var(--studio-text-soft); }
.scriptEditor { border-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); }
.scriptEditor:focus { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 14%, transparent); }

.canvasHeading h2 { color: var(--studio-text); }
.canvasHeading p { color: var(--studio-text-muted); }
.assetRecord { border-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); }
.assetRecord:hover { border-color: color-mix(in srgb, var(--el-color-primary) 34%, var(--studio-border)); background: var(--studio-surface-soft); }
.assetRecordKind { color: var(--el-color-primary); }
.assetRecord small, .assetRecordEmpty { color: var(--studio-text-muted); }
.startCard, .quickColumn { border-color: var(--studio-border); background: var(--studio-surface); }
.startCard h3 { color: var(--studio-text-muted); }
.startCard > button { color: var(--studio-text-soft); }
.startCard > button:hover { background: var(--studio-surface-soft); }
.quickColumn button { border-color: var(--studio-border-soft); color: var(--studio-text-soft); background: var(--studio-surface); }
.quickColumn button:hover { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.quickColumn em { color: var(--el-color-primary); }
.shotRow, .timelineRow, .reviewRow, .dataCard { border-color: var(--studio-border); background: var(--studio-surface); }
.shotThumb { color: var(--el-color-primary); background: var(--studio-primary-soft); }
.shotRow small, .reviewRow small, .timelineRow small, .dataCard span, .dataCard small, .largeEmpty { color: var(--studio-text-muted); }
.shotState { color: var(--studio-text-soft); background: var(--studio-surface-muted); }
.timelineRow span { color: var(--el-color-primary); }
.largeEmpty strong { color: var(--studio-text); }
.canvasDock { border-color: var(--studio-border); color: var(--studio-text-soft); background: color-mix(in srgb, var(--studio-surface) 94%, transparent); box-shadow: 0 12px 30px rgb(31 43 64 / 14%); }
.canvasDock button { color: var(--studio-text-muted); }
.canvasDock button:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.assetViewSwitch { background: var(--studio-surface-muted); }
.assetViewSwitch button.active { color: var(--el-color-primary); background: var(--studio-surface); }
.dockDivider { background: var(--studio-border); }
.canvasDock .assetGuideToggle { border-color: var(--studio-border); background: var(--studio-surface); }
.canvasDock .assetGuideToggle:hover { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.assetQuickCreate button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface); }
.assetQuickCreate button:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.agentDock { border-color: var(--studio-border-soft); background: var(--studio-surface); }
.agentDock :deep(.agent) { color: var(--studio-text); background: var(--studio-surface); }
.agentCollapse { color: var(--studio-text-muted); }
.agentCollapse:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.canvasFooter { border-color: var(--studio-border-soft); color: var(--studio-text-muted); background: var(--studio-surface); }
.footerActions button { color: var(--studio-text-soft); }
.footerActions button:hover { color: var(--studio-text); }
.loadingState { color: var(--studio-text-muted); }
.errorState strong { color: var(--studio-text); }
.errorState button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface); }
.errorState button.primary { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
@media (max-width: 900px) { .agentDock { box-shadow: -18px 0 40px rgb(31 43 64 / 18%); } }

/* 第三轮审核修复：漫画资产引导卡片不再保留深色人物/场景占位块。 */
.cardPreview { background: linear-gradient(135deg, var(--studio-surface-soft), var(--studio-surface-muted)); }
.characterPreview span { background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-primary) 16%, #fff), var(--el-color-primary-light-9)); }
.characterPreview span:nth-child(2) { background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-primary) 26%, #fff), var(--el-color-primary-light-8)); }
.characterPreview span:nth-child(3) { background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-primary) 38%, #fff), var(--el-color-primary-light-7)); }
.scenePreview span { background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-success) 16%, #fff), var(--el-fill-color-light)); }
.scenePreview span:last-child { background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-primary) 18%, #fff), var(--el-fill-color-light)); }

/* 第四轮审核修复：Agent 默认展开时漫画创作起点三栏不再横向溢出。 */
.startColumns { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.studioWorkbench.agentOpen .startColumns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.studioWorkbench.agentOpen .quickColumn { grid-column: 1 / -1; min-height: 140px; }
.studioWorkbench.agentOpen .assetCanvas { width: calc(100% - 32px); }
</style>
