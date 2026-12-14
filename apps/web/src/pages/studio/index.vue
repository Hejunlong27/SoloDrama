<template>
  <div class="studioHome lightHome">
    <aside class="studioSidebar" aria-label="Studio 导航">
      <div class="studioBrand"><img class="brandLogo" :src="logoUrl" alt="SoloDrama" draggable="false" /><div><strong>SoloDrama</strong><span>AI STUDIO</span></div></div>
      <div class="personalSpace"><span class="spaceOrb" /><span>个人空间</span><small>本地</small></div>
      <nav class="studioNav" aria-label="项目分类">
        <button class="navItem" :class="{ active: projectFilter === 'all' }" type="button" aria-label="全部项目" title="全部项目" :aria-current="projectFilter === 'all' ? 'page' : undefined" @click="projectFilter = 'all'"><icon-layout-grid :size="18" /><span>全部项目</span><b>{{ projectList.length }}</b></button>
        <button class="navItem" :class="{ active: projectFilter === 'shortDrama' }" type="button" aria-label="短剧创作" title="短剧创作" :aria-current="projectFilter === 'shortDrama' ? 'page' : undefined" @click="projectFilter = 'shortDrama'"><icon-movie :size="18" /><span>短剧创作</span><b>{{ shortDramaCount }}</b></button>
        <button class="navItem" :class="{ active: projectFilter === 'ecommerce' }" type="button" aria-label="电商短剧" title="电商短剧" :aria-current="projectFilter === 'ecommerce' ? 'page' : undefined" @click="projectFilter = 'ecommerce'"><icon-shopping-bag :size="18" /><span>电商短剧</span><b>{{ ecommerceCount }}</b></button>
        <button class="navItem" :class="{ active: projectFilter === 'comic' }" type="button" aria-label="漫画工作室" title="漫画工作室" :aria-current="projectFilter === 'comic' ? 'page' : undefined" @click="projectFilter = 'comic'"><icon-book-2 :size="18" /><span>漫画工作室</span><b>{{ comicCount }}</b></button>
      </nav>
      <div class="sidebarSection"><span>创作资产</span><button type="button" aria-label="导入旧项目" title="导入旧项目" @click="soloDramaImportVisible = true"><icon-database-import :size="17" /><span>导入旧项目</span></button><button type="button" aria-label="设置" title="设置" @click="settingsVisible = true"><icon-settings :size="17" /><span>设置</span></button></div>
      <div class="sidebarFooter"><span class="statusDot" /><span>本地工作区</span></div>
    </aside>
    <main class="studioMain">
      <header class="studioTopbar"><div><span class="eyebrow">SOLO STUDIO</span><h1>我的创作</h1></div><div class="topbarActions"><el-button :icon="IconRefresh" :loading="loadingProjects" @click="loadProjects">刷新</el-button><el-button :icon="activeModule === 'comic' ? IconBook2 : activeModule === 'ecommerce' ? IconShoppingBag : IconMovie" type="primary" @click="startCreate(activeKind, activeModule === 'ecommerce' ? 'ecommerce' : undefined)">新建{{ activeModule === 'comic' ? '漫画' : activeModule === 'ecommerce' ? '电商短剧' : '短剧' }}</el-button></div></header>
            <section class="heroSection homeHero">
        <div class="heroHeading"><h2>{{ heroTitle }}</h2><p>{{ activeModule === "comic" ? "从 漫剧编剧台、角色资产到章节画格，在一个项目里完成漫画创作。" : activeModule === "ecommerce" ? "商品、角色、复刻视频和电商剧情在独立模块中完成，不与长篇短剧流程混用。" : "从剧本、角色、分镜到成片，在同一套项目资产里持续推进。" }}</p></div>
                <div class="homeStudioSwitch" role="tablist" aria-label="创作模块">
          <button type="button" :class="{ active: activeModule === 'shortDrama' }" @click="composerModule = 'shortDrama'; projectFilter = 'shortDrama'"><icon-movie :size="15" />短剧创作</button>
          <button type="button" :class="{ active: activeModule === 'ecommerce' }" @click="composerModule = 'ecommerce'; projectFilter = 'ecommerce'"><icon-shopping-bag :size="15" />电商短剧</button>
          <button type="button" :class="{ active: activeModule === 'comic' }" @click="composerModule = 'comic'; projectFilter = 'comic'"><icon-book-2 :size="15" />漫画工作室</button>
        </div>
        <div v-if="activeModule !== 'ecommerce'" class="homeModeBar" role="tablist" :aria-label="activeModule === 'comic' ? '漫画创作模式' : '短剧创作模式'">
          <button v-for="mode in homeModes" :key="mode.id" type="button" role="tab" :aria-selected="homeMode === mode.id" :class="{ active: homeMode === mode.id }" @click="selectHomeMode(mode.id)">
            <component :is="mode.icon" :size="16" />
            <span>{{ mode.label }}</span>
            <b v-if="mode.isNew">New</b>
          </button>
        </div>
        <div class="homeComposer">
          <div v-if="activeModule === 'ecommerce'" class="ecommerceEntryCards">
            <button type="button" :class="{ active: homeEcommerceEntry === 'remakeVideo' }" @click="homeEcommerceEntry = 'remakeVideo'"><span class="entryBadge">复刻视频</span><icon-plus :size="18" /></button>
            <button type="button" :class="{ active: homeEcommerceEntry === 'product' }" @click="homeEcommerceEntry = 'product'"><span class="entryBadge">商品</span><icon-plus :size="18" /></button>
            <button type="button" :class="{ active: homeEcommerceEntry === 'character' }" @click="homeEcommerceEntry = 'character'"><span class="entryBadge">角色</span><icon-plus :size="18" /></button>
          </div>
          <div class="homeDropZone" :class="{ scriptDropZone: activeModule === 'shortDrama', ecommerceDropZone: activeModule === 'ecommerce', comicDropZone: activeModule === 'comic', hasCreationFile: !!creationFile }" @dragenter.prevent @dragover.prevent @drop.prevent="dropCreationFile">
            <button v-if="activeModule === 'shortDrama'" type="button" class="dropZoneIntro uploadIntro" @click="creationInput?.click()">
              <div class="dropIllustration"><icon-upload :size="20" /><span>+</span></div>
              <div><strong>上传剧本、小说或素材</strong><small>支持直接拖入文件；也可以在右侧输入灵感或粘贴全文。</small></div>
            </button>
            <div v-else class="dropZoneIntro">
              <div class="dropIllustration"><icon-sparkles :size="22" /><span>+</span></div>
              <div><strong>{{ activeModule === "ecommerce" ? "描述商品、角色或复刻视频创意" : "用一句话开启漫画故事" }}</strong><small>{{ activeModule === "ecommerce" ? "也可以上传或粘贴商品资料、人物设定与文案素材。" : "描述故事灵感、题材或粘贴剧本，漫剧编剧台 会继续建立章节与画格。" }}</small></div>
            </div>
            <div v-if="creationFile" class="creationFile"><icon-paperclip :size="16" /><span>{{ creationFile.name }}</span><button type="button" aria-label="移除已上传文件" @click.stop="removeCreationFile">移除<icon-x :size="13" /></button></div>
            <textarea v-model="creationBrief" :placeholder="composerPlaceholder" aria-label="灵感、剧本或小说文本" @keydown.ctrl.enter.prevent="submitHomeCreate" @keydown.meta.enter.prevent="submitHomeCreate" />
            <div class="dropZoneFooter">
              <div class="dropActions"><button type="button" @click="creationInput?.click()">上传剧本/小说</button><button type="button" @click="pasteCreationText">粘贴文本</button></div>
              <span class="characterCount">{{ creationBrief.length }} 字</span>
            </div>
          </div>
          <input ref="creationInput" type="file" accept=".txt,.md,.doc,.docx,.pdf,.rtf,.epub" hidden @change="selectCreationFile" />
          <div v-if="homeDraftContext" class="homeDraftSummary"><icon-adjustments :size="13" /><span>{{ homeDraftContext }}</span></div>
          <div class="homeComposerFooter">
            <div class="homeComposerTools">
              <template v-if="activeModule === 'ecommerce'">
                <button type="button" @click="openHomeTool('skills')"><icon-wand :size="15" />技能</button>
                <button type="button" @click="applyEcommerceCreative"><icon-sparkles :size="15" />创意</button>
                <button type="button" @click="applyEcommerceHook"><icon-flame :size="15" />Hook</button>
                <button type="button" @click="openHomeTool('style')"><icon-photo :size="15" />风格</button>
                <button type="button" @click="openHomeTool('preference')"><icon-adjustments :size="15" />偏好</button>
              </template>
              <template v-else-if="activeModule === 'comic'">
                <button type="button" @click="openHomeTool('style')"><icon-wand :size="15" />风格</button>
                <button type="button" @click="openHomeTool('genre')"><icon-book-2 :size="15" />题材</button>
                <button type="button" @click="openHomeTool('audience')"><icon-user :size="15" />受众</button>
                <button type="button" @click="openHomeTool('ratio')"><icon-arrows-maximize :size="15" />画面比例</button>
              </template>
              <template v-else>
                <button type="button" @click="creationInput?.click()"><icon-paperclip :size="15" />素材</button>
                <button type="button" @click="openHomeTool('skills')"><icon-wand :size="15" />技能</button>
                <button type="button" @click="openHomeTool('style')"><icon-photo :size="15" />风格</button>
                <button type="button" @click="openHomeTool('genre')"><icon-book-2 :size="15" />题材</button>
                <button type="button" @click="openHomeTool('topics')"><icon-layout-grid :size="15" />选题库</button>
                <button type="button" @click="openHomeTool('ratio')"><icon-arrows-maximize :size="15" />画面比例</button>
              </template>
            </div>
            <div class="homeComposerRight"><button class="homeLocationButton" type="button" :title="selectedProjectDirectory || '选择新项目在本机的保存位置'" @click="chooseSaveLocation"><icon-folder-open :size="15" /><span>{{ selectedDirectoryName ? "保存到 · " + selectedDirectoryName : "保存位置" }}</span></button><button class="homeSendButton" type="button" :disabled="opening" :aria-label="activeModule === 'comic' ? '开始漫画创作' : activeModule === 'ecommerce' ? '开始电商短剧创作' : '开始短剧创作'" @click="submitHomeCreate"><icon-arrow-up-right :size="18" /></button></div>
          </div>
        </div>
        <div class="homeSecondaryActions"><button type="button" @click="soloDramaImportVisible = true"><icon-folder-open :size="15" />打开已有目录</button><span>新项目会自动创建项目配置和首张画布。</span></div>
      </section>
      <section class="projectSection">
        <header class="sectionHeader"><div><h2>{{ filterLabel }}</h2><p>{{ projectFilter === 'all' ? '最近创建或打开的项目。' : '仅显示当前创作模块的项目。' }}</p></div><div class="filterPills"><button type="button" :class="{ active: projectFilter === 'all' }" @click="projectFilter = 'all'">全部</button><button type="button" :class="{ active: projectFilter === 'shortDrama' }" @click="projectFilter = 'shortDrama'">短剧创作</button><button type="button" :class="{ active: projectFilter === 'ecommerce' }" @click="projectFilter = 'ecommerce'">电商短剧</button><button type="button" :class="{ active: projectFilter === 'comic' }" @click="projectFilter = 'comic'">漫画</button></div></header>
        <div v-if="loadingProjects && !projectList.length" class="emptyState" v-loading="true">正在读取项目</div>
        <div v-else-if="projects.length" class="projectGrid"><article v-for="project in projects" :key="project.id || project.directory" class="projectCard" :class="{ disabled: opening }" role="button" tabindex="0" :title="project.directory" :aria-label="`打开项目 ${project.name}`" @click="!opening && openProject(project)" @keydown.enter.prevent="!opening && openProject(project)"><projectCover :directory="project.directory" /><span class="projectInfo"><span class="projectKind">{{ project.studioModule === 'ecommerce' ? '电商短剧' : (project.studioKind ?? 'shortDrama') === 'comic' ? '漫画工作室' : '短剧创作' }}</span><strong>{{ project.name }}</strong><small>最近打开 {{ new Date(project.lastOpenedAt).toLocaleString('zh-CN', { hour12: false }) }}</small></span><button class="projectRename" type="button" :disabled="opening" @click.stop="renameProject(project)">重命名</button></article></div>
        <div v-else class="emptyState"><icon-folder-plus :size="34" /><strong>还没有项目</strong><p>选择目录创建{{ activeModule === 'comic' ? '漫画' : activeModule === 'ecommerce' ? '电商短剧' : '短剧' }}项目，已有目录也可以直接打开。</p><el-button type="primary" @click="startCreate(activeKind, activeModule === 'ecommerce' ? 'ecommerce' : undefined)">选择项目目录</el-button></div>
      </section>
    </main>
    <workspacePicker ref="picker" v-model="selectedProjectDirectory" hideTrigger :preferBrowser="!actualPlatform.isLocalDesktop" />
    <projectSetupDialog v-model="setupVisible" :directory="pendingCreate?.directory ?? ''" :suggestedName="pendingCreate?.suggestedName" :initialStudioKind="pendingCreate?.studioKind" :initialCreationMode="pendingCreate?.creationMode" :initialEcommerceEntry="pendingCreate?.ecommerceEntry" :initialDraft="pendingCreate?.draft" @confirm="confirmCreate" />
    <el-dialog v-model="toolDialogVisible" :title="homeToolTitle" width="min(880px, 94vw)" class="creatorToolDialog" modalClass="creatorToolOverlay" alignCenter appendToBody destroyOnClose>
      <div class="creatorToolContent">
        <p class="creatorToolIntro">{{ homeToolDescription }}</p>
        <div v-if="activeHomeTool === 'topics' && selectedTopicFramework" class="topicFrameworkPreview"><strong>{{ selectedTopicFramework.topic }} · 预设框架</strong><p>{{ selectedTopicFramework.premise }}</p><small>必要推进：{{ selectedTopicFramework.requiredBeats.join("；") }}</small></div>
        <div v-if="activeHomeTool === 'skills'" class="creatorOptionList">
          <button v-for="skill in homeSkills" :key="skill.id" type="button" :class="{ active: homeDraft.skillId === skill.id }" @click="homeDraft.skillId = homeDraft.skillId === skill.id ? '' : skill.id">
            <span><strong>{{ skill.displayName }}</strong><small>{{ skill.description }}</small></span>
            <b>{{ homeDraft.skillId === skill.id ? "已选" : skill.category }}</b>
          </button>
          <p v-if="!homeSkills.length" class="creatorOptionEmpty">当前模块暂无可用技能。</p>
        </div>
        <div v-else-if="activeHomeTool === 'style'" class="creatorChipGrid styleChipGrid">
          <button v-for="style in styleLibrary" :key="style.key" type="button" class="styleOptionCard" :class="{ active: homeDraft.styleKey === style.key }" :aria-pressed="homeDraft.styleKey === style.key" @click="homeDraft.styleKey = homeDraft.styleKey === style.key ? '' : style.key">
            <span class="stylePreview" :class="{ hasPreviewImage: !!homeStylePreviewImages[style.key] }" :data-group="style.groupKey" :style="homeStylePreviewStyle(style.key)">
              <img v-if="homeStylePreviewImages[style.key]" class="stylePreviewImage" :src="homeStylePreviewImages[style.key]" :alt="`${style.nameZh}展示样图`" loading="lazy" />
            </span>
            <span class="styleOptionCopy"><small>{{ style.groupLabel }}</small><strong>{{ style.nameZh }}</strong><em>{{ style.promptZh.slice(0, 46) }}{{ style.promptZh.length > 46 ? "…" : "" }}</em></span>
            <b v-if="homeDraft.styleKey === style.key" class="styleSelectedMark">已选</b>
          </button>
        </div>
        <div v-else-if="activeHomeTool === 'genre' || activeHomeTool === 'topics'" class="creatorOptionGroups">
          <section v-for="group in (activeHomeTool === 'genre' ? homeGenreGroups : homeTopicGroups)" :key="group.label">
            <strong>{{ group.label }}</strong>
            <div class="creatorChipGrid">
              <button v-for="item in group.items" :key="item.id" type="button" :class="{ active: activeHomeTool === 'genre' ? homeDraft.genre === item.label : homeDraft.topic === item.label }" :aria-pressed="activeHomeTool === 'genre' ? homeDraft.genre === item.label : homeDraft.topic === item.label" @click="activeHomeTool === 'genre' ? homeDraft.genre = homeDraft.genre === item.label ? '' : item.label : selectHomeTopic(item.label)">{{ item.label }}<b v-if="activeHomeTool === 'genre' ? homeDraft.genre === item.label : homeDraft.topic === item.label" class="chipSelectedMark">已选</b></button>
            </div>
          </section>
        </div>
        <div v-else-if="activeHomeTool === 'audience'" class="creatorChipGrid">
          <button v-for="item in homeAudienceOptions" :key="item.id" type="button" :class="{ active: homeDraft.audience === item.id }" :aria-pressed="homeDraft.audience === item.id" @click="homeDraft.audience = homeDraft.audience === item.id ? '' : item.id">{{ item.label }}<b v-if="homeDraft.audience === item.id" class="chipSelectedMark">已选</b></button>
        </div>
        <div v-else-if="activeHomeTool === 'preference'" class="creatorChipGrid">
          <button v-for="item in homePreferenceOptions" :key="item" type="button" :class="{ active: homeDraft.preference === item }" :aria-pressed="homeDraft.preference === item" @click="homeDraft.preference = homeDraft.preference === item ? '' : item">{{ item }}<b v-if="homeDraft.preference === item" class="chipSelectedMark">已选</b></button>
        </div>
        <div v-else-if="activeHomeTool === 'ratio'" class="creatorChipGrid ratioChipGrid">
          <button v-for="ratio in ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9']" :key="ratio" type="button" :class="{ active: homeDraft.aspectRatio === ratio }" :aria-pressed="homeDraft.aspectRatio === ratio" @click="homeDraft.aspectRatio = ratio"><span class="ratioPreview" :style="homeRatioStyle(ratio)" />{{ ratio }}<b v-if="homeDraft.aspectRatio === ratio" class="chipSelectedMark">已选</b></button>
        </div>
      </div>
      <template #footer>
        <div class="creatorToolFooter"><span>{{ homeToolSelectionSummary }}</span><div><el-button @click="clearHomeToolSelection">清除选择</el-button><el-button type="primary" @click="closeHomeTool">完成</el-button></div></div>
      </template>
    </el-dialog>
    <settings v-model="settingsVisible" />
    <solodramaImportDialog v-model="soloDramaImportVisible" @imported="finishImport" />
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElButton, ElDialog, ElMessage, ElMessageBox } from "element-plus";
import { IconAdjustments, IconArrowUpRight, IconArrowsMaximize, IconBook2, IconDatabaseImport, IconFileText, IconFolderOpen, IconFlame, IconFolderPlus, IconLayoutGrid, IconMovie, IconPaperclip, IconPhoto, IconPlus, IconRefresh, IconSettings, IconShoppingBag, IconSparkles, IconUpload, IconUser, IconWand, IconWorld, IconX } from "@tabler/icons-vue";
import logoUrl from "@solodrama/assets/logo.svg";
import { useWorkspaceStore, type Project } from "@/stores/workspace";
import type { AgentAttachment } from "@/components/agent/types";
import type { ProjectSetupValue } from "@/lib/projectDefaults";
import { initializeStudioProject } from "@/lib/projectCreation";
import { enterStudioProject } from "@/lib/studioProject";
import { projectSettingsPath, readSoloDramaProject, type ShortDramaStudioSettings } from "@solodrama/node-shared/projectSettings";
import { styleByKey, styleLibrary } from "@solodrama/node-shared/styleLibrary";
import { studioSkillsFor, type StudioSkillRegistryEntry, type StudioSkillScene } from "@solodrama/node-shared/studioSkills";
import projectCover from "@/pages/home/projectCover.vue";
import workspacePicker from "@/pages/home/workspacePicker.vue";
import projectSetupDialog from "@/pages/home/projectSetupDialog.vue";
import solodramaImportDialog from "@/pages/home/solodramaImportDialog.vue";
import settings from "@/components/settings/index.vue";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { actualPlatform } from "@/lib/platform";
import { comicAudienceOptions, comicStudioGenres, shortDramaEcommerceTemplates, shortDramaTopicCategories, studioTopicFramework, type StudioKind } from "@solodrama/node-shared/studioCatalog";
import jrpgFantasyCg from "@/assets/stylePreviews/jrpgFantasyCg.webp";
import guoman3dSemiRealistic from "@/assets/stylePreviews/guoman3dSemiRealistic.webp";
import ghibli from "@/assets/stylePreviews/ghibli.webp";
import costumeIdolSoftLight from "@/assets/stylePreviews/costumeIdolSoftLight.webp";
import americanStreetActionCartoon from "@/assets/stylePreviews/americanStreetActionCartoon.webp";
import experimentalJapaneseAnime from "@/assets/stylePreviews/experimentalJapaneseAnime.webp";
import soulslikeGameArt from "@/assets/stylePreviews/soulslikeGameArt.webp";
import xianxiaFantasy from "@/assets/stylePreviews/xianxiaFantasy.webp";
import surrealCinema from "@/assets/stylePreviews/surrealCinema.webp";
import americanSatiricalFamilyCartoon from "@/assets/stylePreviews/americanSatiricalFamilyCartoon.webp";
import latinAmericanMagicRealism from "@/assets/stylePreviews/latinAmericanMagicRealism.webp";
import americanRetroCinema from "@/assets/stylePreviews/americanRetroCinema.webp";
const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();
const picker = ref<InstanceType<typeof workspacePicker>>();
const setupVisible = ref(false);
const settingsVisible = ref(false);
const soloDramaImportVisible = ref(false);
const opening = ref(false);
const loadingProjects = ref(false);
const projectFilter = ref<"all" | "shortDrama" | "ecommerce" | "comic">("all");
const composerModule = ref<"shortDrama" | "ecommerce" | "comic">("shortDrama");
const homeMode = ref("scriptCreation");
const creationBrief = ref("");
const creationFile = ref<File>();
const importedCreationText = ref("");
const creationInput = ref<HTMLInputElement>();
const selectedProjectDirectory = ref("");
type HomeCreatorTool = "skills" | "style" | "genre" | "topics" | "audience" | "preference" | "ratio";
type HomeDraft = { skillId: string; styleKey: string; genre: string; topic: string; topicPrompt: string; audience: string; preference: string; aspectRatio: string };
const activeHomeTool = ref<HomeCreatorTool>();
const homeDraft = reactive<HomeDraft>({ skillId: "", styleKey: "", genre: "", topic: "", topicPrompt: "", audience: "", aspectRatio: "9:16", preference: "" });
const toolDialogVisible = computed({ get: () => !!activeHomeTool.value, set: (value: boolean) => { if (!value) activeHomeTool.value = undefined; } });
const homeEcommerceEntry = ref<"remakeVideo" | "product" | "character">("product");
const pendingCreate = ref<{ directory: string; suggestedName: string; studioKind: StudioKind; creationMode: string; creationBrief: string; draftContext: string; ecommerceEntry?: "remakeVideo" | "product" | "character"; draft: HomeDraft }>();
const projectList = computed(() => workspaceStore.projectList);
const activeModule = computed(() => projectFilter.value === "all" ? composerModule.value : projectFilter.value);
const activeKind = computed<StudioKind>(() => activeModule.value === "comic" ? "comic" : "shortDrama");
const homeSkillScene = computed<StudioSkillScene>(() => {
  if (activeModule.value === "comic") return "comic";
  if (activeModule.value === "ecommerce") return "ecommerce";
  if (homeMode.value === "localization") return "localization";
  if (homeMode.value === "canvas") return "assets";
  return "script";
});
const homeSkills = computed(() => studioSkillsFor(activeKind.value, homeSkillScene.value));
const selectedHomeSkill = computed(() => homeSkills.value.find(skill => skill.id === homeDraft.skillId));
const selectedHomeStyle = computed(() => styleByKey.get(homeDraft.styleKey));
const selectedDirectoryName = computed(() => selectedProjectDirectory.value.split(/[\\/]/).filter(Boolean).at(-1) || "");
const homeToolTitle = computed(() => ({
  skills: "选择创作技能",
  style: "选择画风",
  genre: "选择题材",
  topics: "选题库",
  ratio: "画面比例",
  audience: "选择受众",
  preference: "选择创作偏好",
} as Record<HomeCreatorTool, string>)[activeHomeTool.value ?? "skills"]);
const homeToolDescription = computed(() => ({
  skills: activeModule.value === "comic" ? "选择当前漫画工作室可用的创作技能；不会混入短剧或电商技能。" : "选择当前短剧场景可用的创作技能；不会混入漫画或互斥场景技能。",
  style: "项目创建后会继承这里的统一画风，后续图片、视频和分镜仍可在节点中单独覆盖。",
  genre: "题材会写入项目配置，并作为剧本、角色和分镜创作的默认方向。",
  topics: "从选题库选择本次创作的切入口，也可以留空后直接输入自己的想法。",
  audience: "选择主要受众，Agent 会据此调整叙事节奏、人物关系和表达方式。",
  preference: "选择创作偏好，用于约束剧情节奏、反转强度和表达方式。",
  ratio: "画面比例会作为项目默认值，后续生成任务未单独指定时继续继承。",
} as Record<HomeCreatorTool, string>)[activeHomeTool.value ?? "skills"]);
const selectedTopicFramework = computed(() => studioTopicFramework(homeDraft.topic));
const homeToolSelectionSummary = computed(() => {
  if (activeHomeTool.value === "skills") return selectedHomeSkill.value ? `已选择：${selectedHomeSkill.value.displayName}` : "尚未选择技能";
  if (activeHomeTool.value === "style") return selectedHomeStyle.value ? `已选择：${selectedHomeStyle.value.nameZh}` : "尚未选择画风";
  if (activeHomeTool.value === "genre") return homeDraft.genre ? `已选择：${homeDraft.genre}` : "尚未选择题材";
  if (activeHomeTool.value === "topics") return homeDraft.topic ? `已选择：${homeDraft.topic}` : "尚未选择选题";
  if (activeHomeTool.value === "audience") return homeDraft.audience ? `已选择：${homeAudienceOptions.value.find(item => item.id === homeDraft.audience)?.label || homeDraft.audience}` : "尚未选择受众";
  if (activeHomeTool.value === "preference") return homeDraft.preference ? `已选择：${homeDraft.preference}` : "尚未选择偏好";
  if (activeHomeTool.value === "ratio") return `当前比例：${homeDraft.aspectRatio}`;
  return "";
});
const homeGenreGroups = computed(() => activeModule.value === "comic"
  ? [{ label: "漫画题材", items: comicStudioGenres.map(item => ({ id: item.id, label: item.label })) }]
  : activeModule.value === "ecommerce"
    ? [{ label: "电商短剧模板", items: shortDramaEcommerceTemplates.map(item => ({ id: item, label: item })) }]
    : [{ label: "短剧题材", items: (shortDramaTopicCategories.find(group => group.id === "storyBackground")?.items ?? []).map(item => ({ id: item, label: item })) }]);
