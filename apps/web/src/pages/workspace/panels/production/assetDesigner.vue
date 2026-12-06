<template>
  <div class="assetDesigner">
    <header class="designerHeader">
      <div class="headerTitle"><div><p>{{ kindLabel }}设计</p><h2>{{ entityName }}</h2></div><el-tag :type="entityConfirmed ? 'success' : 'info'">{{ entityConfirmed ? '已确认' : '草稿' }}</el-tag></div>
      <div class="headerActions"><el-select v-model="imageModelKey" size="small" filterable placeholder="项目默认生图模型" class="modelSelect"><el-option v-for="model in imageModels" :key="modelKey(model)" :label="model.providerLabel ? `${model.providerLabel} / ${model.label}` : model.label" :value="modelKey(model)" /></el-select><el-button :loading="generating" @click="emit('generateReference', kind, entityId, imageModelKey)">生成参考图</el-button><el-switch :modelValue="entityConfirmed" activeText="确认此设定" @change="emit('confirm', kind, entityId, Boolean($event))" /></div>
    </header>

    <div class="designerGrid">
      <section class="visualPanel">
        <div class="mainVisual"><img v-if="activeReference" :src="activeReference.url" :alt="entityName" /><div v-else class="emptyVisual"><icon-photo :size="32" /><span>生成或关联参考图后在此预览</span></div></div>
        <div class="referenceStrip"><div v-for="image in referenceImages" :key="image.id" class="referenceThumb" :class="{ active: image.id === activeReferenceId, master: image.assetId === masterAssetId }" @click="activeReferenceId = image.id"><img :src="image.url" :alt="image.name" /><button type="button" class="masterButton" @click.stop="setMasterImage(image.assetId)">{{ image.assetId === masterAssetId ? "主图" : "设为主图" }}</button></div><div v-if="!referenceImages.length" class="emptyReference">暂无参考图</div></div>
        <div class="referenceActions"><el-select v-model="referenceAssetId" clearable placeholder="选择已有图片" size="small"><el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select><el-button size="small" :disabled="!referenceAssetId" @click="emit('attachReference', kind, entityId, referenceAssetId)">加入参考</el-button><el-button size="small" :disabled="!activeReference" @click="activeReference && emit('sendToCanvas', activeReference.assetId)">送入画布</el-button><el-button size="small" @click="emit('queryImpact', kind, entityId)">关联镜头</el-button></div>
      </section>

      <section class="formPanel">
        <template v-if="character">
          <div class="formSection"><div class="sectionTitle"><h3>角色设定</h3><span>形象描述统一维护</span></div><el-form labelPosition="top"><div class="inlineFields"><el-form-item label="姓名"><el-input v-model="character.name" @input="emit('dirty')" /></el-form-item><el-form-item label="年龄"><el-input v-model="character.age" @input="emit('dirty')" /></el-form-item></div><el-form-item label="人物形象描述"><el-input v-model="visualDescription" type="textarea" :rows="7" placeholder="统一描述面孔、发型、身材、服装、气质和辨识特征" @input="emit('dirty')" /></el-form-item><el-form-item label="性格与表演"><el-input v-model="character.personality" type="textarea" :rows="3" @input="emit('dirty')" /></el-form-item></el-form></div>
          <div class="formSection voiceSection">
            <div class="sectionTitle"><div><h3>智能音色</h3><span>根据角色设定设计并试听声音</span></div><el-button size="small" type="primary" plain @click="emit('voiceDesign', character.id)">智能音色设计</el-button></div>
            <el-form labelPosition="top"><div class="inlineFields"><el-form-item label="Provider"><el-input v-model="character.voice.providerId" @input="emit('dirty')" /></el-form-item><el-form-item label="音色 ID"><el-input v-model="character.voice.voiceId" @input="emit('dirty')" /></el-form-item><el-form-item label="语速"><el-input-number v-model="character.voice.speed" :min="0.5" :max="3" :step="0.1" @change="emit('dirty')" /></el-form-item><el-form-item label="语言"><el-input v-model="character.voice.language" @input="emit('dirty')" /></el-form-item></div><el-form-item label="音色设计描述"><el-input v-model="character.voice.designPrompt" type="textarea" :rows="3" placeholder="例如：年轻女性，克制冷静，声线清亮，尾音轻微下沉" @input="emit('dirty')" /></el-form-item></el-form>
          </div>
          <div class="formSection"><div class="sectionTitle"><h3>服装版本</h3><el-button size="small" @click="addClothing">新增服装</el-button></div><div v-for="version in character.clothingVersions" :key="version.id" class="clothingRow"><el-input v-model="version.name" placeholder="服装名称" @input="emit('dirty')" /><el-input v-model="version.description" placeholder="服装描述" @input="emit('dirty')" /><el-switch v-model="version.confirmed" activeText="确认" @change="emit('dirty')" /></div></div>
        </template>
        <template v-else-if="location"><div class="formSection"><div class="sectionTitle"><h3>场景设定</h3><span>空间、光线和氛围</span></div><el-form labelPosition="top"><el-form-item label="场景名称"><el-input v-model="location.name" @input="emit('dirty')" /></el-form-item><el-form-item label="场景描述"><el-input v-model="location.description" type="textarea" :rows="4" @input="emit('dirty')" /></el-form-item><el-form-item label="空间结构"><el-input v-model="location.spatialStructure" type="textarea" :rows="3" @input="emit('dirty')" /></el-form-item><div class="inlineFields"><el-form-item label="时间"><el-input v-model="location.timeOfDay" @input="emit('dirty')" /></el-form-item><el-form-item label="光线"><el-input v-model="location.lighting" @input="emit('dirty')" /></el-form-item><el-form-item label="色彩"><el-input v-model="location.colorPalette" @input="emit('dirty')" /></el-form-item></div><el-form-item label="环境氛围"><el-input v-model="location.atmosphere" type="textarea" :rows="3" @input="emit('dirty')" /></el-form-item></el-form></div></template>
        <template v-else-if="prop"><div class="formSection"><div class="sectionTitle"><h3>道具设定</h3><span>外形与叙事用途</span></div><el-form labelPosition="top"><el-form-item label="道具名称"><el-input v-model="propName" @input="emit('dirty')" /></el-form-item><el-form-item label="描述"><el-input v-model="propDescription" type="textarea" :rows="6" @input="emit('dirty')" /></el-form-item></el-form></div></template>
        <div class="formSection variantSection">
          <div class="sectionTitle"><div><h3>资产变体</h3><span>每个变体可独立维护提示词，生成时直接引用主图</span></div><el-button size="small" @click="addVariant">新增变体</el-button></div>
          <div class="masterHint" :class="{ missing: !masterReference }">当前主图：{{ masterReference?.name || "尚未设置，请先从参考图中设为主图" }}</div>
          <div v-for="variant in variants" :key="variant.id" class="variantRow">
            <div class="variantVisual">
              <img v-if="variantImageUrls[variant.id]" :src="variantImageUrls[variant.id]" :alt="variant.name" />
              <span v-else>待生成</span>
            </div>
            <div class="variantFields">
              <div class="variantTop"><el-input v-model="variant.name" maxlength="160" placeholder="变体名称" @input="emit('dirty')" /><el-tag v-if="variant.assetId" size="small" type="success">已生成</el-tag></div>
              <el-input v-model="variant.prompt" type="textarea" :rows="3" maxlength="40000" placeholder="描述这个变体相对主图需要改变的内容，例如服装、表情、年龄阶段或状态" @input="emit('dirty')" />
              <div class="variantActions"><span>引用主图：{{ masterReference?.name || "未设置" }}</span><el-button size="small" :loading="generating" :disabled="!variant.prompt.trim() || !masterReference" @click="emit('generateVariant', kind, entityId, variant.id, imageModelKey)">生成变体</el-button><el-button size="small" type="danger" plain @click="removeVariant(variant.id)">删除</el-button></div>
            </div>
          </div>
          <div v-if="!variants.length" class="variantEmpty">新增角色、场景或道具变体后，可在这里维护独立提示词并生成对应图片。</div>
        </div>
      </section>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ProductionCharacter, ProductionDocument, ProductionLocation, ProductionProp } from "@solodrama/production";
