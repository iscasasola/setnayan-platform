type CssFile = { name: string; css: string };
export function keepSheetsInOrder(smallPath: string, fullPath: string, doc: Document, win: Window): void;
export function findMainSheets(files: CssFile[]): { small: CssFile; full: CssFile };
export function sheetOrderScript(smallPath: string, fullPath: string): string;
