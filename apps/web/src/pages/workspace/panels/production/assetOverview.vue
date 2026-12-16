<template>
  <div class="assetOverview">
    <header class="assetHeader">
      <div><p class="eyebrow">ASSET LIBRARY</p><h2>{{ kindLabel(activeKind) }}</h2><p>{{ activeKind === "character" ? "管理角色主图、变体、音色与一致性参考。" : activeKind === "prop" ? "管理道具设定图与跨镜头参考。" : "管理场景空间、光线与氛围参考。" }}</p></div>
      <div class="headerActions"><el-button size="small" @click="emit('extract')">提取资产</el-button><el-button size="small" :disabled="!activeItems.length" @click="toggleAll">{{ allSelected ? "清空勾选" : "全选当前类" }}</el-button><el-button size="small" type="primary" :disabled="!selectedItems.length" @click="generateSelected">生成已选 {{ selectedItems.length }}</el-button><el-button size="small" @click="emit('globalStyle')">全局画风</el-button><el-button size="small" type="primary" plain @click="emit('add', activeKind)">新增{{ kindLabel(activeKind) }}</el-button></div>
    </header>
    <div v-if="props.showToolbar !== false" class="assetToolbar">
      <button v-for="item in filters" :key="item.kind" type="button" :class="{ active: activeKind === item.kind }" @click="selectKind(item.kind)">{{ item.label }}<span>{{ item.count }}</span></button>
    </div>
    <el-scrollbar class="assetList">
      <template v-if="activeKind === 'character'">
        <article v-for="group in characterGroups" :key="group.id" class="characterGroup">
          <button type="button" class="assetCard" :class="{ active: group.id === selectedId }" @click="emit('design', 'character', group.id)">
            <div class="assetVisual character">
              <span class="assetSelect" :class="{ active: selectedIds.has(group.id) }" role="checkbox" :aria-checked="selectedIds.has(group.id)" tabindex="0" @click.stop="toggleSelection(group.id)" @keydown.enter.stop="toggleSelection(group.id)">{{ selectedIds.has(group.id) ? "✓" : "" }}</span>
              <img v-if="group.images.length" :src="group.images[0]" :alt="group.name" />
              <icon-user v-else :size="22" />
            </div>
            <div class="assetCaption">
              <div class="assetName"><strong>{{ group.name }}</strong><el-tag size="small" :type="group.confirmed ? 'success' : 'info'">{{ group.confirmed ? '已确认' : '草稿' }}</el-tag></div>
              <div class="assetMeta"><small>{{ group.voice || '未绑定音色' }}</small><span v-if="group.variantCount" class="variantCount">{{ group.variantCount }} 个变体</span></div>
              <span class="assetActionHint">{{ group.images.length ? "查看 AI 图 · 编辑设定" : "去生成 AI 图" }}</span>
            </div>
          </button>
          <div v-if="group.variants.length" class="variantList">
            <button v-for="variant in group.variants" :key="variant.id" type="button" class="variantItem" :class="{ active: variant.id === selectedId }" @click="emit('design', 'character', variant.id, group.id)">
              <span class="variantThumb"><img v-if="variant.images.length" :src="variant.images[0]" :alt="variant.name" /><icon-user v-else :size="13" /></span>
              <span class="variantLabel"><strong>{{ variant.name }}</strong><small>{{ variant.code }}</small></span>
              <el-tag size="small" :type="variant.images.length ? 'success' : 'info'">{{ variant.images.length ? '已生成' : '待生成' }}</el-tag>
            </button>
          </div>
        </article>
        <button type="button" class="addCard" @click="emit('add', activeKind)"><icon-plus :size="18" /><span>添加{{ kindLabel(activeKind) }}</span></button>
        <el-empty v-if="!characterGroups.length" description="当前分类还没有资产" :imageSize="54" />
      </template>
      <template v-else>
        <button v-for="card in cards" :key="card.id" type="button" class="assetCard" :class="{ active: card.id === selectedId }" @click="emit('design', card.kind, card.id)">
          <div class="assetVisual" :class="card.kind">
            <span class="assetSelect" :class="{ active: selectedIds.has(card.id) }" role="checkbox" :aria-checked="selectedIds.has(card.id)" tabindex="0" @click.stop="toggleSelection(card.id)" @keydown.enter.stop="toggleSelection(card.id)">{{ selectedIds.has(card.id) ? "✓" : "" }}</span>
            <img v-if="card.images.length" :src="card.images[0]" :alt="card.name" />
            <component v-else :is="fallbackIcon(card.kind)" :size="22" />
          </div>
          <div class="assetCaption">
            <div class="assetName"><strong>{{ card.name }}</strong><el-tag size="small" :type="card.confirmed ? 'success' : 'info'">{{ card.confirmed ? '已确认' : '草稿' }}</el-tag></div>
            <small>{{ card.kind === 'location' ? card.timeOfDay || '场景设定' : '道具设定' }}</small>
            <span class="assetActionHint">{{ card.images.length ? "查看 AI 图 · 编辑设定" : "去生成 AI 图" }}</span>
          </div>
        </button>
        <button type="button" class="addCard" @click="emit('add', activeKind)"><icon-plus :size="18" /><span>添加{{ kindLabel(activeKind) }}</span></button>
        <el-empty v-if="!cards.length" description="当前分类还没有资产" :imageSize="54" />
      </template>
    </el-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ProductionCharacter, ProductionDocument } from "@solodrama/production";
