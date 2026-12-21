import type { ProductionDocument } from "@solodrama/production";

type ProtectedValue = boolean | string | null;
type CollectedFields = { fields: Map<string, ProtectedValue>; objects: Set<string> };
const skippedTraversalKeys = new Set(["metadata", "parameters", "creationContext", "revisions", "sources"]);

function collectAuthoritativeFields(value: unknown, path: string, state: CollectedFields) {
  if (Array.isArray(value)) {
    for (const item of value) collectAuthoritativeFields(item, path, state);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const identifier = typeof record.id === "string" ? record.id : "";
  const base = identifier ? `${path}#${identifier}` : path;
  state.objects.add(base);
  if (typeof record.confirmed === "boolean") state.fields.set(`${base}.confirmed`, record.confirmed);
  if (typeof record.selected === "boolean") state.fields.set(`${base}.selected`, record.selected);
  if (Object.prototype.hasOwnProperty.call(record, "selectedTakeId")) {
    state.fields.set(`${base}.selectedTakeId`, typeof record.selectedTakeId === "string" ? record.selectedTakeId : null);
  }
  for (const [key, item] of Object.entries(record)) {
    if (["id", "confirmed", "selected", "selectedTakeId"].includes(key) || skippedTraversalKeys.has(key) || !item || typeof item !== "object") continue;
    collectAuthoritativeFields(item, `${base}.${key}`, state);
  }
}

function collectConfirmedSections(document: ProductionDocument) {
  const sections: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(document.confirmedSections ?? {})) if (value === true) sections[key] = true;
  return sections;
}

function protectedFieldLabel(path: string) {
  if (path.endsWith(".confirmed")) return "confirmed";
  if (path.endsWith(".selected")) return "selected";
  return "selectedTakeId";
}

function objectPathOfField(path: string) {
  return path.slice(0, path.lastIndexOf("."));
}

function isDefaultProtectedValue(path: string, value: ProtectedValue) {
  if (path.endsWith(".confirmed")) return value === false;
  if (path.endsWith(".selected")) return value === false;
  return value === null;
}

// ACT: 完整文档保存只允许编辑内容；用户确认、Take 采用和正式审批字段必须走各自受控接口。
// 比较使用经过 schema 规范化的文档，避免旧客户端缺失可选字段被误判；删除对象或移动 Take 允许，但不得在新对象上设置受保护值。
export function authoritativeFieldConflicts(current: ProductionDocument, incoming: ProductionDocument): string[] {
  const conflicts: string[] = [];
  const currentSections = collectConfirmedSections(current);
  const incomingSections = collectConfirmedSections(incoming);
  for (const key of new Set([...Object.keys(currentSections), ...Object.keys(incomingSections)])) {
    if (currentSections[key] !== incomingSections[key]) conflicts.push(`confirmedSections.${key}`);
  }
  const currentFields: CollectedFields = { fields: new Map(), objects: new Set() };
  const incomingFields: CollectedFields = { fields: new Map(), objects: new Set() };
  collectAuthoritativeFields(current, "production", currentFields);
  collectAuthoritativeFields(incoming, "production", incomingFields);
  for (const path of new Set([...currentFields.fields.keys(), ...incomingFields.fields.keys()])) {
    const currentHas = currentFields.fields.has(path);
    const incomingHas = incomingFields.fields.has(path);
    const currentValue = currentFields.fields.get(path);
    const incomingValue = incomingFields.fields.get(path);
    if (incomingHas && !currentHas) {
      if (!isDefaultProtectedValue(path, incomingValue!)) conflicts.push(`${path}（新建或变更对象不能直接设置${protectedFieldLabel(path)}）`);
      continue;
    }
    if (!incomingHas && currentHas) {
      if (!incomingFields.objects.has(objectPathOfField(path))) continue;
      if (!isDefaultProtectedValue(path, currentValue!)) conflicts.push(`${path}（不能通过完整保存移除此字段）`);
      continue;
    }
    if (currentValue !== incomingValue) conflicts.push(`${path}（请使用确认或 Take 采用接口）`);
  }
  return conflicts;
}

export function assertAuthoritativeFieldsPreserved(current: ProductionDocument, incoming: ProductionDocument) {
  const conflicts = authoritativeFieldConflicts(current, incoming);
  if (!conflicts.length) return;
  const sample = conflicts.slice(0, 12).join("、");
  const suffix = conflicts.length > 12 ? ` 等 ${conflicts.length} 项` : "";
  throw Object.assign(new Error(`完整保存不能修改确认、采用或审批字段：${sample}${suffix}`), {
    status: 409,
    code: "PRODUCTION_AUTHORITATIVE_FIELD_PROTECTED",
  });
}