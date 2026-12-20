import { readFileSync } from 'node:fs';

const css = readFileSync('packages/ui/src/styles.css', 'utf8');
const blocks = [
  ['light', css.match(/:root, \[data-theme='light'\] \{([\s\S]*?)\n\}/)?.[1]],
  ['dark', css.match(/\[data-theme='dark'\] \{([\s\S]*?)\n\}/)?.[1]],
];
const pairs = [
  ['text', 'surface', 4.5],
  ['text-muted', 'surface', 4.5],
  ['text-muted', 'surface-muted', 4.5],
  ['on-action', 'action', 4.5],
  ['on-brand-soft', 'brand-soft', 4.5],
  ['focus', 'surface', 3],
  ['border', 'surface', 3],
  ...['success', 'pending', 'held', 'danger', 'info', 'neutral'].map((tone) => [
    `status-${tone}`,
    `status-${tone}-surface`,
    4.5,
  ]),
];
function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function parseTokens(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(?:(\d+) (\d+) (\d+)|var\(--([\w-]+)\));/g)].map((m) => [
      m[1],
      m[5] ? m[5] : m.slice(2, 5).map(Number),
    ])
  );
}
function resolveColor(tokens, name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Circular token ${name}`);
  const value = tokens[name];
  if (Array.isArray(value)) return value;
  if (!value) throw new Error(`Missing color ${name}`);
  seen.add(name);
  return resolveColor(tokens, value, seen);
}
let failed = false;
let lightTokens = {};
for (const [theme, block] of blocks) {
  if (!block) throw new Error(`Missing theme ${theme}`);
  const tokens = { ...lightTokens, ...parseTokens(block) };
  if (theme === 'light') lightTokens = tokens;
  const colors = Object.fromEntries(
    Object.keys(tokens).map((name) => [name, resolveColor(tokens, name)])
  );
  for (const [foreground, background, minimum] of pairs) {
    if (!colors[foreground] || !colors[background])
      throw new Error(`Missing color ${foreground} or ${background}`);
    const a = luminance(colors[foreground]),
      b = luminance(colors[background]);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    console.log(`${theme} ${foreground}/${background} ${ratio.toFixed(2)}:1`);
    if (ratio < minimum) failed = true;
  }
}
if (failed) process.exitCode = 1;
