<template>
  <section class="ecommerceWorkspace">
    <header class="workspaceHeader">
      <div>
        <span class="eyebrow">ECOMMERCE SHORT DRAMA</span>
        <h2>电商短剧创作台</h2>
        <p>围绕商品、角色、Hook 和创意组织电商短剧方案，并保存为独立任务配置。</p>
      </div>
      <div class="headerActions">
        <el-button :loading="saving" @click="saveTask">保存电商任务</el-button>
        <el-button type="primary" :loading="generating" :disabled="!confirmed || !modelKey" @click="generatePlan">交给 Agent 生成方案</el-button>
      </div>
    </header>

    <div class="workspaceGrid">
      <section class="workspaceCard configCard">
        <header class="cardHeader"><div><span class="eyebrow">CREATIVE BRIEF</span><h3>创意配置</h3></div><el-tag effect="plain">{{ taskSaved ? "已保存" : "未保存" }}</el-tag></header>
        <el-form labelPosition="top">
          <el-form-item label="工作入口">
            <el-radio-group v-model="shortDrama.ecommerceEntry" @change="markDirty">
              <el-radio-button value="remakeVideo">复刻视频</el-radio-button>
              <el-radio-button value="product">商品</el-radio-button>
              <el-radio-button value="character">角色</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="模板">
            <el-select v-model="ecommerce.template" filterable clearable placeholder="选择电商短剧模板" @change="applyTemplate">
              <el-option v-for="item in shortDramaEcommerceTemplates" :key="item" :label="item" :value="item" />
            </el-select>
          </el-form-item>
          <el-form-item label="语言模型">
            <el-select v-model="modelKey" filterable placeholder="选择 Agent 使用的语言模型">
              <el-option v-for="model in languageModels" :key="`${model.providerId}/${model.modelId}`" :label="`${model.providerLabel} / ${model.label}`" :value="`${model.providerId}\u001f${model.modelId}`" />
            </el-select>
          </el-form-item>
          <el-form-item label="AI 确认">
            <el-switch v-model="confirmed" active-text="允许调用所选语言模型生成方案" />
          </el-form-item>
          <el-form-item label="商品">
            <el-input v-model="ecommerce.productName" placeholder="商品名称或品类" @input="markDirty" />
          </el-form-item>
          <el-form-item label="核心卖点">
            <el-input v-model="ecommerce.sellingPoints" type="textarea" :rows="3" placeholder="材质、价格、使用场景、差异化能力" @input="markDirty" />
          </el-form-item>
          <el-form-item label="Hook">
            <el-input v-model="ecommerce.hook" type="textarea" :rows="3" placeholder="开头三秒的冲突、问题或反常识" @input="markDirty" />
          </el-form-item>
          <el-form-item label="创意">
            <el-input v-model="ecommerce.creative" type="textarea" :rows="5" placeholder="剧情冲突、反转、角色关系和商品出现方式" @input="markDirty" />
          </el-form-item>
          <el-form-item label="风格偏好">
            <el-input v-model="ecommerce.preference" type="textarea" :rows="3" placeholder="画面风格、表演风格、节奏或平台偏好" @input="markDirty" />
          </el-form-item>
        </el-form>
      </section>

      <section class="workspaceCard storyCard">
        <header class="cardHeader"><div><span class="eyebrow">STORY PREVIEW</span><h3>方案预览</h3></div></header>
        <div class="storyPoster">
          <span>电商短剧</span>
          <strong>{{ ecommerce.productName || "待配置商品" }}</strong>
          <p>{{ ecommerce.hook || "填写 Hook 后显示开场钩子" }}</p>
          <i>{{ ecommerce.sellingPoints || "核心卖点待补充" }}</i>
        </div>
        <div class="storyFlow">
          <section><span>01</span><div><strong>Hook</strong><p>{{ ecommerce.hook || "尚未填写" }}</p></div></section>
          <section><span>02</span><div><strong>创意</strong><p>{{ ecommerce.creative || "尚未填写" }}</p></div></section>
          <section><span>03</span><div><strong>商品转化</strong><p>{{ ecommerce.sellingPoints || "尚未填写" }}</p></div></section>
        </div>
      </section>
    </div>

    <section class="workspaceCard taskCard">
      <header class="cardHeader"><div><span class="eyebrow">TASK FILE</span><h3>任务记录</h3></div></header>
      <div class="taskMeta">
        <div><span>入口</span><strong>{{ entryLabel }}</strong></div>
        <div><span>模板</span><strong>{{ ecommerce.template || "未选择" }}</strong></div>
        <div><span>配置</span><code>.solodrama/ecommerce.json</code></div>
      </div>
      <div v-if="plan" class="planResult"><div class="planHead"><strong>Agent 方案</strong><el-button text size="small" @click="copyPlan">复制</el-button></div><pre>{{ plan }}</pre></div>
      <p>Agent 只生成电商短剧策划与分镜方案，不直接提交付费视频生成。</p>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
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
const shortDrama = computed(() => props.settings.shortDrama ??= { creationMode: "ecommerce", ecommerceEntry: "product" });
const ecommerce = computed(() => shortDrama.value.ecommerce ??= { template: "", productName: "", sellingPoints: "", hook: "", creative: "", preference: "" });
const entryLabel = computed(() => ({ remakeVideo: "复刻视频", product: "商品", character: "角色" })[shortDrama.value.ecommerceEntry ?? "product"]);

