<template>
  <div class="imagePromptPreset">
    <el-dropdown trigger="click" :disabled="disabled" @command="openPreset">
      <el-button text :icon="IconUserSquareRounded" :disabled="disabled">提示词设定<icon-chevron-down :size="14" /></el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item command="fourView">角色四视图</el-dropdown-item>
          <el-dropdown-item command="characterSheet">角色设定卡</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <el-dialog v-model="visible" :title="preset === 'fourView' ? '角色四视图提示词' : '角色设定卡提示词'" width="min(720px, 94vw)" appendToBody>
      <el-form labelPosition="top">
        <div class="formGrid">
          <el-form-item label="角色名称"><el-input v-model="subjectName" maxlength="80" placeholder="例如：林晚" /></el-form-item>
          <el-form-item label="服装与配色"><el-input v-model="outfit" maxlength="500" placeholder="例如：深灰风衣、黑色长靴、银色耳饰" /></el-form-item>
        </div>
        <el-form-item label="外貌与身份特征"><el-input v-model="appearance" type="textarea" :rows="3" maxlength="2000" placeholder="年龄、发型、脸型、体型、身份、标志性细节" /></el-form-item>
        <el-form-item label="补充要求（可选）"><el-input v-model="notes" type="textarea" :rows="2" maxlength="2000" placeholder="例如：冷峻疏离；不要文字；保持纯色背景" /></el-form-item>
        <el-form-item label="提示词预览"><el-input v-model="preview" type="textarea" :autosize="{ minRows: 8, maxRows: 18 }" resize="none" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible = false">取消</el-button><el-button @click="rebuild">重新生成</el-button><el-button type="primary" @click="apply">使用此提示词</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { ElButton, ElDialog, ElDropdown, ElDropdownItem, ElDropdownMenu, ElForm, ElFormItem, ElInput } from "element-plus";
import { IconChevronDown, IconUserSquareRounded } from "@tabler/icons-vue";
import { buildImagePromptPreset } from "@solodrama/production";

type Preset = "fourView" | "characterSheet";
const props = withDefaults(defineProps<{ stylePrompt?: string; projectName?: string; disabled?: boolean }>(), {
  stylePrompt: "", projectName: "", disabled: false,
});
const emit = defineEmits<{ apply: [prompt: string, preset: Preset] }>();
const visible = ref(false);
const preset = ref<Preset>("fourView");
const subjectName = ref("主角");
const appearance = ref("");
const outfit = ref("");
const notes = ref("");
const preview = ref("");

function openPreset(command: string) {
  if (command !== "fourView" && command !== "characterSheet") return;
  preset.value = command;
  if (!subjectName.value.trim() || subjectName.value === "主角") subjectName.value = props.projectName ? `${props.projectName}主角` : "主角";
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
.formGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (max-width: 620px) { .formGrid { grid-template-columns: 1fr; } }
</style>
