<template>
  <section class="reviewPackagePanel" v-loading="loading">
    <header class="packageHeader">
      <div>
        <p class="eyebrow">SHORT DRAMA REVIEW PACKAGE</p>
        <h2>短剧提审包</h2>
        <p>查看已准备的剧壳、权利声明、AI 创作记录和原始资料；权利声明与剧名确认书可直接编辑并重新生成 Word 文件。</p>
      </div>
      <div class="packagePath">
        <el-switch v-model="preparationEnabled" activeText="已启动" inactiveText="未启动" :loading="preparing" @change="togglePreparation" />
        <el-input v-model="packageDirectory" placeholder="提审包工作区相对路径" />
        <el-button :loading="loading" @click="load">读取</el-button>
      </div>
    </header>

    <el-empty v-if="!manifest && !loading" :description="error || '当前路径还没有提审包，可直接启动准备工作'" :imageSize="72">
      <el-button type="primary" :loading="preparing" @click="startPreparation(true)">启动提审包准备</el-button>
      <el-button @click="load">重新检查</el-button>
    </el-empty>

    <template v-else-if="manifest">
      <section class="summaryGrid">
        <article><span>剧名</span><strong>{{ form.title || manifest.title }}</strong></article>
        <article><span>平台</span><strong>{{ manifest.platformLabel || manifest.platform || '未记录' }}</strong></article>
        <article><span>AI 创作记录</span><strong>{{ manifest.aiCreation?.count ?? 0 }} 张</strong></article>
        <article><span>原始资料</span><strong>{{ manifest.rawMaterials?.files?.length ?? 0 }} 个</strong></article>
        <article><span>材料校验</span><strong>{{ manifest.requirements?.ready ? '通过' : '待补齐' }}</strong></article>
      </section>

      <section class="moduleGrid">
        <article v-for="module in packageModules" :key="module.id" class="moduleCard">
          <div><strong>{{ module.label }}</strong><el-tag size="small" :type="module.status === 'ready' ? 'success' : 'warning'">{{ module.status === 'ready' ? '已准备' : '待准备' }}</el-tag></div>
          <p>{{ moduleDescription(module.id) }}</p>
          <div class="moduleActions"><el-button size="small" @click="scrollToModule(module.id)">查看/编辑</el-button><el-button size="small" type="primary" plain :loading="preparing" @click="startPreparation(true)">生成/刷新</el-button></div>
        </article>
      </section>

      <div class="packageGrid">
        <section class="contentColumn">
          <article class="packageCard coverCard">
            <div class="cardTitle"><strong>剧壳</strong><span>{{ manifest.cover?.width }}×{{ manifest.cover?.height }}</span></div>
            <div class="coverPreview"><img v-if="coverUrl" :src="coverUrl" alt="短剧提审封面" /><span v-else>暂无封面预览</span></div>
            <code>{{ manifest.cover?.path || '未记录' }}</code>
          </article>

          <article class="packageCard">
            <div class="cardTitle"><strong>AI 创作记录</strong><span>{{ manifest.aiCreation?.screenshots?.length ?? 0 }} 张</span></div>
            <div class="fileList">
              <div v-for="(item, index) in manifest.aiCreation?.screenshots ?? []" :key="`${item.path}-${index}`" class="fileRow"><b>{{ index + 1 }}</b><span>{{ item.title }}</span><code>{{ item.path }}</code></div>
              <el-empty v-if="!manifest.aiCreation?.screenshots?.length" description="暂无 AI 创作记录截图" :imageSize="48" />
            </div>
          </article>

          <article class="packageCard">
            <div class="cardTitle"><strong>原始资料</strong><span>{{ manifest.rawMaterials?.files?.length ?? 0 }} 个</span></div>
            <div class="fileList">
              <div v-for="item in manifest.rawMaterials?.files ?? []" :key="item.path" class="fileRow"><b>{{ item.kind }}</b><span>{{ item.name }}</span><code>{{ item.path || `${item.sourceType || "Production"} · ${item.sourceId || "未记录"}` }}</code></div>
              <el-empty v-if="!manifest.rawMaterials?.files?.length" description="暂无原始资料" :imageSize="48" />
            </div>
          </article>
        </section>

        <section class="editorColumn">
          <article class="packageCard">
            <div class="cardTitle"><strong>提审基础信息</strong><el-button type="primary" :loading="saving" @click="save">保存并更新文档</el-button></div>
            <el-form labelPosition="top" class="infoForm">
              <el-form-item label="剧名"><el-input v-model="form.title" maxlength="200" /></el-form-item>
              <el-form-item label="甲方／发行方"><el-input v-model="form.licenseeName" maxlength="500" /></el-form-item>
              <el-form-item label="乙方／承制方"><el-input v-model="form.licensorName" maxlength="500" /></el-form-item>
              <el-form-item label="合同名称"><el-input v-model="form.contractName" maxlength="500" /></el-form-item>
              <el-form-item label="确认日期"><el-input v-model="form.statementDate" maxlength="100" /></el-form-item>
            </el-form>
          </article>

          <article class="packageCard editorCard">
            <div class="cardTitle"><strong>权利声明</strong><span>{{ manifest.rights?.status === 'provided' ? '用户提供文件；编辑稿另存' : '未签章模板' }}</span></div>
            <el-input v-model="rightsMarkdown" type="textarea" :rows="18" maxlength="200000" />
            <small>保存后会更新 `02-权利声明/权利声明.md` 和可编辑 Word 文件。</small>
          </article>

          <article class="packageCard editorCard">
            <div class="cardTitle"><strong>剧名确认书</strong><span>未签章模板</span></div>
            <el-input v-model="titleMarkdown" type="textarea" :rows="14" maxlength="200000" />
            <small>保存后会更新 `01-剧壳/剧名确认书.md` 和 `剧名确认书（未签章）.docx`。</small>
          </article>
        </section>
      </div>
    </template>
  </section>
