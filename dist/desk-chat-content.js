import { CONTENT, UI } from './content.js';

const profile = CONTENT['zh-CN'];

export const CHAT_SUGGESTIONS = [
  '先介绍一下你',
  '在华为做了什么？',
  '「理想之家」是什么？',
  '建筑背景如何用于产品？',
];

// Contact details are already public in app.js; project facts share content.js.
export const CHAT_CONTACT = { email: 'xxcsyar@gmail.com', wechat: 'Yaooioo' };

function projectAnswer(id, sectionIds = []) {
  const item = profile[id];
  return [item.summary, ...item.sections.filter(section => sectionIds.includes(section.id)).map(section => section.body)].join('\n\n');
}

/** These are explicit, local preset answers. They never become model history. */
export function getPresetAnswer(question) {
  const text = String(question).trim().toLowerCase();
  if (/转行|转向|为什么.*ai|为何.*ai|why.*(ai|switch|career)/i.test(text)) {
    return '建筑学研究与空间设计，是 Kai 走向 AI 产品实践的背景。在「理想之家」中，他把三维房间用作界面和功能入口，设计家具布置与空间探索体验。\n\n关于“为什么选择这条路”的个人动机，公开资料没有完整说明。欢迎直接与 Kai 聊聊。';
  }
  if (/联系|邮箱|微信|邮件|email|contact|合作|招聘/.test(text)) {
    return `${UI['zh-CN'].contactIntro}\n\n邮箱：${CHAT_CONTACT.email}\n微信：${CHAT_CONTACT.wechat}`;
  }
  if (/华为|huawei|客服|实习/.test(text)) return projectAnswer('huawei-ai-support', ['discovery', 'design']);
  if (/理想|之家|dream|房间|家具|三维|3d/.test(text)) return projectAnswer('dream-home', ['mechanism', 'feedback']);
  if (/饮食|健康|qloo|hackathon|nutrition|digital companion/.test(text)) return projectAnswer('nutrition-agent', ['product', 'collaboration']);
  if (/建筑|研究|论文|architecture/.test(text)) return `${projectAnswer('architecture-research', ['research', 'connection'])}\n\n${profile['science-tokyo'].summary}`;
  if (/学校|教育|硕士|本科|毕业|语言|大学|学历/.test(text)) return projectAnswer('science-tokyo', ['masters', 'bachelors']);
  if (/兴趣|爱好|旅行|料理|美食|f1|法拉利|勒克莱尔|hobb|travel|cook/.test(text)) return `${profile['cooking-food'].summary}\n\n${profile.travel.summary}\n\n${profile.f1.summary}`;
  if (/intj|mbti|性格/.test(text)) return projectAnswer('intj', ['type']);
  if (/项目|作品|工作|产品|project/.test(text)) return ['huawei-ai-support', 'dream-home', 'nutrition-agent'].map(id => `${profile[id].title}\n${profile[id].summary}`).join('\n\n');
  if (/介绍|你好|您好|你是谁|认识|hello|hi\b|who|about/.test(text)) return `${UI['zh-CN'].intro}\n\n工作之外，我喜欢料理、美食、旅行和 F1。可以继续问我在华为的工作、「理想之家」，或者建筑背景。`;
  return '这条问题暂时没有对应的预设回答。你可以问问 Kai 的华为 AI 客服经历、「理想之家」、饮食与健康 AI 助手、建筑背景，或日常兴趣。\n\n如果想聊得更深入，欢迎通过邮箱 xxcsyar@gmail.com 或微信 Yaooioo 直接联系 Kai。';
}
