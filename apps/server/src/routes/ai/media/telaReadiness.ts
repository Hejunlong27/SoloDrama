import { Router } from "express";
import { success } from "@/lib/responseFormat";
import { getTelaReadiness } from "@/utils/tela";
import u from "@/utils";

export default Router().get("/", async (_req, res) => {
  const settings = u.conf.get("settings", {}) as Record<string, unknown>;
  const configs = settings.mediaProviderConfigs;
  const providerConfigs = configs && typeof configs === "object" && !Array.isArray(configs) ? configs as Record<string, unknown> : {};
  const config = providerConfigs.solodramaTela && typeof providerConfigs.solodramaTela === "object" && !Array.isArray(providerConfigs.solodramaTela)
    ? providerConfigs.solodramaTela as Record<string, unknown>
    : {};
  res.set("Cache-Control", "no-store").json(success(await getTelaReadiness(config)));
});
