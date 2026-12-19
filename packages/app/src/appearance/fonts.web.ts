import { Asset } from "expo-asset";

export function webFontRules(): string {
  // Metro cannot rebase relative CSS URLs. Use its asset registry, and pin the
  // package at the workspace root because require.context takes a directory.
  const notoAssets = require.context(
    "../../../../node_modules/@fontsource-variable/noto-sans-sc/files",
    false,
    /-wght-normal\.woff2$/,
  );
  const unicodeRanges: Record<
    string,
    string
  > = require("@fontsource-variable/noto-sans-sc/unicode.json");
  let rules = fontFace("Inter", require("./InterVariable.woff2"));
  for (const [subset, range] of Object.entries(unicodeRanges)) {
    const name = subset.startsWith("[") ? subset.slice(1, -1) : subset;
    rules += fontFace(
      '"Noto Sans SC Variable"',
      notoAssets(`./noto-sans-sc-${name}-wght-normal.woff2`),
      range,
    );
  }
  return rules;
}

function fontFace(family: string, asset: number, range?: string): string {
  const src = JSON.stringify(Asset.fromModule(asset).uri);
  return `@font-face{font-family:${family};font-style:normal;font-weight:100 900;font-display:swap;src:url(${src}) format("woff2");${range ? `unicode-range:${range};` : ""}}`;
}
