import { Column, Img, Row, Section, Text } from "@react-email/components";
import type { CSSProperties } from "react";
import { colors, fonts } from "./theme.email";

const headerStyle: CSSProperties = {
  backgroundColor: colors.brand,
  boxSizing: "border-box",
  height: "30px",
  padding: "8px 40px",
};

const logoStyle: CSSProperties = {
  display: "block",
  width: "84px",
  height: "14px",
};

const labelStyle: CSSProperties = {
  color: colors.brandSoft,
  fontFamily: fonts.body,
  fontSize: "10px",
  fontWeight: 500,
  height: "14px",
  lineHeight: "14px",
  letterSpacing: "0.8px",
  margin: 0,
  textAlign: "right",
  whiteSpace: "nowrap",
};

export type EmailHeaderProps = {
  /** Top-right label shown beside the logo. */
  label: string;
  /** Absolute or preview-served URL for the logo image. */
  logoSrc: string;
  logoAlt?: string;
  style?: CSSProperties;
};

export function EmailHeader({
  label,
  logoSrc,
  logoAlt = "InSpace",
  style,
}: EmailHeaderProps) {
  return (
    <Section style={{ ...headerStyle, ...style }}>
      <Row>
        <Column
          valign="middle"
          style={{ verticalAlign: "middle", width: "50%" }}
        >
          <Img
            src={logoSrc}
            alt={logoAlt}
            width="84"
            height="14"
            style={logoStyle}
          />
        </Column>
        <Column
          valign="middle"
          style={{ verticalAlign: "middle", width: "50%" }}
        >
          <Text style={labelStyle}>{label}</Text>
        </Column>
      </Row>
    </Section>
  );
}
