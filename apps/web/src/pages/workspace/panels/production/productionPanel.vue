<template>
  <section class="productionPage" :class="{ standalone: props.standalone, canvasActive: activeTab === 'canvas' && props.standalone }" :data-capture-ready="captureReady ? 'true' : 'false'" :data-capture-section="activeTab === 'assets' ? `assets:${assetKind}` : activeTab">
    <header class="productionHeader">
      <div class="projectIdentity">
        <el-button class="projectBack" text circle :icon="IconArrowLeft" aria-label="返回项目" title="返回项目" @click="goHome" />
        <div class="projectMeta">
          <div class="projectTitleRow">
            <h1>{{ document?.name || studioFallbackName }}</h1>
            <span v-if="studioKind === 'shortDrama'" class="episodeBadge">{{ currentEpisodeLabel }}</span>
            <span class="studioMode">
              <strong>{{ studioTitle }}</strong>
              <small v-if="studioKind === 'shortDrama'">{{ shortDramaModeLabel }}</small>
            </span>
            <el-tag v-if="document" effect="plain" size="small">修订 {{ document.revision }}</el-tag>
          </div>
          <p class="summary">{{ document?.synopsis || studioFallbackSummary }}</p>
          <button v-if="props.directory" class="projectPath" type="button" :title="'点击打开项目文件夹：' + props.directory" @click="openProjectFolder">
            <icon-folder-open :size="12" aria-hidden="true" />
            <span>{{ props.directory }}</span>
          </button>
        </div>
      </div>
      <div class="headerActions">
        <el-button v-if="studioKind === 'shortDrama' && props.directory" size="small" :icon="IconChecklist" @click="batchVisible = true">批量生产</el-button>
        <el-button v-if="props.openTasks" size="small" :icon="IconReceipt" @click="props.openTasks?.()">任务</el-button>
        <el-button v-if="props.openAgent" size="small" :icon="IconMessageChatbot" @click="props.openAgent?.()">Agent</el-button>
        <el-dropdown v-if="studioKind === 'shortDrama'" trigger="click" @command="handleAiCommand">
          <el-button size="small" :icon="IconSparkles">AI 工具</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="workbenchAnalysis">AI 解析当前集</el-dropdown-item>
              <el-dropdown-item command="extractAssets">提取角色 / 场景 / 道具</el-dropdown-item>
              <el-dropdown-item command="storyboardAnalysis">解析当前集分镜</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button size="small" :icon="IconVector" :type="activeTab === 'canvas' && props.standalone ? 'primary' : 'default'" :plain="activeTab === 'canvas' && props.standalone" @click="openCanvasView">{{ activeTab === "canvas" && props.standalone ? "返回工作台" : "画布" }}</el-button>
        <el-button size="small" type="primary" :loading="saving" :disabled="!dirty || !document" @click="saveAll()">保存修改</el-button>
        <el-dropdown trigger="click" @command="handleMoreCommand">
          <el-button size="small" :icon="IconDots" aria-label="更多工作台操作" title="更多操作" />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="syncDocuments" :icon="IconRefresh" :disabled="syncDocumentLoading">同步项目文档</el-dropdown-item>
              <el-dropdown-item v-if="studioKind === 'shortDrama' && (props.syncToCanvas || props.standalone)" command="syncCanvas" :icon="IconVector" :disabled="canvasSyncLoading">同步到画布</el-dropdown-item>
              <el-dropdown-item command="models" :icon="IconCpu">通用生成模型</el-dropdown-item>
              <el-dropdown-item v-if="studioKind !== 'comic'" command="style" :icon="IconPalette">全局画风</el-dropdown-item>
              <el-dropdown-item command="overview" :icon="IconLayoutDashboard" divided>项目总览</el-dropdown-item>
              <el-dropdown-item v-if="studioKind === 'shortDrama'" command="canvasSources" :icon="IconVector">画布来源</el-dropdown-item>
              <el-dropdown-item v-if="studioKind === 'shortDrama'" command="cost" :icon="IconReceipt">成本台账</el-dropdown-item>
              <el-dropdown-item v-if="studioKind === 'shortDrama'" command="review" :icon="IconCheck">提审与交付</el-dropdown-item>
              <el-dropdown-item command="refresh" :icon="IconRefresh" divided>刷新</el-dropdown-item>
              <el-dropdown-item command="openFolder" :icon="IconFolderOpen">打开项目文件夹</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </header>

    <div v-if="loading && !document" class="emptyState" v-loading="true">正在加载制作数据</div>
    <div v-else-if="error" class="emptyState">
      <p>{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>
    <div v-else-if="document" class="studioShell">
      <aside class="studioRail" aria-label="短剧工作室导航">
        <template v-if="studioKind === 'shortDrama'">
          <div class="railHeading">导航</div>
          <nav class="studioStageNav directStages" aria-label="制作阶段">
            <button v-for="stage in shortDramaStages" :key="stage.value" type="button" class="studioStageButton" :class="{ active: isStageActive(stage), done: stage.done }" @click="selectStage(stage)">
              <span class="studioStageIndex">
                <icon-check v-if="stage.done" :size="14" />
                <template v-else>{{ stage.step }}</template>
              </span>
              <span class="studioStageLabel">{{ stage.label }}</span>
              <span class="studioStageMeta">
                <span class="studioStageCount">{{ stage.count }}</span>
                <i v-if="stage.warning" class="studioStageWarning" :title="stage.warning" />
              </span>
            </button>
          </nav>
          <section class="studioToolsNav" aria-label="交付与工具">
            <span class="studioGroupLabel">交付与工具</span>
            <div class="studioToolLinks">
              <button v-for="tool in shortDramaTools" :key="tool.value" type="button" :class="{ active: activeTab === tool.value }" @click="activeTab = tool.value">{{ tool.label }}</button>
            </div>
          </section>
          <section class="studioConfigCard" aria-label="本集配置">
            <header>
              <span>本集配置</span>
              <small>项目级参数</small>
            </header>
            <el-button class="oneClickButton" type="primary" :icon="IconSparkles" :loading="oneClickGenerating" :disabled="oneClickDisabled" title="补齐角色、场景、道具参考图、分镜图和视频提示词" @click="runOneClickGeneration">
              一键生成（资产/分镜）
            </el-button>
            <el-button class="modelButton" plain :icon="IconCpu" @click="modelSettingsVisible = true">AI 大模型</el-button>
            <dl>
              <div><dt>画面比例</dt><dd><el-select v-model="projectAspectRatio" size="small" class="configSelect" aria-label="画面比例"><el-option v-for="item in aspectRatioOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></dd></div>
              <div><dt>每段时长</dt><dd><el-select v-model="segmentDuration" size="small" class="configSelect" aria-label="每段时长（分镜任务组）" title="仅作用于分镜页的视频任务分组；单镜批量生成仍按镜头原始时长"><el-option v-for="item in segmentDurationOptions" :key="item" :label="`${item} 秒/段`" :value="item" /></el-select></dd></div>
              <div><dt>分镜数量</dt><dd class="clickableValue" @click="activeTab = 'storyboard'">{{ allShots.length }} 个分镜<small>查看</small></dd></div>
              <div><dt>分镜生成方式</dt><dd class="clickableValue" @click="activeTab = 'storyboard'">{{ storyboardGenerationModeLabel }}<small>项目模式</small></dd></div>
              <div><dt>视频风格</dt><dd class="clickableValue" :title="projectStyleLabel" @click="globalStyleVisible = true">{{ projectStyleLabel }}<small>调整</small></dd></div>
            </dl>
          </section>
        </template>
        <template v-else>
          <header class="studioRailHeader">
            <span>COMIC STUDIO</span>
            <strong>{{ studioTitle }}</strong>
            <small>从剧本、角色、画格到动态漫画与成片</small>
          </header>
          <nav class="studioStageNav" aria-label="创作阶段">
            <section v-for="group in stageGroups" :key="group.label" class="studioStageGroup">
              <span class="studioGroupLabel">{{ group.label }}</span>
              <button v-for="item in group.items" :key="item.value" type="button" :class="{ active: activeTab === item.value }" @click="activeTab = item.value">
                <span class="studioStageIndex">{{ item.index }}</span>
                <span>{{ item.label }}</span>
              </button>
            </section>
          </nav>
          <section class="studioSnapshot" aria-label="即梦连接状态">
            <div class="studioSnapshotHead">
              <span class="studioStatusDot" :class="{ active: dreaminaStatus?.available && dreaminaStatus?.authenticated }" />
              <div>
                <strong>{{ dreaminaStatusLabel }}</strong>
                <small>{{ dreaminaAccountHint }}</small>
              </div>
              <button type="button" :disabled="dreaminaStatusLoading" @click="loadDreaminaStatus">刷新</button>
            </div>
            <p>{{ dreaminaCanvasHint }}</p>
          </section>
          <div class="studioLaunchActions">
            <button type="button" :disabled="!props.openAgent" @click="props.openAgent?.()">打开漫画 Agent</button>
            <button type="button" @click="emit('openCanvas')">打开漫画画布</button>
          </div>
        </template>
      </aside>

      <main class="studioWorkspace" :class="{ canvasWorkspace: activeTab === 'canvas' && props.standalone }">
        <div v-if="props.standalone && canvasMounted" v-show="activeTab === 'canvas'" class="embeddedCanvasPane">
          <header class="embeddedCanvasHeader">
            <div class="embeddedCanvasTitle">
              <strong>项目画布</strong>
              <span>{{ canvasHostRef?.canvasId || "正在准备画布" }}</span>
            </div>
            <div class="embeddedCanvasTools" role="toolbar" aria-label="画布工具">
              <el-tooltip content="添加节点" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
                <el-button class="canvasToolButton canvasAddButton" :disabled="!canvasHostRef?.canvasReady" aria-label="添加节点" @click="canvasHostRef?.addNodeAtPointer()">
                  <icon-plus :size="16" aria-hidden="true" />
                </el-button>
              </el-tooltip>
              <el-tooltip :content="canvasTool === 'move' ? '移动工具，点击切换为抓手' : '抓手工具，点击切换为移动'" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
                <el-button class="canvasToolButton" text :type="canvasTool === 'hand' ? 'primary' : 'default'" :aria-pressed="canvasTool === 'hand'" aria-label="切换抓手/移动工具" @click="canvasTool = canvasTool === 'move' ? 'hand' : 'move'">
                  <component :is="canvasTool === 'move' ? IconPointer : IconHandStop" :size="16" aria-hidden="true" />
                </el-button>
              </el-tooltip>
              <el-tooltip content="搜索节点" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
                <el-button class="canvasToolButton" text :disabled="!canvasHostRef?.canvasReady" aria-label="搜索节点" @click="canvasHostRef?.openNodeSearch()">
                  <icon-search :size="16" aria-hidden="true" />
                </el-button>
              </el-tooltip>
            </div>
          </header>
          <div class="embeddedCanvasViewport">
            <canvasHost ref="canvasHostRef" v-model:selectedTool="canvasTool" :active="activeTab === 'canvas'" :settingsVisible="false" />
          </div>
        </div>
        <div v-show="!props.standalone || activeTab !== 'canvas'" class="stagePane" :class="{ scriptPane: activeTab === 'script', assetsPane: activeTab === 'assets', storyboardPane: activeTab === 'storyboard' }">
          <div v-if="activeTab === 'overview'" class="overviewStack">
            <governanceSummary :directory="directory" :document="document" @openReview="activeTab = 'review'" />
            <productionOverview
              :document="document"
              :canvasTotal="canvasSourceCount"
              :canvasBound="canvasBoundCount"
              :canvasPending="canvasPendingCount"
              @navigate="activeTab = $event" />
          </div>

          <template v-else-if="activeTab === 'script'">
            <scriptReader
              :directory="directory"
              :document="document"
              :saving="saving"
              :title="studioKind === 'comic' ? '漫画剧本' : '故事剧本'"
              :initialEpisodeNumber="captureSelection?.episodeNumber"
              @analyze="openScriptAnalysis"
              @change="applyEpisodeScript"
              @save="save()" />
          </template>

          <template v-else-if="activeTab === 'assets'">
            <nav v-if="studioKind === 'comic'" class="assetModuleBar" aria-label="资产视图">
              <button type="button" :class="{ active: assetView === 'design' }" @click="assetView = 'design'">资产设计</button>
              <button type="button" :class="{ active: assetView === 'creation' }" @click="assetView = 'creation'">创作记录</button>
            </nav>
            <nav v-else class="assetModuleBar compactAssetBar" aria-label="资产视图">
              <div>
                <button type="button" :class="{ active: assetView === 'design' }" @click="assetView = 'design'">资产设计</button>
                <button type="button" :class="{ active: assetView === 'creation' }" @click="assetView = 'creation'">创作记录</button>
              </div>
              <span>当前分类：{{ assetKindLabel() }}</span>
            </nav>
            <div v-if="assetView === 'design'" class="assetGridLayout">
              <assetOverview
                :document="document"
                :directory="directory"
                :selectedId="designerId"
                :kind="assetKind"
                :showToolbar="studioKind === 'comic'"
                @update:kind="assetKind = $event"
                @design="openAssetDesigner"
                @add="addAssetEntity"
                @globalStyle="globalStyleVisible = true"
                @extract="openAssetExtraction"
                @generateSelected="generateSelectedAssets" />
            </div>
            <creationProcess v-else :directory="directory" :document="document" section="assets" />
          </template>

          <template v-else-if="activeTab === 'storyboard'">
            <comicWorkspace
              v-if="studioKind === 'comic'"
              :directory="directory"
              :document="document"
              :styleName="projectSettings?.comic?.styleName"
              :genres="projectSettings?.comic?.genreIds"
              :audience="projectSettings?.comic?.audience"
              @dirty="markDirty" />
            <template v-else>
              <header class="stageHeader">
                <div>
                  <p class="eyebrow">STORYBOARD & VIDEO</p>
                  <h2>分镜与视频提示词</h2>
                  <p>{{ currentEpisodeLabel }} · {{ allShots.length }} 个镜头 · 角色、场景、道具与音色参考随镜头一起提交</p>
                </div>
                <div class="stageActions">
                  <el-button size="small" :loading="generating" @click="batchStoryboards">重新生成分镜</el-button>
                  <el-button size="small" type="primary" :loading="generating" @click="batchShotVideos">批量生成分镜视频</el-button>
                  <el-button size="small" @click="storyboardModule = storyboardModule === 'shot' ? 'creation' : 'shot'">{{ storyboardModule === 'shot' ? '全流程记录' : '返回分镜' }}</el-button>
                </div>
              </header>
              <div v-if="storyboardModule === 'shot'" class="storyboardLayout">
                <shotStoryboard
                  v-if="selectedShot && selectedShotContext?.scene && selectedShotContext?.episode"
                  :directory="directory"
                  :document="document"
                  :shot="selectedShot"
                  :scene="selectedShotContext.scene"
                  :episode="selectedShotContext.episode"
                  :languageModels="languageModels"
                  :mediaModels="mediaModels"
                  :shotOptions="shotOptions"
                  :defaultImageModelKey="defaultModelKey('image')"
                  :defaultVideoModelKey="defaultModelKey('video')"
                  :segmentDuration="segmentDuration"
                  :showBlocking="false"
                  :generating="generating"
                  @dirty="markDirty"
                  @changed="reloadAfterMutation"
                  @refresh="load"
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
                  @analyzeEpisode="openStoryboardAnalysis" />
                <el-empty v-else class="workspaceCard" description="选择一个镜头" />
              </div>
              <creationProcess v-else :directory="directory" :document="document" section="storyboard" />
            </template>
          </template>

          <productionTimeline
            v-else-if="activeTab === 'timeline'"
            :document="document"
            :directory="directory"
            :generating="generating"
            :exporting="exporting"
            :exportingDraft="exportingDraft"
            :exportResult="exportResult"
            :jianyingResult="jianyingResult"
            :episodeNumber="currentEpisode?.number"
            :flushSave="() => save(true)"
            @dirty="markDirty"
            @addSubtitle="addSubtitle"
            @sync="syncGeneration(true)"
            @generateSound="generateTimelineSound"
            @exportMovie="exportTimelineMovie"
            @exportRoughCut="exportTimelineRoughCut"
            @exportDraft="exportTimelineDraft" />

          <costLedger v-else-if="activeTab === 'cost'" :directory="directory" />
          <div v-else-if="activeTab === 'review'" class="reviewDeliveryStack">
            <reviewPackagePanel :directory="directory" :documentName="document.name" />
            <deliveryPanel :directory="directory" :document="document" :episodeNumber="currentEpisode?.number" :flushSave="() => save(true)" @changed="reloadAfterDelivery" />
          </div>
          <canvasSources
            v-else-if="activeTab === 'canvasSources'"
            :document="document"
            :sources="canvasSourceItems"
            :loading="canvasLoading"
            :importingId="importingSourceId"
            :focusNode="focusCanvasSource"
            @refresh="loadCanvasSources"
            @import="importCanvasSource"
            @focus="focusCanvasSource"
            @create="createCanvasNode"
            @openCanvas="openCanvasView" />
        </div>
      </main>
    </div>

    <el-dialog v-if="document" v-model="assetDesignerDialog" class="assetDesignerDialog" width="min(1500px, 96vw)" top="3vh" alignCenter appendToBody destroyOnClose>
      <assetDesigner
        v-if="designerId"
        :directory="directory"
        :kind="designerKind"
        :document="document"
        :character="designerCharacter"
        :variantOwner="designerVariantOwner"
        :location="designerLocation"
        :prop="designerProp"
        :generating="generating"
        :imageModels="imageModels"
        :defaultImageModelKey="defaultModelKey('image')"
        @dirty="markDirty"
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
    <globalStyleDialog v-model="globalStyleVisible" :directory="directory" @saved="onGlobalStyleSaved" />
    <generationModelDialog v-model="modelSettingsVisible" :directory="directory" :mediaModels="mediaModels" :languageModels="languageModels" @saved="onGenerationModelsSaved" />
    <el-dialog v-model="scriptAnalysisVisible" title="AI 解析剧本" width="min(820px, 94vw)" alignCenter appendToBody>
      <p class="analysisTitle">{{ scriptAnalysisTitle }}</p>
      <el-form labelPosition="top">
        <div class="analysisGrid"><el-form-item label="输入类型"><el-select v-model="aiForm.sourceKind"><el-option label="分集剧本" value="episodeScript" /><el-option label="已有剧本" value="script" /><el-option label="小说文本" value="novel" /></el-select></el-form-item><el-form-item label="语言模型"><el-select v-model="aiForm.modelKey" filterable placeholder="选择模型"><el-option v-for="model in languageModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select></el-form-item></div>
        <el-form-item label="提取内容"><el-checkbox-group v-model="aiForm.sections"><el-checkbox label="synopsis">简介</el-checkbox><el-checkbox label="world">世界观</el-checkbox><el-checkbox label="characters">角色</el-checkbox><el-checkbox label="locations">场景</el-checkbox><el-checkbox label="props">道具</el-checkbox><el-checkbox label="episodes">分集场次镜头</el-checkbox><el-checkbox label="timeline">时间线</el-checkbox></el-checkbox-group></el-form-item>
        <el-alert :title="`待解析文本 ${aiForm.sourceText.length.toLocaleString()} 字`" type="info" :closable="false" showIcon />
      </el-form>
      <div v-if="aiPreview" class="analysisResult"><h3>生成结果摘要</h3><p>人物 {{ aiPreview.characters.length }}，场景 {{ aiPreview.locations.length }}，道具 {{ aiPreview.props.length }}，分集 {{ aiPreview.episodes.length }}，连续性提示 {{ aiPreview.continuityWarnings.length }}</p><div class="analysisActions"><el-button type="primary" :loading="applyingAi" @click="applyAi">应用到未确认部分</el-button></div></div>
      <template #footer><el-button @click="scriptAnalysisVisible = false">关闭</el-button><el-button type="primary" :loading="understanding" @click="understand">开始解析</el-button></template>
    </el-dialog>
    <voiceDesignDialog v-if="document" v-model="voiceDesignerVisible" :directory="directory" :document="document" :characterId="voiceDesignerCharacterId" :audioModels="audioModels" @dirty="markDirty" @generate="generateVoiceDesign" />
    <batchExecutionDialog v-if="document" v-model="batchVisible" :directory="directory" :document="document" :mediaModels="mediaModels" @submitted="onBatchSubmitted" />
  </section>
</template><script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, nextTick, onMounted, onScopeDispose, ref, toRaw, watch } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconArrowLeft, IconCheck, IconChecklist, IconCpu, IconDots, IconFolderOpen, IconHandStop, IconLayoutDashboard, IconMessageChatbot, IconPalette, IconPointer, IconPlus, IconReceipt, IconRefresh, IconSearch, IconSparkles, IconVector } from "@tabler/icons-vue";
import { episodeDeliverablePath, episodeScriptPath, groupVideoShots, modelParameterValues, normalizeVideoTaskDuration, resolveGenerationExecutionStatus, resolveVideoModelCapability, setShotPromptForMode, shotPromptForMode, summarizeProductionStages, type ProductionAsset, type ProductionCharacter, type ProductionDocument, type ProductionLocation, type ProductionProp, type ProductionShot, type StageIssue, type StageStatus, type StageSummary, type ScriptUnderstanding, type VideoModelCapability, type VideoPromptMode } from "@solodrama/production";
import type { ProjectGenerationModel, SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { dimensionsFor, projectSettingsPath, readSoloDramaProject } from "@solodrama/node-shared/projectSettings";
import { styleByKey } from "@solodrama/node-shared/styleLibrary";
import { filterGenerationModels } from "@solodrama/node-shared/mediaModelFilter";
import http from "@/lib/http";
import { waitForControlValue } from "@/lib/mcpControl";
import productionOverview from "./productionOverview.vue";
import canvasSources from "./canvasSources.vue";
import assetOverview from "./assetOverview.vue";
import assetDesigner from "./assetDesigner.vue";
import globalStyleDialog from "./globalStyleDialog.vue";
import shotStoryboard from "./shotStoryboard.vue";
import comicWorkspace from "./comicWorkspace.vue";
import productionTimeline from "./productionTimeline.vue";
import creationProcess from "./creationProcess.vue";
import scriptReader from "./scriptReader.vue";

import voiceDesignDialog from "./voiceDesignDialog.vue";
import batchExecutionDialog from "./batchExecutionDialog.vue";
import generationModelDialog from "./generationModelDialog.vue";
import costLedger from "./costLedger.vue";
import reviewPackagePanel from "./reviewPackagePanel.vue";
import deliveryPanel from "./deliveryPanel.vue";
import governanceSummary from "./governanceSummary.vue";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import type { CanvasImportRequest, CanvasPublishResult, CanvasSource, CanvasSourcePreview } from "./canvasSourceTypes";
import canvasHost from "../canvas/canvasHost.vue";


type AssetKind = "character" | "location" | "prop";
type ShortDramaStage = { value: string; tab: string; label: string; step: string; count: number; done: boolean; warning: string; status: StageStatus; blockers: StageIssue[]; assetKind?: AssetKind };
type LanguageModel = { providerId: string; providerLabel: string; modelId: string; label: string };
type MediaModel = { providerId: string; providerLabel: string; modelId: string; label: string; type: "image" | "video" | "audio"; category?: string; durationResolutionMap?: { duration: number[]; resolution: string[] }[] };
type GenerationResult = { itemId: string; taskId: string };
type ExportResult = { outputPath: string; bytes: number; assetId?: string | null; mode?: "draft" | "formal"; deliveryId?: string; deliveryEffectiveStatus?: string };
type JianyingResult = { draftPath: string; metaPath: string; readmePath: string; durationSeconds: number; clips: number; subtitles: number; hasNarration: boolean; hasBgm: boolean };
type DreaminaStatus = {
  available: boolean;
  authenticated: boolean;
  version?: { version?: string; edition?: string };
  account?: { displayName?: string; availableCredits?: string; isVip?: boolean };
  currentCanvas?: { currentCanvas?: { canvas?: { projectId?: string; name?: string } } };
  errors?: string[];
};

const props = defineProps<{
  directory: string;
  focusNode?: (canvasPath: string, nodeId: string) => Promise<void>;
  createNode?: (type: string, label: string) => Promise<void>;
  openAgent?: () => void;
  openTasks?: () => void;
  publishAssetToCanvas?: (asset: ProductionAsset) => Promise<CanvasPublishResult>;
  syncToCanvas?: (document: ProductionDocument) => Promise<CanvasPublishResult & { remaining: number; groups: number }>;
  standalone?: boolean;
  initialSection?: string;
  captureSelection?: { episodeNumber?: number; shotNumber?: number; entityName?: string };
}>();
const emit = defineEmits<{ openCanvas: []; sectionChange: [section: string] }>();
const canvasTool = ref<"move" | "hand">("move");
const canvasMounted = ref(false);
const previousWorkbenchTab = ref("script");
const canvasHostRef = ref<InstanceType<typeof canvasHost>>();
const router = useRouter();
const activeTab = ref(props.standalone ? "script" : "overview");
const assetKind = ref<AssetKind>("character");
const captureReady = ref(false);
const studioKind = computed<"shortDrama" | "comic">(() => projectSettings.value?.studioKind === "comic" ? "comic" : "shortDrama");
const studioTitle = computed(() => studioKind.value === "comic" ? "漫画工作室" : "短剧工作室");
const shortDramaMode = computed(() => projectSettings.value?.shortDrama?.creationMode ?? "scriptCreation");
const shortDramaModeLabel = computed(() => ({
  scriptCreation: "剧本创作",
  uploadScript: "上传剧本",
  canvas: "短剧画布",
})[shortDramaMode.value]);
const storyboardGenerationModeLabel = computed(() => shortDramaMode.value === "scriptCreation" ? "标准生成（1 次 LLM）" : shortDramaModeLabel.value);
const studioFallbackName = computed(() => studioKind.value === "comic" ? "AI 漫画制作引擎" : "AI 短剧制作引擎");
const studioFallbackSummary = computed(() => studioKind.value === "comic"
  ? "从故事创意、角色设定、画格分镜到动态漫画与成片的可追踪生产线。"
  : "从故事创意、角色场景、分镜到配音和成片的可追踪生产线。");
const stageGroups = [
  { label: "项目", items: [{ label: "项目总览", value: "overview", index: "01" }] },
  { label: "创作", items: [{ label: "漫画剧本", value: "script", index: "02" }, { label: "角色与场景", value: "assets", index: "03" }] },
  { label: "制作", items: [{ label: "画格与分镜", value: "storyboard", index: "04" }, { label: "画布来源", value: "canvas", index: "05" }] },
  { label: "后期", items: [{ label: "动态漫画", value: "timeline", index: "06" }] },
  { label: "交付", items: [{ label: "成本台账", value: "cost", index: "07" }, { label: "提审包", value: "review", index: "08" }] },
];
const dreaminaStatus = ref<DreaminaStatus>();
const dreaminaStatusLoading = ref(false);
const directorCreating = ref(false);
const dreaminaStatusLabel = computed(() => {
  if (dreaminaStatusLoading.value) return "正在连接即梦";
  if (dreaminaStatus.value?.available && dreaminaStatus.value.authenticated) return "即梦已连接";
  if (dreaminaStatus.value?.available) return "即梦未授权";
  return "即梦未连接";
});
const dreaminaAccountHint = computed(() => {
  const account = dreaminaStatus.value?.account;
  if (!account?.displayName) return dreaminaStatus.value?.errors?.[0] || "点击刷新检查 CLI 与账号";
  return `${account.displayName}${account.isVip ? " · 会员" : ""}${account.availableCredits ? ` · ${account.availableCredits} 积分` : ""}`;
});
const dreaminaCanvasHint = computed(() => {
  const canvas = dreaminaStatus.value?.currentCanvas?.currentCanvas?.canvas;
  return canvas?.name ? `当前画布：${canvas.name}` : "尚未选择即梦画布";
});
const assetView = ref<"design" | "creation">("design");
const storyboardModule = ref<"shot" | "creation">("shot");
const globalStyleVisible = ref(false);
const modelSettingsVisible = ref(false);
const batchVisible = ref(false);
const scriptAnalysisVisible = ref(false);
const scriptAnalysisTitle = ref("");
const syncDocumentLoading = ref(false);
const canvasSyncLoading = ref(false);
const documentVersion = ref("");
let pollBusy = false;
let projectSyncBusy = false;
let projectSyncTimer: ReturnType<typeof setTimeout> | undefined;
const assetDesignerOpen = ref(false);
const designerKind = ref<"character" | "location" | "prop">("character");
const designerId = ref("");
const designerVariantOwnerId = ref("");
const assetDesignerDialog = ref(false);
const voiceDesignerVisible = ref(false);
const voiceDesignerCharacterId = ref("");
const document = ref<ProductionDocument>();
const loading = ref(false);
const saving = ref(false);
const dirty = ref(false);
const error = ref("");
const languageModels = ref<LanguageModel[]>([]);
const mediaModels = ref<MediaModel[]>([]);
const projectSettings = ref<SoloDramaProjectSettings>();
const aiPreview = ref<ScriptUnderstanding>();
const aiSource = ref<Record<string, unknown>>();
const understanding = ref(false);
const applyingAi = ref(false);
const generating = ref(false);
const executionBusy = ref<"" | "assets" | "prompts">("");
const oneClickGenerating = ref(false);
const exporting = ref(false);
const exportingDraft = ref(false);
const jianyingResult = ref<JianyingResult>();
const exportResult = ref<ExportResult>();
const exportPath = ref("");
const selectedShotId = ref("");
const entityKind = ref<"character" | "location" | "prop">("character");
const selectedEntityId = ref("");
const referenceAssetId = ref("");
const impactText = ref("");
const timelineSoundKind = ref<"music" | "sfx">("music");
const timelineAssetKind = ref<"remotion" | "audio">("remotion");
const timelineAssetId = ref("");
const soundPrompt = ref("");
const canvasSourceItems = ref<CanvasSource[]>([]);
const canvasLoading = ref(false);
const canvasSkippedFiles = ref(0);
const importingSourceId = ref("");
const canvasSourceCount = computed(() => canvasSourceItems.value.length);
const canvasBoundCount = computed(() => canvasSourceItems.value.filter(source => !!source.binding).length);
const canvasPendingCount = computed(() => Math.max(0, canvasSourceCount.value - canvasBoundCount.value));
const aiForm = ref({
  sourceKind: "outline" as "idea" | "outline" | "novel" | "script" | "episodeScript",
  modelKey: "",
  sections: ["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"],
  sourceText: "",
});
const generationForm = ref({
  mediaType: "video" as "image" | "video",
  modelKey: "",
  workflowId: "",
  instanceId: "",
  prompt: "",
  negativePrompt: "",
});

const scriptSourceText = computed({
  get: () => aiForm.value.sourceText || document.value?.storyIdea || "",
  set: (value: string) => {
    aiForm.value.sourceText = value;
    if (document.value) document.value.storyIdea = value;
    markDirty();
  },
});
const allShots = computed(() => document.value?.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot })))) ?? []);
const shotRows = computed(() => allShots.value);
const missingAssetCount = computed(() => document.value ? [...document.value.characters, ...document.value.locations, ...document.value.props].filter(item => item.referenceImages.length === 0).length : 0);
const missingPromptCount = computed(() => allShots.value.filter(item => !shotPromptForMode(item.shot, "h3") && !shotPromptForMode(item.shot, "happywan") && !shotPromptForMode(item.shot, "general")).length);
const missingStoryboardCount = computed(() => allShots.value.filter(item => !item.shot.storyboardAssetId && !item.shot.confirmed).length);

