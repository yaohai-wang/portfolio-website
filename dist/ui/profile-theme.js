import { createThemeDock, installModalSwitchers } from './theme-switcher.js';
import { initThemeTransition } from './theme-transition.js';
document.body.append(createThemeDock());
installModalSwitchers();
initThemeTransition();
