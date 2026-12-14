import axios from "axios";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { buildProjectSettings, type ProjectSetupValue } from "@/lib/projectDefaults";
import { projectSettingsPath } from "@solodrama/node-shared/projectSettings";

export const initialCanvasPath = "画布1.json";

export async function initializeStudioProject(directory: string, value: ProjectSetupValue) {
  const files = useWorkspaceFiles(directory);
  await files.mkdir(".solodrama").catch((error: unknown) => {
    const code = axios.isAxiosError<{ data?: { code?: string } }>(error) ? error.response?.data?.data?.code : undefined;
    if (code !== "EEXIST") throw error;
  });
  const settings = buildProjectSettings(value);
  await files.writeJson(projectSettingsPath, settings);
  await files.writeJson(initialCanvasPath, {
    solodramaCanvas: true,
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  }, true);
  return settings;
}
