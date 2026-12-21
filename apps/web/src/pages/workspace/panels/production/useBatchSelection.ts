import { ref } from "vue";

export default function useBatchSelection() {
  const selectedIds = ref<string[]>([]);

  function has(id: string) {
    return selectedIds.value.includes(id);
  }

  function toggle(id: string) {
    selectedIds.value = has(id) ? selectedIds.value.filter(item => item !== id) : [...selectedIds.value, id];
  }

  function selectMany(ids: string[]) {
    selectedIds.value = [...new Set(ids)];
  }

  function clear() {
    selectedIds.value = [];
  }

  return { selectedIds, has, toggle, selectMany, clear };
}
