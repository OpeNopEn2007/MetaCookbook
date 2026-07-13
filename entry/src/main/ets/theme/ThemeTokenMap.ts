export interface ThemeTokens {
  bgColor: string;
  cardBgColor: string;
  textPrimary: string;
  textSecondary: string;
  dividerColor: string;
  inputBgColor: string;
  inputBorderColor: string;
  tabBarBg: string;
  tabBarBorder: string;
  accentColor: string;
  dangerColor: string;
  // 语义色：成功/错误背景和前景
  successBg: string;
  successFg: string;
  errorBg: string;
  errorFg: string;
}

export const LIGHT_TOKENS: ThemeTokens = {
  bgColor: '#F5F5F5',
  cardBgColor: '#FFFFFF',
  textPrimary: '#1A1A1A',
  textSecondary: '#8C8C8C',
  dividerColor: '#E8E8E8',
  inputBgColor: '#FFFFFF',
  inputBorderColor: '#D9D9D9',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#E8E8E8',
  accentColor: '#1890FF',
  dangerColor: '#FF4D4F',
  successBg: '#F6FFED',
  successFg: '#52C41A',
  errorBg: '#FFF2F0',
  errorFg: '#FF4D4F',
};

export const DARK_TOKENS: ThemeTokens = {
  bgColor: '#0A0A0A',
  cardBgColor: '#1C1C1E',
  textPrimary: '#E5E5E5',
  textSecondary: '#8C8C8C',
  dividerColor: '#333333',
  inputBgColor: '#2C2C2E',
  inputBorderColor: '#434343',
  tabBarBg: '#1C1C1E',
  tabBarBorder: '#333333',
  accentColor: '#1890FF',
  dangerColor: '#FF4D4F',
  successBg: '#1A3A1A',
  successFg: '#73D13D',
  errorBg: '#3A1A1A',
  errorFg: '#FF7875',
};

export function resolveTheme(isDark: boolean): ThemeTokens {
  return isDark ? DARK_TOKENS : LIGHT_TOKENS;
}

/**
 * 统一的 system mode 深色判断。
 *
 * - 'dark' → true
 * - 'light' → false
 * - 'system' → 读取 AppStorage('systemIsDark')，该值由 EntryAbility 在启动时
 *   从系统 Configuration.colorMode 写入，并在 onConfigurationUpdate 时更新。
 *
 * 模块加载时初始化 systemIsDark（默认 false 作为安全回落），
 * EntryAbility 会在 onCreate 中覆写为真实系统值。
 */
export function resolveIsDark(themeMode: string): boolean {
  if (themeMode === 'dark') {
    return true;
  }
  if (themeMode === 'light') {
    return false;
  }
  // 'system' — 跟随系统 colorMode
  const systemIsDark = AppStorage.get<boolean>('systemIsDark');
  return systemIsDark === true;
}

// 模块级初始化，确保 AppStorage key 在组件使用前存在
if (AppStorage.get<boolean>('systemIsDark') === undefined) {
  AppStorage.setOrCreate('systemIsDark', false);
}