</template>
<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import http from "@/lib/http";
import useWorkspaceFiles from "@/lib/workspaceFiles";

type ReviewPackageManifest = {
  title?: string;
  platform?: string;
  platformLabel?: string;
  cover?: { path?: string; width?: number; height?: number };
  rights?: { status?: string; path?: string; editablePath?: string; editableDocxPath?: string };
  titleConfirmation?: { path?: string; editablePath?: string };
  aiCreation?: { count?: number; screenshots?: Array<{ title: string; path: string }> };
  rawMaterials?: { files?: Array<{ name: string; kind: string; path?: string; sourceType?: string; sourceId?: string }> };
  preparationStarted?: boolean;
  requirements?: { ready?: boolean; missing?: string[] };
  modules?: Array<{ id: string; label: string; status: string; editable?: boolean }>;
};
type ReviewPackageResponse = { packageDirectory: string; manifest: ReviewPackageManifest | null; editable?: Record<string, unknown> | null };
const props = defineProps<{ directory: string; documentName: string }>();
const files = useWorkspaceFiles(() => props.directory);
const packageDirectory = ref("09-发行/短剧提审包");
const loading = ref(false);
const saving = ref(false);
const preparing = ref(false);
const preparationEnabled = ref(false);
const error = ref("");
const manifest = ref<ReviewPackageManifest | null>(null);
const coverUrl = ref("");
const rightsMarkdown = ref("");
const titleMarkdown = ref("");
const form = reactive({ title: "", licenseeName: "", licensorName: "", contractName: "", statementDate: "" });
const packageModules = computed(() => manifest.value?.modules?.length ? manifest.value.modules : [
  { id: "cover", label: "剧壳与剧名", status: manifest.value?.cover?.path ? "ready" : "draft" },
  { id: "rights", label: "权利声明", status: manifest.value?.rights?.path ? "ready" : "draft" },
  { id: "aiCreation", label: "AI 创作记录", status: (manifest.value?.aiCreation?.count ?? 0) >= 4 ? "ready" : "draft" },
  { id: "rawMaterials", label: "原始资料", status: manifest.value?.rawMaterials?.files?.length ? "ready" : "draft" },
  { id: "platform", label: "平台材料", status: manifest.value?.requirements?.ready ? "ready" : "draft" },
]);
function moduleDescription(id: string) {
  return ({ cover: "剧名确认书、剧壳封面与基础信息", rights: "未签章模板或用户提供的签章文件，可在线编辑", aiCreation: "真实工作台创作截图，至少 4 张，不生成伪造截图", rawMaterials: "从 Production 索引剧本、角色、场景、道具和成片素材", platform: "按平台要求检查缺项并生成可提交材料" } as Record<string, string>)[id] ?? "提审资料模块";
}
function scrollToModule(id: string) {
  const selector = id === "cover" ? ".coverCard" : id === "rights" || id === "platform" ? ".editorColumn" : ".contentColumn";
  document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function startPreparation(enabled = true) {
  if (!props.directory || preparing.value) return;
  preparing.value = true;
  try {
    const result = await http<ReviewPackageResponse>({ method: "POST", url: "/api/production/reviewPackage/prepare", data: { directory: props.directory, packageDirectory: packageDirectory.value, title: form.title || props.documentName, enabled }, timeout: 60000 });
    preparationEnabled.value = Boolean(result.manifest?.preparationStarted);
    await load();
    ElMessage.success(enabled ? "提审包工作区已准备并刷新资料索引" : "提审包准备已暂停，已有文件保留");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "提审包准备失败"); }
  finally { preparing.value = false; }
}
function togglePreparation(value: string | number | boolean) {
  void startPreparation(Boolean(value));
}

