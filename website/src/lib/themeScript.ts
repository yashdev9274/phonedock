export const STORED_THEME = 'theme';

/** Runs before the first paint, so a visitor who chose light never sees a flash of dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('${STORED_THEME}')==='light')document.documentElement.dataset.theme='light'}catch{}`;
