export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  themeMode: ThemeMode;
  ocrProvider: 'proxy';
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'system',
  ocrProvider: 'proxy',
};
