export const TAG_COLOR_TOKENS: string[] = [
  'tag.pink',
  'tag.orange',
  'tag.yellow',
  'tag.green',
  'tag.cyan',
  'tag.blue',
  'tag.purple',
  'tag.gray',
];

interface TagColorStyle {
  bgColor: string;
  textColor: string;
  borderColor: string;
}

function resolveLightStyle(colorToken: string): TagColorStyle {
  if (colorToken === 'tag.pink')    return { bgColor: '#FFF0F0', textColor: '#D4380D', borderColor: '#FFCCC7' };
  if (colorToken === 'tag.orange')  return { bgColor: '#FFF7E6', textColor: '#D46B08', borderColor: '#FFD591' };
  if (colorToken === 'tag.yellow')  return { bgColor: '#FFFFB8', textColor: '#B8860B', borderColor: '#FFE58F' };
  if (colorToken === 'tag.green')   return { bgColor: '#F0FFF0', textColor: '#389E0D', borderColor: '#B7EB8F' };
  if (colorToken === 'tag.cyan')    return { bgColor: '#E6FFFB', textColor: '#08979C', borderColor: '#87E8DE' };
  if (colorToken === 'tag.blue')    return { bgColor: '#F0F5FF', textColor: '#1D39C4', borderColor: '#ADC6FF' };
  if (colorToken === 'tag.purple')  return { bgColor: '#F9F0FF', textColor: '#531DAB', borderColor: '#D3ADF7' };
  // fallback: tag.gray
  return { bgColor: '#F5F5F5', textColor: '#595959', borderColor: '#D9D9D9' };
}

function resolveDarkStyle(colorToken: string): TagColorStyle {
  if (colorToken === 'tag.pink')    return { bgColor: '#2A1215', textColor: '#FFA39E', borderColor: '#A8071A' };
  if (colorToken === 'tag.orange')  return { bgColor: '#2B1A00', textColor: '#FFC069', borderColor: '#873800' };
  if (colorToken === 'tag.yellow')  return { bgColor: '#2B2100', textColor: '#FFE58F', borderColor: '#936C00' };
  if (colorToken === 'tag.green')   return { bgColor: '#162312', textColor: '#95DE64', borderColor: '#135200' };
  if (colorToken === 'tag.cyan')    return { bgColor: '#112A2A', textColor: '#5CDBD3', borderColor: '#006D75' };
  if (colorToken === 'tag.blue')    return { bgColor: '#141E35', textColor: '#85A5FF', borderColor: '#10239E' };
  if (colorToken === 'tag.purple')  return { bgColor: '#201040', textColor: '#B37FEB', borderColor: '#391063' };
  // fallback: tag.gray
  return { bgColor: '#1F1F1F', textColor: '#BFBFBF', borderColor: '#434343' };
}

export function resolveTagStyle(colorToken: string, isDark: boolean): TagColorStyle {
  return isDark ? resolveDarkStyle(colorToken) : resolveLightStyle(colorToken);
}

export function getRandomColorToken(): string {
  return TAG_COLOR_TOKENS[Math.floor(Math.random() * TAG_COLOR_TOKENS.length)];
}

export type { TagColorStyle };
