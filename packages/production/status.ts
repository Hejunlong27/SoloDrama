import type { GenerationExecutionStatus } from "./schema";

type ExecutionStatusCarrier = { executionStatus?: GenerationExecutionStatus; status?: string };

// ACT: 旧数据没有 executionStatus 时按历史 status 只读推导；新写入以 executionStatus 为准。
export function resolveGenerationExecutionStatus(value: ExecutionStatusCarrier): GenerationExecutionStatus {
  if (value.executionStatus) return value.executionStatus;
  switch (value.status) {
    case "queued":
      return "queued";
    case "generating":
    case "running":
      return "generating";
    case "completed":
    case "confirmed":
      return "completed";
    case "cancelled":
      return "cancelled";
    case "interrupted":
      return "interrupted";
    case "timeout":
      return "timeout";
    case "failed":
    case "rejected":
      return "failed";
    default:
      return "queued";
  }
}
