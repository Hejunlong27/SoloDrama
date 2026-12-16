<template>
  <section class="studioSkillPanel">
    <header class="skillHeader">
      <div><span class="eyebrow">SKILL REGISTRY</span><h2>技能库</h2><p>选择技能、填写参数并交给当前项目的 Agent 执行。执行记录会写入项目文件。</p></div>
      <div class="skillHeaderActions"><el-input v-model="search" clearable placeholder="搜索技能名称或用途" /><el-button :icon="IconRefresh" :loading="refreshing" @click="emit('refreshRuns')">刷新记录</el-button></div>
    </header>
    <div class="skillSummary">
      <article><span>当前工作室</span><strong>{{ studioKind === "comic" ? "漫画工作室" : "短剧工作室" }}</strong><small>{{ skills.length }} 个已注册技能</small></article>
      <article><span>可执行</span><strong>{{ skills.filter(skill => skill.execution === "localSkill").length }}</strong><small>绑定本地 Skill</small></article>
      <article><span>Agent 技能</span><strong>{{ skills.filter(skill => skill.execution === "agentPrompt").length }}</strong><small>通过 Agent 执行</small></article>
      <article><span>执行记录</span><strong>{{ runs.length }}</strong><small>最近写入项目</small></article>
    </div>
    <div class="skillLayout">
      <aside class="skillSidebar" aria-label="技能分类"><button v-for="category in categories" :key="category" type="button" :class="{ active: activeCategory === category }" @click="activeCategory = category">{{ category }}</button></aside>
      <section class="skillCatalog" aria-label="技能列表">
        <button v-for="skill in filteredSkills" :key="skill.id" type="button" class="skillCard" :class="{ active: selectedSkill?.id === skill.id }" @click="selectSkill(skill)">
          <span class="skillCardTop"><span class="skillCardCategory">{{ skill.category }}</span><el-tag size="small" effect="plain" :type="skill.execution === 'localSkill' ? 'success' : 'info'">{{ skill.execution === "localSkill" ? "本地 Skill" : "Agent" }}</el-tag></span>
          <strong>{{ skill.displayName }}</strong><small>{{ skill.description }}</small><span class="skillCardFoot">{{ skill.source === "dreaminaCatalog" ? "即梦目录 · 本地执行" : skill.source === "soloDramaSkill" ? "SoloDrama Skill" : "SoloDrama Workflow" }} · {{ skill.sceneScopes.join(" / ") }}</span>
        </button>
        <div v-if="!filteredSkills.length" class="skillEmpty"><strong>没有匹配的技能</strong><p>换一个分类或搜索词。</p></div>
      </section>
      <aside v-if="selectedSkill" class="skillInspector" aria-label="技能执行参数">
        <header class="inspectorHeader"><div><span class="eyebrow">{{ selectedSkill.category }}</span><h3>{{ selectedSkill.displayName }}</h3></div><el-tag effect="plain">{{ selectedSkill.execution === "localSkill" ? "本地 Skill" : "Agent Prompt" }}</el-tag></header>
        <p class="inspectorDescription">{{ selectedSkill.description }}</p><p v-if="selectedSkill.guideWords" class="inspectorGuide">{{ selectedSkill.guideWords }}</p>
        <el-form labelPosition="top" class="skillForm">
          <el-form-item v-for="parameter in selectedSkill.parameters" :key="parameter.key" :label="parameter.label" :required="parameter.required">
            <el-input v-if="parameter.type === 'textarea'" v-model="parameterValues[parameter.key]" type="textarea" :rows="4" :placeholder="parameter.placeholder" />
            <el-input-number v-else-if="parameter.type === 'number'" :modelValue="Number(parameterValues[parameter.key] ?? 0)" :min="0" :step="1" @update:modelValue="parameterValues[parameter.key] = $event ?? 0" />
            <el-select v-else-if="parameter.type === 'select'" v-model="parameterValues[parameter.key]"><el-option v-for="option in parameter.options" :key="option.value" :label="option.label" :value="option.value" /></el-select>
            <el-input v-else v-model="parameterValues[parameter.key]" :placeholder="parameter.placeholder" />
          </el-form-item>
        </el-form>
        <div class="inspectorMeta"><span>适用场景</span><code>{{ selectedSkill.sceneScopes.join(" / ") }}</code><span>工具权限</span><code>{{ selectedSkill.toolPermissions.join(" · ") }}</code><span>输出契约</span><p>{{ selectedSkill.outputContract.description }}</p></div>
        <el-button type="primary" class="executeButton" :loading="executing" @click="executeSkill">执行技能</el-button>
        <section class="runHistory"><header><strong>最近执行</strong><small>完成状态以项目产物校验为准</small></header><article v-for="run in relatedRuns" :key="run.id" class="runItem" :class="run.state"><div><strong>{{ run.displayName }}</strong><el-tag size="small" :type="runStateType(run.state)">{{ runStateLabel(run.state) }}</el-tag></div><small>{{ formatTime(run.updatedAt) }} · {{ run.parameters.brief || run.prompt.slice(0, 80) }}</small><p v-if="run.error">{{ run.error }}</p><p v-else-if="run.verification && !run.verification.verified">{{ run.verification.reason }}</p></article><div v-if="!relatedRuns.length" class="runEmpty">还没有执行记录。</div></section>
      </aside>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconRefresh } from "@tabler/icons-vue";
