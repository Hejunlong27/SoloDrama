const rules = [
  {
    type: "input",
    field: "apiKey" as const,
    title: "真真 AI API Key",
    value: "",
    props: { type: "password", showPassword: true, autocomplete: "off" },
  },
] as const;

export default {
  id: "zhenzhenLlm" as const,
  label: "真真 AI LLM",
  icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3QgeD0iNCIgeT0iNCIgd2lkdGg9IjU2IiBoZWlnaHQ9IjU2IiByeD0iMTQiIGZpbGw9IiMxMDE3MjgiLz48cGF0aCBkPSJNMTggMjJoMjh2MjBIMTh6IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZjg2NjQiIHN0cm9rZS13aWR0aD0iNCIvPjxjaXJjbGUgY3g9IjMyIiBjeT0iMzIiIHI9IjYiIGZpbGw9IiM1M2RjYzQiLz48L3N2Zz4=",
  version: "1.0.0",
  apiUrl: "https://api.seedance.nz",
  protocol: "openai-completions",
  readme: "真真 AI OpenAI Chat Completions 兼容接口。填写 API Key 后可从 /v1/models 获取模型列表并选择文本模型。",
  rules,
  models: [],
} satisfies ProviderDefinition<typeof rules>;
