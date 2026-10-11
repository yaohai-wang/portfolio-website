import {getDeskWeather} from './weather-service.mjs';
try {
  const weather = await getDeskWeather({force: true});
  console.log(`东京天气快照：${weather.status} · ${weather.updatedAt ?? '尚无成功更新时间'}`);
  if (weather.current) console.log(`${weather.current.time} · ${weather.current.description} · ${weather.current.temperature}°C · 未来 ${weather.hourly.length} 小时预报`);
  if (weather.error) console.error(weather.error);
  if (weather.status !== 'live') process.exitCode = 1;
} catch (error) {
  console.error(`天气快照写入失败：${error.message}`); process.exitCode = 1;
}
