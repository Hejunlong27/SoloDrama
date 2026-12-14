---
name: ecommerceStudio
description: SoloDrama 电商短剧工作流。只处理商品、角色、剧情、复刻视频入口和电商短剧制作方案，不触发普通剧本或漫画技能。
metadata:
  version: "1.0.0"
  displayName: "电商短剧"
  author: SoloDrama
  studioKind: shortDrama
  studioScene: ecommerce
---

# SoloDrama 电商短剧

本技能只在短剧项目的 `ecommerce` 场景执行。进入商品短剧、带货剧情或商品复刻视频入口时，必须保留商品信息、角色设定、卖点、剧情冲突和制作阶段，不把它当成普通小说改编。

## 工作流程

1. 读取 `.solodrama/ecommerce.json`、Production 资产和用户提供的商品素材。
2. 建立商品卖点、受众、角色关系、剧情钩子和合规边界。
3. 生成电商短剧分集/分镜方案；需要生成时使用 SoloDrama 自有 Provider，并先确认费用。
4. 将商品、角色、场景、分镜和生成任务写入当前 Production；不要新建电商项目平行结构。
5. 输出制作计划、实际产物、缺失素材和下一步人工确认项。

## 质量门

  只处理短剧电商场景，不触发漫画 漫剧编剧台 或普通出海技能。
  不伪造商品功效、用户评价、销量或 Provider 生成结果。
- 商品、角色、场景和任务统一回写当前电商短剧项目。