import { strToU8, zipSync } from "fflate";

function xml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

type ParagraphOptions = { bold?: boolean; size?: number; align?: "left" | "center" | "right"; after?: number };

function paragraph(text: string, options: ParagraphOptions = {}) {
  const align = options.align ? `<w:jc w:val="${options.align}"/>` : "";
  const bold = options.bold ? "<w:b/>" : "";
  const size = options.size ? `<w:sz w:val="${options.size}"/><w:szCs w:val="${options.size}"/>` : "";
  return `<w:p><w:pPr><w:spacing w:after="${options.after ?? 120}" w:line="360" w:lineRule="auto"/>${align}</w:pPr><w:r><w:rPr>${bold}${size}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
}

export function createRightsStatementDocx(input: {
  title: string;
  licenseeName?: string;
  licensorName?: string;
  contractName?: string;
  statementDate?: string;
}) {
  const licensee = input.licenseeName?.trim() || "【甲方／发行方名称】";
  const licensor = input.licensorName?.trim() || "【承制方名称】";
  const contract = input.contractName?.trim() || "【短剧承制合同名称】";
  const date = input.statementDate?.trim() || "【　　　】年【　　】月【　　】日";
  const body = [
    paragraph("附件：", { size: 24 }),
    paragraph("权利声明", { bold: true, size: 36, align: "center", after: 360 }),
    paragraph(`致：${licensee}（下称“贵方”）`, { size: 24 }),
    paragraph(`本公司${licensor}与贵方已签署《${contract}》（下称“协议”），依约负责短剧的拍摄、制作等服务并向贵方交付了短剧成果（包括短剧的成品、样片、拍摄花絮、宣推物料等，剧名暂定《${input.title}》，可根据上线安排调整），本公司郑重承诺：`, { size: 24 }),
    paragraph("（1）短剧成果中不包含任何侵犯他人权利的内容，不包含任何违法有害不良信息或违背社会公序良俗的内容；", { size: 24 }),
    paragraph("（2）短剧成果的著作权及其他相关权利、利益，自其创作完成之日起自动归属于贵方在全球永久独占所有，贵方有权自行处置（包括自行行使、许可他人行使、转让他人行使、与他人合作形式等方式）短剧成果的著作权（全部或部分）。", { size: 24 }),
    paragraph("本声明的内容真实准确且为本公司真实意思表示，自本公司签章之日起生效并永久有效，一经作出不可撤销、解除或提前终止。", { size: 24, after: 360 }),
    paragraph(`声明人：${licensor}`, { size: 24 }),
    paragraph("（签章）", { size: 24, after: 240 }),
    paragraph(`日期：${date}`, { size: 24 }),
    paragraph("本文件由 SoloDrama 短剧提审包工具生成。未签章版本不构成已签署或已盖章文件。", { size: 18, after: 0 }),
  ].join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relations = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipSync({
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(relations),
    "word/document.xml": strToU8(document),
  }, { level: 6 });
}

export function createTitleConfirmationDocx(input: {
  projectName: string;
  title: string;
  licenseeName?: string;
  licensorName?: string;
  statementDate?: string;
}) {
  const licensee = input.licenseeName?.trim() || "【甲方／发行方名称】";
  const licensor = input.licensorName?.trim() || "【承制方名称】";
  const date = input.statementDate?.trim() || "【　　　】年【　　】月【　　】日";
  const body = [
    paragraph("附件：", { size: 24 }),
    paragraph("剧名确认书", { bold: true, size: 36, align: "center", after: 360 }),
    paragraph(`项目名称：${input.projectName}`, { size: 24 }),
    paragraph(`经双方确认，本项目用于提审及上线申报的剧名为：《${input.title}》。`, { size: 24 }),
    paragraph(`甲方／发行方：${licensee}`, { size: 24 }),
    paragraph(`乙方／承制方：${licensor}`, { size: 24 }),
    paragraph("双方确认上述剧名信息真实、准确，并同意以此版本提交平台审核。后续如需变更剧名，应重新确认并更新提审资料。", { size: 24, after: 360 }),
    paragraph(`确认日期：${date}`, { size: 24 }),
    paragraph("（甲方签章）", { size: 24, after: 240 }),
    paragraph("（乙方签章）", { size: 24 }),
    paragraph("本文件由 SoloDrama 短剧提审包工具生成。未签章版本不构成已签署或已盖章文件。", { size: 18, after: 0 }),
  ].join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relations = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipSync({
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(relations),
    "word/document.xml": strToU8(document),
  }, { level: 6 });
}