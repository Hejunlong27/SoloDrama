<template>
  <section class="settingSection" aria-labelledby="styleLibraryTitle">
    <div class="settingHeader">
      <div class="settingInfo">
        <h3 id="styleLibraryTitle">画风库</h3>
        <p class="description">默认启用 {{ defaultEnabledStyleKeys.length }} 项短剧、电影和动画常用风格；其他画风可在画风库中按需开启。</p>
      </div>
      <el-button aria-label="管理画风库" @click="open">管理画风库</el-button>
    </div>
    <div class="enabledSummary"><span>已启用</span><strong>{{ generalSettings.enabledStyleKeys.length }}</strong><span>/ {{ styleLibrary.length }} 项</span></div>
  </section>

  <el-dialog v-model="visible" title="画风库" width="min(920px, 94vw)" appendToBody destroyOnClose>
    <div class="dialogToolbar">
      <el-input v-model="search" clearable placeholder="搜索中文名、英文名或画风标识" />
      <el-button @click="restoreRecommended">恢复推荐 {{ defaultEnabledStyleKeys.length }} 项</el-button>
    </div>
    <div class="selectionSummary">已选择 {{ selectedKeys.length }} 项；至少保留一项。</div>
    <el-scrollbar maxHeight="62vh">
      <section v-for="group in filteredGroups" :key="group.key" class="styleGroup">
        <h4>{{ group.label }}</h4>
        <el-checkbox-group v-model="selectedKeys" class="styleList">
          <el-checkbox v-for="item in group.styles" :key="item.key" :value="item.key" class="styleRow" :class="{ selected: selectedKeys.includes(item.key) }">
            <span class="styleText"><strong>{{ item.title }}</strong><small>{{ item.nameEn }} · {{ item.key }}</small></span>
          </el-checkbox>
        </el-checkbox-group>
      </section>
      <el-empty v-if="!filteredGroups.length" description="没有匹配的画风" />
    </el-scrollbar>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="save">保存画风库</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { defaultEnabledStyleKeys, styleGroups, styleLibrary, writeEnabledStyleKeys } from "@solodrama/node-shared/styleLibrary";
import { generalSettings, updateGeneralSettings } from "@/stores/settings";

const visible = ref(false);
const search = ref("");
const selectedKeys = ref<string[]>([]);
const filteredGroups = computed(() => {
  const query = search.value.trim().toLowerCase();
  return styleGroups.map(group => ({
    ...group,
    styles: group.styles.filter(item => !query || [item.title, item.nameZh, item.nameEn, item.key].some(value => value.toLowerCase().includes(query))),
  })).filter(group => group.styles.length);
});

function open() {
  selectedKeys.value = [...generalSettings.value.enabledStyleKeys];
  visible.value = true;
}

function restoreRecommended() {
  selectedKeys.value = [...defaultEnabledStyleKeys];
}

function save() {
  if (!selectedKeys.value.length) return void ElMessage.warning("请至少保留一项画风");
  const enabledStyleKeys = writeEnabledStyleKeys(selectedKeys.value);
  updateGeneralSettings({ enabledStyleKeys });
  visible.value = false;
  ElMessage.success("画风库已更新");
}
</script>

<style scoped lang="scss">
.settingHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.settingInfo {
  min-width: 0;
  h3 { margin: 0; color: var(--el-text-color-primary); font-size: 14px; font-weight: 600; }
  .description { margin: 6px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
}
.enabledSummary { display: flex; align-items: baseline; gap: 5px; margin-top: 12px; color: var(--el-text-color-secondary); font-size: 11px; strong { color: var(--el-color-primary); font-size: 20px; } }
.dialogToolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; }
.selectionSummary { margin: 10px 0 14px; color: var(--el-text-color-secondary); font-size: 11px; }
.styleGroup { & + & { margin-top: 18px; } h4 { margin: 0 0 8px; font-size: 13px; } }
.styleList { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.styleRow { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 9px 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-fill-color-lighter); cursor: pointer; &.selected { border-color: var(--el-color-primary-light-5); background: var(--el-color-primary-light-9); } }
.styleText { display: grid; min-width: 0; gap: 2px; strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } strong { font-size: 12px; } small { color: var(--el-text-color-secondary); font-size: 10px; } }
@media (max-width: 680px) { .settingHeader { flex-direction: column; align-items: flex-start; } .dialogToolbar { grid-template-columns: 1fr; } .styleList { grid-template-columns: 1fr; } }
</style>