import { IconPhoto } from "@tabler/icons-vue";
import { ElMessageBox } from "element-plus";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type AssetKind = "character" | "location" | "prop";
type ImageModel = { providerId: string; providerLabel?: string; modelId: string; label: string };
const props = defineProps<{
  directory: string; kind: AssetKind; document: ProductionDocument;
  character?: ProductionCharacter; location?: ProductionLocation; prop?: ProductionProp; generating?: boolean;
  imageModels?: ImageModel[]; defaultImageModelKey?: string;
}>();
const emit = defineEmits<{
  dirty: []; confirm: [kind: AssetKind, id: string, confirmed: boolean]; voiceDesign: [characterId: string];
  generateReference: [kind: AssetKind, id: string, modelKey?: string]; generateVariant: [kind: AssetKind, id: string, variantId: string, modelKey?: string]; attachReference: [kind: AssetKind, id: string, assetId: string]; queryImpact: [kind: AssetKind, id: string]; sendToCanvas: [assetId: string];
}>();
const referenceAssetId = ref("");
const activeReferenceId = ref("");
const imageModelKey = ref("");
function modelKey(model: ImageModel) { return JSON.stringify([model.providerId, model.modelId]); }
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets);
const entityId = computed(() => props.character?.id ?? props.location?.id ?? props.prop?.id ?? "");
const entityName = computed(() => props.character?.name ?? props.location?.name ?? props.prop?.name ?? "未命名");
const entityConfirmed = computed(() => props.character?.confirmed ?? props.location?.confirmed ?? props.prop?.confirmed ?? false);
const kindLabel = computed(() => ({ character: "角色", location: "场景", prop: "道具" })[props.kind]);
const entity = computed(() => props.character ?? props.location ?? props.prop);
const references = computed(() => entity.value?.referenceImages ?? []);
const variants = computed(() => entity.value?.variants ?? []);
const imageAssets = computed(() => props.document.assets.filter(asset => asset.type === "image"));
const referenceImages = computed(() => references.value.flatMap(reference => {
  const asset = props.document.assets.find(item => item.id === reference.assetId);
  const url = assetUrls.value[reference.assetId];
  return asset && url ? [{ id: reference.id, assetId: reference.assetId, name: asset.name || asset.path, url }] : [];
}));
const masterAssetId = computed(() => entity.value?.masterImageAssetId ?? references.value[0]?.assetId ?? "");
const masterReference = computed(() => referenceImages.value.find(item => item.assetId === masterAssetId.value));
const activeReference = computed(() => referenceImages.value.find(item => item.id === activeReferenceId.value) ?? referenceImages.value[0]);
const variantImageUrls = computed(() => Object.fromEntries(variants.value.flatMap(variant => {
  if (!variant.assetId) return [];
  const url = assetUrls.value[variant.assetId];
  return url ? [[variant.id, url] as const] : [];
})));
watch([() => props.imageModels, () => props.defaultImageModelKey], () => {
  if (props.defaultImageModelKey && (props.imageModels ?? []).some(model => modelKey(model) === props.defaultImageModelKey)) imageModelKey.value = props.defaultImageModelKey;
}, { immediate: true });
const propName = computed({ get: () => props.prop?.name ?? "", set: (value: string) => { if (props.prop) props.prop.name = value; } });
const propDescription = computed({ get: () => props.prop?.description ?? "", set: (value: string) => { if (props.prop) props.prop.description = value; } });
const visualDescription = computed({
  get() {
    const character = props.character;
    if (!character) return "";
    return character.visualDescription || [character.appearance, character.visualProfile.face, character.visualProfile.hair, character.visualProfile.body, character.visualProfile.style].filter(Boolean).join("，");
  },
  set(value: string) { if (props.character) props.character.visualDescription = value; },
});
watch([() => props.kind, entityId, () => referenceImages.value.map(item => item.id).join("|")], () => {
  if (!referenceImages.value.some(item => item.id === activeReferenceId.value)) activeReferenceId.value = referenceImages.value[0]?.id ?? "";
}, { immediate: true });
function addClothing() {
  if (!props.character) return;
  props.character.clothingVersions.push({ id: crypto.randomUUID(), name: "新服装", description: "", assetIds: [], confirmed: false });
  emit("dirty");
}
function setMasterImage(assetId: string) {
  if (!entity.value) return;
  entity.value.masterImageAssetId = assetId;
  emit("dirty");
}
function addVariant() {
  if (!entity.value) return;
  const list = entity.value.variants ?? (entity.value.variants = []);
  const now = Date.now();
  list.push({ id: crypto.randomUUID(), name: `变体 ${list.length + 1}`, prompt: "", confirmed: false, createdAt: now, updatedAt: now });
  emit("dirty");
}
async function removeVariant(id: string) {
  const variant = variants.value.find(item => item.id === id);
  if (!variant || !entity.value) return;
  const confirmed = await ElMessageBox.confirm(`确定删除变体“${variant.name}”？已有的生成图片不会从素材库删除。`, "删除变体", { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" }).then(() => true, () => false);
  if (!confirmed) return;
  entity.value.variants = variants.value.filter(item => item.id !== id);
  emit("dirty");
}
</script>
<style scoped lang="scss">
.assetDesigner { display: grid; gap: 16px; }.designerHeader { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 18px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }.headerTitle, .headerActions { display: flex; align-items: center; gap: 10px; }.sectionTitle>div { display: grid; gap: 3px; }.headerTitle p, .headerTitle h2 { margin: 0; }.headerTitle p { color: var(--el-text-color-secondary); font-size: 10px; }.headerTitle h2 { margin-top: 3px; font-size: 19px; }.designerGrid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(400px, .95fr); gap: 16px; align-items: start; }.visualPanel, .formPanel { border: 1px solid var(--el-border-color-light); border-radius: 15px; background: var(--el-bg-color-overlay); }.visualPanel { padding: 12px; }.mainVisual { display: grid; min-height: 360px; place-items: center; overflow: hidden; border-radius: 12px; background: repeating-conic-gradient(#18191e 0 25%, #111217 0 50%) 50% / 24px 24px; }.mainVisual img { width: 100%; height: 100%; max-height: 480px; object-fit: contain; }.emptyVisual { display: grid; place-items: center; gap: 9px; color: var(--el-text-color-placeholder); font-size: 11px; }.referenceStrip { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; margin-top: 10px; }.referenceThumb { overflow: hidden; aspect-ratio: 1; border: 2px solid transparent; border-radius: 7px; cursor: pointer; }.referenceThumb.active { border-color: var(--el-color-primary); }.referenceThumb img { width: 100%; height: 100%; object-fit: cover; }.emptyReference { grid-column: 1 / -1; padding: 9px; color: var(--el-text-color-secondary); text-align: center; font-size: 10px; }.referenceActions { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; margin-top: 10px; }.formPanel { display: grid; gap: 12px; padding: 14px; }.formSection { padding: 14px; border-radius: 11px; background: var(--el-fill-color-lighter); }.sectionTitle { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }.sectionTitle h3, .sectionTitle span { margin: 0; }.sectionTitle h3 { font-size: 15px; }.sectionTitle span { color: var(--el-text-color-secondary); font-size: 10px; }.inlineFields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px; }.voiceSection { border: 1px solid var(--el-color-primary-light-7); }.clothingRow { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; align-items: center; gap: 8px; margin-top: 7px; }@media(max-width:1100px){.designerGrid{grid-template-columns:1fr}.mainVisual{min-height:420px}.referenceStrip{grid-template-columns:repeat(8,1fr)}}@media(max-width:700px){.designerHeader{align-items:flex-start;flex-direction:column}.inlineFields{grid-template-columns:1fr}.referenceActions{grid-template-columns:1fr}.clothingRow{grid-template-columns:1fr}}
.referenceThumb { position: relative; }
.referenceThumb.master { box-shadow: inset 0 0 0 2px var(--el-color-success); }
.masterButton { position: absolute; right: 4px; bottom: 4px; padding: 2px 5px; border: 0; border-radius: 5px; background: color-mix(in srgb, var(--el-bg-color) 78%, transparent); color: var(--el-text-color-primary); font-size: 9px; cursor: pointer; }
.masterHint { margin-bottom: 10px; color: var(--el-color-success); font-size: 11px; }
.masterHint.missing { color: var(--el-color-warning); }
.variantRow { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 12px; padding: 10px 0; border-top: 1px solid var(--el-border-color-lighter); }
.variantVisual { display: grid; place-items: center; overflow: hidden; aspect-ratio: 1; border-radius: 9px; background: var(--el-fill-color-light); color: var(--el-text-color-placeholder); font-size: 10px; }
.variantVisual img { width: 100%; height: 100%; object-fit: cover; }
.variantFields { display: grid; gap: 8px; min-width: 0; }
.variantTop { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.variantActions { display: flex; align-items: center; gap: 8px; min-width: 0; }
.variantActions span { flex: 1; min-width: 0; overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.variantEmpty { padding: 18px 8px; color: var(--el-text-color-secondary); font-size: 11px; text-align: center; }
@media (max-width: 700px) { .variantRow { grid-template-columns: 1fr; } .variantVisual { width: 118px; } }.modelSelect { width: 230px; }
</style>
