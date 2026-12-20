import {
  Column,
  Hr,
  Img,
  Link,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { CSSProperties } from "react";
import { colors, fonts, ruleLastStyle } from "./theme.email";

const footerStyle: CSSProperties = {
  padding: "24px 40px",
};

const brandColumnStyle: CSSProperties = {
  verticalAlign: "middle",
  width: "50%",
};

const brandLinkStyle: CSSProperties = {
  display: "inline-block",
  lineHeight: 0,
  textDecoration: "none",
};

const brandLogoStyle: CSSProperties = {
  border: 0,
  display: "block",
  height: "24px",
  width: "147px",
};

const socialsColumnStyle: CSSProperties = {
  textAlign: "right",
  verticalAlign: "middle",
  width: "50%",
};

const socialLinkStyle: CSSProperties = {
  display: "inline-block",
  lineHeight: 0,
  textDecoration: "none",
  verticalAlign: "middle",
};

const socialLinkSpacingStyle: CSSProperties = {
  ...socialLinkStyle,
  marginLeft: "12px",
};

const socialIconStyle: CSSProperties = {
  border: 0,
  display: "inline-block",
  height: "24px",
  width: "24px",
};

const innerRuleStyle: CSSProperties = {
  border: "none",
  borderTop: `1px solid ${colors.rule}`,
  margin: "0 0 12px",
};

const legalStyle: CSSProperties = {
  color: colors.dim,
  fontFamily: fonts.body,
  fontSize: "11px",
  fontWeight: 400,
  lineHeight: "18px",
  margin: 0,
};

const legalLinkStyle: CSSProperties = {
  color: colors.dim,
  textDecoration: "underline",
};

export type EmailFooterProps = {
  /** Base URL for the footer logo and social icon assets. */
  assetBaseUrl?: string;
  /** Footer wordmark URL; defaults to the asset in `assetBaseUrl`. */
  logoSrc?: string;
  logoAlt?: string;
  /** Site root used for the brand and navigation links. */
  siteUrl?: string;
  unsubscribeHref?: string;
  instagramHref?: string;
  contactEmail?: string;
  callHref?: string;
  withDivider?: boolean;
  style?: CSSProperties;
};

export function EmailFooter({
  assetBaseUrl = "/static",
  logoSrc,
  logoAlt = "InSpace",
  siteUrl = "https://inspace.ng",
  unsubscribeHref = "mailto:business@inspace.ng?subject=Unsubscribe",
  instagramHref = "https://instagram.com/inspaceHQ",
  contactEmail = "business@inspace.ng",
  callHref = "tel:+2348136943896",
  withDivider = true,
  style,
}: EmailFooterProps) {
  const assets = assetBaseUrl.replace(/\/$/, "");
  const site = siteUrl.replace(/\/$/, "");
  const brandLogo = logoSrc ?? `${assets}/inspace-footer-logo.svg`;

  return (
    <>
      {withDivider ? <Hr style={ruleLastStyle} /> : null}
      <Section style={{ ...footerStyle, ...style }}>
        <Row style={{ marginBottom: "12px" }}>
          <Column valign="middle" style={brandColumnStyle}>
            <Link href={site} style={brandLinkStyle}>
              <Img
                src={brandLogo}
                alt={logoAlt}
                width="147"
                height="24"
                style={brandLogoStyle}
              />
            </Link>
          </Column>
          <Column valign="middle" style={socialsColumnStyle} align="right">
            <Link
              href={instagramHref}
              aria-label="InSpace on Instagram"
              style={socialLinkStyle}
            >
              <Img
                src={`${assets}/instagram.svg`}
                alt="Instagram"
                width="24"
                height="24"
                style={socialIconStyle}
              />
            </Link>
            <Link
              href={`mailto:${contactEmail}`}
              aria-label={`Email ${contactEmail}`}
              style={socialLinkSpacingStyle}
            >
              <Img
                src={`${assets}/email.svg`}
                alt="Email"
                width="24"
                height="24"
                style={socialIconStyle}
              />
            </Link>
          </Column>
        </Row>

        <Hr style={innerRuleStyle} />

        <Text style={legalStyle}>
          Sent by InSpace • 1st Floor, 71 Rumuokuta Road, Mgbuoba, Port Harcourt
          500271
          <br />
          <Link href={unsubscribeHref} style={legalLinkStyle}>
            Unsubscribe
          </Link>{" "}
          from this type of email.{" "}
          <Link href={`${site}/reserve`} style={legalLinkStyle}>
            Co-working
          </Link>{" "}
          •{" "}
          <Link href={`${site}/makers`} style={legalLinkStyle}>
            InSpace Makers
          </Link>{" "}
          •{" "}
          <Link href={`${site}/legal/privacy`} style={legalLinkStyle}>
            Privacy Policy
          </Link>{" "}
          •{" "}
          <Link href={`${site}/legal/terms`} style={legalLinkStyle}>
            Terms &amp; Conditions
          </Link>
          .
          <br />
          <Link href={callHref} style={legalLinkStyle}>
            Call Us
          </Link>
        </Text>
      </Section>
    </>
  );
}
