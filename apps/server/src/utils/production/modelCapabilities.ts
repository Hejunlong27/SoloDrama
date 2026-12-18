import { resolveVideoModelCapability, type VideoModelCapability } from "@solodrama/production";
import { canonicalMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { listMediaModels } from "@/utils/media/generation";

type ProductionVideoModelIdentity = {
  providerId?: string;
  modelId?: string;
  label?: string;
  durationResolutionMap?: { duration: number[]; resolution: string[] }[];
};

export async function resolveProductionVideoCapability(model: ProductionVideoModelIdentity): Promise<VideoModelCapability> {
  const catalog = await listMediaModels().catch(() => []);
  const providerId = canonicalMediaProviderId(model.providerId ?? "");
  const found = catalog.find(item => canonicalMediaProviderId(item.providerId) === providerId && item.modelId === model.modelId && item.type === "video");
  return resolveVideoModelCapability(found ?? model);
}
