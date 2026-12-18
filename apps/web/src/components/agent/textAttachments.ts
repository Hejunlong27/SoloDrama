import { msg, translate } from "@solodrama/i18n";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import type { AgentAttachment } from "./types";
import { decodeTextFile, maxTextAttachmentBytes, maxTextAttachmentChars } from "@solodrama/server/documentFormats";

export function createPastedTextFile(text: string): File | undefined {
  if (text.length <= 2000 && text.split(/\r\n|\r|\n/).length <= 30) return;
  if (text.length > maxTextAttachmentChars) throw new Error(translate(msg`文本附件最多支持 ${maxTextAttachmentChars} 个字符，请缩小内容后重试`));
  const file = new File([text], `${translate("粘贴文本")}.txt`, { type: "text/plain" });
  if (file.size > maxTextAttachmentBytes) throw new Error(translate(msg`文本附件不能超过 ${maxTextAttachmentBytes} 字节，请缩减内容后重试`));
  return file;
}

export async function readTextAttachment(attachment: AgentAttachment, directory?: string) {
  if (attachment.file) return decodeTextFile(new Uint8Array(await attachment.file.arrayBuffer()));
  if (!directory) throw new Error(translate("请先打开项目"));
  return decodeTextFile(new Uint8Array(await useWorkspaceFiles(directory).read(attachment.path)));
}
