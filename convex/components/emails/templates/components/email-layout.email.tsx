import { Body, Container, Head, Html, Preview } from "@react-email/components";
import type { ReactNode } from "react";
import { EmailFooter, type EmailFooterProps } from "./email-footer.email";
import { EmailHeader } from "./email-header.email";
import { bodyStyle, containerStyle } from "./theme.email";

export type EmailLayoutProps = {
  previewText: string;
  headerLabel: string;
  children: ReactNode;
  /** Optional overrides for the shared generic footer. */
  footer?: Omit<EmailFooterProps, "assetBaseUrl">;
  /** Base URL for the logo and webfonts. */
  assetBaseUrl?: string;
};

export function EmailLayout({
  previewText,
  headerLabel,
  children,
  footer,
  assetBaseUrl = "/static",
}: EmailLayoutProps) {
  const assets = assetBaseUrl.replace(/\/$/, "");

  return (
    <Html lang="en">
      <Head>
        <style>{`
          @font-face {
            font-family: 'Eyes for Serifs';
            src: url('${assets}/EyesforSerifs-Bold.woff2') format('woff2');
            font-weight: 700;
            font-style: normal;
            font-display: swap;
          }
          @font-face {
            font-family: 'Fustat';
            src: url('${assets}/Fustat.woff2') format('woff2');
            font-weight: 400 700;
            font-style: normal;
            font-display: swap;
          }
        `}</style>
      </Head>
      <Preview>{previewText}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <EmailHeader
            label={headerLabel}
            logoSrc={`${assets}/inspace-logo.svg`}
          />
          {children}
          <EmailFooter assetBaseUrl={assets} {...footer} />
        </Container>
      </Body>
    </Html>
  );
}
