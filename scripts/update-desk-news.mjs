import {getDeskNews} from './news-service.mjs';
try {
  const result = await getDeskNews({force: true});
  console.log(`新闻快照已更新：${result.generatedAt}`);
  for (const category of result.categories) console.log(`${category.label}: ${category.items.length}/10 · ${category.status}${category.error ? ` · ${category.error}` : ''}`);
  if (result.categories.every(category => category.status !== 'live')) process.exitCode = 1;
} catch (error) {
  console.error(`新闻快照更新失败：${error.message}`);
  process.exitCode = 1;
}
