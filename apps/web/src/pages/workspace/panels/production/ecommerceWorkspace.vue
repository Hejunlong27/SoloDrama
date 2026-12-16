<template>
  <section class="ecommerceWorkspace">
    <header class="workspaceHeader">
      <div>
        <span class="eyebrow">ECOMMERCE SHORT DRAMA</span>
        <h2>和短剧 Agent 一起做电商短剧</h2>
        <p>从复刻视频、商品或角色开始，直接描述剧情要求，再交给当前项目 Agent 形成可执行方案。</p>
      </div>
      <div class="headerActions">
        <span class="saveState">{{ taskSaved ? "已保存" : "有未保存修改" }}</span>
        <el-button :loading="saving" @click="saveTask">保存任务</el-button>
      </div>
    </header>

    <section class="creationCard">
      <div class="entryCards" aria-label="电商短剧入口">
        <button v-for="entry in entryOptions" :key="entry.value" type="button" :class="{ active: shortDrama.ecommerceEntry === entry.value }" @click="selectEntry(entry.value)">
          <span class="entryBadge">{{ entry.label }}</span>
          <component :is="entry.icon" :size="20" />
        </button>
      </div>

      <div class="promptBox">
        <textarea ref="promptInput" v-model="creativeText" aria-label="电商短剧创作要求" placeholder="例如：帮我写个 2 分钟左右的电商短剧，卖自带线充电宝，剧情紧凑、有反转，突出出门不用再带充电线。" @input="markDirty" @keydown.ctrl.enter.prevent="submitPrompt" @keydown.meta.enter.prevent="submitPrompt" />
        <div class="promptFooter">
          <div class="promptTools">
            <button type="button" @click="showSkillPanel = !showSkillPanel"><icon-wand :size="15" />技能</button>
            <button type="button" @click="insertCreativeTemplate"><icon-sparkles :size="15" />创意</button>
            <button type="button" @click="showHook = !showHook"><icon-flame :size="15" />Hook</button>
            <button type="button" @click="showStyle = !showStyle"><icon-photo :size="15" />风格</button>
            <button type="button" @click="showPreference = !showPreference"><icon-adjustments :size="15" />偏好</button>
          </div>
          <button class="sendButton" type="button" :disabled="generating || !confirmed || !modelKey || !creativeText.trim()" :aria-label="generating ? '正在生成方案' : '交给 Agent'" @click="submitPrompt">
            <icon-loader-2 v-if="generating" class="spin" :size="18" />
            <icon-arrow-up :size="18" v-else />
          </button>
        </div>
      </div>

      <div v-if="showSkillPanel" class="toolPanel">
        <el-form labelPosition="top">
          <div class="toolGrid">
            <el-form-item label="电商模板">
              <el-select v-model="ecommerce.template" filterable clearable placeholder="选择模板" @change="applyTemplate">
                <el-option v-for="item in shortDramaEcommerceTemplates" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
            <el-form-item label="Agent 模型">
              <el-select v-model="modelKey" filterable placeholder="选择语言模型">
                <el-option v-for="model in languageModels" :key="`${model.providerId}/${model.modelId}`" :label="`${model.providerLabel} / ${model.label}`" :value="`${model.providerId}\u001f${model.modelId}`" />
              </el-select>
            </el-form-item>
          </div>
          <el-form-item label="允许执行">
            <el-switch v-model="confirmed" active-text="允许所选语言模型生成电商短剧方案" />
          </el-form-item>
        </el-form>
      </div>

      <div v-if="showHook" class="toolPanel">
        <label class="fieldLabel" for="ecommerceHook">开场 Hook</label>
        <el-input id="ecommerceHook" v-model="ecommerce.hook" type="textarea" :rows="3" placeholder="开头三秒的冲突、问题、反常识或利益承诺" @input="markDirty" />
      </div>
      <div v-if="showStyle" class="toolPanel">
        <label class="fieldLabel" for="ecommerceStyle">画面与表演风格</label>
        <el-input id="ecommerceStyle" v-model="ecommerce.preference" type="textarea" :rows="3" placeholder="画面风格、表演节奏、镜头质感或平台表达偏好" @input="markDirty" />
      </div>
      <div v-if="showPreference" class="toolPanel">
        <div class="toolGrid">
          <div class="fieldBlock"><label class="fieldLabel" for="productName">商品</label><el-input id="productName" v-model="ecommerce.productName" placeholder="商品名称或品类" @input="markDirty" /></div>
          <div class="fieldBlock"><label class="fieldLabel" for="sellingPoints">核心卖点</label><el-input id="sellingPoints" v-model="ecommerce.sellingPoints" type="textarea" :rows="3" placeholder="材质、价格、场景和差异化能力" @input="markDirty" /></div>
        </div>
      </div>
    </section>

    <section class="resultGrid">
      <article class="previewCard">
        <header><span>方案预览</span><strong>{{ ecommerce.productName || entryLabel }}</strong></header>
        <div class="previewFlow">
          <div><span>01</span><section><strong>Hook</strong><p>{{ ecommerce.hook || "尚未填写开场钩子" }}</p></section></div>
          <div><span>02</span><section><strong>创作要求</strong><p>{{ ecommerce.creative || "尚未描述电商短剧创意" }}</p></section></div>
          <div><span>03</span><section><strong>商品转化</strong><p>{{ ecommerce.sellingPoints || "尚未填写核心卖点" }}</p></section></div>
        </div>
      </article>

      <article class="planCard">
        <header><div><span>AGENT RESULT</span><strong>执行方案</strong></div><el-button v-if="plan" text size="small" @click="copyPlan">复制</el-button></header>
        <pre v-if="plan">{{ plan }}</pre>
        <div v-else class="planEmpty"><icon-file-text :size="24" /><span>提交创作要求后，Agent 方案会显示在这里并保存到项目。</span></div>
        <footer><span>配置：<code>.solodrama/ecommerce.json</code></span><span>{{ entryLabel }} · {{ ecommerce.template || "自定义模板" }}</span></footer>
      </article>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import { IconAdjustments, IconArrowUp, IconFileText, IconFlame, IconLoader2, IconPhoto, IconShoppingBag, IconSparkles, IconUser, IconVideo, IconWand } from "@tabler/icons-vue";