const homeAudienceOptions = computed(() => comicAudienceOptions.map(item => ({ id: item.id, label: item.label })));
const homePreferenceOptions = ["剧情紧凑", "强反转", "开头强 Hook", "商品露出自然", "生活化表演", "高质感广告感"];
const homeTopicGroups = computed(() => activeModule.value === "comic"
  ? [{ label: "漫画选题", items: comicStudioGenres.map(item => ({ id: item.id, label: item.label })) }]
  : activeModule.value === "ecommerce"
    ? [{ label: "商品短剧选题", items: shortDramaEcommerceTemplates.map(item => ({ id: item, label: item })) }]
    : shortDramaTopicCategories.map(group => ({ label: group.label, items: group.items.map(item => ({ id: item, label: item })) })));
const stylePreviewPalettes: Record<string, [string, string, string]> = {
  "jrpg-fantasy-cg": ["#27344b", "#8fc6e8", "#f3d6a2"],
  "3d-semi-realistic-guoman": ["#3a2a32", "#b17f70", "#f0c9ab"],
  "ghibli": ["#7fb8cf", "#d5e7bc", "#f2d38b"],
  "costume-idol-soft-light": ["#d9b7c5", "#f2dfd5", "#9e6b72"],
  "american-street-action-cartoon": ["#1d2a42", "#e85d48", "#f6c84c"],
  "experimental-japanese-anime": ["#20252f", "#d94f70", "#4ca7b8"],
  "soulslike-game-art": ["#1d211f", "#6c695d", "#c59a58"],
  "xianxia-fantasy": ["#dfeaf0", "#7ea6ad", "#d4b06a"],
  "surreal-cinema": ["#1f2430", "#7e6ca8", "#e1b56a"],
  "american-satirical-family-cartoon": ["#f2ca62", "#e98d52", "#6e9d9b"],
  "latin-american-magic-realism": ["#4b7f58", "#e6a33e", "#b74f52"],
  "american-retro-cinema": ["#523f34", "#c59c66", "#e8d7b3"],
};
const homeStylePreviewImages: Record<string, string> = {
  "jrpg-fantasy-cg": jrpgFantasyCg,
  "3d-semi-realistic-guoman": guoman3dSemiRealistic,
  "ghibli": ghibli,
  "costume-idol-soft-light": costumeIdolSoftLight,
  "american-street-action-cartoon": americanStreetActionCartoon,
  "experimental-japanese-anime": experimentalJapaneseAnime,
  "soulslike-game-art": soulslikeGameArt,
  "xianxia-fantasy": xianxiaFantasy,
  "surreal-cinema": surrealCinema,
  "american-satirical-family-cartoon": americanSatiricalFamilyCartoon,
  "latin-american-magic-realism": latinAmericanMagicRealism,
  "american-retro-cinema": americanRetroCinema,
};
const homeDraftContext = computed(() => [
  selectedHomeSkill.value ? `技能：${selectedHomeSkill.value.displayName}` : "",
  selectedHomeStyle.value ? `画风：${selectedHomeStyle.value.nameZh}` : "",
  homeDraft.genre ? `题材：${homeDraft.genre}` : "",
  homeDraft.topic ? `选题：${homeDraft.topic}${homeDraft.topicPrompt ? `；选题执行约束：${homeDraft.topicPrompt}` : ""}` : "",
  homeDraft.audience ? `受众：${homeAudienceOptions.value.find(item => item.id === homeDraft.audience)?.label || homeDraft.audience}` : "",
  homeDraft.preference ? `偏好：${homeDraft.preference}` : "",
  homeDraft.aspectRatio ? `画面比例：${homeDraft.aspectRatio}` : "",
].filter(Boolean).join("；"));
const submissionMode = computed(() => activeModule.value === "ecommerce" ? "ecommerce" : homeMode.value === "novel" ? "scriptCreation" : homeMode.value);
const projects = computed(() => [...projectList.value].filter(project => projectFilter.value === "all" || (project.studioModule ?? (project.studioKind === "comic" ? "comic" : "shortDrama")) === projectFilter.value).sort((left, right) => right.lastOpenedAt - left.lastOpenedAt));
const shortDramaCount = computed(() => projectList.value.filter(project => (project.studioModule ?? (project.studioKind === "comic" ? "comic" : "shortDrama")) === "shortDrama").length);
const ecommerceCount = computed(() => projectList.value.filter(project => project.studioModule === "ecommerce").length);
const comicCount = computed(() => projectList.value.filter(project => project.studioKind === "comic").length);
const filterLabel = computed(() => projectFilter.value === "comic" ? "我的漫画" : projectFilter.value === "ecommerce" ? "我的电商短剧" : projectFilter.value === "shortDrama" ? "我的短剧" : "最近项目");
const heroTitle = computed(() => activeModule.value === "comic" ? "和漫画 Agent 聊聊创作想法" : activeModule.value === "ecommerce" ? "和短剧 Agent 聊聊电商创意" : "和短剧 Agent 聊聊创作想法");
const homeModes = computed(() => activeModule.value === "ecommerce" ? [] : activeModule.value === "comic" ? [
  { id: "comicScript", label: "漫剧编剧台", icon: IconSparkles, isNew: false },
  { id: "comicStoryboard", label: "章页画格", icon: IconArrowsMaximize, isNew: true },
  { id: "comicAssets", label: "角色与场景", icon: IconBook2, isNew: false },
  { id: "comicTimeline", label: "动态漫画", icon: IconMovie, isNew: true },
] : [
  { id: "scriptCreation", label: "剧本创作", icon: IconSparkles, isNew: true },
  { id: "novel", label: "小说改编", icon: IconFileText, isNew: false },
  { id: "localization", label: "一键出海/复刻", icon: IconWorld, isNew: false },
]);
const composerPlaceholder = computed(() => {
  if (activeModule.value === "comic") return "例如：帮我创作一部都市悬疑漫画，女主能听见案发现场的最后十秒声音，共 12 章，冷峻韩漫风。";
  if (activeModule.value === "ecommerce") return "例如：帮我写个 2 分钟左右的电商短剧，卖自带线充电宝，剧情紧凑、有反转，突出出门不用再带充电线。";
  if (homeMode.value === "localization") return "说明要出海的短剧、源语言、目标语言，以及选择翻译、配音或转绘。";
  return "直接输入一句灵感、故事梗概，或粘贴完整剧本、小说文本……";
});
watch(activeModule, module => {
  activeHomeTool.value = undefined;
  if (module !== "ecommerce" && !homeModes.value.some(mode => mode.id === homeMode.value)) homeMode.value = module === "comic" ? "comicScript" : "scriptCreation";
  homeDraft.skillId = "";
  homeDraft.genre = "";
  homeDraft.topic = "";
  homeDraft.audience = module === "comic" ? "male" : "";
  homeDraft.topicPrompt = "";
});
watch(homeSkillScene, () => {
  if (homeDraft.skillId && !homeSkills.value.some(skill => skill.id === homeDraft.skillId)) homeDraft.skillId = "";
});
watch(projectFilter, value => { if (value !== "all") composerModule.value = value; });
function selectHomeMode(mode: string) {
  homeMode.value = mode;
  activeHomeTool.value = undefined;
}
function openHomeTool(tool: HomeCreatorTool) {
  activeHomeTool.value = activeHomeTool.value === tool ? undefined : tool;
}
function selectHomeTopic(topic: string) {
  if (homeDraft.topic === topic) {
    homeDraft.topic = "";
    homeDraft.topicPrompt = "";
    return;
  }
  homeDraft.topic = topic;
  homeDraft.topicPrompt = studioTopicFramework(topic)?.prompt ?? "";
}
function closeHomeTool() {
  activeHomeTool.value = undefined;
}
function clearHomeToolSelection() {
  if (activeHomeTool.value === "skills") homeDraft.skillId = "";
  else if (activeHomeTool.value === "style") homeDraft.styleKey = "";
  else if (activeHomeTool.value === "genre") homeDraft.genre = "";
  else if (activeHomeTool.value === "topics") homeDraft.topic = "";
  else if (activeHomeTool.value === "audience") homeDraft.audience = activeModule.value === "comic" ? "male" : "";
  else if (activeHomeTool.value === "preference") homeDraft.preference = "";
  else if (activeHomeTool.value === "ratio") homeDraft.aspectRatio = activeModule.value === "comic" ? "4:3" : "9:16";
}
function homeRatioStyle(value: string) {
  const [width = 1, height = 1] = value.split(":").map(Number);
  return { width: `${Math.max(10, 20 * Math.min(width / height, 1))}px`, height: `${Math.max(10, 20 * Math.min(height / width, 1))}px` };
}
function homeStylePreviewStyle(key: string) {
  const [start, mid, accent] = stylePreviewPalettes[key] ?? ["#27344b", "#8fc6e8", "#f3d6a2"];
  return { "--stylePreviewStart": start, "--stylePreviewMid": mid, "--stylePreviewAccent": accent };
}
async function chooseSaveLocation() {
  const path = await picker.value?.chooseDirectory();
  if (!path) return;
  try {
    const { directory } = await useWorkspaceFiles(path).list();
    selectedProjectDirectory.value = directory;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "无法读取保存位置");
  }
}
function selectCreationFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  creationFile.value = file;
  importedCreationText.value = "";
  if (/\.(?:txt|md)$/i.test(file.name)) void file.text().then(text => {
    if (creationFile.value !== file) return;
    importedCreationText.value = text.slice(0, 100000);
    if (!creationBrief.value.trim()) creationBrief.value = importedCreationText.value;
  });
  input.value = "";
}
function dropCreationFile(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  creationFile.value = file;
  importedCreationText.value = "";
  if (/\.(?:txt|md)$/i.test(file.name)) void file.text().then(text => {
    if (creationFile.value !== file) return;
    importedCreationText.value = text.slice(0, 100000);
    if (!creationBrief.value.trim()) creationBrief.value = importedCreationText.value;
  });
}
function removeCreationFile() {
  creationFile.value = undefined;
  if (importedCreationText.value && creationBrief.value === importedCreationText.value) creationBrief.value = "";
  importedCreationText.value = "";
}
async function pasteCreationText() {
  try {
    const text = await navigator.clipboard.readText();
    if (text.trim()) creationBrief.value = text;
  } catch { ElMessage.warning("无法读取剪贴板，请直接粘贴到输入区"); }
}