import { IconBox, IconBuilding, IconPlus, IconUser } from "@tabler/icons-vue";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type AssetKind = "character" | "location" | "prop";
type AssetCard = { id: string; kind: AssetKind; name: string; confirmed: boolean; voice: string; timeOfDay: string; images: string[] };
type CharacterVariant = { id: string; name: string; code: string; images: string[] };
type CharacterGroup = { id: string; name: string; confirmed: boolean; voice: string; images: string[]; variants: CharacterVariant[]; variantCount: number };

const props = defineProps<{ document: ProductionDocument; directory: string; selectedId?: string; kind?: AssetKind; showToolbar?: boolean }>();
const emit = defineEmits<{ design: [kind: AssetKind, id: string, variantOwnerId?: string]; add: [kind: AssetKind]; globalStyle: []; extract: []; generateSelected: [items: Array<{ kind: AssetKind; id: string }>]; "update:kind": [kind: AssetKind] }>();
const activeKind = ref<AssetKind>(props.kind ?? "character");
const selectedIds = ref(new Set<string>());
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets);
watch(() => props.kind, kind => { if (kind) activeKind.value = kind; });
function selectKind(kind: AssetKind) {
  activeKind.value = kind;
  emit("update:kind", kind);
}

function parseCharacterVariant(name: string) {
  const match = name.trim().match(/^(.+?)[·・](.+?)[（(](C-S\d{2}-\d{2})[）)]$/i);
  if (!match) return undefined;
  return { ownerName: match[1].trim(), name: match[2].trim(), code: match[3].toUpperCase() };
}
function assetImages(asset: { masterImageAssetId?: string; referenceImages: Array<{ assetId: string }> }) {
  const ids = [asset.masterImageAssetId, ...asset.referenceImages.map(reference => reference.assetId)].filter((id): id is string => !!id);
  return [...new Set(ids)].map(id => assetUrls.value[id]).filter((url): url is string => !!url);
}
const characterGroups = computed<CharacterGroup[]>(() => {
  const primaryCharacters = props.document.characters.filter(character => !parseCharacterVariant(character.name));
  const ownersByName = new Map<string, ProductionCharacter[]>();
  for (const character of primaryCharacters) {
    const key = character.name.trim().toLocaleLowerCase();
    ownersByName.set(key, [...(ownersByName.get(key) ?? []), character]);
  }
  const groupedIds = new Set<string>();
  const variantsByOwner = new Map<string, CharacterVariant[]>();
  for (const character of props.document.characters) {
    const parsed = parseCharacterVariant(character.name);
    if (!parsed) continue;
    const owners = ownersByName.get(parsed.ownerName.toLocaleLowerCase()) ?? [];
    if (owners.length !== 1) continue;
    const owner = owners[0]!;
    groupedIds.add(character.id);
    const variants = variantsByOwner.get(owner.id) ?? [];
    variants.push({ id: character.id, name: parsed.name, code: parsed.code, images: assetImages(character) });
    variantsByOwner.set(owner.id, variants);
  }
  return props.document.characters.filter(character => !groupedIds.has(character.id)).map(character => {
    const variants = variantsByOwner.get(character.id) ?? [];
    return {
      id: character.id,
      name: character.name,
      confirmed: character.confirmed,
      voice: [character.voice.voiceId, character.voice.providerId].filter(Boolean).join(" · "),
      images: assetImages(character),
      variants,
      variantCount: variants.length + (character.variants?.length ?? 0),
    };
  });
});
const filters = computed(() => [
  { kind: "character" as const, label: "角色", count: characterGroups.value.length },
  { kind: "location" as const, label: "场景", count: props.document.locations.length },
  { kind: "prop" as const, label: "道具", count: props.document.props.length },
]);
const cards = computed<AssetCard[]>(() => {
  if (activeKind.value === "location") return props.document.locations.map(item => ({
    id: item.id, kind: "location", name: item.name, confirmed: item.confirmed, voice: "", timeOfDay: item.timeOfDay, images: assetImages(item),
  }));
  if (activeKind.value === "prop") return props.document.props.map(item => ({
    id: item.id, kind: "prop", name: item.name, confirmed: item.confirmed, voice: "", timeOfDay: "", images: assetImages(item),
  }));
  return [];
});
const activeItems = computed(() => activeKind.value === "character"
  ? characterGroups.value.map(item => ({ kind: "character" as const, id: item.id }))
  : cards.value.map(item => ({ kind: item.kind, id: item.id })));
