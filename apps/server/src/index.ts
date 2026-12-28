import { resolve } from "node:path";
import { createApp } from "./app";
import config from "../../../electrobun.config";

const startTime = Date.now();
const realPort = Number(process.env.SOLODRAMA_SERVER_PORT || 3000);
const realHost = process.env.SOLODRAMA_SERVER_HOST?.trim() || undefined;
if (!Number.isInteger(realPort) || realPort < 1 || realPort > 65535) throw new Error("SOLODRAMA_SERVER_PORT 必须是 1–65535 之间的整数");
// 源码位于 apps/server/src，生产构建位于 build/server，均从文件位置定位根目录。
const fromSource = import.meta.path.endsWith(".ts");
const appDirectory = resolve(import.meta.dirname, fromSource ? "../../.." : "../..");
const dataDirectory = process.env.SOLODRAMA_DATA_DIR ?? resolve(appDirectory, "data");
const app = await createApp({
  webRoot: resolve(appDirectory, "build/web"),
  appVersion: process.env.appVersion ?? config.app.version,
  dataDirectory,
  toolsRoot: resolve(appDirectory, "build/tools"),
  nodesRoot: resolve(appDirectory, "build/nodes"),
  extRoot: resolve(appDirectory, "build/ext"),
  // ACT: 暂不安装内置团队，随团队打包一同恢复。
  // agentsRoot: resolve(appDirectory, "build/agents"),
  providersRoot: resolve(appDirectory, fromSource ? "packages/providers/src" : "build/providers"),
  skillsRoot: resolve(appDirectory, fromSource ? "packages/skills" : "build/skills"),
});
const { applyDefaultEnabledStates } = await import("./utils/skills/files");
await applyDefaultEnabledStates();
const { initializeMcpRuntime } = await import("./utils/mcp/runtime");

const { startMultiTenantRuntime } = await import("./utils/multiTenant");
await startMultiTenantRuntime(app);
const onListening = async (error?: Error) => {
  if (error) throw error;
  await initializeMcpRuntime(app, `http://127.0.0.1:${realPort}`, resolve(appDirectory, fromSource ? "packages/mcp/src/stdio.ts" : "build/mcp/stdio.js"));

  console.log(`[服务启动成功]: http://${realHost ?? "localhost"}:${realPort}`);
  console.log(`[启动耗时]: ${(Date.now() - startTime).toFixed(2)}ms`);
};
if (realHost) app.listen(realPort, realHost, onListening);
else app.listen(realPort, onListening);