function markDirty() {
  taskSaved.value = false;
  emit("dirty");
}

function applyTemplate(value: string) {
  if (value) ecommerce.value.productName ||= value.split("｜").at(-1) ?? value;
  markDirty();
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
.ecommerceWorkspace { display: grid; gap: 14px; }.workspaceHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 18px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: linear-gradient(120deg, color-mix(in srgb, #f29b52 12%, var(--el-bg-color-overlay)), var(--el-bg-color-overlay)); }.workspaceHeader h2, .workspaceHeader p { margin: 0; }.workspaceHeader h2 { margin-top: 4px; font-size: 22px; }.workspaceHeader p { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }.eyebrow { color: var(--el-color-primary); font-size: 9px; font-weight: 800; letter-spacing: .15em; }
.workspaceGrid { display: grid; grid-template-columns: minmax(360px, .9fr) minmax(0, 1.1fr); gap: 14px; }.workspaceCard { padding: 16px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }.cardHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }.cardHeader h3 { margin: 4px 0 0; font-size: 16px; }.configCard :deep(.el-form-item) { margin-bottom: 14px; }.configCard :deep(.el-select) { width: 100%; }.storyCard { display: flex; flex-direction: column; }.storyPoster { display: grid; min-height: 260px; align-content: end; gap: 8px; padding: 24px; border-radius: 14px; color: #fff; background: radial-gradient(circle at 80% 15%, #ffb56b66, transparent 35%), linear-gradient(145deg, #29324b, #111827 58%, #4b2b22); box-shadow: inset 0 0 0 1px #ffffff1f; }.storyPoster span { color: #ffd5a8; font-size: 10px; letter-spacing: .15em; }.storyPoster strong { max-width: 80%; font-size: 27px; line-height: 1.1; }.storyPoster p { max-width: 80%; margin: 0; color: #ffffffc7; font-size: 12px; line-height: 1.65; }.storyPoster i { color: #ffd9b3; font-size: 11px; font-style: normal; }
.storyFlow { display: grid; gap: 8px; margin-top: 12px; }.storyFlow section { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 10px; padding: 11px; border-radius: 10px; background: var(--el-fill-color-lighter); }.storyFlow section > span { color: var(--el-color-primary); font-size: 10px; font-weight: 800; }.storyFlow strong { font-size: 12px; }.storyFlow p { max-height: 110px; overflow: auto; margin: 4px 0 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.55; white-space: pre-wrap; }
.taskMeta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }.taskMeta > div { display: grid; gap: 4px; padding: 10px; border-radius: 9px; background: var(--el-fill-color-lighter); }.taskMeta span { color: var(--el-text-color-secondary); font-size: 10px; }.taskMeta strong, .taskMeta code { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.headerActions { display: flex; gap: 8px; }.planResult { margin-top: 12px; padding: 12px; border-radius: 10px; background: var(--el-fill-color-lighter); }.planHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.planResult pre { max-height: 420px; overflow: auto; margin: 9px 0 0; color: var(--el-text-color-regular); font: 11px/1.7 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; }
.taskCard > p { margin: 12px 0 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }
@media (max-width: 980px) { .workspaceGrid { grid-template-columns: 1fr; }.taskMeta { grid-template-columns: 1fr; } }
</style>