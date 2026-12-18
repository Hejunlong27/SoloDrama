import { resolveVideoModelCapability, type VideoModelCapability } from "@solodrama/production";
import { listMediaModels } from "@/utils/media/generation";

type ProductionVideoModelIdentity = {
  providerId?: string;
  modelId?: string;
  label?: string;
  durationResolutionMap?: { duration: number[]; resolution: string[] }[];
};

export async function resolveProductionVideoCapability(model: ProductionVideoModelIdentity): Promise<VideoModelCapability> {
  const catalog = await listMediaModels().catch(() => []);
  const found = catalog.find(item => item.providerId === model.providerId && item.modelId === model.modelId && item.type === "video");
  return resolveVideoModelCapability(found ?? model);
}