function applyEcommerceCreative() {
  if (!creationBrief.value.trim()) {
    creationBrief.value = "帮我写一个 2 分钟左右的电商短剧，剧情紧凑、有反转，先抛出使用痛点，再用真实场景展示商品能力，结尾自然落到购买理由。";
  }
}

function applyEcommerceHook() {
  const hook = "开头三秒先展示使用痛点或反常识结果，再迅速抛出商品和冲突，让观众马上知道这条短剧要解决什么问题。";
  if (!creationBrief.value.includes(hook)) creationBrief.value = [creationBrief.value.trim(), hook].filter(Boolean).join("\n\n");
}
function submitHomeCreate() {
  void startCreate(activeKind.value, submissionMode.value, creationBrief.value);
}
async function loadProjects() {
  loadingProjects.value = true;
  try { await workspaceStore.discoverProjects(); }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取项目失败"); }
  finally { loadingProjects.value = false; }
}
async function enterStudio(project: Project, targetSection = "assets") {
  if (project.id) { await router.push(`/studio/project/${project.id}/${targetSection}`); return; }
  await router.push("/legacy/workspace");
}
async function startCreate(kind: StudioKind, creationMode = kind === "comic" ? "comicScript" : "scriptCreation", brief = "", directory = selectedProjectDirectory.value) {
  const path = directory || await picker.value?.chooseDirectory();
  if (!path) return;
  try {
    const { directory: normalizedDirectory, empty } = await useWorkspaceFiles(path).list();
    selectedProjectDirectory.value = normalizedDirectory;
    if (!empty) { await enterStudio(await enterStudioProject(normalizedDirectory)); return; }
    pendingCreate.value = {
      directory: normalizedDirectory,
      suggestedName: normalizedDirectory.split(/[\\/]/).filter(Boolean).at(-1) || "SoloDrama",
      studioKind: kind,
      creationMode,
      creationBrief: brief,
      draftContext: homeDraftContext.value,
      ...(kind === "shortDrama" && creationMode === "ecommerce" ? { ecommerceEntry: homeEcommerceEntry.value } : {}),
      draft: { ...homeDraft },
    };
    setupVisible.value = true;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "无法打开项目目录"); }
}
async function confirmCreate(value: ProjectSetupValue) {
  const pending = pendingCreate.value;
  if (!pending) return;
  opening.value = true;
  try {
    await initializeStudioProject(pending.directory, { ...value, brief: pending.creationBrief.trim() || value.brief });
    const opened = await enterStudioProject(pending.directory, value.name);
    const files = useWorkspaceFiles(pending.directory);
    const attachments: AgentAttachment[] = [];
    if (creationFile.value) {
      const extension = creationFile.value.name.match(/\.[a-zA-Z0-9]{1,10}$/)?.[0].toLowerCase() || "";
      const fileName = creationFile.value.name.replace(/\.[^.]*$/, "").replace(/[^\w\u4e00-\u9fa5-]+/g, "_").slice(0, 60) || "剧本原稿";
      const path = `assets/${fileName}-${Date.now()}${extension}`;
      await files.write(path, creationFile.value, true);
      attachments.push({ name: creationFile.value.name, path, mimeType: creationFile.value.type || "application/octet-stream" });
    }
    const brief = pending.creationBrief.trim();
    const scene = pending.studioKind === "comic" ? "comic" : pending.creationMode === "ecommerce" ? "ecommerce" : pending.creationMode === "localization" ? "localization" : pending.creationMode === "canvas" ? "assets" : "script";
    const sceneContext = pending.studioKind === "comic"
      ? "当前项目是漫画工作室。请只使用 漫剧编剧台、章节、页面、画格、对白、旁白、拟声词和动态漫画流程，不要引导用户去创作短剧剧本。"
      : pending.creationMode === "ecommerce"
        ? "当前项目是短剧工作室的电商短剧场景。请围绕商品、卖点、角色、Hook、剧情反转和电商短剧制作流程执行，不要切换到普通小说改编或漫画技能。"
        : pending.creationMode === "localization"
          ? "当前项目是短剧工作室的一键出海场景。请围绕源语言、目标语言、翻译、配音和转绘配置执行，不要切换到普通剧本或漫画技能。"
          : pending.creationMode === "canvas"
            ? "当前项目是短剧工作室的画布场景。请围绕剧本节点、角色、场景、分镜和画布组织继续执行。"
            : "当前项目是短剧工作室。请使用剧本、分集、场次、镜头、分镜和 Take 的短剧工作流。";
    const request = [
      sceneContext,
      brief ? `用户创作想法：${brief}` : "",
      pending.draftContext ? `首页创作选项：${pending.draftContext}` : "",
      attachments.length ? `用户已上传素材：${attachments.map(item => item.name).join("、")}。请读取并确认内容后再开始创作。` : "",
    ].filter(Boolean).join("\n\n");
    const settings = await readSoloDramaProject(files);
    if (request) workspaceStore.pendingAgentMessage = {
      directory: pending.directory,
      prompt: request,
      attachments,
      model: settings?.generationModels?.text ? JSON.stringify([settings.generationModels.text.providerId, settings.generationModels.text.modelId]) : "",
      reasoningEffort: "",
      studioScene: scene,
    };
    setupVisible.value = false;
    pendingCreate.value = undefined;
    creationBrief.value = "";
    creationFile.value = undefined;
    selectedProjectDirectory.value = "";
    await enterStudio(opened, pending.studioKind === "comic" || pending.creationMode !== "canvas" ? "script" : "assets");
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "创建项目失败"); }
  finally { opening.value = false; }
}
async function renameProject(project: Project) {
  if (opening.value) return;
  try {
    const result = await ElMessageBox.prompt("输入新的项目名称", "重命名项目", { confirmButtonText: "保存", cancelButtonText: "取消", inputValue: project.name, inputPattern: /\S+/, inputErrorMessage: "项目名称不能为空" });
    const name = String(result.value).trim();
    if (!name || name === project.name) return;
    const files = useWorkspaceFiles(project.directory);
    const settings = await readSoloDramaProject(files);
    if (!settings) throw new Error("项目缺少 .solodrama/project.json，无法重命名");
    await files.writeJson(projectSettingsPath, { ...settings, name, updatedAt: new Date().toISOString() });
    workspaceStore.renameProject(project.directory, name);
    await workspaceStore.discoverProjects();
    ElMessage.success("项目已重命名");
  } catch (error) {
    if (error === "cancel" || error === "close") return;
    ElMessage.error(error instanceof Error ? error.message : "项目重命名失败");
  }
}
async function openProject(project: Project) {
  if (opening.value) return;
  opening.value = true;
  try { await enterStudio(await enterStudioProject(project.directory)); }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "打开项目失败"); }
  finally { opening.value = false; }
}
async function finishImport(result: { directory: string; name: string }) {
  const opened = await enterStudioProject(result.directory);
  workspaceStore.renameProject(opened.directory, result.name);
  await enterStudio(opened);
}
onMounted(async () => {
  await loadProjects();
  const kind = route.params.kind;
  if (kind === "shortDrama" || kind === "comic") await startCreate(kind);
});
</script>
<style scoped lang="scss">
.studioHome { display: grid; grid-template-columns: 228px minmax(0, 1fr); min-height: 100dvh; overflow: hidden; color: #f3f3f5; background: #0b0b0d; }
.studioSidebar { display: flex; min-height: 0; flex-direction: column; gap: 18px; padding: 18px 12px 14px; border-right: 1px solid #202024; background: #0c0c0e; }
.studioBrand { display: flex; align-items: center; gap: 10px; padding: 0 8px; .brandLogo { width: 34px; height: 34px; overflow: hidden; border-radius: 9px; object-fit: contain; } div { display: grid; gap: 1px; } strong { font-size: 15px; letter-spacing: -.02em; } span { color: #85858b; font-size: 9px; letter-spacing: .12em; } }
.personalSpace { display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 10px; border: 1px solid #29292f; border-radius: 8px; color: #d6d6da; background: #17171a; font-size: 11px; .spaceOrb { width: 9px; height: 9px; border-radius: 50%; background: linear-gradient(135deg, #8f6cff, #50bde9); } small { margin-left: auto; color: #77777d; font-size: 9px; } }
.studioNav, .sidebarSection { display: grid; gap: 3px; }.navItem, .sidebarSection button { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 9px; min-height: 38px; padding: 8px 10px; border: 0; border-radius: 8px; color: #b9b9bf; background: transparent; font: inherit; font-size: 12px; text-align: left; cursor: pointer; }.navItem:hover, .sidebarSection button:hover, .navItem.active { color: #fff; background: #202025; }.navItem.active { box-shadow: inset 0 0 0 1px #2e2e35; }.navItem b { color: #77777d; font-size: 9px; font-weight: 500; }.sidebarSection { margin-top: 8px; padding-top: 14px; border-top: 1px solid #202024; }.sidebarSection > span { padding: 0 10px 4px; color: #77777d; font-size: 9px; letter-spacing: .12em; }.sidebarSection button { grid-template-columns: 20px minmax(0, 1fr); }.sidebarFooter { display: flex; align-items: center; gap: 7px; margin-top: auto; padding: 10px; color: #77777d; font-size: 9px; }.statusDot { width: 6px; height: 6px; border-radius: 50%; background: #43c98b; }
.studioMain { min-width: 0; height: 100dvh; overflow: auto; padding: 20px clamp(20px, 4vw, 54px) 60px; background: radial-gradient(circle at 50% -18%, #16202b, transparent 34%), #0e0e10; }
.studioTopbar { display: flex; align-items: center; justify-content: space-between; gap: 18px; max-width: 1280px; margin: 0 auto; }.studioTopbar h1 { margin: 3px 0 0; font-size: 24px; letter-spacing: -.03em; }.eyebrow { color: #61b9ef; font-size: 9px; font-weight: 700; letter-spacing: .14em; }.topbarActions { display: flex; gap: 7px; }
.heroSection { max-width: 1100px; margin: 62px auto 0; }.heroHeading { text-align: center; }.heroHeading h2 { margin: 0; font-size: clamp(28px, 3.7vw, 44px); letter-spacing: -.045em; }.heroHeading p { margin: 10px 0 0; color: #85858b; font-size: 12px; }
.composerCard { max-width: 960px; margin: 32px auto 0; overflow: hidden; border: 1px solid #28282e; border-radius: 16px; background: #161619; box-shadow: 0 18px 60px #0005; }.composerTabs { display: flex; gap: 4px; padding: 9px 10px 0; }.composerTabs button { min-height: 30px; padding: 0 12px; border: 0; border-radius: 7px 7px 0 0; color: #85858b; background: transparent; font: inherit; font-size: 11px; cursor: pointer; }.composerTabs button.active { color: #fff; background: #202025; }.composerBody { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 18px; }.composerMark { display: grid; width: 58px; height: 58px; place-items: center; border-radius: 12px; color: #6ec1ee; background: linear-gradient(135deg, #273e4c, #19252c); }.composerMark.comic { color: #b3a0ff; background: linear-gradient(135deg, #352f4e, #24202f); }.composerCopy strong { font-size: 14px; }.composerCopy p { margin: 5px 0 0; color: #88888e; font-size: 11px; line-height: 1.6; }.startButton { display: flex; height: 42px; align-items: center; gap: 8px; padding: 0 15px; border: 0; border-radius: 9px; color: #111; background: #f3f3f5; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer; }.startButton:hover { background: #fff; }.composerActions { display: flex; align-items: center; gap: 4px; padding: 0 12px 12px; }.composerActions button { display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 9px; border: 1px solid #29292f; border-radius: 7px; color: #c2c2c7; background: #1c1c20; font: inherit; font-size: 10px; cursor: pointer; }.composerActions button:hover { color: #fff; border-color: #3a3a42; }.composerHint { margin-left: auto; color: #696970; font-size: 9px; }
.projectSection { max-width: 1280px; margin: 58px auto 0; }.sectionHeader { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }.sectionHeader h2 { margin: 0; font-size: 22px; }.sectionHeader p { margin: 5px 0 0; color: #77777d; font-size: 10px; }.filterPills { display: flex; gap: 4px; padding: 3px; border: 1px solid #242429; border-radius: 8px; background: #131316; }.filterPills button { min-height: 28px; padding: 0 10px; border: 0; border-radius: 6px; color: #8e8e94; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }.filterPills button.active { color: #fff; background: #26262b; }.projectGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 16px; }.projectCard { position: relative; overflow: hidden; padding: 0; border: 1px solid #242429; border-radius: 12px; color: inherit; background: #151518; text-align: left; cursor: pointer; transition: transform .16s, border-color .16s; }.projectCard.disabled { opacity: .55; cursor: wait; }.projectRename { position: absolute; top: 9px; right: 9px; min-height: 24px; padding: 0 8px; border: 1px solid #3b3b43; border-radius: 6px; color: #d8d8dc; background: #16161ae8; font: inherit; font-size: 9px; cursor: pointer; }.projectRename:hover { color: #111; background: #f0f0f2; }.projectCard:hover { transform: translateY(-2px); border-color: #3c3c44; }.projectCard :deep(.projectCover), .projectCard :deep(img) { width: 100%; height: 210px; object-fit: cover; }.projectInfo { display: grid; gap: 5px; padding: 12px 13px 14px; }.projectInfo .projectKind { color: #72bce6; font-size: 9px; }.projectInfo strong { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }.projectInfo small { color: #77777d; font-size: 9px; }.emptyState { display: grid; min-height: 320px; place-items: center; align-content: center; gap: 9px; padding: 32px; border: 1px dashed #303037; border-radius: 14px; color: #85858b; text-align: center; background: #121215; }.emptyState strong { color: #e5e5e8; font-size: 15px; }.emptyState p { max-width: 420px; margin: 0 0 8px; font-size: 11px; line-height: 1.7; }
@media (max-width: 900px) { .studioHome { grid-template-columns: 76px minmax(0, 1fr); }.studioBrand div, .personalSpace span:not(.spaceOrb), .personalSpace small, .navItem span, .navItem b, .sidebarSection > span, .sidebarSection button span, .sidebarFooter span:not(.statusDot) { display: none; }.studioBrand { justify-content: center; padding: 0; }.personalSpace { justify-content: center; padding: 0; }.navItem, .sidebarSection button { grid-template-columns: 1fr; justify-items: center; }.composerHint { display: none; } }
@media (max-width: 620px) { .studioHome { grid-template-columns: 1fr; }.studioSidebar { flex-direction: row; align-items: center; overflow-x: auto; padding: 9px 12px; border-right: 0; border-bottom: 1px solid #202024; }.studioNav, .sidebarSection { display: flex; }.sidebarSection { margin: 0; padding: 0; border: 0; }.sidebarFooter { display: none; }.studioMain { height: auto; min-height: calc(100dvh - 58px); padding: 16px 14px 44px; }.heroSection { margin-top: 34px; }.composerBody { grid-template-columns: 46px minmax(0, 1fr); }.composerMark { width: 44px; height: 44px; }.startButton { grid-column: 1 / -1; justify-content: center; }.composerActions { flex-wrap: wrap; }.topbarActions .el-button:first-child { display: none; }.sectionHeader { align-items: flex-start; flex-direction: column; } }
@media (prefers-reduced-motion: reduce) { .projectCard { transition: none; } }
/* Dreamina 风格首页：浅色画布、居中创作区、模式条与单一主输入。 */
.studioHome.lightHome { color: #1f2024; background: #f5f7fb; }
.lightHome .studioSidebar { border-color: #e8eaf0; background: #fbfcfe; }
.lightHome .studioBrand span, .lightHome .personalSpace small, .lightHome .sidebarSection > span, .lightHome .sidebarFooter, .lightHome .navItem b { color: #8b8f9a; }
.lightHome .personalSpace { border-color: #e6e8ee; color: #4e5159; background: #fff; }
.lightHome .navItem, .lightHome .sidebarSection button { color: #555962; }
.lightHome .navItem:hover, .lightHome .sidebarSection button:hover, .lightHome .navItem.active { color: #111318; background: #eef1f5; }
.lightHome .navItem.active { box-shadow: inset 0 0 0 1px #dde2e9; }
.lightHome .sidebarSection { border-color: #e8eaf0; }
.lightHome .studioMain { background: radial-gradient(circle at 50% -24%, #fff 0, #f5f7fb 44%, #f1f4f9 100%); }
.lightHome .studioTopbar h1 { color: #15171b; font-size: 20px; }
.lightHome .eyebrow { color: #7c828d; }
.lightHome .topbarActions .el-button { border-color: #dfe3ea; color: #4d515a; background: #fff; }
.lightHome .homeHero { max-width: 1160px; margin-top: 52px; }
.lightHome .heroHeading h2 { color: #111217; font-size: clamp(30px, 3.6vw, 42px); font-weight: 760; letter-spacing: -.055em; }
.lightHome .heroHeading p { color: #8a8e98; font-size: 12px; }
.homeStudioSwitch { display: flex; justify-content: center; gap: 4px; margin-top: 22px; }
.homeStudioSwitch button { display: inline-flex; min-height: 32px; align-items: center; gap: 6px; padding: 0 13px; border: 0; border-radius: 8px; color: #858993; background: transparent; font: inherit; font-size: 11px; cursor: pointer; }
.homeStudioSwitch button.active { color: #16181d; background: #e9edf3; box-shadow: inset 0 0 0 1px #dce1e8; }
.homeModeBar { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 4px; margin-top: 22px; padding: 5px; border: 1px solid #e7e9ee; border-radius: 14px; background: #eceff4; }
.homeModeBar button { position: relative; display: flex; min-height: 40px; align-items: center; justify-content: center; gap: 7px; border: 0; border-radius: 10px; color: #777b85; background: transparent; font: inherit; font-size: 11px; cursor: pointer; transition: background .16s, color .16s, box-shadow .16s; }
.homeModeBar button:hover { color: #2e3138; background: #f4f6f9; }
.homeModeBar button.active { color: #111318; background: #fff; box-shadow: 0 3px 12px rgb(20 28 42 / 8%), inset 0 0 0 1px #e3e7ed; }
.homeModeBar button b { padding: 2px 4px; border-radius: 4px; color: #4e8fdc; background: #e9f3ff; font-size: 8px; font-weight: 650; }
.homeComposer { margin: 22px auto 0; overflow: hidden; border: 1px solid #e8ebf0; border-radius: 22px; background: #fff; box-shadow: 0 16px 42px rgb(39 52 78 / 7%); }
.ecommerceEntryCards { display: flex; gap: 10px; padding: 18px 18px 4px; }
.ecommerceEntryCards button { position: relative; display: grid; width: 92px; height: 82px; place-items: center; border: 1px solid #edf0f4; border-radius: 12px; color: #2f3238; background: #f7f8fa; cursor: pointer; }
.ecommerceEntryCards button:hover { border-color: #cdd9e8; background: #f2f6fb; }
.entryBadge { position: absolute; top: 8px; left: 8px; padding: 3px 6px; border-radius: 5px; color: #fff; background: #25262b; font-size: 9px; }
.homeDropZone { display: flex; min-height: 230px; flex-direction: column; gap: 12px; margin: 16px; padding: 20px 22px 16px; border: 1px dashed #dfe3e9; border-radius: 16px; background: #fcfcfd; transition: border-color .16s, background .16s; }
.homeDropZone:focus-within { border-color: #b9cde1; background: #fff; }
.dropZoneIntro { display: flex; align-items: center; gap: 11px; }
.dropZoneIntro > div:last-child { display: grid; gap: 4px; min-width: 0; }
.dropZoneIntro strong { color: #4f535c; font-size: 12px; font-weight: 600; }
.dropZoneIntro small { color: #969aa4; font-size: 10px; line-height: 1.55; }
.dropIllustration { position: relative; display: grid; width: 42px; height: 40px; flex: 0 0 auto; place-items: center; border: 1px solid #e1e5eb; border-radius: 10px; color: #7f8895; background: #fff; box-shadow: 0 4px 12px rgb(33 42 58 / 5%); }
.dropIllustration span { position: absolute; top: -5px; right: -5px; display: grid; width: 17px; height: 17px; place-items: center; border-radius: 50%; color: #6c7078; background: #eef1f5; font-size: 12px; }
.dropActions { display: flex; gap: 8px; }
.dropActions button { min-height: 30px; padding: 0 12px; border: 1px solid #e5e9ef; border-radius: 8px; color: #4c515a; background: #fff; font: inherit; font-size: 10px; cursor: pointer; }
.dropActions button:hover { border-color: #cfdae7; color: #25282e; background: #f4f7fa; }
.homeDropZone textarea { width: 100%; min-height: 122px; flex: 1; box-sizing: border-box; resize: vertical; padding: 2px 1px; border: 0; outline: none; color: #1b1d22; background: transparent; font: inherit; font-size: 13px; line-height: 1.8; }
.dropZoneFooter { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.characterCount { color: #a1a5ae; font-size: 9px; white-space: nowrap; }
.creationFile { display: inline-flex; max-width: 100%; align-items: center; gap: 7px; margin-bottom: 12px; padding: 7px 9px; border: 1px solid #e4e8ee; border-radius: 8px; color: #4d5561; background: #fff; font-size: 11px; }
.creationFile span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.creationFile button { display: inline-flex; min-height: 22px; align-items: center; gap: 2px; padding: 0 5px; border: 0; border-radius: 5px; color: #7d828b; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }
.creationFile button:hover { color: #c44545; background: #fff1f1; }
.homeDropZone.scriptDropZone { display: grid; grid-template-columns: 205px minmax(0, 1fr); grid-template-rows: auto minmax(120px, 1fr) auto; column-gap: 20px; }
.homeDropZone.scriptDropZone .uploadIntro { grid-column: 1; grid-row: 1 / 4; display: flex; min-height: 180px; flex-direction: column; justify-content: center; gap: 12px; padding: 18px; border: 1px dashed #d8dde5; border-radius: 13px; color: inherit; background: #fff; text-align: center; cursor: pointer; }
.homeDropZone.scriptDropZone .uploadIntro:hover { border-color: #b9cee2; background: #f8fbfe; }
.homeDropZone.scriptDropZone .uploadIntro > div:last-child { display: grid; gap: 6px; }
.homeDropZone.scriptDropZone .creationFile { grid-column: 2; grid-row: 1; }
.homeDropZone.scriptDropZone textarea { grid-column: 2; grid-row: 2; min-height: 122px; padding-top: 2px; }
.homeDropZone.scriptDropZone:not(.hasCreationFile) textarea { grid-row: 1 / 3; }
.homeDropZone.scriptDropZone .dropZoneFooter { grid-column: 2; grid-row: 3; }
.homeDropZone.ecommerceDropZone { border-color: #dbe4ee; background: linear-gradient(135deg, #fbfcfe, #f7fafc); }
.homeDropZone.comicDropZone { border-color: #e2e5ee; background: linear-gradient(135deg, #fcfcfe, #f8f8fb); }.creatorOptionsPanel { display: grid; max-height: 330px; gap: 12px; overflow: auto; margin: 0 16px 14px; padding: 14px; border: 1px solid #e6e9ef; border-radius: 12px; background: #f8f9fb; }.creatorOptionsPanel > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.creatorOptionsPanel > header strong { color: #343840; font-size: 12px; }.creatorOptionsPanel > header button { display: grid; width: 24px; height: 24px; place-items: center; border: 0; border-radius: 6px; color: #7e838c; background: transparent; cursor: pointer; }.creatorOptionsPanel > header button:hover { color: #22252b; background: #eceff3; }.creatorOptionList { display: grid; gap: 6px; }.creatorOptionList > button { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 10px 12px; border: 1px solid #e5e8ee; border-radius: 9px; color: #3c4048; background: #fff; text-align: left; cursor: pointer; }.creatorOptionList > button:hover, .creatorOptionList > button.active { border-color: #b8cce0; background: #f2f7fc; }.creatorOptionList > button span { display: grid; gap: 3px; min-width: 0; }.creatorOptionList > button strong { font-size: 11px; }.creatorOptionList > button small { overflow: hidden; color: #8b9099; font-size: 10px; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }.creatorOptionList > button b { flex: 0 0 auto; color: #8397ac; font-size: 9px; font-weight: 500; }.creatorOptionGroups { display: grid; gap: 13px; }.creatorOptionGroups > section { display: grid; gap: 7px; }.creatorOptionGroups > section > strong { color: #6f747e; font-size: 10px; }.creatorChipGrid { display: flex; flex-wrap: wrap; gap: 6px; }.creatorChipGrid > button { min-height: 30px; padding: 0 10px; border: 1px solid #e1e5eb; border-radius: 8px; color: #5c626c; background: #fff; font: inherit; font-size: 10px; cursor: pointer; }.creatorChipGrid > button:hover, .creatorChipGrid > button.active { border-color: #b5c9dc; color: #1e2933; background: #edf5fc; }.creatorChipGrid > button span { margin-right: 5px; color: #8a9aac; font-size: 8px; }.creatorOptionEmpty { margin: 0; padding: 16px; color: #959aa3; font-size: 10px; text-align: center; }.homeComposerRight { display: flex; align-items: center; gap: 8px; }.homeLocationButton { display: inline-flex; max-width: 210px; min-height: 30px; align-items: center; gap: 5px; padding: 0 9px; border: 1px solid #e2e6ec; border-radius: 8px; color: #737983; background: #fff; font: inherit; font-size: 9px; cursor: pointer; }.homeLocationButton:hover { border-color: #bccbda; color: #343941; background: #f6f9fc; }.homeLocationButton span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.homeDraftSummary { display: flex; align-items: center; gap: 6px; margin: 0 16px 9px; padding: 7px 9px; border-radius: 7px; color: #6f7c8b; background: #f3f6f9; font-size: 9px; line-height: 1.5; }.homeDraftSummary span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.homeComposerFooter { display: flex; min-height: 58px; align-items: center; justify-content: space-between; gap: 12px; padding: 0 16px 10px; }
.homeComposerTools { display: flex; flex-wrap: wrap; gap: 4px; }
.homeComposerTools button { display: inline-flex; min-height: 28px; align-items: center; gap: 5px; padding: 0 8px; border: 0; border-radius: 7px; color: #70757f; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }
.homeComposerTools button:hover { color: #25282e; background: #f1f4f7; }
.homeSendButton { display: grid; width: 38px; height: 38px; flex: 0 0 auto; place-items: center; border: 0; border-radius: 50%; color: #fff; background: #202226; cursor: pointer; }
.homeSendButton:hover { background: #000; }.homeSendButton:disabled { opacity: .45; cursor: wait; }
.homeSecondaryActions { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 12px; color: #9a9ea7; font-size: 10px; }
.homeSecondaryActions button { display: inline-flex; align-items: center; gap: 5px; border: 0; color: #666b75; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }
.lightHome .projectSection { margin-top: 54px; }
.lightHome .sectionHeader h2 { color: #191b20; }.lightHome .sectionHeader p { color: #8c9099; }
.lightHome .filterPills { border-color: #e4e7ec; background: #eceff3; }.lightHome .filterPills button { color: #767b85; }.lightHome .filterPills button.active { color: #15171b; background: #fff; box-shadow: 0 1px 4px rgb(30 40 60 / 6%); }
.lightHome .projectCard { border-color: #e7e9ee; color: #1d2025; background: #fff; box-shadow: 0 5px 16px rgb(31 43 64 / 4%); }
.lightHome .projectCard:hover { border-color: #cfd8e5; box-shadow: 0 10px 24px rgb(31 43 64 / 8%); }
.lightHome .projectInfo .projectKind { color: #5f8fc6; }.lightHome .projectInfo small { color: #9296a0; }
.lightHome .projectRename { border-color: #dfe3e9; color: #5f646d; background: #ffffffe8; }.lightHome .projectRename:hover { color: #fff; background: #202226; }
.lightHome .emptyState { border-color: #dfe3e9; color: #858a94; background: #fff; }.lightHome .emptyState strong { color: #25282e; }
.lightHome .railButton, .lightHome .railLogo { color: #6c717b; }
.homeModeBar button:focus-visible, .homeComposerTools button:focus-visible, .homeSendButton:focus-visible, .homeStudioSwitch button:focus-visible { outline: 2px solid #7f9fc7; outline-offset: 2px; }
/* 首页创作区可读性：提高正文、控件和辅助信息的基础字号，避免长时间创作时阅读疲劳。 */
:global(.creatorToolOverlay) { background-color: rgb(18 25 37 / 28%); backdrop-filter: blur(2px); }
:global(.creatorToolDialog) {
  overflow: hidden;
  border: 1px solid #e4e8ee;
  border-radius: 18px;
  color: #20242a;
  background: #fff !important;
  box-shadow: 0 24px 80px rgb(24 34 52 / 18%);
  --el-dialog-bg-color: #fff;
  --el-bg-color: #fff;
  --el-bg-color-overlay: #fff;
  --el-fill-color-lighter: #f5f7fa;
  --el-text-color-primary: #20242a;
  --el-text-color-regular: #515862;
  --el-border-color-lighter: #e8ebf0;
}
:global(.creatorToolDialog .el-dialog__header) { margin: 0; padding: 20px 22px 14px; border-bottom: 1px solid #edf0f4; }
:global(.creatorToolDialog .el-dialog__title) { color: #1d2025; font-size: 18px; font-weight: 650; letter-spacing: -.02em; }
:global(.creatorToolDialog .el-dialog__headerbtn .el-dialog__close) { color: #7f8792; }
:global(.creatorToolDialog .el-dialog__body) { padding: 16px 22px 10px; }
:global(.creatorToolDialog .el-dialog__footer) { padding: 13px 22px 18px; border-top: 1px solid #edf0f4; }
.lightHome .heroHeading p { font-size: 14px; line-height: 1.6; }
.homeStudioSwitch button { min-height: 36px; padding: 0 15px; font-size: 13px; }
.homeModeBar button { min-height: 44px; font-size: 13px; }
.homeModeBar button b { font-size: 10px; }
.dropZoneIntro strong { font-size: 14px; }
.dropZoneIntro small { font-size: 12px; }
.dropActions button { min-height: 34px; padding: 0 14px; font-size: 12px; }
.homeDropZone textarea { font-size: 15px; line-height: 1.75; }
.characterCount { font-size: 11px; }
.creationFile { font-size: 12px; }
.creatorOptionsPanel > header strong { font-size: 14px; }
.creatorOptionList > button strong { font-size: 13px; }
.creatorOptionList > button small { font-size: 11.5px; }
.creatorOptionList > button b, .creatorOptionGroups > section > strong { font-size: 11px; }
.creatorChipGrid > button { min-height: 34px; padding: 0 12px; font-size: 12px; }
.creatorChipGrid > button span { font-size: 10px; }
.creatorOptionEmpty { font-size: 12px; }
.homeComposerTools button { min-height: 34px; padding: 0 10px; font-size: 12px; }
.homeLocationButton { max-width: 230px; min-height: 34px; font-size: 11px; }
.homeDraftSummary { padding: 9px 10px; font-size: 11px; line-height: 1.6; }
.homeSecondaryActions, .homeSecondaryActions button { font-size: 12px; }
.creatorToolContent { display: grid; max-height: min(62vh, 640px); gap: 14px; overflow: auto; padding-right: 4px; }
.creatorToolIntro { margin: 0; padding: 10px 12px; border-radius: 9px; color: #6f7680; background: #f5f7fa; font-size: 12px; line-height: 1.65; }
.creatorToolFooter { display: flex; align-items: center; justify-content: space-between; gap: 14px; color: #7d838d; font-size: 12px; }
.creatorToolFooter > div { display: flex; gap: 8px; }
.creatorToolFooter :deep(.el-button) { min-height: 34px; border-color: #dde3eb; color: #515862; background: #fff; }
.creatorToolFooter :deep(.el-button--primary) { border-color: #202226; color: #fff; background: #202226; }
.styleChipGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.styleChipGrid > button { position: relative; display: grid; min-height: 128px; grid-template-columns: 132px minmax(0, 1fr); align-items: center; gap: 12px; padding: 10px; text-align: left; }
.stylePreview { position: relative; display: block; width: 132px; height: 96px; margin: 0; overflow: hidden; border-radius: 10px; color: inherit; background: linear-gradient(150deg, var(--stylePreviewStart), var(--stylePreviewMid) 62%, var(--stylePreviewAccent)); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 24%); font-size: inherit; }
.stylePreview::before { content: ""; position: absolute; right: 16px; bottom: -12px; width: 58px; height: 84px; border-radius: 50% 50% 18px 18px; background: rgb(255 255 255 / 28%); transform: rotate(12deg); }
.stylePreview::after { content: ""; position: absolute; left: -18px; bottom: 12px; width: 92px; height: 32px; border-radius: 50%; background: rgb(0 0 0 / 23%); transform: rotate(-9deg); }
.stylePreview.hasPreviewImage::before, .stylePreview.hasPreviewImage::after { display: none; }
.stylePreviewImage { display: block; width: 100%; height: 100%; object-fit: cover; }
.stylePreview[data-group="realistic"]::before { border-radius: 48% 48% 12% 12%; background: rgb(22 25 31 / 35%); }
.stylePreview[data-group="3d-special"]::before { right: 22px; bottom: 16px; width: 58px; height: 58px; border-radius: 50%; background: radial-gradient(circle at 35% 28%, #fff, rgb(255 255 255 / 22%) 35%, rgb(0 0 0 / 22%)); }
.stylePreview[data-group="2d"]::before { right: 10px; bottom: -16px; width: 92px; height: 60px; border-radius: 70% 30% 0 0; background: rgb(255 255 255 / 35%); transform: rotate(0); }
.styleOptionCopy { display: grid; min-width: 0; gap: 5px; margin: 0; color: inherit; font-size: inherit; }
.styleOptionCopy small { color: #8792a1; font-size: 10px; }
.styleOptionCopy strong { color: #30343b; font-size: 14px; }
.styleOptionCopy em { display: -webkit-box; overflow: hidden; color: #7d858f; font-size: 11px; font-style: normal; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.styleSelectedMark { position: absolute; top: 10px; right: 10px; padding: 3px 7px; border-radius: 999px; color: #3272b7; background: #e9f3ff; font-size: 10px; font-weight: 600; }
.chipSelectedMark { margin-left: 5px; padding: 1px 5px; border-radius: 999px; color: #2670ba; background: #e8f3ff; font-size: 9px; font-weight: 600; }
.topicFrameworkPreview { display: grid; gap: 5px; padding: 12px 14px; border: 1px solid #dce7f2; border-radius: 10px; color: #4e5b68; background: #f3f8fd; }
.topicFrameworkPreview strong { color: #255f91; font-size: 13px; }
.topicFrameworkPreview p, .topicFrameworkPreview small { margin: 0; font-size: 11px; line-height: 1.6; }
.topicFrameworkPreview small { color: #75818e; }
.ratioChipGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.ratioChipGrid > button { display: flex; min-height: 52px; align-items: center; justify-content: center; gap: 9px; }
.ratioPreview { display: inline-block; flex: 0 0 auto; border: 1px solid currentColor; border-radius: 2px; }
.sectionHeader p { font-size: 12px; }
.filterPills button { min-height: 32px; padding: 0 12px; font-size: 12px; }
.projectRename { font-size: 11px; }
.projectInfo .projectKind { font-size: 11px; }
.projectInfo strong { font-size: 15px; }
.projectInfo small { font-size: 11px; }
.emptyState p { font-size: 13px; }
@media (max-width: 760px) { .homeModeBar { grid-template-columns: repeat(2, minmax(0, 1fr)); }.homeDropZone.scriptDropZone { grid-template-columns: 1fr; grid-template-rows: auto; }.homeDropZone.scriptDropZone .uploadIntro, .homeDropZone.scriptDropZone .creationFile, .homeDropZone.scriptDropZone textarea, .homeDropZone.scriptDropZone .dropZoneFooter { grid-column: 1; grid-row: auto; }.homeDropZone.scriptDropZone .uploadIntro { min-height: 110px; }.homeComposerTools { gap: 0; }.lightHome .homeHero { margin-top: 28px; }.homeSecondaryActions span { display: none; }.styleChipGrid, .ratioChipGrid { grid-template-columns: 1fr; }.creatorToolFooter { align-items: flex-start; flex-direction: column; }.creatorToolFooter > div { width: 100%; justify-content: flex-end; } }
</style>