const shortDramaTools = [
  { value: "canvasSources", label: "画布来源" },
  { value: "cost", label: "成本台账" },
  { value: "review", label: "提审与交付" },
];
const projectStyleLabel = computed(() => {
  const key = projectSettings.value?.styleKey?.trim();
  if (!key) return "默认画风";
  return styleByKey.get(key)?.nameZh || key;
});
const oneClickDisabled = computed(() => oneClickGenerating.value || !!executionBusy.value || (!missingAssetCount.value && !missingPromptCount.value && !missingStoryboardCount.value));
const aspectRatioOptions = [
  { label: "9:16 竖屏", value: "9:16" },
  { label: "16:9 横屏", value: "16:9" },
  { label: "1:1 方形", value: "1:1" },
];
const videoModelDurations = computed(() => [...new Set((defaultMediaModel("video")?.durationResolutionMap ?? []).flatMap(item => item.duration).filter(value => Number.isFinite(value) && value > 0))].sort((left, right) => left - right));
const defaultVideoDuration = computed(() => videoModelDurations.value.at(-1) ?? 15);
const segmentDurationOptions = computed(() => {
  const durations = videoModelDurations.value;
  if (!durations.length) return [defaultVideoDuration.value];
  const preferred = [5, 8, 10, 12, 15].filter(value => durations.includes(value));
  return preferred.length ? preferred : durations.slice(-5);
});
const segmentDuration = computed({
  get: () => {
    const stored = Number(projectSettings.value?.shortDrama?.segmentDuration);
    if (Number.isFinite(stored) && segmentDurationOptions.value.includes(stored)) return stored;
    return segmentDurationOptions.value.includes(defaultVideoDuration.value) ? defaultVideoDuration.value : segmentDurationOptions.value.at(-1) ?? defaultVideoDuration.value;
  },
  set: (value: number) => {
    if (!projectSettings.value) return;
    projectSettings.value.shortDrama = { creationMode: projectSettings.value.shortDrama?.creationMode ?? "scriptCreation", ...projectSettings.value.shortDrama, segmentDuration: value };
    markDirty();
  },
});
const projectAspectRatio = computed({
  get: () => projectSettings.value?.aspectRatio || document.value?.output.aspectRatio || "9:16",
  set: (value: string) => applyAspectRatio(value),
});
function stageWarning(summary: StageSummary) {
  const issues = [...summary.blockers, ...summary.warnings];
  if (!issues.length) return "";
  return issues.length > 1 ? `${issues[0]!.message} 等 ${issues.length} 项` : issues[0]!.message;
}
const shortDramaStages = computed<ShortDramaStage[]>(() => {
  const current = document.value;
  if (!current) return [];
  const summaries = new Map(summarizeProductionStages(current, { expectedEpisodeCount: projectSettings.value?.episodeCount }).map(summary => [summary.stage, summary]));
  const summary = (stage: StageSummary["stage"]) => summaries.get(stage) ?? { stage, status: "not_started" as const, completedCount: 0, totalCount: 0, blockers: [], warnings: [] };
  const stage = (value: string, tab: string, label: string, step: string, count: number, item: StageSummary, assetKind?: AssetKind): ShortDramaStage => ({
    value, tab, label, step, count, done: item.status === "approved", warning: stageWarning(item), status: item.status, blockers: item.blockers, ...(assetKind ? { assetKind } : {}),
  });
  const characters = summary("assets:character");
  const propList = summary("assets:prop");
  const locations = summary("assets:location");
  return [
    stage("script", "script", "故事剧本", "1", current.episodes.length, summary("script")),
    stage("assets:character", "assets", "角色", "2", current.characters.length, characters, "character"),
    stage("assets:prop", "assets", "道具", "3", current.props.length, propList, "prop"),
    stage("assets:location", "assets", "场景", "4", current.locations.length, locations, "location"),
    stage("storyboard", "storyboard", "分镜", "5", allShots.value.length, summary("storyboard")),
    stage("timeline", "timeline", "合成视频", "6", current.timeline.length, summary("timeline")),
  ];
});const shotOptions = computed(() => allShots.value.map(item => ({ id: item.shot.id, label: `第${item.episode.number}集 · 场${item.scene.number} · 镜头${item.shot.number} · ${item.shot.title || item.shot.description.slice(0, 18)}`, sceneTitle: item.scene.title, episodeId: item.episode.id, episodeNumber: item.episode.number, episodeTitle: item.episode.title, shotNumber: item.shot.number })));
const selectedShotContext = computed(() => allShots.value.find(item => item.shot.id === selectedShotId.value));
const selectedShot = computed(() => selectedShotContext.value?.shot);
const currentEpisode = computed(() => selectedShotContext.value?.episode ?? [...(document.value?.episodes ?? [])].sort((left, right) => left.number - right.number)[0]);
const currentEpisodeLabel = computed(() => currentEpisode.value ? `第${currentEpisode.value.number}集` : "未分集");
const selectedScene = computed(() => selectedShotContext.value?.scene);
const imageAssets = computed(() => document.value?.assets.filter(asset => asset.type === "image") ?? []);
const generationMediaModels = computed(() => filterGenerationModels(mediaModels.value.filter(model => model.type === generationForm.value.mediaType)));
const imageModels = computed(() => filterGenerationModels(mediaModels.value.filter((model): model is MediaModel & { type: "image" } => model.type === "image")));
const videoModels = computed(() => filterGenerationModels(mediaModels.value.filter((model): model is MediaModel & { type: "video" } => model.type === "video")));
const audioModels = computed(() => mediaModels.value.filter((model): model is MediaModel & { type: "audio" } => model.type === "audio"));
const takeCount = computed(() => allShots.value.reduce((sum, item) => sum + item.shot.takes.length, 0));
const completedTakeCount = computed(() => allShots.value.reduce((sum, item) => sum + item.shot.takes.filter(take => resolveGenerationExecutionStatus(take) === "completed").length, 0));
const entityItems = computed(() => entityKind.value === "character" ? document.value?.characters ?? [] : entityKind.value === "location" ? document.value?.locations ?? [] : document.value?.props ?? []);
const selectedCharacter = computed(() => entityKind.value === "character" ? document.value?.characters.find(item => item.id === selectedEntityId.value) : undefined);
const selectedLocation = computed(() => entityKind.value === "location" ? document.value?.locations.find(item => item.id === selectedEntityId.value) : undefined);
const selectedProp = computed(() => entityKind.value === "prop" ? document.value?.props.find(item => item.id === selectedEntityId.value) : undefined);
const sortedTimeline = computed(() => [...(document.value?.timeline ?? [])].sort((left, right) => left.start - right.start));
const timelineAddableAssets = computed(() => (document.value?.assets ?? []).filter(asset => timelineAssetKind.value === "remotion" ? asset.type === "video" : asset.type === "audio"));
const outputSize = computed({
  get: () => document.value ? `${document.value.output.width}x${document.value.output.height}` : "",
  set: (value: string) => {
    const match = /^(\d+)x(\d+)$/i.exec(value.trim());
    if (!match || !document.value) return;
    document.value.output.width = Number(match[1]);
    document.value.output.height = Number(match[2]);
    markDirty();
  },
});

