import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from "vue";
import type { ProductionAsset } from "@solodrama/production";
import useWorkspaceFiles from "@/lib/workspaceFiles";

export function useProductionAssetUrls(
  directory: MaybeRefOrGetter<string>,
  assets: MaybeRefOrGetter<ProductionAsset[]>,
  mediaTypes: MaybeRefOrGetter<ProductionAsset["type"][]> = ["image"],
) {
  const files = useWorkspaceFiles(directory);
  const assetUrls = ref<Record<string, string>>({});
  const releases = new Map<string, () => void>();
  function releaseAll() {
    for (const release of releases.values()) release();
    releases.clear();
    assetUrls.value = {};
  }
  async function load(items: ProductionAsset[]) {
    releaseAll();
    const allowed = new Set(toValue(mediaTypes));
    await Promise.all(items.filter(asset => allowed.has(asset.type)).map(async asset => {
      const shared = files.acquireUrl(asset.path, asset.mimeType);
      releases.set(asset.id, shared.release);
      try { assetUrls.value[asset.id] = await shared.url; }
      catch {
        shared.release();
        releases.delete(asset.id);
        delete assetUrls.value[asset.id];
      }
    }));
  }
  watch([() => toValue(assets).map(asset => `${asset.id}:${asset.path}:${asset.mimeType}:${asset.type}`).join("|"), () => toValue(mediaTypes).join("|")], () => { void load(toValue(assets)); }, { immediate: true });
  onScopeDispose(releaseAll);
  return { assetUrls };
}
