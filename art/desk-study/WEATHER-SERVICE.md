# Tokyo desk weather

The small desktop clock uses the browser's live time rendered in `Asia/Tokyo`; weather has its own 30-minute refresh interval, independent of the news feed's 6-hour preference.

## Integration

```js
import {getDeskWeather, WEATHER_REFRESH_INTERVAL_SECONDS} from './weather-service.mjs';
const weather = await getDeskWeather();
// Explicit user refresh / CLI only:
const updated = await getDeskWeather({force: true});
```

Expose this through `GET /api/desk-weather`. The regular call checks for a newer atomic disk snapshot and serves cached data without an upstream request until 1800 seconds elapse. A Tokyo calendar-date change refreshes the daily forecast immediately. `scripts/update-desk-weather.mjs` forces a refresh and writes `dist/data/desk-weather.json` atomically. Requests in flight are coalesced, upstream fetching is limited to 8 seconds and 512 KiB, and a failed refresh retains last-good weather with `status: "stale"`. With no previous successful data, `current` and `today` are null and status is `unavailable`.

## Public source

Official documentation: https://open-meteo.com/en/docs

Forecast API: `https://api.open-meteo.com/v1/forecast`

Fixed parameters:

- Latitude `35.6762`, longitude `139.6503`, timezone `Asia/Tokyo`.
- Current: `temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m`.
- Daily: `weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max`.
- Hourly: `temperature_2m,precipitation,precipitation_probability,weather_code`.
- `forecast_days=3`, `temperature_unit=celsius`, `wind_speed_unit=kmh`, `precipitation_unit=mm`.

No API key is used. Hourly results are filtered to the next 24 future timestamps. Current conditions are model estimates, not a claim of a station observation. Local source times receive an explicit `+09:00` offset. Missing numeric values remain null rather than becoming zero; unreasonable current times are rejected. Weather descriptions map the documented WMO codes to concise Chinese text.

## Response shape

```text
status: live | stale | unavailable
location: {name, latitude, longitude, timezone}
source: {name, url, documentationUrl, license, licenseUrl}
units: {temperature, precipitation, windSpeed, humidity, precipitationProbability}
generatedAt / checkedAt: UTC time of the latest refresh attempt
updatedAt: UTC time of the last successful fetch, or null
refreshIntervalSeconds: 1800
current: null | {
  time, temperature, apparentTemperature, humidity, isDay,
  precipitation, weatherCode, description, windSpeed, intervalSeconds
}
today: null | {
  date, weatherCode, description, temperatureMax, temperatureMin,
  sunrise, sunset, precipitationProbabilityMax
}
daily: [same shape as today, up to 3 days]
hourly: [{time, temperature, precipitation, precipitationProbability, weatherCode}, up to 24 entries]
note: model/time explanation and any partial forecast limitation
error?: why data are stale or unavailable
```

Weather `time`, `sunrise`, and `sunset` use ISO timestamps with `+09:00`. Daily `date` uses the Tokyo calendar date. For stale data, display the error and the actual `updatedAt` instead of presenting retained values as newly fetched. The UI should use null checks, not truthiness, so 0°C and 0% remain visible.

## Attribution

Official licence: https://open-meteo.com/en/licence

Weather data are under CC BY 4.0. Display an adjacent link to [Open-Meteo](https://open-meteo.com/) and a [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) link in the weather view. Describe the local change as Chinese labels / normalized presentation; do not suggest Open-Meteo endorses the site.

## Verification

On 2026-10-11, the actual endpoint returned HTTP 200, `Asia/Tokyo`, UTC offset 32400, current model time `2026-10-11T17:00`, and all requested current/daily/hourly fields. The persisted result contains 24 future hourly entries and 3 daily entries.

`node --test tests/desk-weather.test.mjs`: 8 passing tests cover the fixed source request, Tokyo timezone and future-hour selection, null/zero handling and stale upstream detection, bounded responses, 30-minute cache boundaries and coalescing, midnight rollover, last-good retention/unavailable semantics, atomic disk persistence, restart, and CLI-to-server snapshot synchronization.