function modelKey(model: LanguageModel | MediaModel) {
  return JSON.stringify([model.providerId, model.modelId]);
}
function mediaModelKey(model: MediaModel) {
  return modelKey(model);
}
function pickModel<T extends LanguageModel | MediaModel>(models: T[], key: string) {
  try {
    const value = JSON.parse(key);
    const providerIds = new Set(models.map(model => model.providerId));
    const providerId = resolveMediaProviderId(value[0], providerIds);
    return models.find(model => resolveMediaProviderId(model.providerId, providerIds) === providerId && model.modelId === value[1]);
  } catch { return undefined; }
}

const designerCharacter = computed(() => designerKind.value === "character" ? document.value?.characters.find(item => item.id === designerId.value) : undefined);
const designerVariantOwner = computed(() => designerKind.value === "character" ? document.value?.characters.find(item => item.id === designerVariantOwnerId.value) : undefined);
const designerLocation = computed(() => designerKind.value === "location" ? document.value?.locations.find(item => item.id === designerId.value) : undefined);
const designerProp = computed(() => designerKind.value === "prop" ? document.value?.props.find(item => item.id === designerId.value) : undefined);

function assetKindLabel(kind: AssetKind = assetKind.value) {
  return ({ character: "角色", prop: "道具", location: "场景" } as Record<AssetKind, string>)[kind];
}
function isStageActive(stage: ShortDramaStage) {
  return stage.assetKind ? activeTab.value === "assets" && assetKind.value === stage.assetKind : activeTab.value === stage.tab;
}
function openCanvasView() {
  if (!props.standalone) {
    emit("openCanvas");
    return;
  }
  if (activeTab.value === "canvas") {
    activeTab.value = previousWorkbenchTab.value;
    return;
  }
  if (activeTab.value !== "canvasSources") previousWorkbenchTab.value = activeTab.value;
  canvasMounted.value = true;
  activeTab.value = "canvas";
}
function selectStage(stage: ShortDramaStage) {
  if (stage.assetKind) {
    assetKind.value = stage.assetKind;
    assetView.value = "design";
  }
  if (stage.tab === "storyboard") storyboardModule.value = "shot";
  activeTab.value = stage.tab;
}
function handleAiCommand(command: string) {
  if (command === "workbenchAnalysis") openWorkbenchAnalysis();
  else if (command === "extractAssets") openAssetExtraction();
  else if (command === "storyboardAnalysis") openStoryboardAnalysis();
}
function handleMoreCommand(command: string) {
  if (command === "syncDocuments") void syncProjectDocuments();
  else if (command === "syncCanvas") void syncToCanvas();
  else if (command === "models") modelSettingsVisible.value = true;
  else if (command === "style") globalStyleVisible.value = true;
  else if (command === "canvas") openCanvasView();
  else if (command === "overview" || command === "canvasSources" || command === "cost" || command === "review") activeTab.value = command;
  else if (command === "refresh") void load();
  else if (command === "openFolder") void openProjectFolder();
}
async function openProjectFolder() {
  if (!props.directory) return;
  try {
    await useWorkspaceFiles(props.directory).reveal("");
    ElMessage.success(`已在资源管理器中打开：${props.directory}`);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "无法打开项目文件夹");
  }
}
function applyCaptureSelection(selection?: { episodeNumber?: number; shotNumber?: number; entityName?: string }) {
  if (!selection || !document.value) return;
  if (selection.entityName) {
    const name = selection.entityName.trim().toLowerCase();
    const collection = assetKind.value === "location" ? document.value.locations : assetKind.value === "prop" ? document.value.props : document.value.characters;
    const entity = collection.find(item => item.name.trim().toLowerCase() === name);
    if (entity) designerId.value = entity.id;
  }
  if (selection.shotNumber) {
    const episode = selection.episodeNumber ? document.value.episodes.find(item => item.number === selection.episodeNumber) : undefined;
    const scopedShots = episode ? episode.scenes.slice().sort((left, right) => left.number - right.number).flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)) : allShots.value.map(item => item.shot);
    const shot = scopedShots.find(item => item.number === selection.shotNumber) ?? allShots.value.find(item => item.shot.number === selection.shotNumber)?.shot;
    if (shot) selectedShotId.value = shot.id;
  }
}

function applySection(section?: string) {
  if (!section) return;
  if (section === "assets" || section === "characters" || section === "character") {
    assetKind.value = "character";
    assetView.value = "design";
    activeTab.value = "assets";
    return;
  }
  if (section === "props" || section === "prop") {
    assetKind.value = "prop";
    assetView.value = "design";
    activeTab.value = "assets";
    return;
  }
  if (section === "locations" || section === "location") {
    assetKind.value = "location";
    assetView.value = "design";
    activeTab.value = "assets";
    return;
  }
  if (section === "canvas") {
    canvasMounted.value = props.standalone;
    activeTab.value = props.standalone ? "canvas" : "canvasSources";
    return;
  }
  if (section === "canvasSources") {
    activeTab.value = "canvasSources";
    return;
  }
  if (section === "storyboard") storyboardModule.value = "shot";
  if (["overview", "script", "storyboard", "timeline", "cost", "review"].includes(section)) activeTab.value = section;
}