import { buildStudioSkillPrompt, studioSkillsFor, type StudioKind, type StudioSkillRegistryEntry, type StudioSkillRun, type StudioSkillRunState, type StudioSkillScene } from "@solodrama/node-shared/studioSkills";
const props = defineProps<{ studioKind: StudioKind; runs: StudioSkillRun[]; refreshing?: boolean; scene?: StudioSkillScene }>();
const emit = defineEmits<{
  execute: [payload: { skill: StudioSkillRegistryEntry; parameters: Record<string, string | number>; scene?: StudioSkillScene; prompt: string }];
  refreshRuns: [];
}>();
const skills = computed(() => studioSkillsFor(props.studioKind));
const search = ref("");
const activeCategory = ref("全部");
const selectedSkillId = ref("");
const parameterValues = ref<Record<string, string | number>>({});
const executing = ref(false);
const categories = computed(() => ["全部", ...new Set(skills.value.map(skill => skill.category))]);
const filteredSkills = computed(() => skills.value.filter(skill => {
  const categoryMatch = activeCategory.value === "全部" || skill.category === activeCategory.value;
  const query = search.value.trim().toLowerCase();
  return categoryMatch && (!query || `${skill.displayName} ${skill.description} ${skill.category}`.toLowerCase().includes(query));
}));
const selectedSkill = computed(() => skills.value.find(skill => skill.id === selectedSkillId.value));
const relatedRuns = computed(() => selectedSkill.value ? props.runs.filter(run => run.skillId === selectedSkill.value?.id).slice(0, 8) : []);
watch(skills, value => {
  if (!value.some(skill => skill.id === selectedSkillId.value)) selectedSkillId.value = value[0]?.id ?? "";
}, { immediate: true });
watch(selectedSkill, skill => {
  parameterValues.value = {};
  for (const parameter of skill?.parameters ?? []) parameterValues.value[parameter.key] = parameter.defaultValue ?? "";
}, { immediate: true });
function selectSkill(skill: StudioSkillRegistryEntry) {
  selectedSkillId.value = skill.id;
}
function executeSkill() {
  const skill = selectedSkill.value;
  if (!skill || executing.value) return;
  const missing = skill.parameters.find(parameter => parameter.required && !String(parameterValues.value[parameter.key] ?? "").trim());
  if (missing) return ElMessage.warning(`请填写${missing.label}`);
  const parameters = Object.fromEntries(Object.entries(parameterValues.value).filter(([, value]) => String(value ?? "").trim()));
  executing.value = true;
  try {
    emit("execute", { skill, parameters, scene: props.scene, prompt: buildStudioSkillPrompt(skill, parameters, props.scene) });
  } finally {
    executing.value = false;
  }
}
function runStateLabel(state: StudioSkillRunState) {
  return ({ queued: "等待执行", running: "执行中", verifying: "校验产物", awaitingArtifacts: "待产物校验", completed: "已完成", failed: "失败", cancelled: "已取消" } as Record<StudioSkillRunState, string>)[state];
}
function runStateType(state: StudioSkillRunState) {
  return state === "completed" ? "success" : state === "failed" ? "danger" : state === "awaitingArtifacts" ? "warning" : state === "running" || state === "verifying" ? "primary" : "info";
}
function formatTime(value: number) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}
</script>
<style scoped lang="scss">
.studioSkillPanel { display: grid; gap: 18px; }.skillHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }.skillHeader h2 { margin: 4px 0 0; font-size: 24px; letter-spacing: -.03em; }.skillHeader p { margin: 7px 0 0; color: #85858b; font-size: 11px; }.eyebrow { color: #70bfe8; font-size: 9px; font-weight: 700; letter-spacing: .14em; }.skillHeaderActions { display: flex; gap: 8px; width: min(380px, 100%); }.skillHeaderActions .el-input { flex: 1 1 auto; }.skillSummary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }.skillSummary article { display: grid; gap: 5px; padding: 13px; border: 1px solid #28282e; border-radius: 10px; background: #161619; }.skillSummary span, .skillSummary small { color: #85858b; font-size: 10px; }.skillSummary strong { font-size: 18px; }.skillLayout { display: grid; min-height: 620px; grid-template-columns: 140px minmax(260px, 1fr) minmax(340px, 420px); gap: 12px; }.skillSidebar { display: flex; flex-direction: column; gap: 4px; padding: 8px; border: 1px solid #28282e; border-radius: 11px; background: #151518; }.skillSidebar button { min-height: 32px; padding: 0 10px; border: 0; border-radius: 7px; color: #9a9aa1; background: transparent; font: inherit; font-size: 11px; text-align: left; cursor: pointer; }.skillSidebar button:hover, .skillSidebar button.active { color: #fff; background: #26262b; }.skillCatalog { display: grid; align-content: start; gap: 8px; max-height: 720px; overflow: auto; padding-right: 3px; }.skillCard { display: grid; gap: 7px; padding: 13px; border: 1px solid #28282e; border-radius: 10px; color: #e7e7ea; background: #161619; text-align: left; cursor: pointer; }.skillCard:hover, .skillCard.active { border-color: #4c7fa1; background: #1b2328; }.skillCardTop, .skillCardFoot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.skillCardCategory, .skillCardFoot { color: #85858b; font-size: 10px; }.skillCard strong { font-size: 13px; }.skillCard small { display: -webkit-box; overflow: hidden; color: #9a9aa1; font-size: 11px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }.skillEmpty { display: grid; min-height: 280px; place-items: center; align-content: center; gap: 6px; color: #85858b; text-align: center; }.skillEmpty strong { color: #dddde1; }.skillEmpty p { margin: 0; font-size: 11px; }.skillInspector { display: flex; min-width: 0; flex-direction: column; gap: 12px; padding: 15px; border: 1px solid #28282e; border-radius: 11px; background: #151518; }.inspectorHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.inspectorHeader h3 { margin: 4px 0 0; font-size: 17px; }.inspectorDescription, .inspectorGuide { margin: 0; color: #b0b0b6; font-size: 11px; line-height: 1.7; }.inspectorGuide { padding: 10px; border-left: 2px solid #579ed0; color: #8e8e94; background: #1a2024; }.skillForm { display: grid; gap: 2px; }.inspectorMeta { display: grid; gap: 5px; padding: 10px; border: 1px solid #28282e; border-radius: 8px; background: #111114; }.inspectorMeta span { color: #85858b; font-size: 10px; }.inspectorMeta code { overflow-wrap: anywhere; color: #9ed2ff; font-size: 10px; }.inspectorMeta p { margin: 0; color: #b0b0b6; font-size: 10px; line-height: 1.55; }.executeButton { width: 100%; }.runHistory { display: grid; gap: 6px; margin-top: 4px; }.runHistory > header { display: flex; align-items: baseline; justify-content: space-between; }.runHistory > header strong { font-size: 11px; }.runHistory > header small { color: #85858b; font-size: 9px; }.runItem { display: grid; gap: 5px; padding: 9px; border: 1px solid #28282e; border-radius: 8px; background: #111114; }.runItem > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.runItem strong { font-size: 11px; }.runItem small { overflow: hidden; color: #85858b; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }.runItem p { margin: 0; color: #ff9a9a; font-size: 9px; line-height: 1.5; }.runEmpty { padding: 16px 8px; color: #77777d; font-size: 10px; text-align: center; }
@media (max-width: 1100px) { .skillLayout { grid-template-columns: 120px minmax(230px, 1fr) minmax(300px, 360px); }.skillSummary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 820px) { .skillHeader { flex-direction: column; }.skillHeaderActions { width: 100%; }.skillLayout { grid-template-columns: 1fr; }.skillSidebar { flex-direction: row; flex-wrap: wrap; }.skillCatalog { max-height: 420px; } }

.skillHeader p, .skillSummary span, .skillSummary small, .skillCardCategory, .skillCardFoot, .skillCard small, .skillEmpty, .runItem small, .runEmpty, .inspectorMeta span { color: var(--studio-text-muted); }
.eyebrow { color: var(--el-color-primary) !important; }
.skillSummary article, .skillSidebar, .skillCard, .skillInspector { border-color: var(--studio-border); background: var(--studio-surface); }
.skillSidebar button { color: var(--studio-text-soft); }
.skillSidebar button:hover, .skillSidebar button.active { color: var(--el-color-primary); background: var(--studio-primary-soft); }
.skillCard { color: var(--studio-text); }
.skillCard:hover, .skillCard.active { border-color: color-mix(in srgb, var(--el-color-primary) 30%, var(--studio-border)); background: var(--studio-primary-soft); }
.skillEmpty strong { color: var(--studio-text); }
.inspectorDescription, .inspectorMeta p { color: var(--studio-text-soft); }
.inspectorGuide { color: var(--studio-text-muted); background: var(--studio-surface-soft); }
.inspectorMeta, .runItem { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.inspectorMeta code { color: var(--el-color-primary); }
.runItem p { color: var(--studio-danger); }
</style>
