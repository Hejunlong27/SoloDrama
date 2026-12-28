<template>
  <el-dialog
    v-model="visible"
    :title="`${providerName} API Key`"
    width="min(760px, calc(100vw - 32px))"
    alignCenter
    appendToBody
    destroyOnClose
    :closeOnClickModal="false">
    <div class="keyManager">
      <p class="keyManagerHint">同一供应商可保存多个 API Key。选择模型后，这些模型优先使用该 Key；不选择模型时，作为该供应商其余模型的默认 Key。</p>
      <div v-if="entries.length" class="keyList">
        <article v-for="(entry, index) in entries" :key="entry.id" class="keyItem">
          <div class="keyHeader">
            <el-input v-model="entry.name" maxlength="128" placeholder="Key 名称，例如：主力账号" aria-label="Key 名称" />
            <el-button text type="danger" :icon="IconTrash" :aria-label="`删除 ${entry.name || 'API Key'}`" @click="removeKey(index)" />
          </div>
          <el-form labelPosition="top" @submit.prevent>
            <el-form-item label="API Key" required>
              <el-input v-model="entry.apiKey" type="password" showPassword autocomplete="off" maxlength="8192" />
            </el-form-item>
            <el-form-item label="适用模型">
              <el-select
                v-model="entry.models"
                multiple
                filterable
                collapseTags
                collapseTagsTooltip
                clearable
                :placeholder="models.length ? '不选择表示全部模型' : '暂无可选模型，默认适用全部模型'"
                aria-label="适用模型">
                <el-option v-for="model in models" :key="model.id" :label="model.label" :value="model.id">
                  <span>{{ model.label }}</span>
                  <small>{{ model.id }}</small>
                </el-option>
              </el-select>
            </el-form-item>
          </el-form>
        </article>
      </div>
      <div v-else class="emptyKeys">
        <span>尚未配置 API Key</span>
      </div>
      <el-button :icon="IconPlus" :disabled="entries.length >= 50" @click="addKey">添加 API Key</el-button>
      <el-alert v-if="error" :title="error" type="error" :closable="false" showIcon />
    </div>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { IconPlus, IconTrash } from "@tabler/icons-vue";
import { normalizeProviderApiKeys, type ProviderApiKeyEntry } from "@solodrama/providers/providerKeys";

type ModelOption = { id: string; label: string };

const props = defineProps<{
  providerName: string;
  models: ModelOption[];
  config: Record<string, unknown>;
}>();
const visible = defineModel<boolean>({ default: false });
const emit = defineEmits<{ save: [entries: ProviderApiKeyEntry[]] }>();
const entries = ref<ProviderApiKeyEntry[]>([]);
const error = ref("");

watch(visible, value => {
  if (!value) return;
  error.value = "";
  entries.value = structuredClone(normalizeProviderApiKeys(props.config.apiKeys, props.config.apiKey));
}, { immediate: true });

function addKey() {
  if (entries.value.length >= 50) return;
  entries.value.push({ id: crypto.randomUUID(), name: `Key ${entries.value.length + 1}`, apiKey: "", models: [] });
}

function removeKey(index: number) {
  entries.value.splice(index, 1);
}

function save() {
  const normalized = entries.value.map((entry, index) => ({
    id: entry.id || `key${index + 1}`,
    name: entry.name.trim() || `Key ${index + 1}`,
    apiKey: entry.apiKey.trim(),
    models: [...new Set(entry.models.map(model => model.trim()).filter(Boolean))],
  }));
  if (normalized.some(entry => !entry.apiKey)) {
    error.value = "请填写每个 API Key，或删除不需要的 Key";
    return;
  }
  if (normalized.length && new Set(normalized.map(entry => entry.name)).size !== normalized.length) {
    error.value = "Key 名称不能重复";
    return;
  }
  emit("save", normalized);
}
</script>

<style lang="scss" scoped>
.keyManager {
  display: grid;
  gap: 14px;

  .keyManagerHint {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }

  .keyList {
    display: grid;
    gap: 12px;
    max-height: min(56dvh, 520px);
    overflow-y: auto;
    padding-right: 2px;
  }

  .keyItem {
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);

    .keyHeader {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 8px;
      align-items: center;
      margin-bottom: 8px;
    }

    :deep(.el-form-item) {
      margin-bottom: 10px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    .el-select {
      width: 100%;
    }

    :deep(.el-select-dropdown__item) {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }

    small {
      color: var(--el-text-color-placeholder);
    }
  }

  .emptyKeys {
    display: grid;
    min-height: 88px;
    place-items: center;
    border: 1px dashed var(--el-border-color);
    border-radius: 10px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }
}
</style>