function applyEpisodeScript(payload: { episodeId: string; text: string }) {
  const episode = document.value?.episodes.find(item => item.id === payload.episodeId);
  if (!episode) return;
  episode.script = payload.text;
  markDirty();
}
function goHome() {
  void router.push("/home");
}
function openScriptAnalysis(payload: { text: string; title: string; episodeNumber?: number }) {
  aiForm.value.sourceText = payload.text;
  aiForm.value.sourceKind = "episodeScript";
  aiForm.value.modelKey ||= defaultModelKey("text") || (languageModels.value[0] ? modelKey(languageModels.value[0]) : "");
  scriptAnalysisTitle.value = payload.episodeNumber ? `第${payload.episodeNumber}集 · ${payload.title}` : payload.title;
  aiPreview.value = undefined;
  aiSource.value = undefined;
  scriptAnalysisVisible.value = true;
}
async function openEpisodeAnalysis(sections: Array<"synopsis" | "world" | "characters" | "locations" | "props" | "episodes" | "timeline">, titlePrefix: string, episodeId?: string) {
  if (!document.value) return;
  const context = episodeId
    ? allShots.value.find(item => item.episode.id === episodeId)
    : selectedShotContext.value;
  const episode = context?.episode ?? document.value.episodes.slice().sort((left, right) => left.number - right.number)[0];
  if (!episode) return ElMessage.warning("Production 中还没有可解析的剧集");
  const files = useWorkspaceFiles(props.directory);
  const text = episode.script.trim() || await files.readText(episodeScriptPath(episode.number)).catch(() => "");
  if (!text.trim()) return ElMessage.warning("当前剧集没有剧本正文，请先在剧本页读取或同步项目文档");
  aiForm.value.sections = sections;
  openScriptAnalysis({ text, title: `${titlePrefix} · 第${episode.number}集`, episodeNumber: episode.number });
}
function openWorkbenchAnalysis() {
  void openEpisodeAnalysis(["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"], "AI 解析");
}
function openAssetExtraction() {
  void openEpisodeAnalysis(["characters", "locations", "props"], "资产提取");
}
function openStoryboardAnalysis(episodeId?: string) {
  void openEpisodeAnalysis(["episodes", "timeline"], "分镜解析", episodeId);
}
async function generateSelectedAssets(items: Array<{ kind: "character" | "location" | "prop"; id: string }>) {
  if (!items.length) return ElMessage.warning("请先勾选要生成的资产");
  const model = pickModel(imageModels.value, defaultModelKey("image")) ?? defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  for (const item of items) {
    const targetType = item.kind === "character" ? "characterReference" : item.kind === "location" ? "locationReference" : "propReference";
    await startGeneration(targetType, item.id, "image", model);
  }
}
async function runOneClickGeneration() {
  if (!document.value || oneClickGenerating.value) return;
  const assetCount = missingAssetCount.value;
  const promptCount = missingPromptCount.value;
  const storyboardCount = missingStoryboardCount.value;
  if (!assetCount && !promptCount && !storyboardCount) return void ElMessage.info("当前没有待补齐的资产参考图、视频提示词或分镜图");
  try {
    await ElMessageBox.confirm(`将提交 ${assetCount} 个资产参考图、${promptCount} 个镜头视频提示词和 ${storyboardCount} 个分镜图任务，完成后可在任务中心查看进度。`, "一键生成确认", {
      confirmButtonText: "开始生成",
      cancelButtonText: "取消",
      type: "info",
    });
  } catch { return; }
  oneClickGenerating.value = true;
  try {
    if (assetCount) await generateMissingAssets();
    if (promptCount) await generateMissingVideoPrompts();
    if (storyboardCount) await batchStoryboards();
  } finally {
    oneClickGenerating.value = false;
  }
}
async function generateMissingAssets() {
  if (!document.value || executionBusy.value) return;
  const items = [
    ...document.value.characters.filter(item => item.referenceImages.length === 0).map(item => ({ kind: "character" as const, id: item.id })),
    ...document.value.locations.filter(item => item.referenceImages.length === 0).map(item => ({ kind: "location" as const, id: item.id })),
    ...document.value.props.filter(item => item.referenceImages.length === 0).map(item => ({ kind: "prop" as const, id: item.id })),
  ];
  if (!items.length) return ElMessage.info("当前没有缺失参考图的资产");
  executionBusy.value = "assets";
  try { await generateSelectedAssets(items); }
  finally { executionBusy.value = ""; }
}
async function generateMissingVideoPrompts() {
  if (!document.value || executionBusy.value) return;
  const episode = selectedShotContext.value?.episode ?? document.value.episodes.slice().sort((left, right) => left.number - right.number)[0];
  if (!episode) return ElMessage.warning("Production 中还没有剧集");
  const videoModel = defaultMediaModel("video");
  if (!videoModel) return ElMessage.warning("请先配置默认视频模型，再生成对应节奏的视频提示词");
  const capability = resolveVideoModelCapability(videoModel);
  const model = pickModel(languageModels.value, aiForm.value.modelKey || defaultModelKey("text"));
  if (!model) return ElMessage.warning("请先配置文本模型");
  const episodeShots = episode.scenes.slice().sort((left, right) => left.number - right.number)
    .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number));
  const groups = promptGroupsForCapability(episodeShots, capability);
  const pending = groups.filter(shots => {
    if (capability.family === "happywan") {
      const prompts = shots.map(shot => shot.generationOptions?.videoPromptMode === "happywan" ? shot.happywanVideoPrompt?.trim() ?? "" : "");
      return !prompts.length || !prompts.every(Boolean) || !prompts.every(prompt => prompt === prompts[0]);
    }
    const shot = shots[0]!;
    if (capability.family === "h3") return !shotPromptForMode(shot, "h3") || (!!shot.generationOptions?.videoPromptMode && shot.generationOptions.videoPromptMode !== "h3");
    return shot.generationOptions?.videoPromptMode !== "general" || !shot.videoPrompt?.trim();
  });
  if (!pending.length) return ElMessage.info("当前剧集所有镜头都已有对应模型的视频提示词");
  executionBusy.value = "prompts";
  try {
    for (const shots of pending) {
      const totalDuration = shots.reduce((sum, shot) => sum + shot.duration, 0);
      const result = await http<{ prompt: string }>({ method: "POST", url: "/api/production/shot/optimizePrompt", data: {
        directory: props.directory, providerId: model.providerId, modelId: model.modelId,
        shotId: shots[0]!.id, shotIds: shots.map(shot => shot.id), mode: capability.promptMode,
        referenceAssetIds: videoReferenceAssetIds(shots, capability),
        instructions: promptInstructionForMode(capability.promptMode, shots.length, totalDuration),
      }, timeout: 5 * 60 * 1000 });
      for (const shot of shots) {
        ensureShotGenerationOptions(shot).videoPromptMode = capability.promptMode;
        setShotPromptForMode(shot, capability.promptMode, result.prompt);
      }
      markDirty();
    }
    if (!await save(true)) return;
    await load();
    ElMessage.success(`已按 ${capability.label} 生成 ${pending.length} 个${capability.family === "happywan" ? "视频任务组" : "镜头"}提示词`);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "视频提示词生成失败");
  } finally { executionBusy.value = ""; }
}
async function syncProjectDocuments() {
  if (syncDocumentLoading.value) return;
  if (document.value && dirty.value && !await save(true)) return;
  syncDocumentLoading.value = true;
  try {
    if (!document.value) return;
    const synced = await http<ProductionDocument>({
      method: "POST", url: "/api/production/pack/sync",
      data: { directory: props.directory, expectedRevision: document.value.revision, mode: "apply" }, timeout: 120000,
    });
    await reloadAfterMutation(synced);
    ElMessage.success("项目文档已同步；Canvas 来源仍需在画布来源中显式导入");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "同步项目文档失败"); }
  finally { syncDocumentLoading.value = false; }
}

function scheduleCanvasProjectSync() {
  if (projectSyncTimer) clearTimeout(projectSyncTimer);
  projectSyncTimer = setTimeout(() => { void autoSyncProjectFiles(); }, 1800);
}

async function autoSyncProjectFiles() {
  if (projectSyncBusy || syncDocumentLoading.value || loading.value || saving.value || dirty.value || !document.value || !props.directory) return;
  projectSyncBusy = true;
  try {
    // ACT: 自动扫描只计算差异并刷新候选，不写入正式 Production；导入或发布必须由用户显式触发。
    const diff = await http<{ counts: Record<string, number> }>({
      method: "GET", url: "/api/production/canvas/diff", params: { directory: props.directory }, timeout: 120000,
    });
    if (Object.entries(diff.counts).some(([status, count]) => status !== "unchanged" && count > 0)) await loadCanvasSources();
  } catch (cause) {
    // ACT: 扫描期间发生窗口切换或 revision 竞争时保留现状，不自动重试写入。
    if (!(cause instanceof Error) || !/已更新|409|取消/.test(cause.message)) console.warn("自动扫描画布差异失败", cause);
  } finally { projectSyncBusy = false; }
}

function onGlobalStyleSaved(settings: SoloDramaProjectSettings) {
  projectSettings.value = settings;
  if (document.value) {
    const current = document.value.creationContext;
    document.value.creationContext = {
      source: current?.source ?? "manual",
      negativePrompt: current?.negativePrompt ?? "",
      delivery: current?.delivery ?? {},
      ...current,
      styleLock: settings.stylePrompt.trim(),
    };
    markDirty();
    void save(true);
  }
  ElMessage.success("全局画风已应用，后续生成提示词会自动带入");
}
function onGenerationModelsSaved(settings: SoloDramaProjectSettings) {
  projectSettings.value = settings;
  generationForm.value.modelKey = defaultModelKey(generationForm.value.mediaType) || generationForm.value.modelKey;
  ElMessage.success("项目默认生成模型已更新");
}
function defaultModelKey(type: "image" | "video" | "audio" | "text") {
  const selection: ProjectGenerationModel | undefined = projectSettings.value?.generationModels?.[type];
  if (!selection) return "";
  const models = type === "text" ? languageModels.value : mediaModels.value.filter(model => model.type === type);
  const providerIds = new Set(models.map(model => model.providerId));
  const providerId = resolveMediaProviderId(selection.providerId, providerIds);
  const model = models.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === selection.modelId);
  return model ? modelKey(model) : "";
}
function defaultMediaModel(type: "image" | "video" | "audio") {
  const selected = pickModel(mediaModels.value, defaultModelKey(type));
  return selected ?? mediaModels.value.find(model => model.type === type);
}
function ensureShotGenerationOptions(shot: ProductionShot) {
  shot.generationOptions ??= {
    storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false,
    useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true, continueFromPreviousShot: false,
  };
  return shot.generationOptions;
}
function videoReferenceAssetIds(shots: ProductionShot[], capability: VideoModelCapability) {
  if (!shots.length) return [];
  const ids: string[] = [];
  if (capability.family === "happywan") {
    const sheet = document.value?.storyboardSheets.find(item => item.assetId && shots.every(shot => shot.storyboardSheetId === item.id))
      ?? document.value?.storyboardSheets.find(item => item.assetId && item.shotIds.includes(shots[0]!.id));
    if (sheet?.assetId) ids.push(sheet.assetId);
  }
  if (!ids.length) {
    for (const shot of shots) {
      const id = shot.firstFrameAssetId || shot.storyboardAssetId;
      if (id) ids.push(id);
    }
  }
  for (const shot of shots) ids.push(...(shot.videoReferenceAssetIds ?? []));
  const first = shots[0]!;
  const scene = document.value?.episodes.flatMap(episode => episode.scenes).find(item => item.id === first.sceneId);
  const location = scene?.locationId ? document.value?.locations.find(item => item.id === scene.locationId) : undefined;
  const locationAssetId = location?.masterImageAssetId || location?.referenceImages[0]?.assetId;
  if (locationAssetId) ids.push(locationAssetId);
  for (const characterId of first.characterIds) {
    const character = document.value?.characters.find(item => item.id === characterId);
    const assetId = character?.masterImageAssetId || character?.referenceImages[0]?.assetId;
    if (assetId) ids.push(assetId);
  }
  for (const propId of first.propIds) {
    const prop = document.value?.props.find(item => item.id === propId);
    const assetId = prop?.masterImageAssetId || prop?.referenceImages[0]?.assetId;
    if (assetId) ids.push(assetId);
  }
  return [...new Set(ids)].slice(0, capability.maxImageReferences);
}
function promptGroupsForCapability(shots: ProductionShot[], capability: VideoModelCapability) {
  if (capability.family !== "happywan") return shots.map(shot => [shot]);
  return groupVideoShots(shots.map(shot => ({ shot, sceneId: shot.sceneId, duration: shot.duration })), capability)
    .map(items => items.map(item => item.shot));
}
function promptInstructionForMode(mode: VideoPromptMode, shotCount: number, duration: number) {
  if (mode === "happywan") return `按 HappyWan 多镜合生节奏重写：共 ${shotCount} 个镜头、${duration} 秒。按时间分段并使用图N参考编号，不要套用 H3 六段式或 <Picture N>。`;
  if (mode === "h3") return `按 H3 全参考六段式重写：共 ${shotCount} 个镜头、${duration} 秒。不要把 HappyWan 或通用提示词直接拼接汇总。`;
  return `按通用逐镜视频节奏重写：共 ${shotCount} 个镜头、${duration} 秒。不要套用 H3 六段式或 HappyWan 时间分段格式。`;
}
function modelOther(model: MediaModel, shots: ProductionShot[] = [], storedOverride?: Record<string, unknown>) {
  const rules = (model as MediaModel & { rules?: unknown }).rules;
  const stored = storedOverride ?? shots.map(shot => shot.generationOptions?.videoOther).find(value => value && typeof value === "object") as Record<string, unknown> | undefined;
  return modelParameterValues(rules, stored);
}
function openAssetDesigner(kind: "character" | "location" | "prop", id: string, variantOwnerId = "") {
  designerKind.value = kind;
  designerId.value = id;
  designerVariantOwnerId.value = kind === "character" ? variantOwnerId : "";
  assetDesignerDialog.value = true;
}
function openVoiceDesigner(characterId: string) {
  voiceDesignerCharacterId.value = characterId;
  voiceDesignerVisible.value = true;
}

function onBatchSubmitted() {
  void load();
  props.openTasks?.();
}
function addAssetEntity(kind: "character" | "location" | "prop") {
  if (!document.value) return;
  const now = Date.now();
  if (kind === "character") {
    const entity = { id: crypto.randomUUID(), name: "新角色", description: "", appearance: "", visualDescription: "", personality: "", age: "", clothingVersions: [], visualProfile: { face: "", hair: "", body: "", style: "" }, referenceImages: [], voice: {}, relationships: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.value.characters.push(entity);
    openAssetDesigner("character", entity.id);
  } else if (kind === "location") {
    const entity = { id: crypto.randomUUID(), name: "新场景", description: "", spatialStructure: "", lighting: "", colorPalette: "", timeOfDay: "", atmosphere: "", referenceImages: [], propIds: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.value.locations.push(entity);
    openAssetDesigner("location", entity.id);
  } else {
    const entity = { id: crypto.randomUUID(), name: "新道具", description: "", referenceImages: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.value.props.push(entity);
    openAssetDesigner("prop", entity.id);
  }
  markDirty();
}
async function generateDesignerReference(kind: "character" | "location" | "prop", id: string, modelKeyValue?: string) {
  const targetType = kind === "character" ? "characterReference" : kind === "location" ? "locationReference" : "propReference";
  await generateReference(targetType, id, modelKeyValue);
}
async function generateDesignerVariant(kind: "character" | "location" | "prop", id: string, variantId: string, modelKeyValue?: string) {
  const entity = kind === "character" ? document.value?.characters.find(item => item.id === id)
    : kind === "location" ? document.value?.locations.find(item => item.id === id)
      : document.value?.props.find(item => item.id === id);
  const variant = entity?.variants?.find(item => item.id === variantId);
  if (!entity?.masterImageAssetId && !entity?.referenceImages.length) return ElMessage.warning("请先把一张参考图设为主图");
  if (!variant?.prompt.trim()) return ElMessage.warning("请先填写变体提示词");
  const targetType = kind === "character" ? "characterReference" : kind === "location" ? "locationReference" : "propReference";
  await generateReference(targetType, id, modelKeyValue, { variantId, prompt: variant.prompt.trim() });
}
async function generateDesignerVariantSource(id: string, ownerId: string, prompt: string, modelKeyValue?: string) {
  const owner = document.value?.characters.find(item => item.id === ownerId);
  const masterImageAssetId = owner?.masterImageAssetId ?? owner?.referenceImages[0]?.assetId;
  if (!owner) return ElMessage.warning("所属主角色不存在，请刷新后重试");
  if (!masterImageAssetId || !document.value?.assets.some(asset => asset.id === masterImageAssetId && asset.type === "image")) return ElMessage.warning("请先为主角色生成或关联一张主图");
  if (!prompt.trim()) return ElMessage.warning("请先填写变体提示词");
  await generateReference("characterReference", id, modelKeyValue, { prompt: prompt.trim(), referenceAssetIds: [masterImageAssetId] });
}
async function ensureEmbeddedCanvas() {
  canvasMounted.value = true;
  await nextTick();
  const ready = () => {
    const canvas = canvasHostRef.value;
    return canvas && (canvas.canvasReady || canvas.canvasListReady) ? canvas : undefined;
  };
  try {
    const canvas = ready() ?? await waitForControlValue(ready, AbortSignal.timeout(15000));
    if (!canvas) throw new Error("画布尚未就绪");
    return canvas;
  } catch {
    throw new Error("画布尚未就绪，请先打开画布");
  }
}

async function publishProductionToCanvas(targets?: { entityType: "asset"; entityId: string }[]) {
  if (!props.standalone) throw new Error("当前工作台未启用内嵌画布");
  const current = document.value;
  if (!current) throw new Error("制作数据尚未加载");
  const canvas = await ensureEmbeddedCanvas();
  await canvas.flushSave();
  const canvasPath = canvas.canvasId;
  if (!canvasPath) throw new Error("请先打开一个画布");
  return http<CanvasPublishResult>({
    method: "POST",
    url: "/api/production/canvas/publish",
    data: {
      directory: props.directory,
      expectedRevision: current.revision,
      canvasPath,
      ...(targets ? { targets } : {}),
    },
  });
}

async function sendAssetToCanvas(assetId: string) {
  const asset = document.value?.assets.find(item => item.id === assetId);
  if (!asset || (!props.publishAssetToCanvas && !props.standalone)) return ElMessage.warning("当前素材无法送入画布");
  if (!await save(true)) return;
  try {
    if (props.publishAssetToCanvas) {
      const result = await props.publishAssetToCanvas(asset);
      await reloadAfterMutation(result.document);
      ElMessage.success(result.created ? "已送入画布并创建素材节点" : "该素材已在画布同步");
      return;
    }
    const result = await publishProductionToCanvas([{ entityType: "asset", entityId: asset.id }]);
    const canvasPath = result.bindings[0]?.canvasPath || canvasHostRef.value?.canvasId;
    if (canvasPath) await canvasHostRef.value?.reloadCanvas(props.directory, canvasPath).catch(() => undefined);
    await reloadAfterMutation(result.document);
    const binding = result.bindings.find(item => item.entityId === asset.id) ?? result.bindings[0];
    if (binding?.nodeId) {
      openCanvasView();
      await nextTick();
      await canvasHostRef.value?.focusDocumentNode(props.directory, binding.canvasPath, binding.nodeId).catch(() => undefined);
    }
    ElMessage.success(result.created ? "已送入画布并创建素材节点" : "该素材已在画布同步");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "送入画布失败"); }
}
async function attachDesignerReference(kind: "character" | "location" | "prop", id: string, assetId: string) {
  if (!document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/asset/reference",
      data: { directory: props.directory, expectedRevision: document.value.revision, targetType: kind, targetId: id, assetId, confirmed: false },
    }));
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "关联参考图失败"); }
}
function markDirty() {
  dirty.value = true;
}
function assetName(assetId: string) {
  const asset = document.value?.assets.find(item => item.id === assetId);
  return asset?.name || asset?.path || assetId.slice(0, 8);
}
function selectShot(id: string) {
  selectedShotId.value = id;
}
watch(entityKind, () => {
  selectedEntityId.value = entityItems.value[0]?.id ?? "";
  referenceAssetId.value = "";
});
watch(() => entityItems.value.length, () => {
  if (!entityItems.value.some(item => item.id === selectedEntityId.value)) selectedEntityId.value = entityItems.value[0]?.id ?? "";
});
watch(() => generationForm.value.mediaType, () => {
  generationForm.value.modelKey = defaultModelKey(generationForm.value.mediaType) || (generationMediaModels.value[0] ? mediaModelKey(generationMediaModels.value[0]) : "");
});
async function load() {
  if (!props.directory) return;
  loading.value = true;
  captureReady.value = false;
  error.value = "";
  try {
    const workspaceFiles = useWorkspaceFiles(props.directory);
    const [production, language, media, project, head] = await Promise.all([
      http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: props.directory } }),
      http<LanguageModel[]>({ method: "GET", url: "/api/ai/models" }),
      http<MediaModel[]>({ method: "GET", url: "/api/ai/media/models" }),
      readSoloDramaProject(workspaceFiles),
      readProductionHead(),
    ]);
    document.value = production;
    documentVersion.value = head.version;
    languageModels.value = language;
    mediaModels.value = media;
    projectSettings.value = project;
    if (projectSettings.value && !projectSettings.value.shortDrama) projectSettings.value.shortDrama = { creationMode: "scriptCreation" };
    aiForm.value.modelKey ||= language[0] ? modelKey(language[0]) : "";
    aiForm.value.sourceText ||= production.storyIdea;
    generationForm.value.modelKey ||= defaultModelKey(generationForm.value.mediaType) || (generationMediaModels.value[0] ? mediaModelKey(generationMediaModels.value[0]) : "");
    if (!shotRows.value.some(item => item.shot.id === selectedShotId.value)) selectedShotId.value = shotRows.value[0]?.shot.id ?? "";
    selectedEntityId.value = entityItems.value.some(item => item.id === selectedEntityId.value) ? selectedEntityId.value : entityItems.value[0]?.id ?? "";
    applyCaptureSelection(props.captureSelection);
    await nextTick();
    captureReady.value = true;
    exportPath.value = episodeDeliverablePath(currentEpisode.value?.number ?? production.episodes[0]?.number ?? 1, production.output.format === "mov" ? "mov" : "mp4");
    dirty.value = false;
    await loadCanvasSources();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "制作数据加载失败";
  } finally {
    loading.value = false;
  }
}

