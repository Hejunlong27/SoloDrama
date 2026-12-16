<template>
  <div class="assetDesigner">
    <header class="designerHeader">
      <div class="headerTitle">
        <div><p>{{ variantOwner ? "角色变体设计" : `${kindLabel}设计` }}</p><h2>{{ designerTitle }}</h2></div>
        <div class="headerTags"><el-tag v-if="variantOwner" type="warning">{{ variantCode || "变体" }}</el-tag><el-tag :type="entityConfirmed ? 'success' : 'info'">{{ entityConfirmed ? '已确认' : '草稿' }}</el-tag></div>
      </div>
      <div class="headerActions">
        <el-select v-model="imageModelKey" size="small" filterable :placeholder="variantOwner ? '图像编辑模型' : '项目默认生图模型'" class="modelSelect"><el-option v-for="model in imageModels" :key="modelKey(model)" :label="model.providerLabel ? `${model.providerLabel} / ${model.label}` : model.label" :value="modelKey(model)" /></el-select>
        <el-button v-if="variantOwner" :loading="generating" :disabled="!variantOwnerMaster || !variantPrompt.trim()" @click="generateVariantSource">根据主图生成变体</el-button>
        <el-button v-else :loading="generating" @click="emit('generateReference', kind, entityId, imageModelKey)">生成参考图</el-button>
        <el-switch :modelValue="entityConfirmed" activeText="确认此设定" @change="emit('confirm', kind, entityId, Boolean($event))" />
      </div>
    </header>

    <div class="designerGrid">
      <section class="visualPanel">
        <div v-if="variantOwner" class="masterLockPanel">
          <div class="masterLockImage"><img v-if="variantOwnerMaster" :src="variantOwnerMaster.url" :alt="variantOwnerMaster.name" /><icon-user v-else :size="20" /></div>
          <div class="masterLockInfo"><span>外貌锁定主图</span><strong>{{ variantOwner.name }}</strong><small>{{ variantOwnerMaster ? variantOwnerMaster.name : "主角色尚未设置主图" }}</small></div>
          <el-button size="small" @click="emit('openOwner', variantOwner.id)">编辑主角色</el-button>
        </div>
        <div class="mainVisual"><img v-if="displayReference" :src="displayReference.url" :alt="designerTitle" /><div v-else class="emptyVisual"><icon-photo :size="32" /><span>生成或关联参考图后在此预览</span></div><div v-if="variantOwner && !activeReference" class="masterPreviewHint">当前显示主角色主图，尚未生成变体</div></div>
        <div class="referenceStrip"><div v-for="image in referenceImages" :key="image.id" class="referenceThumb" :class="{ active: image.id === activeReferenceId, master: image.assetId === masterAssetId }" @click="activeReferenceId = image.id"><img :src="image.url" :alt="image.name" /><button type="button" class="masterButton" @click.stop="setMasterImage(image.assetId)">{{ image.assetId === masterAssetId ? (variantOwner ? "变体主图" : "主图") : (variantOwner ? "设为变体主图" : "设为主图") }}</button></div><div v-if="!referenceImages.length" class="emptyReference">{{ variantOwner ? "暂无变体图" : "暂无参考图" }}</div></div>
        <div class="referenceActions"><el-select v-model="referenceAssetId" clearable placeholder="选择已有图片" size="small"><el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select><el-button size="small" :disabled="!referenceAssetId" @click="emit('attachReference', kind, entityId, referenceAssetId)">加入参考</el-button><el-button size="small" :disabled="!activeReference" @click="activeReference && emit('sendToCanvas', activeReference.assetId)">送入画布</el-button><el-button size="small" @click="emit('queryImpact', kind, entityId)">关联镜头</el-button></div>
      </section>

      <section class="formPanel">
        <template v-if="character && variantOwner">
          <div class="formSection variantDesignSection">
            <div class="sectionTitle"><div><h3>变体设定</h3><span>只描述相对主图需要改变的服装、状态或表情，生成时锁定人物外貌</span></div><el-tag v-if="variantOwnerMaster" type="success">外貌已锁定</el-tag></div>
            <el-form labelPosition="top">
              <div class="inlineFields"><el-form-item label="变体名称"><el-input v-model="variantDisplayName" maxlength="160" /></el-form-item><el-form-item label="所属角色"><el-input :modelValue="variantOwner.name" disabled /></el-form-item></div>
              <el-form-item label="变体提示词"><el-input v-model="variantPrompt" type="textarea" :rows="9" maxlength="40000" placeholder="例如：保留顾凌天的脸、发型和身材，只把服装改为赶制中的旧龙袍，袖口沾有金线碎屑，神情疲惫" /></el-form-item>
            </el-form>
            <el-alert v-if="variantOwnerMaster" type="success" :closable="false" showIcon :title="`生成时会自动以“${variantOwnerMaster.name}”作为图像编辑参考，锁定角色外貌`" />
            <el-alert v-else type="warning" :closable="false" showIcon title="请先为主角色生成或关联一张主图，再生成变体" />
          </div>
        </template>
        <template v-else-if="character">
          <div class="formSection characterSection"><div class="sectionTitle"><h3>角色生图提示词</h3><span>用于角色主图与变体生成</span></div><el-form labelPosition="top"><div class="inlineFields"><el-form-item label="姓名"><el-input v-model="character.name" @input="emit('dirty')" /></el-form-item><el-form-item label="年龄"><el-input v-model="character.age" @input="emit('dirty')" /></el-form-item></div><el-form-item label="生图提示词"><el-input v-model="imagePrompt" type="textarea" :rows="10" placeholder="直接填写用于生图的面孔、发型、身材、服装、气质和辨识特征提示词" @input="emit('dirty')" /></el-form-item><el-form-item label="性格与表演"><el-input v-model="character.personality" type="textarea" :rows="3" @input="emit('dirty')" /></el-form-item></el-form></div>
          <div class="formSection voiceSection">
            <div class="sectionTitle"><div><h3>智能音色</h3><span>根据角色设定设计并试听声音</span></div><el-button size="small" type="primary" plain @click="emit('voiceDesign', character.id)">智能音色设计</el-button></div>
            <el-form labelPosition="top"><div class="inlineFields"><el-form-item label="Provider"><el-input v-model="character.voice.providerId" @input="emit('dirty')" /></el-form-item><el-form-item label="音色 ID"><el-input v-model="character.voice.voiceId" @input="emit('dirty')" /></el-form-item><el-form-item label="语速"><el-input-number v-model="character.voice.speed" :min="0.5" :max="3" :step="0.1" @change="emit('dirty')" /></el-form-item><el-form-item label="语言"><el-input v-model="character.voice.language" @input="emit('dirty')" /></el-form-item></div><el-form-item label="音色提示词"><el-input v-model="character.voice.designPrompt" type="textarea" :rows="4" placeholder="直接填写音色提示词，例如：年轻女性，克制冷静，声线清亮，尾音轻微下沉" @input="emit('dirty')" /></el-form-item></el-form>
          </div>
          <div class="formSection clothingSection"><div class="sectionTitle"><div><h3>服装版本</h3><span>服装、状态和造型作为独立版本维护</span></div><el-button size="small" @click="addClothing">新增服装</el-button></div><div v-for="version in character.clothingVersions" :key="version.id" class="clothingRow"><el-input v-model="version.name" placeholder="服装名称" @input="emit('dirty')" /><el-input v-model="version.description" placeholder="直接填写服装生图提示词" @input="emit('dirty')" /><el-switch v-model="version.confirmed" activeText="确认" @change="emit('dirty')" /></div></div>
        </template>
        <template v-else-if="location"><div class="formSection"><div class="sectionTitle"><h3>场景生图设定</h3><span>只保留实际提交给图像模型的提示词</span></div><el-form labelPosition="top"><el-form-item label="场景名称"><el-input v-model="location.name" @input="emit('dirty')" /></el-form-item><el-form-item label="场景生图提示词"><el-input v-model="imagePrompt" type="textarea" :rows="16" placeholder="填写可直接提交给图像模型的场景提示词：时代、空间结构、材质、光线、机位、氛围、画幅和负向约束" @input="emit('dirty')" /></el-form-item></el-form></div></template>
        <template v-else-if="prop"><div class="formSection"><div class="sectionTitle"><h3>道具生图设定</h3><span>提示词用于生成设定图，描述字段保留外形与叙事用途</span></div><el-form labelPosition="top"><el-form-item label="道具名称"><el-input v-model="propName" @input="emit('dirty')" /></el-form-item><el-form-item label="道具生图提示词"><el-input v-model="imagePrompt" type="textarea" :rows="10" placeholder="填写可直接提交给图像模型的道具提示词：结构、材质、尺寸、视图布局、背景、光线和负向约束" @input="emit('dirty')" /></el-form-item><el-form-item label="道具内容描述"><el-input v-model="propDescription" type="textarea" :rows="4" @input="emit('dirty')" /></el-form-item></el-form></div></template>
        <div v-if="!variantOwner" class="formSection variantSection">
          <div class="sectionTitle"><div><h3>资产变体</h3><span>每个变体可独立维护提示词，生成时直接引用主图</span></div><el-button size="small" @click="addVariant">新增变体</el-button></div>
          <div class="masterHint" :class="{ missing: !masterReference }">当前主图：{{ masterReference?.name || "尚未设置，请先从参考图中设为主图" }}</div>
          <div v-for="variant in variants" :key="variant.id" class="variantRow">
            <div class="variantVisual"><img v-if="variantImageUrls[variant.id]" :src="variantImageUrls[variant.id]" :alt="variant.name" /><span v-else>待生成</span></div>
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
import { IconPhoto, IconUser } from "@tabler/icons-vue";
import { ElMessageBox } from "element-plus";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type AssetKind = "character" | "location" | "prop";
type ImageModel = { providerId: string; providerLabel?: string; modelId: string; label: string };
const props = defineProps<{
  directory: string; kind: AssetKind; document: ProductionDocument;
  character?: ProductionCharacter; location?: ProductionLocation; prop?: ProductionProp; variantOwner?: ProductionCharacter; generating?: boolean;
  imageModels?: ImageModel[]; defaultImageModelKey?: string;
}>();
const emit = defineEmits<{
  dirty: []; confirm: [kind: AssetKind, id: string, confirmed: boolean]; voiceDesign: [characterId: string];
  generateReference: [kind: AssetKind, id: string, modelKey?: string]; generateVariant: [kind: AssetKind, id: string, variantId: string, modelKey?: string];
  generateVariantSource: [id: string, ownerId: string, prompt: string, modelKey?: string]; openOwner: [id: string];
  attachReference: [kind: AssetKind, id: string, assetId: string]; queryImpact: [kind: AssetKind, id: string]; sendToCanvas: [assetId: string];
}>();
const referenceAssetId = ref("");
const activeReferenceId = ref("");
const imageModelKey = ref("");
const variantPromptEdited = ref(false);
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
const variantOwnerMasterAssetId = computed(() => props.variantOwner?.masterImageAssetId ?? props.variantOwner?.referenceImages[0]?.assetId ?? "");
const variantOwnerMaster = computed(() => {
  const assetId = variantOwnerMasterAssetId.value;
  const asset = props.document.assets.find(item => item.id === assetId);
  const url = asset ? assetUrls.value[asset.id] : undefined;
  return asset && url ? { id: asset.id, name: asset.name || asset.path, url } : undefined;
});
const displayReference = computed(() => activeReference.value ?? (props.variantOwner ? variantOwnerMaster.value : undefined));
const variantParts = computed(() => {
  const match = entityName.value.trim().match(/^(.+?)[·・](.+?)[（(](C-S\d{2}-\d{2})[）)]$/i);
  return match ? { ownerName: match[1].trim(), name: match[2].trim(), code: match[3].toUpperCase() } : { ownerName: "", name: entityName.value, code: "" };
});
const variantCode = computed(() => variantParts.value.code);
const designerTitle = computed(() => props.variantOwner ? `${props.variantOwner.name} · ${variantParts.value.name}` : entityName.value);
const variantDisplayName = computed({
  get: () => variantParts.value.name,
  set(value: string) {
    if (!props.character || !props.variantOwner) return;
    props.character.name = `${props.variantOwner.name}·${value.trim()}${variantCode.value ? `（${variantCode.value}）` : ""}`;
    emit("dirty");
  },
});
const variantPrompt = computed({
  get() {
    const character = props.character;
    if (!character) return "";
    if (variantPromptEdited.value) return character.visualDescription ?? "";
    return character.visualDescription?.trim() || character.appearance?.trim() || character.description.replace(/^变体[:：][^\n]*\n?/, "").trim() || character.description.trim();
  },
  set(value: string) {
    if (!props.character) return;
    variantPromptEdited.value = true;
    props.character.visualDescription = value;
    emit("dirty");
  },
});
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
const imagePrompt = computed({
  get() {
    if (props.character) return props.character.imagePrompt || visualDescription.value;
    if (props.location) return props.location.imagePrompt || [props.location.description, props.location.spatialStructure, props.location.lighting, props.location.colorPalette, props.location.timeOfDay, props.location.atmosphere].filter(Boolean).join("\n");
    if (props.prop) return props.prop.imagePrompt || props.prop.description;
    return "";
  },
  set(value: string) {
    if (props.character) props.character.imagePrompt = value;
    else if (props.location) props.location.imagePrompt = value;
    else if (props.prop) props.prop.imagePrompt = value;
    emit("dirty");
  },
});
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
watch(entityId, () => { variantPromptEdited.value = false; }, { immediate: true });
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
function generateVariantSource() {
  if (!props.variantOwner || !variantOwnerMaster.value || !variantPrompt.value.trim()) return;
  emit("generateVariantSource", entityId.value, props.variantOwner.id, variantPrompt.value.trim(), imageModelKey.value);
}
</script>

