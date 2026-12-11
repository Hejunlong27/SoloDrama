<template>
  <div class="assetOverview">
    <header class="assetHeader">
      <div><p class="eyebrow">ASSET MATRIX</p><h2>角色与场景</h2><p>矩阵浏览角色、场景和道具；点击资产打开参考图、生图提示词与变体设置。</p></div>
      <div class="headerActions"><el-button size="small" @click="emit('extract')">提取资产</el-button><el-button size="small" :disabled="!activeItems.length" @click="toggleAll">{{ allSelected ? "清空勾选" : "全选当前类" }}</el-button><el-button size="small" type="primary" :disabled="!selectedItems.length" @click="generateSelected">生成已选 {{ selectedItems.length }}</el-button><el-button size="small" @click="emit('globalStyle')">全局画风</el-button><el-button size="small" type="primary" plain @click="emit('add', activeKind)">新增{{ kindLabel(activeKind) }}</el-button></div>
    </header>
    <div class="assetToolbar">
      <button v-for="item in filters" :key="item.kind" type="button" :class="{ active: activeKind === item.kind }" @click="activeKind = item.kind">{{ item.label }}<span>{{ item.count }}</span></button>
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
          </div>
        </button>
        <button type="button" class="addCard" @click="emit('add', activeKind)"><icon-plus :size="18" /><span>添加{{ kindLabel(activeKind) }}</span></button>
        <el-empty v-if="!cards.length" description="当前分类还没有资产" :imageSize="54" />
      </template>
    </el-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ProductionCharacter, ProductionDocument } from "@solodrama/production";
import { IconBox, IconBuilding, IconPlus, IconUser } from "@tabler/icons-vue";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type AssetKind = "character" | "location" | "prop";
type AssetCard = { id: string; kind: AssetKind; name: string; confirmed: boolean; voice: string; timeOfDay: string; images: string[] };
type CharacterVariant = { id: string; name: string; code: string; images: string[] };
type CharacterGroup = { id: string; name: string; confirmed: boolean; voice: string; images: string[]; variants: CharacterVariant[]; variantCount: number };

const props = defineProps<{ document: ProductionDocument; directory: string; selectedId?: string }>();
const emit = defineEmits<{ design: [kind: AssetKind, id: string, variantOwnerId?: string]; add: [kind: AssetKind]; globalStyle: []; extract: []; generateSelected: [items: Array<{ kind: AssetKind; id: string }>] }>();
const activeKind = ref<AssetKind>("character");
const selectedIds = ref(new Set<string>());
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets);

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
.assetOverview { display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 12px; min-height: 620px; padding: 12px; border: 1px solid var(--el-border-color-light); border-radius: 16px; background: var(--el-bg-color-overlay); }
.assetHeader { display: grid; gap: 10px; }
.assetHeader .eyebrow { margin: 0; color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
.assetHeader h2 { margin: 4px 0 0; font-size: 18px; }
.assetHeader p { margin: 5px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; }
.headerActions { display: flex; gap: 6px; }
.assetToolbar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
.assetToolbar button { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; padding: 8px 4px; border: 1px solid var(--el-border-color-light); border-radius: 9px; color: var(--el-text-color-secondary); background: var(--el-fill-color-lighter); cursor: pointer; }
.assetToolbar button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.assetToolbar button span { font-size: 10px; opacity: .72; }
.assetList { min-height: 0; }
.assetList :deep(.el-scrollbar__view) { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; align-items: start; }
.characterGroup { display: grid; min-width: 0; gap: 6px; align-content: start; }
.assetCard { display: grid; width: 100%; height: 260px; grid-template-rows: 205px 55px; padding: 0; overflow: hidden; border: 1px solid var(--el-border-color-lighter); border-radius: 12px; color: inherit; background: var(--el-fill-color-lighter); text-align: left; cursor: pointer; transition: border-color .16s ease, background .16s ease, transform .16s ease; }
.assetCard:hover { transform: translateY(-2px); }
.assetCard:hover, .assetCard.active { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.assetVisual { position: relative; display: grid; width: 100%; height: 205px; place-items: center; overflow: hidden; color: var(--el-text-color-placeholder); background: repeating-conic-gradient(#18191e 0 25%, #111217 0 50%) 50% / 16px 16px; }.assetSelect { position: absolute; z-index: 2; left: 9px; top: 9px; display: grid; width: 24px; height: 24px; place-items: center; border: 1px solid color-mix(in srgb, var(--el-border-color) 72%, transparent); border-radius: 7px; color: transparent; background: color-mix(in srgb, var(--el-bg-color) 78%, transparent); font-size: 14px; font-weight: 800; cursor: pointer; }.assetSelect.active { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
.assetVisual img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }
.assetCaption { display: grid; min-width: 0; align-content: center; gap: 4px; padding: 5px 9px; }
.assetName { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 6px; }
.assetName strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.assetCaption small, .assetMeta small { overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.assetMeta { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 6px; }
.variantCount { flex-shrink: 0; color: var(--el-color-primary); font-size: 10px; }
.variantList { display: grid; gap: 5px; padding: 6px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-fill-color-extra-light); }
.variantItem { display: grid; min-width: 0; grid-template-columns: 38px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 7px; border: 1px solid transparent; border-radius: 7px; color: inherit; background: transparent; text-align: left; cursor: pointer; }
.variantItem:hover, .variantItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }
.variantThumb { display: grid; width: 38px; height: 38px; place-items: center; overflow: hidden; border-radius: 6px; color: var(--el-text-color-placeholder); background: var(--el-fill-color); }
.variantThumb img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }
.variantLabel { display: grid; min-width: 0; gap: 1px; }
.variantLabel strong, .variantLabel small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.variantLabel strong { font-size: 12px; font-weight: 600; }
.variantLabel small { color: var(--el-text-color-secondary); font-size: 9px; }
.addCard { display: flex; width: 100%; height: 260px; align-items: center; justify-content: center; gap: 7px; border: 1px dashed var(--el-border-color); border-radius: 10px; color: var(--el-text-color-secondary); background: transparent; cursor: pointer; }
.addCard:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
.assetList :deep(.el-empty) { grid-column: 1 / -1; }
</style>
