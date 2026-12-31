// 表单提交与站点配置（可按需替换）
// 1. 默认接入 FormSubmit.co AJAX 接口，将客户留资直接发送到指定邮箱。
//    首次从公网提交后，FormSubmit 会向该邮箱发送一封激活邮件，点击邮件中的激活按钮后即可持续接收。
// 2. 如需更换接收邮箱或改为 Formspree / 飞书 Webhook / 自建后端，只需修改下面第 10 行的 submitUrl。
// 3. 若 submitUrl 留空 ("")，则不发往任何外部服务器，仅在浏览器本地保存至 localStorage 并提示示例成功。
window.GZ_CONFIG = {
  brandName: "筑境工装 · 商业空间全体系",
  brandEn: "ZHUJING COMMERCIAL",
  // ▼ 替换表单接收接口：修改这一行 ▼
  submitUrl: "https://formsubmit.co/ajax/kentyu0922@gmail.com",
  submitMethod: "POST",
  emailSubject: "【筑境工装】新的商业空间量尺与选配咨询",
  contactNote: "示例联系方式：工作日 09:00–19:00（北京时间），提交后项目顾问将在 1 个工作日内与您联系（示例话术，正式上线前请替换为真实客服信息）。",
  priceDisclaimer: "本站所有单价与总造价均为示例价格，实际报价以现场量尺、施工图深化及物业消防条件为准。"
};
