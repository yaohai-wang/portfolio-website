const paths = {
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  'up-right': '<path d="M6 18 18 6M6 6h12v12"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  reset: '<path d="M4 9a8 8 0 1 1-.3 5M4 4v5h5"/>',
  'chevron-left': '<path d="m14 6-6 6 6 6"/>',
  'chevron-right': '<path d="m10 6 6 6-6 6"/>',
  spark: '<path d="m12 3 2.7 6.3L21 12l-6.3 2.7L12 21l-2.7-6.3L3 12l6.3-2.7Z"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/>',
  chat: '<path d="M20 11a8 8 0 0 1-8 8H5l-3 3V11a9 9 0 0 1 18 0Z"/><path d="M7 10h8M7 14h5"/>',
  leaf: '<path d="M19 3C6 2 2 8 6 15s14 4 13-12ZM6 20 15 9"/>',
  school: '<path d="m2 9 10-5 10 5-10 5ZM6 11v6c4 3 8 3 12 0v-6M22 9v8"/>',
  structure: '<path d="M4 21V8l8-5 8 5v13M2 21h20M8 10h1m6 0h1M8 14h1m6 0h1M10 21v-4h4v4"/>',
  food: '<path d="M4 3v6c0 3 5 3 5 0V3M6.5 3v19M15 3v11h5M20 3v19"/>',
  travel: '<path d="m3 17 18-9-7 13-3-7-8-3 18-7Z"/>',
  race: '<path d="M5 21V3m0 1c5-5 8 5 15 0v10c-7 5-10-5-15 0"/><path d="M10 3v10m5-9v10M5 9c5-5 8 5 15 0"/>',
  intj: '<circle cx="12" cy="7" r="4"/><path d="M5 21v-3a7 7 0 0 1 14 0v3M9 17l3 4 3-4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  wechat: '<path d="M14 16a7 7 0 0 1-4 1H5l-3 2 1-5a7 7 0 0 1 7-11c5 0 8 4 7 7"/><path d="M22 15a5 5 0 0 1-1 3l1 3-4-1c-8 1-10-7-4-9 4-2 8 0 8 4Z"/><path d="M6 8h.01M11 8h.01M14 15h.01M18 15h.01"/>'
};
export const ICONS = {'huawei-ai-support':'chat','dream-home':'home','nutrition-agent':'leaf','science-tokyo':'school','architecture-research':'structure','cooking-food':'food',travel:'travel',f1:'race',intj:'intj'};
export function icon(name, cls='') { return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`; }