async function readProductionHead() {
  return http<{ version: string; modifiedAt: number; size: number }>({
    method: "GET", url: "/api/production/head", params: { directory: props.directory },
  });
}

async function checkProductionUpdates() {
  if (pollBusy || loading.value || saving.value || dirty.value || !document.value || !props.directory) return;
  pollBusy = true;
  try {
    const head = await readProductionHead();
    if (!head.version || head.version === documentVersion.value) return;
    const files = useWorkspaceFiles(props.directory);
    const [production, project] = await Promise.all([
      http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: props.directory } }),
      readSoloDramaProject(files).catch(() => undefined),
    ]);
    if (dirty.value || !document.value || production.revision < document.value.revision) {
      documentVersion.value = head.version;
      return;
    }
    const shot = selectedShotId.value;
    document.value = production;
    documentVersion.value = head.version;
    if (project) projectSettings.value = project;
    if (!shotRows.value.some(item => item.shot.id === shot)) selectedShotId.value = shotRows.value[0]?.shot.id ?? "";
    selectedEntityId.value = entityItems.value.some(item => item.id === selectedEntityId.value) ? selectedEntityId.value : entityItems.value[0]?.id ?? "";
    dirty.value = false;
    void loadCanvasSources();
  } catch {
    // ACT: 轮询只负责发现外部 Agent 的静默更新；短暂读写冲突留给手动刷新和保存时的 409 处理。
  } finally {
    pollBusy = false;
  }
}

async function syncExternal(syncDocuments = false) {
  if (loading.value || saving.value || dirty.value || !props.directory || !document.value) return;
  for (let attempt = 0; pollBusy && attempt < 20; attempt++) await new Promise(resolve => setTimeout(resolve, 50));
  await checkProductionUpdates();
  if (syncDocuments) await autoSyncProjectFiles();
}

async function loadCanvasSources() {
  if (!props.directory) return;
  canvasLoading.value = true;
  try {
    const preview = await http<CanvasSourcePreview>({ method: "GET", url: "/api/production/canvas/sources", params: { directory: props.directory } });
    canvasSourceItems.value = preview.sources;
    canvasSkippedFiles.value = preview.skippedFiles;
  } catch (cause) {
    ElMessage.warning(cause instanceof Error ? cause.message : "画布来源读取失败");
  } finally {
    canvasLoading.value = false;
  }
}

async function importCanvasSource(request: CanvasImportRequest) {
  if (!document.value) return;
  if (!await save(true)) return;
  importingSourceId.value = request.source.id;
  try {
    const result = await http<{ document: ProductionDocument }>({
      method: "POST", url: "/api/production/canvas/import",
      data: {
        directory: props.directory, expectedRevision: document.value.revision, sourceId: request.source.id,
        targetType: request.targetType, targetId: request.targetId,
      },
    });
    await reloadAfterMutation(result.document);
    await loadCanvasSources();
    ElMessage.success("画布来源已导入 Production");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "画布来源导入失败");
  } finally {
    importingSourceId.value = "";
  }
}

async function focusCanvasSource(canvasPath: string, nodeId: string) {
  try {
    if (props.focusNode) {
      await props.focusNode(canvasPath, nodeId);
      return;
    }
    if (!props.standalone) return;
    openCanvasView();
    const canvas = await ensureEmbeddedCanvas();
    await canvas.focusDocumentNode(props.directory, canvasPath, nodeId);
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "无法定位画布节点"); }
}

async function createCanvasNode(type: string, label: string) {
  try {
    if (props.createNode) {
      await props.createNode(type, label);
      return;
    }
    if (!props.standalone) {
      ElMessage.warning("请先打开画布");
      return;
    }
    openCanvasView();
    const canvas = await ensureEmbeddedCanvas();
    const context = canvas.getCanvasContext();
    if (!context) throw new Error("画布尚未就绪");
    const created = await context.call({ name: "addNode", args: { type, label } }) as { node?: { id?: string } };
    const nodeId = created?.node?.id;
    const canvasPath = canvas.canvasId;
    if (nodeId && canvasPath) await canvas.focusDocumentNode(props.directory, canvasPath, nodeId).catch(() => undefined);
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "无法创建画布节点"); }
}

async function syncToCanvas() {
  if (!document.value || (!props.syncToCanvas && !props.standalone)) return;
  if (!await save(true)) return;
  canvasSyncLoading.value = true;
  try {
    const result = props.syncToCanvas ? await props.syncToCanvas(document.value) : await publishProductionToCanvas();
    if (!props.syncToCanvas && canvasHostRef.value?.canvasId) {
      await canvasHostRef.value.reloadCanvas(props.directory, canvasHostRef.value.canvasId).catch(() => undefined);
    }
    await reloadAfterMutation(result.document);
    ElMessage.success(`已同步 ${result.created} 个新画布节点，更新 ${result.updated} 个节点`);
    await loadCanvasSources();
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "工作台同步到画布失败");
  } finally {
    canvasSyncLoading.value = false;
  }
}
async function save(quiet = false) {
  if (!document.value || !dirty.value || saving.value) return true;
  saving.value = true;
  try {
    if (projectSettings.value) await useWorkspaceFiles(props.directory).writeJson(projectSettingsPath, projectSettings.value);
    const saved = await http<ProductionDocument>({
      method: "PUT", url: "/api/production/save",
      data: { directory: props.directory, expectedRevision: document.value.revision, document: document.value },
    });
    document.value = saved;
    dirty.value = false;
    if (!quiet) ElMessage.success("工作室数据已保存");
    return true;
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "保存失败");
    return false;
  } finally {
    saving.value = false;
  }
}

async function reloadAfterMutation(value: ProductionDocument) {
  const shot = selectedShotId.value;
  document.value = value;
  if (!shotRows.value.some(item => item.shot.id === shot)) selectedShotId.value = shotRows.value[0]?.shot.id ?? "";
  dirty.value = false;
}

async function confirmSection(section: string, confirmed: boolean) {
  if (!document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/entity/confirm",
      data: { directory: props.directory, expectedRevision: document.value.revision, targetType: section, confirmed },
    }));
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "确认失败"); }
}

async function confirmEntity(targetType: string, targetId: string, confirmed: boolean) {
  if (!document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/entity/confirm",
      data: { directory: props.directory, expectedRevision: document.value.revision, targetType, targetId, confirmed },
    }));
    ElMessage.success(confirmed ? "已确认" : "已取消确认");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "确认失败"); }
}

async function understand() {
  if (!aiForm.value.sourceText.trim()) return ElMessage.warning("请输入故事文本");
  const model = pickModel(languageModels.value, aiForm.value.modelKey);
  if (!model) return ElMessage.warning("请选择语言模型");
  understanding.value = true;
  try {
    const response = await http<{ result: ScriptUnderstanding; source: Record<string, unknown> }>({
      method: "POST", url: "/api/production/ai/understand",
      data: {
        directory: props.directory, providerId: model.providerId, modelId: model.modelId,
        title: document.value?.name || "未命名短剧", sourceText: aiForm.value.sourceText,
        sourceKind: aiForm.value.sourceKind, sections: aiForm.value.sections,
      }, timeout: 10 * 60 * 1000,
    });
    aiPreview.value = response.result;
    aiSource.value = response.source;
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "剧本理解失败"); }
  finally { understanding.value = false; }
}

async function applyAi() {
  if (!document.value || !aiPreview.value || !aiSource.value) return;
  applyingAi.value = true;
  try {
    const result = await http<ProductionDocument>({
      method: "POST", url: "/api/production/ai/apply",
      data: {
        directory: props.directory, expectedRevision: document.value.revision,
        result: aiPreview.value, source: aiSource.value, sections: aiForm.value.sections,
      },
    });
    await reloadAfterMutation(result);
    aiPreview.value = undefined;
    aiSource.value = undefined;
    scriptAnalysisVisible.value = false;
    ElMessage.success("AI 结果已应用到未确认部分");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "应用失败"); }
  finally { applyingAi.value = false; }
}
async function startGeneration(targetType: string, targetId: string, mediaType: "image" | "video" | "audio", model: MediaModel, extra: Record<string, unknown> = {}) {
  if (!document.value) return;
  if (!await save(true)) return;
  generating.value = true;
  try {
    const { other: extraOther, ...rest } = extra;
    const storedOther = extraOther && typeof extraOther === "object" && !Array.isArray(extraOther) ? extraOther as Record<string, unknown> : undefined;
    const other = modelOther(model, [], storedOther);
    await http<GenerationResult>({
      method: "POST", url: "/api/production/generation/start",
      data: {
        directory: props.directory, expectedRevision: document.value.revision,
        targetType, targetId, mediaType, providerId: model.providerId, modelId: model.modelId,
        ...rest,
        ...(Object.keys(other).length ? { other } : {}),
      },
    });
    await load();
    ElMessage.success("任务已提交，可在页面中查看进度");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "任务提交失败"); }
  finally { generating.value = false; }
}

async function handleStudioGenerate(payload: Record<string, unknown>) {
  const providerIds = new Set(mediaModels.value.map(model => model.providerId));
  const providerId = resolveMediaProviderId(String(payload.providerId ?? ""), providerIds);
  const modelId = String(payload.modelId ?? "");
  const model = mediaModels.value.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === modelId);
  if (!model) return ElMessage.warning("所选媒体模型不存在，请刷新后重试");
  const { targetType, targetId, mediaType, providerId: _providerId, modelId: _modelId, ...extra } = payload;
  await startGeneration(String(targetType), String(targetId), mediaType as "image" | "video" | "audio", model, extra);
}
async function generateShot() {
  if (!selectedShot.value) return;
  const model = pickModel(mediaModels.value, generationForm.value.modelKey);
  if (!model) return ElMessage.warning("请选择图片或视频模型");
  await startGeneration("shot", selectedShot.value.id, generationForm.value.mediaType, model, {
    prompt: generationForm.value.prompt || undefined,
    negativePrompt: generationForm.value.negativePrompt || undefined,
    workflowId: generationForm.value.workflowId || undefined,
    instanceId: generationForm.value.instanceId || undefined,
    duration: generationForm.value.mediaType === "video" ? selectedShot.value.duration : undefined,
  });
}

async function generateVoice() {
  if (!selectedShot.value) return;
  const model = audioModels.value[0];
  if (!model) return ElMessage.warning("请先配置音频或语音模型");
  const character = selectedShot.value.characterIds.length ? document.value?.characters.find(item => item.id === selectedShot.value!.characterIds[0]) : undefined;
  await startGeneration("voice", selectedShot.value.id, "audio", model, {
    voice: character?.voice.voiceId,
    speed: character?.voice.speed,
    language: character?.voice.language,
  });
}

async function generateVoiceDesign(payload: Record<string, unknown>) {
  const providerIds = new Set(audioModels.value.map(model => model.providerId));
  const providerId = resolveMediaProviderId(String(payload.providerId ?? ""), providerIds);
  const modelId = String(payload.modelId ?? "");
  const model = audioModels.value.find(item => resolveMediaProviderId(item.providerId, providerIds) === providerId && item.modelId === modelId);
  if (!model) return ElMessage.warning("所选语音模型不存在，请刷新后重试");
  if (!voiceDesignerCharacterId.value) return ElMessage.warning("请选择角色");
  const { providerId: _providerId, modelId: _modelId, ...extra } = payload;
  await startGeneration("voiceDesign", voiceDesignerCharacterId.value, "audio", model, extra);
}
async function generateReference(targetType: "characterReference" | "locationReference" | "propReference", targetId: string, modelKeyValue?: string, extra: Record<string, unknown> = {}) {
  const model = pickModel(imageModels.value, modelKeyValue ?? defaultModelKey("image")) ?? defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  await startGeneration(targetType, targetId, "image", model, extra);
}