function defaultRightsMarkdown() {
  return `# 权利声明\n\n- 项目：${form.title || props.documentName}\n- 剧名：《${form.title || props.documentName}》\n- 甲方／发行方：${form.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${form.licensorName || "【承制方名称】"}\n\n请在此直接编辑权利声明正文。未签章版本不构成已签署或已盖章文件。\n`;
}
function defaultTitleMarkdown() {
  return `# 剧名确认书\n\n- 项目名称：${props.documentName}\n- 确认剧名：《${form.title || props.documentName}》\n- 甲方／发行方：${form.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${form.licensorName || "【承制方名称】"}\n\n双方确认上述剧名为本项目用于提审及上线申报的剧名。\n\n（甲方签章）（乙方签章）\n`;
}
async function readOptionalText(path?: string) {
  if (!path) return "";
  return files.readText(path).catch(() => "");
}
async function setCover(path?: string) {
  if (coverUrl.value) URL.revokeObjectURL(coverUrl.value);
  coverUrl.value = "";
  if (!path) return;
  try {
    const bytes = await files.read(path);
    coverUrl.value = URL.createObjectURL(new Blob([bytes], { type: path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/png" }));
  } catch { coverUrl.value = ""; }
}
async function load() {
  if (!props.directory) return;
  loading.value = true;
  error.value = "";
  try {
    const result = await http<ReviewPackageResponse>({ method: "GET", url: "/api/production/reviewPackage/get", params: { directory: props.directory, packageDirectory: packageDirectory.value }, timeout: 30000 });
    manifest.value = result.manifest;
    if (!result.manifest) return;
    packageDirectory.value = result.packageDirectory;
    const editable = result.editable ?? {};
    form.title = String(editable.title || result.manifest.title || props.documentName);
    form.licenseeName = String(editable.licenseeName || "");
    form.licensorName = String(editable.licensorName || "");
    form.contractName = String(editable.contractName || "");
    form.statementDate = String(editable.statementDate || "");
    preparationEnabled.value = Boolean(result.manifest.preparationStarted);
    rightsMarkdown.value = await readOptionalText(result.manifest.rights?.editablePath) || defaultRightsMarkdown();
    titleMarkdown.value = await readOptionalText(result.manifest.titleConfirmation?.editablePath) || defaultTitleMarkdown();
    await setCover(result.manifest.cover?.path);
  } catch (cause) {
    manifest.value = null;
    error.value = cause instanceof Error ? cause.message : "读取提审包失败";
  } finally { loading.value = false; }
}
async function save() {
  if (!props.directory || !manifest.value) return;
  saving.value = true;
  try {
    const result = await http<ReviewPackageResponse>({ method: "PUT", url: "/api/production/reviewPackage/save", data: {
      directory: props.directory, packageDirectory: packageDirectory.value, ...form,
      rightsMarkdown: rightsMarkdown.value, titleMarkdown: titleMarkdown.value,
    }, timeout: 30000 });
    manifest.value = result.manifest;
    ElMessage.success("提审信息已保存，权利声明和剧名确认书已更新");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "保存提审信息失败"); }
  finally { saving.value = false; }
}
watch(() => props.directory, load, { immediate: true });
onScopeDispose(() => { if (coverUrl.value) URL.revokeObjectURL(coverUrl.value); });
</script><style scoped lang="scss">
.reviewPackagePanel { display: grid; gap: 16px; padding-bottom: 28px; }.packageHeader, .packageCard { border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }.packageHeader { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; padding: 18px 20px; }.packageHeader h2 { margin: 5px 0 6px; font-size: 23px; }.packageHeader p { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.7; }.eyebrow { color: var(--el-color-primary); font-size: 11px; letter-spacing: .14em; }.packagePath { display: flex; width: min(520px, 46vw); gap: 8px; }.summaryGrid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }.summaryGrid article { display: grid; gap: 5px; padding: 13px 15px; border-radius: 12px; background: var(--el-fill-color-lighter); }.summaryGrid span { color: var(--el-text-color-secondary); font-size: 12px; }.summaryGrid strong { overflow: hidden; font-size: 16px; text-overflow: ellipsis; white-space: nowrap; }.packageGrid { display: grid; grid-template-columns: minmax(360px, .9fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }.contentColumn, .editorColumn { display: grid; gap: 14px; }.packageCard { min-width: 0; padding: 15px; }.cardTitle { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }.cardTitle strong { font-size: 15px; }.cardTitle span, .cardTitle small { color: var(--el-text-color-secondary); font-size: 11px; }.coverPreview { display: grid; aspect-ratio: 3/4; max-height: 520px; place-items: center; overflow: hidden; border-radius: 10px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 22px 22px; }.coverPreview img { width: 100%; height: 100%; object-fit: contain; }.coverPreview span { color: var(--el-text-color-placeholder); }.packageCard > code { display: block; margin-top: 9px; overflow: hidden; color: var(--el-text-color-secondary); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.fileList { display: grid; max-height: 340px; overflow: auto; gap: 7px; }.fileRow { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 4px 8px; padding: 9px; border-radius: 8px; background: var(--el-fill-color-lighter); }.fileRow b { color: var(--el-color-primary); font-size: 11px; }.fileRow span { font-size: 13px; }.fileRow code { grid-column: 2; overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }.infoForm { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; }.editorCard small { display: block; margin-top: 7px; color: var(--el-text-color-secondary); font-size: 11px; }.editorCard :deep(.el-textarea__inner) { font: 13px/1.65 "Songti SC", "SimSun", serif; }.moduleGrid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }.moduleCard { display: grid; gap: 8px; min-width: 0; padding: 13px; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }.moduleCard > div:first-child { display: flex; align-items: center; justify-content: space-between; gap: 6px; }.moduleCard strong { font-size: 13px; }.moduleCard p { min-height: 34px; margin: 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.5; }.moduleActions { display: flex; gap: 5px; }.moduleActions .el-button { flex: 1; margin: 0; }.packagePath > .el-switch { flex: 0 0 auto; }@media (max-width: 1180px) { .moduleGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.packageHeader { align-items: flex-start; flex-direction: column; }.packagePath { width: 100%; }.summaryGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.packageGrid { grid-template-columns: 1fr; } }@media (max-width: 680px) { .summaryGrid, .infoForm { grid-template-columns: 1fr; }.packagePath { flex-direction: column; }.contentColumn, .editorColumn { gap: 10px; } }
</style>