<style scoped lang="scss">
.assetDesigner { display: grid; gap: 16px; }
.designerHeader { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 18px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }
.headerTitle, .headerActions, .headerTags { display: flex; align-items: center; gap: 10px; }
.headerTags { gap: 6px; }
.sectionTitle > div { display: grid; gap: 3px; }
.headerTitle p, .headerTitle h2 { margin: 0; }
.headerTitle p { color: var(--el-text-color-secondary); font-size: 10px; }
.headerTitle h2 { margin-top: 3px; font-size: 19px; }
.designerGrid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(400px, .95fr); gap: 16px; align-items: start; }
.visualPanel, .formPanel { border: 1px solid var(--el-border-color-light); border-radius: 15px; background: var(--el-bg-color-overlay); }
.visualPanel { padding: 12px; }
.masterLockPanel { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; align-items: center; gap: 10px; margin-bottom: 10px; padding: 9px; border: 1px solid var(--el-color-success-light-7); border-radius: 10px; background: var(--el-color-success-light-9); }
.masterLockImage { display: grid; width: 52px; height: 52px; place-items: center; overflow: hidden; border-radius: 8px; color: var(--el-text-color-placeholder); background: var(--el-fill-color-light); }
.masterLockImage img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }
.masterLockInfo { display: grid; min-width: 0; gap: 2px; }
.masterLockInfo span { color: var(--el-color-success); font-size: 10px; }
.masterLockInfo strong, .masterLockInfo small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.masterLockInfo strong { font-size: 13px; }
.masterLockInfo small { color: var(--el-text-color-secondary); font-size: 10px; }
.mainVisual { position: relative; display: grid; min-height: 360px; place-items: center; overflow: hidden; border-radius: 12px; background: linear-gradient(135deg, var(--el-fill-color-extra-light), var(--el-fill-color-light)); }
.mainVisual img { width: 100%; height: 100%; max-height: 480px; object-fit: contain; }
.emptyVisual { display: grid; place-items: center; gap: 9px; color: var(--el-text-color-placeholder); font-size: 11px; }
.masterPreviewHint { position: absolute; right: 10px; bottom: 10px; padding: 5px 8px; border-radius: 7px; color: var(--el-text-color-primary); background: color-mix(in srgb, var(--el-bg-color) 82%, transparent); font-size: 10px; }
.referenceStrip { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; margin-top: 10px; }
.referenceThumb { position: relative; overflow: hidden; aspect-ratio: 1; border: 2px solid transparent; border-radius: 7px; cursor: pointer; }
.referenceThumb.active { border-color: var(--el-color-primary); }
.referenceThumb.master { box-shadow: inset 0 0 0 2px var(--el-color-success); }
.referenceThumb img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }
.masterButton { position: absolute; right: 4px; bottom: 4px; padding: 2px 5px; border: 0; border-radius: 5px; background: color-mix(in srgb, var(--el-bg-color) 78%, transparent); color: var(--el-text-color-primary); font-size: 9px; cursor: pointer; }
.emptyReference { grid-column: 1 / -1; padding: 9px; color: var(--el-text-color-secondary); text-align: center; font-size: 10px; }
.referenceActions { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; margin-top: 10px; }
.formPanel { display: flex; flex-direction: column; gap: 12px; padding: 14px; }
.characterSection { order: 1; }.clothingSection { order: 2; }.variantSection { order: 3; }.voiceSection { order: 4; }
.formSection { padding: 14px; border-radius: 11px; background: var(--el-fill-color-lighter); }
.variantDesignSection { border: 1px solid var(--el-color-warning-light-7); }
.variantDesignSection .el-alert { margin-top: 10px; }
.sectionTitle { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.sectionTitle h3, .sectionTitle span { margin: 0; }
.sectionTitle h3 { font-size: 15px; }
.sectionTitle span { color: var(--el-text-color-secondary); font-size: 10px; }
.inlineFields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px; }
.voiceSection { border: 1px solid var(--el-color-primary-light-7); }
.clothingRow { display: grid; grid-template-columns: 160px minmax(0, 1fr) auto; align-items: center; gap: 10px; margin-top: 8px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-bg-color-overlay); }
.masterHint { margin-bottom: 10px; color: var(--el-color-success); font-size: 11px; }
.masterHint.missing { color: var(--el-color-warning); }
.variantSection { border: 1px solid var(--el-color-primary-light-7); background: color-mix(in srgb, var(--el-color-primary-light-9) 55%, var(--el-fill-color-lighter)); }
.variantRow { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 14px; margin-top: 10px; padding: 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-bg-color-overlay); }
.variantVisual { display: grid; place-items: center; overflow: hidden; aspect-ratio: 1; border-radius: 9px; background: var(--el-fill-color-light); color: var(--el-text-color-placeholder); font-size: 10px; }
.variantVisual img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }
.variantFields { display: grid; gap: 8px; min-width: 0; }
.variantTop { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.variantActions { display: flex; align-items: center; gap: 8px; min-width: 0; }
.variantActions span { flex: 1; min-width: 0; overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.variantEmpty { padding: 18px 8px; color: var(--el-text-color-secondary); font-size: 11px; text-align: center; }
.modelSelect { width: 230px; }
@media (max-width: 1100px) { .designerGrid { grid-template-columns: 1fr; } .mainVisual { min-height: 420px; } .referenceStrip { grid-template-columns: repeat(8, 1fr); } }
@media (max-width: 700px) { .designerHeader { align-items: flex-start; flex-direction: column; } .headerActions { flex-wrap: wrap; } .inlineFields { grid-template-columns: 1fr; } .referenceActions { grid-template-columns: 1fr; } .clothingRow, .variantRow { grid-template-columns: 1fr; } .variantVisual { width: 118px; } .masterLockPanel { grid-template-columns: 52px minmax(0, 1fr); } }
</style>