async function batchStoryboards() {
  if (!document.value) return;
  const model = defaultMediaModel("image");
  if (!model) return ElMessage.warning("请先配置图片生成模型");
  const targets = allShots.value.filter(item => !item.shot.storyboardAssetId && !item.shot.confirmed);
  if (!targets.length) return ElMessage.info("没有待生成分镜图的镜头");
  if (!await save(true)) return;
  generating.value = true;
  let submitted = 0;
  let failed = 0;
  const other = modelOther(model);
  try {
    for (const item of targets) {
      try {
        await http<GenerationResult>({
          method: "POST", url: "/api/production/generation/start",
          data: {
            directory: props.directory, expectedRevision: document.value!.revision,
            targetType: "storyboard", targetId: item.shot.id, mediaType: "image",
            providerId: model.providerId, modelId: model.modelId,
            ...(Object.keys(other).length ? { other } : {}),
          },
        });
        document.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: props.directory } });
        submitted += 1;
      } catch { failed += 1; }
    }
    ElMessage.success(`已提交 ${submitted} 个分镜任务${failed ? `，${failed} 个失败` : ""}`);
  } finally { generating.value = false; }
}

async function batchShotVideos() {
  if (!document.value) return;
  const model = defaultMediaModel("video");
  if (!model) return ElMessage.warning("请先配置视频生成模型");
  const capability = resolveVideoModelCapability(model);
  const episode = selectedShotContext.value?.episode ?? document.value.episodes[0];
  const targets = episode?.scenes.slice().sort((left, right) => left.number - right.number)
    .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number))
    .filter(shot => !shot.selectedTakeId && !shot.confirmed) ?? [];
  if (!targets.length) return ElMessage.info("当前分集没有待生成镜头");
  if (!await save(true)) return;
  generating.value = true;
  let submitted = 0;
  let failed = 0;
  let skipped = 0;
  try {
    for (const shots of promptGroupsForCapability(targets, capability)) {
      const first = shots[0]!;
      const totalDuration = shots.reduce((sum, shot) => sum + shot.duration, 0);
      let prompt = "";
      const referenceAssetIds = videoReferenceAssetIds(shots, capability);
      const other = modelOther(model, shots);
      if (capability.family === "happywan") {
        const prompts = shots.map(shot => shot.generationOptions?.videoPromptMode === "happywan" ? shot.happywanVideoPrompt?.trim() ?? "" : "");
        prompt = prompts.length && prompts.every(Boolean) && prompts.every(value => value === prompts[0]) ? prompts[0]! : "";
        if (!prompt || !referenceAssetIds.length || totalDuration > capability.maxDurationSeconds + 0.05) { skipped += 1; continue; }
      } else {
        prompt = shotPromptForMode(first, capability.promptMode);
        if (capability.family === "general" && !prompt) { skipped += 1; continue; }
      }
      const firstFrameAssetId = capability.family === "happywan"
        ? undefined
        : shots.find(shot => shot.firstFrameLocked && shot.firstFrameAssetId)?.firstFrameAssetId;
      try {
        await http<GenerationResult>({
          method: "POST", url: "/api/production/generation/start",
          data: {
            directory: props.directory, expectedRevision: document.value!.revision,
            targetType: "shot", targetId: first.id, videoGroupShotIds: shots.map(shot => shot.id), mediaType: "video",
            providerId: model.providerId, modelId: model.modelId,
            duration: normalizeVideoTaskDuration(totalDuration, capability),
            ...(prompt ? { prompt } : {}),
            ...(firstFrameAssetId ? { firstFrameAssetId } : {}),
            ...(referenceAssetIds.length ? { referenceAssetIds } : {}),
            ...(Object.keys(other).length ? { other } : {}),
          },
        });
        document.value = await http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: props.directory } });
        submitted += 1;
      } catch { failed += 1; }
    }
    const unit = capability.family === "happywan" ? "视频任务组" : "镜头";
    ElMessage.success(`已提交 ${submitted} 个${unit}任务${skipped ? (capability.family === "happywan" ? `，${skipped} 组缺少 HappyWan 提示词、参考图或超出时长` : `，${skipped} 个镜头缺少对应模型提示词`) : ""}${failed ? `，${failed} 个失败` : ""}`);
  } finally { generating.value = false; }
}

async function generateTimelineSound(payload?: { kind: "music" | "sfx"; prompt: string }) {
  if (!document.value) return;
  const model = defaultMediaModel("audio");
  if (!model) return ElMessage.warning("请先配置音频模型");
  const kind = payload?.kind ?? timelineSoundKind.value;
  const prompt = payload?.prompt?.trim() || soundPrompt.value.trim();
  if (!prompt) return ElMessage.warning("请描述音乐或音效");
  await startGeneration(kind, document.value.id, "audio", model, { prompt });
  soundPrompt.value = "";
}

async function syncGeneration(resume = true) {
  if (!document.value) return;
  const pending = document.value.generationJobs.some(job => job.status === "generating")
    || allShots.value.some(item => item.shot.takes.some(take => take.status === "generating"));
  if (!pending) return;
  if (dirty.value && !await save(true)) return;
  try {
    const result = await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/status",
      data: { directory: props.directory, expectedRevision: document.value.revision, resume },
    });
    await reloadAfterMutation(result);
  } catch (cause) {
    if ((cause as { status?: number }).status === 409) await load();
  }
}

async function cancelTask(taskId: string) {
  if (!document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/generation/cancel",
      data: { directory: props.directory, expectedRevision: document.value.revision, taskIds: [taskId] },
    }));
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "取消失败"); }
}

async function selectShotTake(shotId: string, takeId: string) {
  if (!document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/take/select",
      data: { directory: props.directory, expectedRevision: document.value.revision, shotId, takeId },
    }));
    ElMessage.success("已设为正式 Take，并更新视频时间轴");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "选择失败"); }
}
async function selectTake(takeId: string) {
  if (!selectedShot.value || !document.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/take/select",
      data: { directory: props.directory, expectedRevision: document.value.revision, shotId: selectedShot.value.id, takeId },
    }));
    ElMessage.success("已设为正式 Take，并更新视频时间轴");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "选择失败"); }
}

async function attachSelectedReference(targetType: "character" | "location" | "prop", targetId: string) {
  if (!document.value || !referenceAssetId.value) return;
  if (!await save(true)) return;
  try {
    await reloadAfterMutation(await http<ProductionDocument>({
      method: "POST", url: "/api/production/asset/reference",
      data: { directory: props.directory, expectedRevision: document.value.revision, targetType, targetId, assetId: referenceAssetId.value, confirmed: true },
    }));
    referenceAssetId.value = "";
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "关联参考图失败"); }
}

function removeReference(targetType: "character" | "location" | "prop", targetId: string, referenceId: string) {
  const item = targetType === "character" ? document.value?.characters.find(entry => entry.id === targetId)
    : targetType === "location" ? document.value?.locations.find(entry => entry.id === targetId)
      : document.value?.props.find(entry => entry.id === targetId);
  if (!item) return;
  item.referenceImages = item.referenceImages.filter(reference => reference.id !== referenceId);
  markDirty();
}

function addClothingVersion() {
  if (!selectedCharacter.value) return;
  selectedCharacter.value.clothingVersions.push({ id: crypto.randomUUID(), name: "新服装", description: "", assetIds: [], confirmed: false });
  markDirty();
}

async function showImpact(targetType: "character" | "location" | "prop", targetId: string) {
  try {
    const result = await http<{ count: number; shots: { episodeNumber: number; sceneNumber: number; shotNumber: number }[] }>({
      method: "GET", url: "/api/production/impact", params: { directory: props.directory, targetType, targetId },
    });
    impactText.value = result.count
      ? `该设定影响 ${result.count} 个镜头：${result.shots.map(item => `${item.episodeNumber}-${item.sceneNumber}-${item.shotNumber}`).join("、")}`
      : "当前没有镜头引用该设定";
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "影响查询失败"); }
}
function splitShot() {
  const context = selectedShotContext.value;
  if (!context) return;
  const index = context.scene.shots.findIndex(item => item.id === context.shot.id);
  const now = Date.now();
  const next: ProductionShot = {
    ...structuredClone(toRaw(context.shot)), id: crypto.randomUUID(), number: context.shot.number + 1,
    title: `${context.shot.title || "镜头"}（拆分）`, takes: [], selectedTakeId: undefined, storyboardAssetId: undefined,
    confirmed: false, revision: 0, createdAt: now, updatedAt: now,
  };
  for (const shot of context.scene.shots.slice(index + 1)) shot.number += 1;
  context.scene.shots.splice(index + 1, 0, next);
  markDirty();
  selectedShotId.value = next.id;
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
  current.duration += next.duration;
  for (const take of next.takes) { take.shotId = current.id; take.selected = false; current.takes.push(take); }
  // ACT: 合并后由用户通过 Take 采用接口重新选择正式 Take；完整保存不得自动采用。
  current.updatedAt = Date.now();
  current.revision += 1;
  context.scene.shots.splice(index + 1, 1);
  context.scene.shots.forEach((shot, shotIndex) => { shot.number = shotIndex + 1; });
  markDirty();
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
  markDirty();
}

function addSubtitle() {
  if (!document.value || !selectedShot.value) return;
  const start = allShots.value.slice(0, allShots.value.findIndex(item => item.shot.id === selectedShot.value!.id)).reduce((sum, item) => sum + item.shot.duration, 0);
  document.value.timeline.push({
    id: crypto.randomUUID(), kind: "subtitle", shotId: selectedShot.value.id,
    start, duration: selectedShot.value.duration, track: "subtitle", text: selectedShot.value.dialogue,
    volume: 1, muted: false, transition: "cut", origin: "manual", userModified: true,
  });
  markDirty();
}

function timelineKindLabel(kind: string) {
  return ({ video: "画面", audio: "旁白", subtitle: "字幕", music: "音乐", sfx: "音效", remotion: "Remotion" } as Record<string, string>)[kind] ?? kind;
}
function addTimelineAsset() {
  if (!document.value) return;
  const asset = document.value.assets.find(item => item.id === timelineAssetId.value);
  if (!asset) return ElMessage.warning("请选择要加入时间轴的素材");
  const expectedType = timelineAssetKind.value === "remotion" ? "video" : "audio";
  if (asset.type !== expectedType) return ElMessage.warning("素材类型与当前轨道类型不一致");
  const duration = Number(asset.metadata?.duration);
  const start = document.value.timeline.reduce((end, item) => Math.max(end, item.start + item.duration), 0);
  document.value.timeline.push({
    id: crypto.randomUUID(), kind: timelineAssetKind.value, assetId: asset.id, start,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 5, track: timelineAssetKind.value === "remotion" ? "insert" : "narration",
    volume: 1, muted: false, transition: "cut", origin: "manual", userModified: true,
  });
  timelineAssetId.value = "";
  markDirty();
}
function removeTimelineItem(id: string) {
  if (!document.value) return;
  document.value.timeline = document.value.timeline.filter(item => item.id !== id);
  markDirty();
}

function applyAspectRatio(value: string) {
  if (!document.value) return;
  const ratio = value === "16:9" ? "16:9" : value === "1:1" ? "1:1" : "9:16";
  const resolution = projectSettings.value?.resolution || "1080P";
  const { width, height } = dimensionsFor(ratio, resolution);
  document.value.output.aspectRatio = ratio;
  document.value.output.width = width;
  document.value.output.height = height;
  if (projectSettings.value) {
    projectSettings.value.aspectRatio = ratio;
    projectSettings.value.width = width;
    projectSettings.value.height = height;
  }
  markDirty();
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
  if (!document.value) return;
  if (!await save(true)) return;
  exportingDraft.value = true;
  jianyingResult.value = undefined;
  try {
    jianyingResult.value = await http<JianyingResult>({ method: "POST", url: "/api/production/timeline/jianying", data: { directory: props.directory }, timeout: 30 * 60 * 1000 });
    ElMessage.success("剪映草稿已生成");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "剪映草稿导出失败"); }
  finally { exportingDraft.value = false; }
}
async function exportTimelineFile(mode: "draft" | "formal") {
  if (!document.value) return;
  if (!await save(true)) return;
  exporting.value = true;
  try {
    exportResult.value = await http<ExportResult>({
      method: "POST", url: "/api/production/timeline/export",
      data: {
        directory: props.directory, outputPath: exportPath.value, mode,
        width: document.value.output.width, height: document.value.output.height, fps: document.value.output.fps,
      },
      timeout: 30 * 60 * 1000,
    });
    await load();
    ElMessage.success(mode === "formal" ? "交付成片已生成，请在提审与交付中完成审批和正式交付" : "粗剪已导出（草稿）");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : mode === "formal" ? "正式成片导出失败" : "粗剪导出失败"); }
  finally { exporting.value = false; }
}
async function reloadAfterDelivery() {
  await load();
}

async function loadDreaminaStatus() {
  dreaminaStatusLoading.value = true;
  try {
    dreaminaStatus.value = await http<DreaminaStatus>({ method: "GET", url: "/api/dreamina/status", timeout: 90_000 });
  } catch (cause) {
    dreaminaStatus.value = {
      available: false,
      authenticated: false,
      errors: [cause instanceof Error ? cause.message : "即梦状态读取失败"],
    };
  } finally {
    dreaminaStatusLoading.value = false;
  }
}

async function openDirectorStage() {
  if (!props.createNode) {
    ElMessage.warning("请先打开画布");
    return;
  }
  directorCreating.value = true;
  try {
    await props.createNode("remote-director3dNode", "3D导演台");
    ElMessage.success("已创建 3D 导演台");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "3D 导演台创建失败");
  } finally {
    directorCreating.value = false;
  }
}

