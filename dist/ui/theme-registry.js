/* Classic head script and ESM side-effect import. One immutable source of UI
 * theme IDs and values; it deliberately knows nothing about desk scene styles. */
(() => {
  'use strict';
  if (globalThis.KaiUIThemeRegistry) return;

  const bodyFont = "system-ui, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  const monoFont = "ui-monospace, SFMono-Regular, Consolas, 'PingFang SC', monospace";
  const spacing = { 'space-1': '4px', 'space-2': '8px', 'space-3': '12px', 'space-4': '16px', 'space-5': '24px', 'space-6': '32px', 'control-min-size': '44px', 'panel-padding': '24px' };
  const typography = { 'font-body': bodyFont, 'font-label': monoFont, 'text-sm': '0.875rem', 'text-base': '1rem', 'title-size': '1.75rem', 'line-height': '1.65' };
  const layers = { 'z-nav': '10', 'z-panel': '20', 'z-popover': '30', 'z-feedback': '40' };
  const animation = { 'duration-fast': '120ms', 'duration-normal': '220ms', 'duration-universe': '600ms', 'ease': 'cubic-bezier(.2,.8,.2,1)' };

  const definitions = [
    {
      themeId: 'comic', universeId: 'EARTH-001', themeName: 'Comic', displayName: 'Comic World', swatch: '#D93A42',
      colors: { bg: '#FFF4D6', surface: '#FFF4D6', 'surface-raised': '#FFFFFF', text: '#17171C', muted: '#605760', primary: '#BD2636', secondary: '#355FD1', accent: '#FFD43B', 'border-color': '#17171C', focus: '#355FD1', danger: '#AB2337', 'color-scheme': 'light' },
      typography: { 'font-title': "Impact, 'Arial Black', 'PingFang SC', sans-serif", 'title-weight': '800', 'title-tracking': '0.015em' },
      borders: { 'border-width': '3px', 'border-style': 'solid' },
      radii: { 'radius-control': '3px', 'radius-panel': '4px' },
      shadows: { 'shadow-control': '3px 3px 0 #30223C', 'shadow-panel': '6px 6px 0 #30223C', 'shadow-inset': 'none' },
      decoration: { 'surface-decoration': 'none', 'decoration-size': 'auto', 'control-press': '2px 2px' },
      buttonStyle: 'comic-press', cardStyle: 'paper-frame', modalStyle: 'comic-sheet', inputStyle: 'ink-field', navigationStyle: 'comic-labels', animationStyle: 'offset',
    },
    {
      themeId: 'cyberpunk', universeId: 'EARTH-002', themeName: 'Cyberpunk', displayName: 'Cyberpunk World', swatch: '#3975F6',
      colors: { bg: '#0D1026', surface: '#191731', 'surface-raised': '#24223F', text: '#EAFBFF', muted: '#B9BDDA', primary: '#50E8F3', secondary: '#FF69C8', accent: '#50E8F3', 'border-color': '#50BFCF', focus: '#FF8EDA', danger: '#FF9BAC', 'color-scheme': 'dark' },
      typography: { 'font-title': monoFont, 'title-weight': '650', 'title-tracking': '0.07em' },
      borders: { 'border-width': '1px', 'border-style': 'solid' },
      radii: { 'radius-control': '2px 10px 2px 10px', 'radius-panel': '2px 16px 2px 16px' },
      shadows: { 'shadow-control': '0 0 0 1px #50E8F322, 0 0 10px #50E8F320', 'shadow-panel': '3px 3px 0 #FF69C844, 0 0 18px #50E8F318', 'shadow-inset': 'inset 0 0 0 1px #50E8F322' },
      decoration: { 'surface-decoration': 'repeating-linear-gradient(0deg, transparent 0 3px, #50E8F306 3px 4px)', 'decoration-size': 'auto', 'control-press': '0 1px' },
      buttonStyle: 'neon-edge', cardStyle: 'hud-frame', modalStyle: 'hud-window', inputStyle: 'terminal-field', navigationStyle: 'signal-tabs', animationStyle: 'rgb-shift',
    },
    {
      themeId: 'pixel', universeId: 'EARTH-003', themeName: 'Pixel', displayName: 'Pixel World', swatch: '#64C78D',
      colors: { bg: '#152B28', surface: '#F6EACB', 'surface-raised': '#FFF7DF', text: '#18382F', muted: '#526452', primary: '#24744D', secondary: '#B97035', accent: '#64C78D', 'border-color': '#18382F', focus: '#216443', danger: '#A73439', 'color-scheme': 'light' },
      typography: { 'font-title': monoFont, 'title-weight': '800', 'title-tracking': '0.035em' },
      borders: { 'border-width': '2px', 'border-style': 'solid' },
      radii: { 'radius-control': '0', 'radius-panel': '0' },
      shadows: { 'shadow-control': '2px 0 0 #18382F, 0 2px 0 #18382F, 4px 4px 0 #18382F', 'shadow-panel': '4px 0 0 #18382F, 0 4px 0 #18382F, 8px 8px 0 #18382F', 'shadow-inset': 'inset 2px 2px 0 #D5CBA9' },
      decoration: { 'surface-decoration': 'none', 'decoration-size': 'auto', 'control-press': '2px 2px' },
      animation: { ease: 'steps(2, end)' },
      buttonStyle: 'pixel-key', cardStyle: 'rpg-card', modalStyle: 'rpg-window', inputStyle: 'pixel-field', navigationStyle: 'game-menu', animationStyle: 'stepped',
    },
    {
      themeId: 'blueprint', universeId: 'EARTH-004', themeName: 'Blueprint', displayName: 'Blueprint World', swatch: '#F4D44D',
      colors: { bg: '#102D51', surface: '#153C67', 'surface-raised': '#1B4874', text: '#F1F8FF', muted: '#BCD6EC', primary: '#F4D44D', secondary: '#79D2ED', accent: '#F4D44D', 'border-color': '#79D2ED', focus: '#FFE881', danger: '#FFC1B8', 'color-scheme': 'dark' },
      typography: { 'font-title': monoFont, 'title-weight': '550', 'title-tracking': '0.1em' },
      borders: { 'border-width': '1px', 'border-style': 'solid' },
      radii: { 'radius-control': '0', 'radius-panel': '0' },
      shadows: { 'shadow-control': '0 0 0 2px #153C67, 0 0 0 3px #79D2ED55', 'shadow-panel': '0 0 0 4px #153C67, 0 0 0 5px #79D2ED66', 'shadow-inset': 'none' },
      decoration: { 'surface-decoration': 'linear-gradient(#79D2ED0A 1px, transparent 1px), linear-gradient(90deg, #79D2ED0A 1px, transparent 1px)', 'decoration-size': '20px 20px', 'control-press': '0 0' },
      buttonStyle: 'technical-outline', cardStyle: 'drawing-frame', modalStyle: 'drawing-sheet', inputStyle: 'ruled-field', navigationStyle: 'drawing-index', animationStyle: 'line-shift',
    },
    {
      themeId: 'retro', universeId: 'EARTH-005', themeName: 'Retro Computer', displayName: 'Retro Computer World', swatch: '#916FD0',
      colors: { bg: '#334C50', surface: '#D7D8CF', 'surface-raised': '#ECEDE5', text: '#20262B', muted: '#51575A', primary: '#58498F', secondary: '#275D67', accent: '#58498F', 'border-color': '#303437', focus: '#58498F', danger: '#A02E35', 'color-scheme': 'light' },
      typography: { 'font-title': monoFont, 'title-weight': '700', 'title-tracking': '0' },
      borders: { 'border-width': '2px', 'border-style': 'solid' },
      radii: { 'radius-control': '0', 'radius-panel': '1px' },
      shadows: { 'shadow-control': 'inset 2px 2px 0 #FAFBF4, inset -2px -2px 0 #858B87, 2px 2px 0 #20262B', 'shadow-panel': 'inset 2px 2px 0 #FAFBF4, inset -2px -2px 0 #858B87, 5px 5px 0 #20262B', 'shadow-inset': 'inset 2px 2px 0 #858B87, inset -2px -2px 0 #FAFBF4' },
      decoration: { 'surface-decoration': 'none', 'decoration-size': 'auto', 'control-press': '1px 1px' },
      buttonStyle: 'system-key', cardStyle: 'system-frame', modalStyle: 'system-window', inputStyle: 'inset-field', navigationStyle: 'system-menu', animationStyle: 'frame-shift',
    },
  ];

  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  const themes = definitions.map(definition => {
    const theme = {
      ...definition,
      typography: { ...typography, ...definition.typography },
      spacing: { ...spacing },
      layers: { ...layers },
      animation: { ...animation, ...definition.animation },
    };
    theme.tokens = Object.fromEntries(Object.entries({
      ...theme.colors, ...theme.typography, ...theme.borders, ...theme.radii,
      ...theme.shadows, ...theme.spacing, ...theme.layers, ...theme.animation, ...theme.decoration,
    }).map(([key, value]) => [`--ui-${key}`, value]));
    return theme;
  });
  const byId = Object.fromEntries(themes.map(theme => [theme.themeId, theme]));
  const registry = freeze({
    version: 1,
    defaultThemeId: 'comic',
    storageKey: 'selectedUniverse',
    themes,
    ids: themes.map(theme => theme.themeId),
    isThemeId: id => typeof id === 'string' && Object.hasOwn(byId, id),
    getTheme: id => typeof id === 'string' && Object.hasOwn(byId, id) ? byId[id] : undefined,
  });
  Object.defineProperty(globalThis, 'KaiUIThemeRegistry', { value: registry, writable: false, configurable: false });
})();