import type { SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { shortDramaEcommerceTemplates } from "@solodrama/node-shared/studioCatalog";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import http from "@/lib/http";

type LanguageModel = { providerId: string; providerLabel: string; modelId: string; label: string };
const props = defineProps<{ directory: string; settings: SoloDramaProjectSettings; languageModels?: LanguageModel[] }>();
const emit = defineEmits<{ dirty: [] }>();
const files = useWorkspaceFiles(() => props.directory);
const saving = ref(false);
const generating = ref(false);
const taskSaved = ref(false);
const confirmed = ref(false);
const modelKey = ref("");
const plan = ref("");
const promptInput = ref<HTMLTextAreaElement>();
const showSkillPanel = ref(false);
const showHook = ref(false);
const showStyle = ref(false);
const showPreference = ref(false);
const shortDrama = computed(() => props.settings.shortDrama ??= { creationMode: "ecommerce", ecommerceEntry: "product" });
const ecommerce = computed(() => shortDrama.value.ecommerce ??= { template: "", productName: "", sellingPoints: "", hook: "", creative: "", preference: "" });
const creativeText = computed({
  get: () => ecommerce.value.creative ?? "",
  set: value => { ecommerce.value.creative = value; markDirty(); },
});
const entryOptions = [
  { value: "remakeVideo" as const, label: "复刻视频", icon: IconVideo },
  { value: "product" as const, label: "商品", icon: IconShoppingBag },
  { value: "character" as const, label: "角色", icon: IconUser },
];
const entryLabel = computed(() => entryOptions.find(item => item.value === (shortDrama.value.ecommerceEntry ?? "product"))?.label ?? "商品");

onMounted(() => {
  const configured = props.settings.generationModels?.text;
  const match = configured && props.languageModels?.find(model => model.providerId === configured.providerId && model.modelId === configured.modelId);
  const first = match ?? props.languageModels?.[0];
  if (first) modelKey.value = `${first.providerId}\u001f${first.modelId}`;
});

function markDirty() {
  taskSaved.value = false;
  emit("dirty");
}

function selectEntry(value: "remakeVideo" | "product" | "character") {
  shortDrama.value.ecommerceEntry = value;
  markDirty();
}

function applyTemplate(value: string) {
  if (value) ecommerce.value.productName ||= value.split("｜").at(-1) ?? value;
  markDirty();
}

function insertCreativeTemplate() {
  const example = "帮我写一个 2 分钟左右的电商短剧，剧情紧凑、有反转，先抛出使用痛点，再用真实场景展示商品能力，结尾自然落到购买理由。";
  if (!creativeText.value.trim()) creativeText.value = example;
  promptInput.value?.focus();
  markDirty();
}

async function submitPrompt() {
  if (!confirmed.value || !modelKey.value || !creativeText.value.trim()) {
    ElMessage.warning("请先填写创作要求并选择允许执行的 Agent 模型");
    return;
  }
  await saveTask();
  await generatePlan();
}

async function generatePlan() {
  const [providerId, modelId] = modelKey.value.split("\u001f");
  if (!providerId || !modelId) return;
  generating.value = true;
  try {
    const result = await http<{ path: string; content: string }>({
      method: "POST", url: "/api/studio/ecommerce/handoff",
      data: { directory: props.directory, providerId, modelId, confirmed: confirmed.value },
      timeout: 6 * 60_000,
    });
    plan.value = result.content;
    ElMessage.success(`Agent 方案已保存到 ${result.path}`);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "电商短剧 Agent 执行失败");
  } finally {
    generating.value = false;
  }
}

