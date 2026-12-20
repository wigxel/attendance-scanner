import { Button, Link } from "@react-email/components";
import type { CSSProperties } from "react";
import { colors, fonts } from "./theme.email";

const buttonStyle: CSSProperties = {
  backgroundColor: colors.brand,
  borderRadius: "8px",
  color: colors.onBrand,
  display: "block",
  fontFamily: fonts.body,
  fontSize: "14px",
  fontWeight: 700,
  lineHeight: "24px",
  padding: "12px 16px",
  textAlign: "center",
  textDecoration: "none",
  width: "100%",
  boxSizing: "border-box",
};

const linkStyle: CSSProperties = {
  color: colors.brand,
  display: "block",
  fontSize: "14px",
  fontWeight: 600,
  lineHeight: "24px",
  marginTop: "12px",
  textDecoration: "underline",
};

export type EmailButtonProps = {
  href: string;
  label: string;
  style?: CSSProperties;
};

export function EmailButton({ href, label, style }: EmailButtonProps) {
  return (
    <Button href={href} style={{ ...buttonStyle, ...style }}>
      {label}
    </Button>
  );
}

export type EmailTextLinkProps = {
  href: string;
  label: string;
  style?: CSSProperties;
};

export function EmailTextLink({ href, label, style }: EmailTextLinkProps) {
  return (
    <Link href={href} style={{ ...linkStyle, ...style }}>
      {label}
    </Link>
  );
}
