import { onScopeDispose, reactive, shallowRef, toValue, watch, type MaybeRefOrGetter } from "vue";
import type { ProductionAsset } from "@solodrama/production";
import useWorkspaceFiles from "@/lib/workspaceFiles";

type LazyUrlState = { revision: number; release?: () => void };

export function useProductionAssetUrls(
  directory: MaybeRefOrGetter<string>,
  assets: MaybeRefOrGetter<ProductionAsset[]>,
  mediaTypes: MaybeRefOrGetter<ProductionAsset["type"][]> = ["image"],
) {
  const files = useWorkspaceFiles(directory);
  const urls = reactive<Record<string, string>>({});
  const maxConcurrent = 4;
  const states = new Map<string, LazyUrlState>();
  let revision = 0;
  let currentGeneration = { revision: 0, active: 0, queue: [] as string[] };
  let allowed = new Set<ProductionAsset["type"]>();
  let assetById = new Map<string, ProductionAsset>();

  // ACT: 模板首次读取某个资产 id 时才发请求，避免打开分镜页就一次性拉取整包素材。
  const assetUrls = shallowRef<Record<string, string>>(new Proxy(urls, {
    get(target, property, receiver) {
      if (typeof property === "string") requestUrl(property);
      return Reflect.get(target, property, receiver);
    },
  }));

  function pump() {
    const generation = currentGeneration;
    while (generation.active < maxConcurrent && generation.queue.length) {
      const id = generation.queue.shift()!;
      const state = states.get(id);
      if (!state || state.revision !== generation.revision) continue;
      const asset = assetById.get(id);
      if (!asset) continue;
      const shared = files.acquireUrl(asset.path, asset.mimeType);
      state.release = shared.release;
      generation.active += 1;
      shared.url.then(url => {
        if (generation.revision !== revision) {
          shared.release();
          return;
        }
        urls[id] = url;
      }, () => {
        // 保留失败状态到本次素材集合重置，避免模板反复触发同一失败读取。
      }).finally(() => {
        generation.active = Math.max(0, generation.active - 1);
        if (generation.revision === revision) pump();
      });
    }
  }

  function requestUrl(id: string) {
    if (!id || states.has(id) || !assetById.has(id)) return;
    states.set(id, { revision });
    currentGeneration.queue.push(id);
    pump();
  }

  function resetUrls() {
    revision += 1;
    for (const state of states.values()) state.release?.();
    states.clear();
    currentGeneration = { revision, active: 0, queue: [] };
    for (const key of Object.keys(urls)) delete urls[key];
    allowed = new Set(toValue(mediaTypes));
    assetById = new Map(toValue(assets).filter(asset => allowed.has(asset.type)).map(asset => [asset.id, asset]));
  }

  watch(
    [() => toValue(assets).map(asset => `${asset.id}:${asset.path}:${asset.mimeType}:${asset.type}`).join("|"), () => toValue(mediaTypes).join("|")],
    () => resetUrls(),
    { immediate: true },
  );
  onScopeDispose(() => {
    revision += 1;
    for (const state of states.values()) state.release?.();
    states.clear();
    currentGeneration = { revision, active: 0, queue: [] };
  });
  return { assetUrls, resetUrls };
}