const pollTimer = setInterval(() => {
  const pending = document.value?.generationJobs.some(job => job.status === "generating")
    || allShots.value.some(item => item.shot.takes.some(take => take.status === "generating"));
  if (pending) void syncGeneration(true);
  else void checkProductionUpdates();
}, 5000);
onScopeDispose(() => {
  clearInterval(pollTimer);
  if (projectSyncTimer) clearTimeout(projectSyncTimer);
  window.removeEventListener("solodrama:canvas-mutated", scheduleCanvasProjectSync);
});
onMounted(() => {
  window.addEventListener("solodrama:canvas-mutated", scheduleCanvasProjectSync);
  void load();
  void loadDreaminaStatus();
});
watch(() => props.directory, load);
watch([() => props.initialSection, () => props.captureSelection], async ([section, selection]) => {
  captureReady.value = false;
  applySection(section);
  applyCaptureSelection(selection);
  await nextTick();
  captureReady.value = true;
}, { immediate: true, deep: true });
watch([activeTab, assetKind], ([tab, kind]) => {
  if (tab !== "canvas" && tab !== "canvasSources") previousWorkbenchTab.value = tab;
  const section = tab === "assets" ? (kind === "prop" ? "props" : kind === "location" ? "locations" : "characters") : tab;
  emit("sectionChange", section);
});
async function saveAll(quiet = false) {
  const saved = await save(quiet);
  if (saved && props.standalone && canvasMounted.value && canvasHostRef.value) await canvasHostRef.value.flushSave();
  return saved;
}
defineExpose({
  flushSave: () => saveAll(true),
  reload: load,
  syncExternal,
});
</script>
<style scoped lang="scss">
.productionPage {
  --studioSurface: color-mix(in srgb, var(--el-bg-color-overlay) 88%, transparent);
  --studioSurfaceSoft: color-mix(in srgb, var(--el-fill-color-lighter) 72%, var(--el-bg-color-overlay));
  --studioBorder: color-mix(in srgb, var(--el-border-color) 58%, transparent);
  --studioMuted: var(--el-text-color-secondary);
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 62px 18px 0;
  color: var(--el-text-color-primary);
  background:
    radial-gradient(circle at 82% -18%, color-mix(in srgb, var(--el-color-primary) 10%, transparent), transparent 38%),
    radial-gradient(circle at 8% 110%, color-mix(in srgb, #e6b86d 7%, transparent), transparent 34%),
    var(--el-bg-color-page);

  .productionNav { display: flex; flex: 0 0 auto; align-items: center; justify-content: flex-start; gap: 2px; max-width: min(36vw, 580px); overflow-x: auto; padding: 4px; border: 1px solid var(--el-border-color-light); border-radius: 9px; background: var(--el-fill-color-lighter); scrollbar-width: thin; }
  .productionNav button { flex: 0 0 auto; min-width: 54px; height: 30px; padding: 0 10px; border: 0; border-radius: 6px; color: var(--el-text-color-secondary); background: transparent; font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer; }
  .productionNav button:hover { color: var(--el-text-color-primary); }
  .productionNav button.active { color: var(--el-color-primary); background: var(--el-bg-color-overlay); box-shadow: 0 1px 4px #0000001f; }
  .studioMode { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; padding: 7px 11px; border: 1px solid var(--studioBorder); border-radius: 999px; background: color-mix(in srgb, var(--el-color-primary) 7%, var(--studioSurfaceSoft)); }
  .studioMode span { color: var(--el-color-primary); font-size: 9px; font-weight: 800; letter-spacing: .14em; }
  .studioMode strong { font-size: 12px; font-weight: 650; }
  .overviewStack, .reviewDeliveryStack { display: grid; gap: 14px; align-content: start; }
  .studioShell { display: grid; flex: 1 1 auto; grid-template-columns: 224px minmax(0, 1fr); min-height: 0; gap: 14px; }
  .studioRail { display: flex; min-height: 0; flex-direction: column; gap: 16px; overflow: auto; padding: 16px 12px 12px; border: 1px solid var(--studioBorder); border-radius: 16px; background: linear-gradient(180deg, color-mix(in srgb, var(--el-color-primary) 4%, var(--studioSurface)), var(--studioSurface)); box-shadow: 0 10px 30px #0000000d; }
  .studioRailHeader { display: grid; gap: 4px; padding: 2px 7px 13px; border-bottom: 1px solid var(--studioBorder); }
  .studioRailHeader span { color: var(--el-color-primary); font-size: 9px; font-weight: 800; letter-spacing: .16em; }
  .studioRailHeader strong { font-size: 18px; letter-spacing: -.02em; }
  .studioRailHeader small { color: var(--studioMuted); font-size: 11px; line-height: 1.5; }
  .studioStageNav { display: grid; gap: 14px; }
  .studioStageGroup { display: grid; gap: 4px; }
  .studioGroupLabel { padding: 0 8px; color: var(--studioMuted); font-size: 9px; font-weight: 700; letter-spacing: .14em; }
  .studioStageGroup button { display: flex; width: 100%; align-items: center; gap: 9px; padding: 8px; border: 1px solid transparent; border-radius: 9px; color: var(--el-text-color-regular); background: transparent; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; transition: border-color .16s ease, background .16s ease, color .16s ease; }
  .studioStageGroup button:hover { border-color: var(--el-border-color-light); background: var(--el-fill-color-lighter); }
  .studioStageGroup button.active { border-color: color-mix(in srgb, var(--el-color-primary) 28%, var(--studioBorder)); color: var(--el-color-primary); background: color-mix(in srgb, var(--el-color-primary) 10%, var(--studioSurfaceSoft)); }
  .studioStageIndex { display: grid; width: 24px; height: 24px; flex: 0 0 auto; place-items: center; border-radius: 7px; color: var(--studioMuted); background: var(--el-fill-color); font-size: 9px; font-weight: 800; letter-spacing: .04em; }
  .studioStageGroup button.active .studioStageIndex { color: #fff; background: var(--el-color-primary); }
  .studioSnapshot { margin-top: auto; padding: 11px; border: 1px solid var(--studioBorder); border-radius: 11px; background: var(--el-fill-color-extra-light); }
  .studioSnapshotHead { display: grid; grid-template-columns: 8px minmax(0, 1fr) auto; align-items: center; gap: 8px; }
  .studioSnapshotHead > div { display: grid; min-width: 0; gap: 2px; }
  .studioSnapshotHead strong { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  .studioSnapshotHead small { overflow: hidden; color: var(--studioMuted); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
  .studioSnapshotHead button { padding: 0; border: 0; color: var(--el-color-primary); background: transparent; font: inherit; font-size: 10px; cursor: pointer; }
  .studioSnapshotHead button:disabled { opacity: .45; cursor: default; }
  .studioStatusDot { width: 7px; height: 7px; border-radius: 50%; background: var(--el-text-color-placeholder); box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-text-color-placeholder) 14%, transparent); }
  .studioStatusDot.active { background: var(--el-color-success); box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-success) 16%, transparent); }
  .studioSnapshot p { overflow: hidden; margin: 8px 0 0; color: var(--studioMuted); font-size: 9px; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
  .studioLaunchActions { display: grid; grid-template-columns: 1fr; gap: 6px; }
  .studioLaunchActions button { min-height: 35px; border: 1px solid var(--studioBorder); border-radius: 9px; color: var(--el-text-color-regular); background: var(--studioSurface); font: inherit; font-size: 11px; cursor: pointer; }
  .studioLaunchActions button:hover { border-color: var(--el-color-primary-light-5); color: var(--el-color-primary); }
  .studioLaunchActions button:disabled { opacity: .5; cursor: default; }
  .studioWorkspace { display: flex; min-width: 0; min-height: 0; flex-direction: column; }
  .executionBar { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 8px; padding: 9px 12px; border: 1px solid var(--studioBorder); border-radius: 11px; background: linear-gradient(90deg, color-mix(in srgb, var(--el-color-primary) 8%, var(--studioSurfaceSoft)), var(--studioSurfaceSoft)); }
  .executionIdentity { display: grid; min-width: 170px; gap: 2px; }.executionIdentity span { color: var(--el-color-primary); font-size: 11px; font-weight: 700; letter-spacing: .12em; }.executionIdentity strong { color: var(--studioMuted); font-size: 12px; font-weight: 500; }
  .executionActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
  .productionTabs :deep(.el-tabs__header) { display: none; }
  .productionTabs :deep(.el-tabs__content) { overflow: visible; }
  .productionHeader {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    min-height: 54px;
    margin-bottom: 8px;
    padding: 0 2px 8px;
    border-bottom: 1px solid var(--studioBorder);

    .projectIdentity { display: flex; min-width: 0; align-items: center; gap: 9px; }
    .projectBack { flex: 0 0 auto; color: var(--studioMuted); }
    .projectMeta { min-width: 0; }
    .projectTitleRow { display: flex; min-width: 0; align-items: center; gap: 9px; }
    h1 { min-width: 0; overflow: hidden; margin: 0; font-size: 21px; line-height: 1.2; letter-spacing: -.025em; text-overflow: ellipsis; white-space: nowrap; }
    .eyebrow { flex: 0 0 auto; margin: 0; color: var(--el-color-primary); font-size: 9px; font-weight: 700; letter-spacing: .14em; }
    .summary { overflow: hidden; max-width: min(72vw, 800px); margin: 5px 0 0; color: var(--studioMuted); font-size: 12px; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
    .projectPath { display: inline-flex; max-width: min(60vw, 760px); align-items: center; gap: 5px; margin-top: 3px; padding: 0; border: 0; color: var(--studioMuted); background: transparent; font: inherit; font-size: 11px; line-height: 1.3; text-align: left; cursor: pointer; }
    .projectPath span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .projectPath:hover { color: var(--el-color-primary); }
    .headerActions { display: flex; flex: 0 0 auto; align-items: center; gap: 6px; }
  }

  .productionTabs {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;

    :deep(.el-tabs__header) { flex: 0 0 auto; margin: 0 0 12px; }
    :deep(.el-tabs__nav-wrap::after) { height: 1px; background: var(--studioBorder); }
    :deep(.el-tabs__item) { height: 38px; padding: 0 16px; color: var(--studioMuted); font-size: 13px; font-weight: 500; }
    :deep(.el-tabs__item.is-active) { color: var(--el-text-color-primary); font-weight: 600; }
    :deep(.el-tabs__active-bar) { height: 2px; border-radius: 2px; }
    :deep(.el-tabs__content) { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 2px 62px; }
  }

  .workspaceCard {
    border: 1px solid var(--studioBorder);
    border-radius: 14px;
    background: var(--studioSurface);
    box-shadow: 0 8px 24px #00000010;
  }

  .cardHeader {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 18px;
    margin-bottom: 18px;

    &.compact { align-items: center; margin-bottom: 10px; }
    h2, h3, p { margin: 0; }
    h2 { font-size: 17px; }
    h3 { font-size: 15px; }
    p { margin-top: 4px; color: var(--studioMuted); font-size: 12.5px; line-height: 1.55; }
  }

  .scriptLayout { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(380px, 0.85fr); gap: 16px; }
  .editorCard, .aiCard, .entityEditor, .timelineCard, .outputCard { padding: 20px; }
  .scriptOutputForm { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--el-border-color-lighter); }
  .sourceMeta { display: grid; gap: 5px; margin-bottom: 16px; padding: 12px; border-radius: 9px; background: var(--el-fill-color-lighter); }
  .sourceMeta div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .sourceMeta p { margin: 0; color: var(--studioMuted); font-size: 12px; line-height: 1.55; }
  .formGrid { display: grid; gap: 0 14px; }
  .formGrid.twoColumns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .formGrid.threeColumns { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .span2 { grid-column: span 2; }
  .confirmGroup, .inlineActions { display: flex; align-items: center; gap: 8px; }
  .inlineActions.wrap { flex-wrap: wrap; margin-bottom: 10px; }
  .sectionConfirms { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 8px; }
  .warningList { display: grid; gap: 8px; margin-top: 12px; }
  .aiPreview { display: grid; gap: 12px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--el-border-color-lighter); }
  .aiPreview pre { max-height: 360px; overflow: auto; padding: 12px; border-radius: 8px; background: var(--el-fill-color-light); font-size: 11px; white-space: pre-wrap; }

  .assetLayout { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
  .entityRail { display: grid; gap: 12px; min-height: 640px; padding: 14px; }
  .entityList { height: 560px; margin-top: 4px; }
  .entityItem { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 8px; padding: 10px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
  .entityItem:hover, .entityItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }
  .entityEditor { min-height: 640px; }
  .entityReferences, .versionBlock { display: grid; gap: 10px; padding-top: 16px; margin-top: 16px; border-top: 1px solid var(--el-border-color-lighter); }
  .entityReferences h3, .versionBlock h3 { margin: 0; }
  .referenceList { display: flex; flex-wrap: wrap; gap: 8px; }
  .versionRow { display: grid; grid-template-columns: minmax(120px, 0.7fr) minmax(220px, 1.3fr) auto; align-items: center; gap: 8px; }
  .impactAlert { grid-column: 2; }
  .analysisTitle { margin: 0 0 14px; color: var(--el-text-color-secondary); font-size: 12px; }
  .analysisGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }
  .analysisResult { margin-top: 14px; padding: 14px; border-radius: 9px; background: var(--el-fill-color-lighter); }
  .analysisResult h3, .analysisResult p { margin: 0; }
  .analysisResult p { margin-top: 6px; color: var(--el-text-color-secondary); font-size: 12px; }
  .analysisActions { margin-top: 10px; }
  .assetStudioLayout { display: grid; grid-template-columns: minmax(640px, 1.08fr) minmax(520px, .92fr); gap: 16px; align-items: start; }
  .assetEmpty { min-height: 720px; display: grid; place-items: center; }
  .assetGridLayout { min-height: 0; }
  .storyboardModuleBar, .assetModuleBar { display: flex; gap: 5px; margin-bottom: 12px; padding: 4px; border: 1px solid var(--el-border-color-light); border-radius: 9px; background: var(--el-fill-color-lighter); }
  .storyboardModuleBar button, .assetModuleBar button { height: 34px; padding: 0 16px; border: 0; border-radius: 6px; color: var(--el-text-color-secondary); background: transparent; font: inherit; font-size: 13px; cursor: pointer; }
  .storyboardModuleBar button:hover, .assetModuleBar button:hover { color: var(--el-text-color-primary); }
  .storyboardModuleBar button.active, .assetModuleBar button.active { color: var(--el-color-primary); background: var(--el-bg-color-overlay); box-shadow: 0 1px 4px #0000001f; }
  .storyboardLayout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
  .episodeBlock { margin-bottom: 12px; }
  .episodeTitle { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 4px; }
  .sceneBlock { margin: 4px 0 8px 7px; padding-left: 9px; border-left: 1px solid var(--el-border-color); }
  .sceneTitle { padding: 6px 4px; color: var(--studioMuted); font-size: 12px; }
  .shotItem { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 8px; padding: 8px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: inherit; font-size: 13px; text-align: left; cursor: pointer; }
  .shotItem:hover, .shotItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }
  .shotStatus { flex-shrink: 0; }
  .shotEditor { min-height: 720px; padding: 18px; }
  .generationBox { margin-top: 10px; padding: 14px; border-radius: 10px; background: var(--el-fill-color-lighter); }
  .generationBox > .el-input { margin-top: 8px; }
  .takeSection { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--el-border-color-lighter); }
  .takeRow { display: grid; grid-template-columns: minmax(180px, 1.2fr) auto 60px minmax(130px, 1fr) auto auto; align-items: center; gap: 10px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; margin-bottom: 8px; }
  .takeRow.selected { border-color: var(--el-color-success-light-5); background: var(--el-color-success-light-9); }
  .takeRow > div { display: flex; flex-direction: column; gap: 2px; }
  .muted { color: var(--studioMuted); font-size: 12px; }
  .takeAsset, .timelineAsset { overflow: hidden; color: var(--el-text-color-regular); font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }

  .timelineLayout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
  .timelineComposer { display: grid; grid-template-columns: 180px minmax(180px, 1fr) auto; gap: 8px; margin-bottom: 12px; padding: 10px; border-radius: 10px; background: var(--el-fill-color-lighter); }
  .timelineRows { display: grid; gap: 8px; }
  .timelineRow { display: grid; grid-template-columns: 75px 135px 135px 100px minmax(140px, 1fr) 105px auto; align-items: center; gap: 8px; padding: 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; }
  .outputCard { display: grid; gap: 14px; }
  .outputCard h2 { margin: 0; font-size: 18px; }
  .outputCard .el-alert { margin-top: 2px; }
  .soundCreate { display: grid; grid-template-columns: 1fr; align-items: center; gap: 8px; padding: 12px; border-radius: 9px; background: var(--el-fill-color-lighter); }
  .soundCreate h3 { margin: 0; font-size: 14px; }
  .exportButton { width: 100%; }
  .exportResult { margin: 0; color: var(--el-color-success); font-size: 12px; line-height: 1.5; }
  .statsGrid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .statsGrid div { display: flex; flex-direction: column; gap: 2px; padding: 12px; border-radius: 9px; background: var(--el-fill-color-lighter); }
  .statsGrid strong { font-size: 22px; }
  .statsGrid span { color: var(--el-text-color-secondary); font-size: 11px; }
  .jobsList { display: grid; gap: 7px; }
  .jobsList h3 { margin: 0; }
  .jobRow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 8px; font-size: 12px; }
  .emptyState { display: grid; min-height: 55vh; place-items: center; align-content: center; gap: 12px; color: var(--el-text-color-secondary); }

  @media (max-width: 1180px) {
    .studioShell { grid-template-columns: 190px minmax(0, 1fr); }
    .scriptLayout, .timelineLayout { grid-template-columns: 1fr; }
    .shotEditor .threeColumns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .timelineComposer { grid-template-columns: 1fr; }
    .timelineRow { grid-template-columns: 70px 120px 120px minmax(110px, 1fr) auto; }
    .timelineRow .timelineAsset, .timelineRow .el-select { grid-column: span 2; }
  }

  @media (max-width: 900px) {
    display: block;
    overflow: auto;
    padding: 60px 14px 80px;
    .studioShell { grid-template-columns: 1fr; }
    .studioRail { overflow: visible; }
    .studioStageNav { grid-template-columns: repeat(5, minmax(120px, 1fr)); overflow-x: auto; padding-bottom: 4px; }
    .studioSnapshot { margin-top: 0; }
    .productionHeader { flex-direction: column; align-items: stretch; }
    .studioMode { align-self: flex-start; }
    .productionHeader .projectTitleRow { flex-wrap: wrap; }
    .productionHeader .summary { max-width: 100%; white-space: normal; }
    .productionHeader .projectPath { max-width: 100%; }
    .productionHeader .headerActions { flex-wrap: wrap; }
    .productionTabs { display: block; min-height: auto; }
    .productionTabs :deep(.el-tabs__content) { overflow: visible; padding-bottom: 20px; }
    .assetLayout, .assetStudioLayout, .storyboardLayout { grid-template-columns: 1fr; }
    .entityRail, .shotRail { min-height: auto; }
    .entityList, .shotList { height: 280px; }
    .formGrid.twoColumns, .formGrid.threeColumns { grid-template-columns: 1fr; }
    .span2 { grid-column: auto; }
    .takeRow { grid-template-columns: 1fr auto; }
    .referenceList, .impactAlert { grid-column: auto; }
  }
}
:global(.assetDesignerDialog .el-dialog__body) { max-height: 88vh; overflow: auto; padding: 12px; }
:global(.assetDesignerDialog .el-dialog__header) { margin-right: 0; padding: 16px 20px 8px; }

.productionPage {
  .studioMode { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--studio-border-soft); border-radius: 999px; background: var(--studio-surface-muted); }
  .studioMode strong { color: var(--studio-text-soft); font-size: 11px; font-weight: 650; }
  .studioMode small { padding-left: 6px; border-left: 1px solid var(--studio-border); color: var(--studio-text-muted); font-size: 10px; }
  .railHeading { padding: 2px 10px 6px; color: var(--studio-text-muted); font-size: 11px; font-weight: 700; letter-spacing: .08em; }
  .railOverview { display: flex; min-height: 42px; align-items: center; gap: 10px; padding: 0 12px; border: 1px solid transparent; border-radius: 10px; color: var(--studio-text-soft); background: transparent; font: inherit; font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; transition: border-color .16s ease, background .16s ease, color .16s ease; }
  .railOverview:hover { color: var(--studio-text); background: var(--studio-surface-soft); }
  .railOverview.active { border-color: color-mix(in srgb, var(--el-color-primary) 18%, transparent); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
  .studioStageNav.directStages { gap: 4px; }
  .studioStageButton { display: grid; width: 100%; min-height: 44px; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 0 10px; border: 1px solid transparent; border-radius: 10px; color: var(--studio-text-soft); background: transparent; font: inherit; font-size: 13px; text-align: left; cursor: pointer; transition: border-color .16s ease, background .16s ease, color .16s ease; }
  .studioStageButton:hover { color: var(--studio-text); background: var(--studio-surface-soft); }
  .studioStageButton.active { border-color: color-mix(in srgb, var(--el-color-primary) 18%, transparent); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
  .studioStageIndex { display: grid; width: 26px; height: 26px; place-items: center; border: 1px solid var(--studio-border); border-radius: 50%; color: var(--studio-text-muted); background: var(--studio-surface); font-size: 11px; font-weight: 700; }
  .studioStageButton.done .studioStageIndex { border-color: var(--studio-success); color: #fff; background: var(--studio-success); }
  .studioStageButton.active .studioStageIndex { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
  .studioStageLabel { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .studioStageMeta { display: inline-flex; align-items: center; gap: 6px; }
  .studioStageCount { min-width: 22px; padding: 1px 6px; border-radius: 999px; color: var(--studio-text-muted); background: var(--studio-surface-muted); font-size: 11px; text-align: center; }
  .studioStageWarning { width: 7px; height: 7px; border-radius: 50%; background: var(--studio-warning); box-shadow: 0 0 0 3px color-mix(in srgb, var(--studio-warning) 16%, transparent); }
  .studioToolsNav { display: grid; gap: 7px; padding-top: 14px; border-top: 1px solid var(--studio-border-soft); }
  .studioToolLinks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .studioToolLinks button { min-height: 32px; padding: 0 8px; border: 1px solid var(--studio-border-soft); border-radius: 8px; color: var(--studio-text-soft); background: var(--studio-surface); font: inherit; font-size: 11px; cursor: pointer; }
  .studioToolLinks button:hover, .studioToolLinks button.active { border-color: color-mix(in srgb, var(--el-color-primary) 24%, var(--studio-border-soft)); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
  .studioConfigCard { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 11px; margin-top: auto; padding: 14px; border: 1px solid var(--studio-border); border-radius: 12px; background: var(--studio-surface-soft); }
  .studioConfigCard > header { display: grid; grid-template-columns: minmax(0, 1fr) auto; min-width: 0; align-items: center; gap: 8px; color: var(--studio-text-soft); font-size: 12px; font-weight: 700; }
  .studioConfigCard > header span { min-width: 0; overflow-wrap: anywhere; }
  .studioConfigCard > header small { min-width: 0; white-space: nowrap; }
  .studioConfigCard > header button { padding: 0; border: 0; color: var(--el-color-primary); background: transparent; font: inherit; font-size: 11px; font-weight: 500; cursor: pointer; }
  .studioConfigCard dl { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 8px; margin: 0; }
  .studioConfigCard dl > div { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); min-width: 0; align-items: start; gap: 6px; }
  .studioConfigCard dl > div > dt { min-width: 0; color: var(--studio-text-muted); font-size: 11px; line-height: 1.35; overflow-wrap: anywhere; }
  .studioConfigCard dl > div > dd { display: grid; min-width: 0; max-width: 100%; overflow: hidden; justify-items: end; gap: 1px; margin: 0; color: var(--studio-text-soft); font-size: 11px; font-weight: 600; line-height: 1.3; text-align: right; text-overflow: ellipsis; white-space: normal; overflow-wrap: anywhere; }
  .studioConfigActions { display: grid; gap: 6px; }
  .studioConfigActions .el-button { width: 100%; margin: 0 !important; justify-content: center; }
}

.productionPage.standalone {
  position: relative;
  inset: auto;
  z-index: auto;
  height: 100dvh;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  background: var(--studio-bg);

  .productionHeader { min-height: 64px; margin: 0; padding: 12px 22px; border-bottom: 1px solid var(--studio-border); background: var(--studio-surface); }
  .projectIdentity { gap: 12px; }
  .projectTitleRow h1 { font-size: 18px; font-weight: 700; }
  .summary { max-width: min(56vw, 720px); color: var(--studio-text-muted); }
  .headerActions { gap: 7px; }
  .headerActions .el-button { border-radius: 8px; }
  .studioShell { flex: 1 1 auto; min-height: 0; grid-template-columns: 240px minmax(0, 1fr); gap: 0; padding: 0; }
  .studioRail { border: 0; border-right: 1px solid var(--studio-border); border-radius: 0; padding: 18px 14px 16px; background: var(--studio-surface); box-shadow: none; }
  .studioWorkspace { min-height: 0; margin: 16px 18px 18px 16px; padding: 16px 18px 0; overflow: hidden; border: 1px solid var(--studio-border); border-radius: 14px; background: var(--studio-surface); box-shadow: 0 4px 16px rgb(31 43 64 / 4%); }
  .productionTabs { height: 100%; }
  .productionTabs :deep(.el-tabs__content) { padding: 0 2px 16px; }
}
@media (max-width: 1100px) {
  .productionPage.standalone {
    .summary { display: none; }
    .studioShell { grid-template-columns: 214px minmax(0, 1fr); }
  }
}
@media (max-width: 900px) {
  .productionPage.standalone {
    .productionHeader { flex-wrap: wrap; gap: 10px; padding: 10px 14px; }
    .headerActions { flex-wrap: wrap; }
    .studioShell { overflow: auto; grid-template-columns: 1fr; }
    .studioRail { border-right: 0; border-bottom: 1px solid var(--studio-border); }
    .studioWorkspace { margin: 12px; padding: 12px 12px 0; }
    .studioConfigCard { margin-top: 0; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .productionPage .railOverview, .productionPage .studioStageButton { transition: none; }
}

/* 工作台结构：按客户视频框架固定为顶部项目栏 + 左侧 1-6 阶段与底部本集配置 + 单工作区。 */
.productionPage {
  .episodeBadge { flex: 0 0 auto; padding: 2px 8px; border-radius: 6px; color: var(--el-color-primary); background: var(--el-color-primary-light-9); font-size: 11px; font-weight: 700; }
  .stagePane { display: flex; flex: 1 1 auto; min-width: 0; min-height: 0; flex-direction: column; gap: 12px; overflow: auto; padding: 0 2px 16px; }
  .stagePane.scriptPane { overflow: hidden; }
  .stageHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .stageHeader h2 { margin: 3px 0 0; font-size: 20px; letter-spacing: -.02em; }
  .stageHeader p { margin: 5px 0 0; color: var(--studio-text-muted); font-size: 12px; line-height: 1.55; }
  .stageHeader .eyebrow { margin: 0; color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
  .stageActions { display: flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 7px; }
  .assetModuleBar.compactAssetBar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 0; padding: 4px 6px; border: 1px solid var(--studio-border-soft); border-radius: 10px; background: var(--studio-surface-soft); }
  .assetModuleBar.compactAssetBar > div { display: inline-flex; gap: 4px; }
  .assetModuleBar.compactAssetBar button { min-height: 28px; padding: 0 11px; border: 0; border-radius: 7px; color: var(--studio-text-muted); background: transparent; font: inherit; font-size: 12px; cursor: pointer; }
  .assetModuleBar.compactAssetBar button:hover, .assetModuleBar.compactAssetBar button.active { color: var(--el-color-primary); background: var(--studio-surface); box-shadow: 0 1px 4px rgb(31 43 64 / 8%); }
  .assetModuleBar.compactAssetBar > span { color: var(--studio-text-muted); font-size: 11px; }
  .studioConfigCard .oneClickButton, .studioConfigCard .modelButton { width: 100%; min-width: 0; margin: 0 !important; justify-content: center; }
  .studioConfigCard .oneClickButton { height: auto; min-height: 38px; padding: 4px 6px; font-size: 11px; line-height: 1.25; font-weight: 650; white-space: normal; overflow-wrap: anywhere; }
  .studioConfigCard .modelButton { height: auto; min-height: 34px; padding: 0 6px; font-size: 11px; white-space: normal; }
  .studioConfigCard dd small { flex: 0 0 auto; color: var(--studio-text-muted); font-size: 9px; font-weight: 400; }
  .studioConfigCard dd.clickableValue { cursor: pointer; }
  .studioConfigCard dd.clickableValue:hover { color: var(--el-color-primary); }
  .studioToolsNav { margin-top: auto; }
  .studioConfigCard { margin-top: 0; }
}

.productionPage.standalone {
  .productionHeader { min-height: 62px; padding: 12px 22px; }
  .studioRail { padding: 16px 13px 14px; gap: 12px; }
  .studioWorkspace { margin: 16px 18px 18px 16px; padding: 16px 18px 0; }
  .stagePane { padding-bottom: 16px; }
}

@media (max-width: 1180px) {
  .productionPage.standalone {
    .studioShell { grid-template-columns: 222px minmax(0, 1fr); }
    .stageHeader { flex-direction: column; }
    .stageActions { justify-content: flex-start; }
  }
}

@media (max-width: 900px) {
  .productionPage.standalone {
    .studioShell { grid-template-columns: 1fr; }
    .studioRail { border-right: 0; border-bottom: 1px solid var(--studio-border); }
    .studioConfigCard { margin-top: 0; }
    .stageHeader { flex-direction: column; }
    .assetModuleBar.compactAssetBar { align-items: flex-start; flex-direction: column; }
  }
}

/* 第二轮验收：压缩左侧流程与本集配置，保证 720px 高度下核心配置可见。 */
.productionPage.standalone {
  .studioRail { gap: 9px; padding: 13px 12px 12px; }
  .railHeading { padding: 0 8px 4px; }
  .studioStageNav.directStages { gap: 2px; }
  .studioStageButton { min-height: 37px; gap: 8px; padding: 0 8px; font-size: 12px; border-radius: 9px; }
  .studioStageIndex { width: 23px; height: 23px; font-size: 10px; }
  .studioToolsNav { gap: 5px; padding-top: 9px; }
  .studioToolLinks { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
  .studioToolLinks button { min-height: 28px; padding: 0 4px; font-size: 9px; white-space: nowrap; }
  .studioConfigCard { gap: 7px; padding: 11px; border-radius: 11px; }
  .studioConfigCard > header { font-size: 11px; }
  .studioConfigCard .oneClickButton { min-height: 34px; padding: 3px 6px; font-size: 11px; line-height: 1.25; white-space: normal; overflow-wrap: anywhere; }
  .studioConfigCard .modelButton { min-height: 29px; padding: 0 6px; font-size: 11px; }
  .studioConfigCard dl { gap: 5px; }
  .studioConfigCard dl > div { align-items: start; gap: 6px; }
  .studioConfigCard dl > div > dt { font-size: 10.5px; line-height: 1.35; }
  .studioConfigCard dl > div > dd { max-width: 100%; font-size: 10.5px; line-height: 1.3; }
  .studioConfigCard dd small { font-size: 8px; }
}

/* 第三轮审核修复：本集配置字段改为可操作控件。 */
.studioConfigCard > header small { color: var(--studio-text-muted); font-size: 9px; font-weight: 400; }
.studioConfigCard dd .configSelect { width: 100%; max-width: 118px; min-width: 0; }
.studioConfigCard dd .configSelect :deep(.el-select__wrapper) { width: 100%; min-height: 26px; padding: 0 7px; border-radius: 7px; font-size: 10px; }
.studioConfigCard dd .configSelect :deep(.el-select__selected-item) { max-width: 100%; }

/* 统一工作室：画布直接进入工作台壳层，避免跳转旧工作区形成两套界面。 */
.productionPage.standalone.canvasActive {
  .studioWorkspace.canvasWorkspace {
    margin: 12px 14px 14px;
    padding: 0;
    overflow: hidden;
  }

  .embeddedCanvasPane {
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
    flex-direction: column;
  }

  .embeddedCanvasHeader {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--studio-border);
    background: var(--studio-surface);
  }

  .embeddedCanvasTitle {
    display: grid;
    min-width: 0;
    gap: 2px;

    strong {
      color: var(--studio-text);
      font-size: 13px;
    }

    span {
      overflow: hidden;
      max-width: 44vw;
      color: var(--studio-text-muted);
      font-size: 10px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .embeddedCanvasTools {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .canvasToolButton {
    width: 28px;
    height: 28px;
    margin: 0;
    padding: 0;
    border-radius: 8px;
  }

  .canvasAddButton {
    color: var(--studio-surface);
    background: var(--studio-text);
    border-color: transparent;
  }

  .embeddedCanvasViewport {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    background: var(--el-bg-color-page);
  }
}

.productionPage.standalone {
  .productionHeader {
    flex-wrap: wrap;
  }

  .headerActions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .projectTitleRow {
    flex-wrap: wrap;
  }
}

@media (max-width: 900px) {
  .productionPage.standalone.canvasActive {
    .studioWorkspace.canvasWorkspace {
      margin: 10px;
    }
  }
}
</style>