const selectedItems = computed(() => activeItems.value.filter(item => selectedIds.value.has(item.id)));
const allSelected = computed(() => activeItems.value.length > 0 && activeItems.value.every(item => selectedIds.value.has(item.id)));
function toggleSelection(id: string) {
  const next = new Set(selectedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedIds.value = next;
}
function toggleAll() {
  selectedIds.value = allSelected.value ? new Set() : new Set(activeItems.value.map(item => item.id));
}
function generateSelected() {
  if (!selectedItems.value.length) return;
  emit("generateSelected", selectedItems.value);
}
function kindLabel(kind: AssetKind) { return { character: "角色", location: "场景", prop: "道具" }[kind]; }
function fallbackIcon(kind: AssetKind) { return kind === "character" ? IconUser : kind === "location" ? IconBuilding : IconBox; }
</script>

<style scoped lang="scss">
.assetOverview { display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 14px; min-height: 0; padding: 0; background: transparent; }
.assetHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.assetHeader .eyebrow { margin: 0; color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
.assetHeader h2 { margin: 4px 0 0; font-size: 20px; letter-spacing: -.02em; }
.assetHeader p { margin: 5px 0 0; color: var(--studio-text-muted); font-size: 12px; line-height: 1.5; }
.headerActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.headerActions .el-button { margin: 0 !important; }
.assetToolbar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; max-width: 520px; }
.assetToolbar button { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; padding: 8px 6px; border: 1px solid var(--studio-border); border-radius: 9px; color: var(--studio-text-soft); background: var(--studio-surface); cursor: pointer; }
.assetToolbar button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.assetToolbar button span { font-size: 10px; opacity: .72; }
.assetList { min-height: 0; }
.assetList :deep(.el-scrollbar__view) { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; align-items: start; padding-bottom: 6px; }
.characterGroup { display: grid; min-width: 0; gap: 7px; align-content: start; }
.assetCard { display: grid; width: 100%; height: 208px; grid-template-rows: 150px 58px; padding: 0; overflow: hidden; border: 1px solid var(--studio-border); border-radius: 12px; color: inherit; background: var(--studio-surface); text-align: left; cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.assetCard:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--el-color-primary) 40%, var(--studio-border)); box-shadow: 0 8px 20px rgb(31 43 64 / 9%); }
.assetCard:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
.assetCard.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 18%, transparent); }
.assetVisual { position: relative; display: grid; width: 100%; height: 150px; place-items: center; overflow: hidden; color: var(--el-text-color-placeholder); background: linear-gradient(135deg, var(--el-fill-color-extra-light), var(--el-fill-color-light)); }
.assetVisual::before { position: absolute; inset: 0; background-image: repeating-linear-gradient(135deg, transparent 0 10px, color-mix(in srgb, var(--el-border-color) 28%, transparent) 10px 11px); content: ""; opacity: .65; }
.assetVisual img { position: relative; z-index: 1; width: 100%; height: 100%; object-fit: contain; background: var(--el-fill-color-extra-light); }
.assetVisual > svg { position: relative; z-index: 1; }
.assetSelect { position: absolute; z-index: 2; left: 9px; top: 9px; display: grid; width: 22px; height: 22px; place-items: center; border: 1px solid var(--el-border-color-darker); border-radius: 6px; color: transparent; background: color-mix(in srgb, var(--studio-surface) 92%, transparent); font-size: 12px; font-weight: 800; cursor: pointer; }
.assetSelect.active { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
.assetCaption { display: grid; min-width: 0; align-content: center; gap: 2px; padding: 6px 10px; }
.assetName { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 6px; }
.assetName strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.assetCaption small, .assetMeta small { overflow: hidden; color: var(--studio-text-muted); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.assetMeta { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 6px; }
.variantCount { flex-shrink: 0; color: var(--el-color-primary); font-size: 10px; }
.assetActionHint { overflow: hidden; color: var(--el-color-primary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.variantList { display: grid; gap: 5px; padding: 6px; border: 1px solid var(--studio-border-soft); border-radius: 9px; background: var(--studio-surface-soft); }
.variantItem { display: grid; min-width: 0; grid-template-columns: 38px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 7px; border: 1px solid transparent; border-radius: 7px; color: inherit; background: transparent; text-align: left; cursor: pointer; }
.variantItem:hover, .variantItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }
.variantThumb { display: grid; width: 38px; height: 38px; place-items: center; overflow: hidden; border-radius: 6px; color: var(--el-text-color-placeholder); background: var(--el-fill-color-light); }
.variantThumb img { width: 100%; height: 100%; object-fit: contain; background: var(--studio-surface); }
.variantLabel { display: grid; min-width: 0; gap: 1px; }
.variantLabel strong, .variantLabel small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.variantLabel strong { font-size: 12px; font-weight: 600; }
.variantLabel small { color: var(--studio-text-muted); font-size: 9px; }
.addCard { display: flex; width: 100%; height: 208px; align-items: center; justify-content: center; gap: 7px; border: 1px dashed var(--el-border-color-darker); border-radius: 12px; color: var(--studio-text-muted); background: var(--studio-surface-soft); cursor: pointer; }
.addCard:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.assetList :deep(.el-empty) { grid-column: 1 / -1; }
@media (max-width: 760px) {
  .assetHeader { flex-direction: column; }
  .headerActions { justify-content: flex-start; }
  .assetList :deep(.el-scrollbar__view) { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
}
@media (prefers-reduced-motion: reduce) { .assetCard { transition: none; } }
</style>