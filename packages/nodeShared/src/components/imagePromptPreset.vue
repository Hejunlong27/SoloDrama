<template>
  <div class="imagePromptPreset">
    <el-dropdown trigger="click" :disabled="disabled" @command="openPreset">
      <el-button text :icon="IconSparkles" :disabled="disabled">提示词预设<icon-chevron-down :size="14" /></el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="option in presetOptions" :key="option.kind" :command="option.kind">{{ option.label }}</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <el-dialog v-model="visible" :title="activeOption.title" width="min(760px, 94vw)" appendToBody>
      <el-alert title="预设只在你主动选择时加入当前提示词；不选择预设时，任务完全按你填写的提示词提交。" type="info" :closable="false" showIcon />
      <el-form labelPosition="top" class="presetForm">
        <div class="formGrid">
          <el-form-item :label="activeOption.subjectLabel"><el-input v-model="subjectName" maxlength="80" :placeholder="`例如：${activeOption.defaultSubject}`" /></el-form-item>
          <el-form-item :label="activeOption.outfitLabel"><el-input v-model="outfit" maxlength="1000" placeholder="补充服装、光照、材质、配色或状态" /></el-form-item>
        </div>
        <el-form-item :label="activeOption.appearanceLabel"><el-input v-model="appearance" type="textarea" :rows="4" maxlength="4000" placeholder="填写决定生成结果的主体、结构、空间或材质细节" /></el-form-item>
        <el-form-item label="补充要求（可选）"><el-input v-model="notes" type="textarea" :rows="2" maxlength="2000" placeholder="例如：不要文字、保持左右朝向、仅一个主体" /></el-form-item>
        <el-form-item label="提示词预览"><el-input v-model="preview" type="textarea" :autosize="{ minRows: 9, maxRows: 20 }" resize="none" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible = false">取消</el-button><el-button @click="rebuild">重新生成</el-button><el-button type="primary" @click="apply">使用此预设</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElAlert, ElButton, ElDialog, ElDropdown, ElDropdownItem, ElDropdownMenu, ElForm, ElFormItem, ElInput } from "element-plus";
import { IconChevronDown, IconSparkles } from "@tabler/icons-vue";
import { buildImagePromptPreset, imagePromptPresetOptions, type ImagePromptPresetKind } from "@solodrama/production";

const props = withDefaults(defineProps<{ stylePrompt?: string; projectName?: string; disabled?: boolean }>(), {
  stylePrompt: "", projectName: "", disabled: false,
});
const emit = defineEmits<{ apply: [prompt: string, preset: ImagePromptPresetKind] }>();
const presetOptions = imagePromptPresetOptions;
const visible = ref(false);
const preset = ref<ImagePromptPresetKind>("fourView");
const activeOption = computed(() => presetOptions.find(item => item.kind === preset.value) ?? presetOptions[0]);
const subjectName = ref("");
const appearance = ref("");
const outfit = ref("");
const notes = ref("");
const preview = ref("");

function openPreset(command: string) {
  const option = presetOptions.find(item => item.kind === command);
  if (!option) return;
  preset.value = option.kind;
  if (!subjectName.value.trim()) subjectName.value = props.projectName ? `${props.projectName}${option.defaultSubject}` : option.defaultSubject;
  visible.value = true;
  rebuild();
}

function rebuild() {
  preview.value = buildImagePromptPreset(preset.value, {
    subjectName: subjectName.value,
    appearance: appearance.value,
    outfit: outfit.value,
    notes: notes.value,
    stylePrompt: props.stylePrompt,
  });
}

function apply() {
  if (!preview.value.trim()) rebuild();
  emit("apply", preview.value.trim(), preset.value);
  visible.value = false;
}
</script>

<style scoped lang="scss">
.imagePromptPreset { display: inline-flex; }
.presetForm { margin-top: 14px; }
.formGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (max-width: 620px) { .formGrid { grid-template-columns: 1fr; } }
</style>