async function copyPlan() {
  await navigator.clipboard.writeText(plan.value);
  ElMessage.success("方案已复制");
}

async function saveTask() {
  saving.value = true;
  try {
    await files.writeJson(".solodrama/ecommerce.json", {
      schemaVersion: 1,
      kind: "shortDramaEcommerce",
      entry: shortDrama.value.ecommerceEntry ?? "product",
      ...ecommerce.value,
      updatedAt: Date.now(),
    });
    taskSaved.value = true;
    ElMessage.success("电商短剧任务已保存");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "电商短剧任务保存失败");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.ecommerceWorkspace { display: grid; gap: 16px; max-width: 1180px; margin: 0 auto; padding: 8px 0 30px; color: #1f2024; }
.workspaceHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 20px 4px 8px; }.workspaceHeader h2 { margin: 5px 0 0; font-size: 25px; letter-spacing: -.035em; }.workspaceHeader p { margin: 7px 0 0; color: #8a8e98; font-size: 12px; }.eyebrow { color: #6c88a8; font-size: 9px; font-weight: 800; letter-spacing: .14em; }.headerActions { display: flex; align-items: center; gap: 9px; }.saveState { color: #999da6; font-size: 10px; }
.creationCard { overflow: hidden; border: 1px solid #e5e8ee; border-radius: 20px; background: #fff; box-shadow: 0 14px 36px rgb(35 49 72 / 7%); }
.entryCards { display: flex; gap: 10px; padding: 18px 18px 6px; }.entryCards button { position: relative; display: grid; width: 92px; height: 82px; place-items: center; border: 1px solid #eceff3; border-radius: 12px; color: #3a3e46; background: #f7f8fa; cursor: pointer; }.entryCards button:hover, .entryCards button.active { border-color: #b8c9dd; color: #18212b; background: #f0f5fb; box-shadow: inset 0 0 0 1px #dce8f5; }.entryBadge { position: absolute; top: 8px; left: 8px; padding: 3px 6px; border-radius: 5px; color: #fff; background: #25262b; font-size: 9px; }
.promptBox { margin: 10px 16px 16px; border: 1px solid #e3e7ed; border-radius: 15px; background: #fcfcfd; }.promptBox:focus-within { border-color: #b8cbe0; box-shadow: 0 0 0 3px #e9f2fb; }.promptBox textarea { width: 100%; min-height: 150px; box-sizing: border-box; resize: vertical; padding: 17px; border: 0; outline: none; color: #20232a; background: transparent; font: inherit; font-size: 13px; line-height: 1.8; }.promptFooter { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 12px 11px; }.promptTools { display: flex; flex-wrap: wrap; gap: 3px; }.promptTools button { display: inline-flex; min-height: 29px; align-items: center; gap: 5px; padding: 0 8px; border: 0; border-radius: 7px; color: #666b74; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }.promptTools button:hover { color: #1d2025; background: #eef2f6; }.sendButton { display: grid; width: 38px; height: 38px; flex: 0 0 auto; place-items: center; border: 0; border-radius: 50%; color: #fff; background: #202226; cursor: pointer; }.sendButton:hover { background: #000; }.sendButton:disabled { opacity: .4; cursor: not-allowed; }.spin { animation: spin 1s linear infinite; }
.toolPanel { margin: 0 16px 14px; padding: 14px; border: 1px solid #e9ecf1; border-radius: 12px; background: #f8f9fb; }.toolPanel :deep(.el-select) { width: 100%; }.toolPanel :deep(.el-form-item:last-child) { margin-bottom: 0; }.toolGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }.fieldLabel { display: block; margin-bottom: 7px; color: #696e78; font-size: 10px; font-weight: 600; }.fieldBlock { min-width: 0; }
.resultGrid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 14px; }.previewCard, .planCard { min-width: 0; padding: 17px; border: 1px solid #e6e9ef; border-radius: 16px; background: #fff; }.previewCard > header, .planCard > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.previewCard > header span, .planCard > header span { color: #8c929c; font-size: 9px; letter-spacing: .12em; }.previewCard > header strong, .planCard > header strong { display: block; margin-top: 3px; font-size: 14px; }.previewFlow { display: grid; gap: 8px; margin-top: 14px; }.previewFlow > div { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 9px; padding: 11px; border-radius: 10px; background: #f7f8fa; }.previewFlow > div > span { color: #7194b8; font-size: 10px; font-weight: 700; }.previewFlow strong { font-size: 11px; }.previewFlow p { max-height: 100px; overflow: auto; margin: 4px 0 0; color: #747983; font-size: 11px; line-height: 1.6; white-space: pre-wrap; }
.planCard { display: flex; flex-direction: column; }.planCard pre { flex: 1; max-height: 370px; overflow: auto; margin: 14px 0; padding: 14px; border-radius: 10px; color: #454a53; background: #f7f8fa; font: 11px/1.75 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; }.planEmpty { display: grid; flex: 1; min-height: 220px; place-items: center; align-content: center; gap: 9px; color: #9a9ea7; font-size: 11px; text-align: center; }.planCard footer { display: flex; justify-content: space-between; gap: 10px; color: #9a9ea7; font-size: 9px; }.planCard code { color: #6f7782; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 980px) { .resultGrid, .toolGrid { grid-template-columns: 1fr; }.workspaceHeader { flex-direction: column; }.headerActions { width: 100%; justify-content: space-between; } }
@media (max-width: 620px) { .entryCards { flex-wrap: wrap; }.resultGrid { grid-template-columns: 1fr; }.promptTools button { padding-inline: 6px; } }
/* Studio 统一浅色主题：电商短剧与短剧工作台使用同一套颜色 token。 */
.ecommerceWorkspace { color: var(--studio-text); }
.workspaceHeader h2 { color: var(--studio-text); }
.workspaceHeader p, .saveState { color: var(--studio-text-muted); }
.eyebrow { color: var(--el-color-primary); }
.creationCard, .previewCard, .planCard { border-color: var(--studio-border); background: var(--studio-surface); box-shadow: 0 4px 16px rgb(31 43 64 / 4%); }
.entryCards button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface-soft); }
.entryCards button:hover, .entryCards button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); box-shadow: inset 0 0 0 1px var(--el-color-primary-light-7); }
.entryBadge { color: #fff; background: var(--el-color-primary); }
.promptBox { border-color: var(--studio-border); background: var(--studio-surface); }
.promptBox:focus-within { border-color: var(--el-color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-primary) 14%, transparent); }
.promptBox textarea { color: var(--studio-text); }
.promptTools button { color: var(--studio-text-soft); }
.promptTools button:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.toolPanel { border-color: var(--studio-border-soft); background: var(--studio-surface-soft); }
.fieldLabel { color: var(--studio-text-soft); }
.previewCard > header strong, .planCard > header strong { color: var(--studio-text); }
.previewCard > header span, .planCard > header span { color: var(--studio-text-muted); }
.previewFlow > div { background: var(--studio-surface-soft); }
.previewFlow > div > span { color: var(--el-color-primary); }
.previewFlow p { color: var(--studio-text-soft); }
.planCard pre { color: var(--studio-text-soft); background: var(--studio-surface-soft); }
.planEmpty, .planCard footer { color: var(--studio-text-muted); }
.planCard code { color: var(--studio-text-soft); }</style>