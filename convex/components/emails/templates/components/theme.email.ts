import type { CSSProperties } from "react";

export const colors = {
  page: "#f2ffff",
  brand: "#0000ff",
  brandSoft: "#e5e5ff",
  text: "#202831",
  dim: "#637381",
  rule: "#e5e7eb",
  onBrand: "#f9fafb",
} as const;

export const fonts = {
  body: "Fustat, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
  display: "'Eyes for Serifs', Georgia, Cambria, 'Times New Roman', serif",
} as const;

export const bodyStyle: CSSProperties = {
  backgroundColor: colors.page,
  margin: 0,
  padding: "24px 24px",
  fontFamily: fonts.body,
  color: colors.text,
};

export const containerStyle: CSSProperties = {
  width: "100%",
  maxWidth: "592px",
  margin: "0 auto",
};

export const contentStyle: CSSProperties = {
  padding: "40px",
};

export const ruleStyle: CSSProperties = {
  border: "none",
  borderTop: `1px solid ${colors.rule}`,
  margin: "0 0 16px",
};

export const ruleLastStyle: CSSProperties = {
  ...ruleStyle,
  marginBottom: 0,
};
