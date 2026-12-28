<template>
  <div class="usageAgreement">
    <p class="agreementMeta">更新日期：2026年12月25日</p>

    <section class="agreementSection" aria-labelledby="agreementScopeTitle">
      <h3 id="agreementScopeTitle">一、适用范围</h3>
      <p>本声明适用于你使用 SoloDrama 进行文本、图像、音频、视频、分镜、角色、场景等内容的创作、编辑、导出及相关活动。SoloDrama 仅提供创作工具，不因提供软件功能、模型接入或技术支持而成为你创作成果的权利人；本声明不改变软件程序本身适用的开源许可证。</p>
    </section>

    <section class="agreementSection" aria-labelledby="agreementOwnershipTitle">
      <h3 id="agreementOwnershipTitle">二、创作成果权利归属</h3>
      <p>根据《中华人民共和国著作权法》第十一条，著作权属于作者，创作作品的自然人是作者。在适用法律允许的范围内，你使用 SoloDrama 创作，并体现个人独创性选择、编排、修改或其他智力投入所形成的作品，其著作权及相关合法权益归实际创作者本人（自然人）所有。SoloDrama 不对上述创作成果主张所有权、强制共享或额外许可。</p>
    </section>

    <section class="agreementSection" aria-labelledby="agreementAiTitle">
      <h3 id="agreementAiTitle">三、AI 生成内容的特别说明</h3>
      <p>人工智能模型本身不具有《中华人民共和国著作权法》意义上的作者资格。对于完全由模型自动生成或者缺少人类独创性投入的内容，是否构成作品以及能否获得著作权保护，应结合具体创作过程、人类智力投入和相应证据依法个案判断；本声明不保证该类内容当然享有著作权。</p>
      <p>如创作属于职务创作、受委托创作或合作创作，或者你与第三方对权利归属另有约定，应同时遵守劳动合同、委托合同、合作协议及适用法律的规定。</p>
    </section>

    <section class="agreementSection" aria-labelledby="agreementThirdPartyTitle">
      <h3 id="agreementThirdPartyTitle">四、输入素材与第三方服务</h3>
      <p>你应确保使用的文字、图片、音乐、视频、肖像、商标及其他素材已取得合法授权，不侵犯他人著作权、肖像权、名誉权、隐私权、个人信息权益等合法权益。通过第三方模型服务生成或处理内容时，还应遵守相应服务商的用户协议、隐私政策和内容规则。</p>
    </section>

    <section class="agreementSection" aria-labelledby="agreementComplianceTitle">
      <h3 id="agreementComplianceTitle">五、合规使用与标识义务</h3>
      <p>使用 SoloDrama 制作、发布或传播 AI 生成合成内容时，应遵守《中华人民共和国民法典》《中华人民共和国著作权法》《生成式人工智能服务管理暂行办法》《人工智能生成合成内容标识办法》等现行法律法规及强制性国家标准，不得制作、传播法律、行政法规禁止的内容，不得侵害他人合法权益。通过互联网平台发布或传播生成合成内容的，应主动声明并使用平台提供的标识功能；不得恶意删除、篡改、伪造或者隐匿依法添加的生成合成内容标识。</p>
    </section>

    <section class="agreementSection" aria-labelledby="agreementLawTitle">
      <h3 id="agreementLawTitle">六、法律适用</h3>
      <p>本声明的解释与适用以中华人民共和国现行法律法规为准；本声明与强制性法律规定不一致的，以法律规定为准。本声明不排除或者限制你依法享有的权利，也不免除任何一方依法应承担的责任。</p>
    </section>

    <p class="agreementNote">提示：本声明是软件内的权利归属与合规使用说明，不构成针对具体案件的法律意见。涉及重大商业发行、著作权登记或权利争议时，建议咨询专业法律人士，并妥善留存创作过程、修改记录、提示词及授权材料等证据。</p>
  </div>
</template>

<style lang="scss" scoped>
.usageAgreement {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-height: min(60vh, 620px);
  padding: 0 4px 8px;
  overflow-y: auto;

  .agreementMeta {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  .agreementSection {
    min-width: 0;

    h3 {
      margin: 0;
      color: var(--el-text-color-primary);
      font-size: 14px;
      font-weight: 600;
    }

    p {
      margin: 8px 0 0;
      color: var(--el-text-color-secondary);
      font-size: 13px;
      line-height: 1.75;
      overflow-wrap: anywhere;
    }
  }

  .agreementNote {
    margin: 0;
    padding: 10px 12px;
    border-radius: var(--ui-radius);
    background: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }
}
</style>
