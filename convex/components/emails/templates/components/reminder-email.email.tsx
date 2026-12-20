import {
  Column,
  Heading,
  Hr,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { CSSProperties } from "react";
import { EmailButton, EmailTextLink } from "./email-button.email";
import { EmailLayout } from "./email-layout.email";
import { PhotoGrid } from "./photo-grid.email";
import {
  colors,
  contentStyle,
  fonts,
  ruleLastStyle,
  ruleStyle,
} from "./theme.email";

const mediaSectionStyle: CSSProperties = {
  padding: "32px 40px 0",
};

const blockStyle: CSSProperties = {
  marginBottom: "28px",
};

const heroStyle: CSSProperties = {
  marginBottom: "28px",
};

const heroTitleStyle: CSSProperties = {
  color: colors.text,
  fontFamily: fonts.display,
  fontSize: "48px",
  fontWeight: 700,
  lineHeight: "48px",
  margin: "0 0 12px",
};

const paragraphStyle: CSSProperties = {
  color: colors.text,
  fontSize: "16px",
  fontWeight: 400,
  lineHeight: "26px",
  margin: 0,
};

const detailsStyle: CSSProperties = {
  marginBottom: "28px",
};

const detailBlockStyle: CSSProperties = {
  marginBottom: "16px",
};

const labelStyle: CSSProperties = {
  color: colors.dim,
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.66px",
  lineHeight: "14px",
  margin: "0 0 6px",
  textTransform: "uppercase",
};

const valueStyle: CSSProperties = {
  color: colors.text,
  fontSize: "16px",
  fontWeight: 600,
  lineHeight: "22px",
  margin: 0,
};

const detailBodyStyle: CSSProperties = {
  color: colors.text,
  fontSize: "16px",
  fontWeight: 400,
  lineHeight: "24px",
  margin: 0,
  whiteSpace: "pre-line",
};

const smallLabelStyle: CSSProperties = {
  ...labelStyle,
  color: colors.text,
  marginBottom: "6px",
};

const actionsStyle: CSSProperties = {
  marginBottom: "28px",
  textAlign: "center",
};

const closingNoteStyle: CSSProperties = {
  color: colors.dim,
  fontSize: "13px",
  fontWeight: 400,
  lineHeight: "22px",
  margin: "0 0 16px",
};

const signOffStyle: CSSProperties = {
  color: colors.text,
  fontSize: "15px",
  fontWeight: 400,
  lineHeight: "24px",
  margin: 0,
  whiteSpace: "pre-line",
};

export type ReminderEmailProps = {
  previewText?: string;
  /** Top-right label in the blue header. */
  kicker?: string;
  /** Two-line display heading; newline becomes a line break. */
  title?: string;
  firstName?: string;
  intro?: string;
  dates?: string;
  time?: string;
  /** Label for the middle detail row: VENUE or JOINING. */
  detailLabel?: string;
  detailValue?: string;
  seat?: string;
  whatToBring?: string;
  primaryActionLabel?: string;
  primaryActionHref?: string;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
  closingNote?: string;
  signOff?: string;
  /** Base URL for the logo, photos, and webfonts. */
  assetBaseUrl?: string;
};

export function ReminderEmail({
  previewText = "A quick reminder from InSpace",
  kicker = "COURSE REMINDER",
  title = "See you tomorrow\nat InSpace HQ",
  firstName = "Ada",
  intro = "This is a quick reminder that Product Campaign Animation with AI starts tomorrow, Monday 21 December.",
  dates = "Mon 21 – Tue 22 Dec, 2026",
  time = "10:00am – 4:00pm daily",
  detailLabel = "VENUE",
  detailValue = "InSpace HQ, 71 Rumuokuta Road, SAMSUNG Plaza,\nMgbuoba, Port Harcourt",
  seat = "In person — free",
  whatToBring = "A laptop with Blender 4.x installed, plus your charger. If you couldn't install Blender, don't worry — we'll help you set it up on day one.",
  primaryActionLabel = "Get directions",
  primaryActionHref = "https://www.google.com/maps/search/?api=1&query=71%20Rumuokuta%20Road%20Mgbuoba%20Obio%2FAkpor%20Port%20Harcourt",
  secondaryActionLabel = "Message us on WhatsApp",
  secondaryActionHref = "https://inspace.ng/shortlinks/whatsapp",
  closingNote = "Can't make it anymore? Message us on WhatsApp as soon as you can so we can offer your seat to someone on the waiting list.",
  signOff = "See you soon,\nThe InSpace team",
  assetBaseUrl = "/static",
}: ReminderEmailProps) {
  const assets = assetBaseUrl.replace(/\/$/, "");
  const photos = [
    { src: `${assets}/work-hero.jpg`, alt: "Work sample: hero" },
    { src: `${assets}/work-pair.jpg`, alt: "Work sample: pair" },
    { src: `${assets}/work-learn.jpg`, alt: "Work sample: learn" },
  ];

  return (
    <EmailLayout
      previewText={previewText}
      headerLabel={kicker}
      assetBaseUrl={assets}
    >
      <Section style={mediaSectionStyle}>
        <PhotoGrid images={photos} />
      </Section>

      <Section style={contentStyle}>
        <Section style={heroStyle}>
          <Heading as="h1" style={heroTitleStyle}>
            {title.split("\n").map((line, index) => (
              <span key={line}>
                {index > 0 ? <br /> : null}
                {line}
              </span>
            ))}
          </Heading>
          <Text style={{ ...paragraphStyle, marginBottom: "12px" }}>
            Hi {firstName},
          </Text>
          <Text style={paragraphStyle}>{intro}</Text>
        </Section>

        <Section style={detailsStyle}>
          <Hr style={ruleStyle} />
          <Section style={detailBlockStyle}>
            <Row>
              <Column style={{ width: "50%", verticalAlign: "top" }}>
                <Text style={labelStyle}>DATES</Text>
                <Text style={valueStyle}>{dates}</Text>
              </Column>
              <Column style={{ width: "50%", verticalAlign: "top" }}>
                <Text style={labelStyle}>TIME</Text>
                <Text style={valueStyle}>{time}</Text>
              </Column>
            </Row>
          </Section>
          <Hr style={ruleStyle} />
          <Section style={detailBlockStyle}>
            <Text style={labelStyle}>{detailLabel}</Text>
            <Text style={detailBodyStyle}>{detailValue}</Text>
          </Section>
          <Hr style={ruleStyle} />
          <Section style={detailBlockStyle}>
            <Text style={labelStyle}>YOUR SEAT</Text>
            <Text style={valueStyle}>{seat}</Text>
          </Section>
          <Hr style={ruleLastStyle} />
        </Section>

        <Section style={blockStyle}>
          <Text style={smallLabelStyle}>WHAT TO BRING</Text>
          <Text style={paragraphStyle}>{whatToBring}</Text>
        </Section>

        <Section style={actionsStyle}>
          <EmailButton href={primaryActionHref} label={primaryActionLabel} />
          <EmailTextLink
            href={secondaryActionHref}
            label={secondaryActionLabel}
          />
        </Section>

        <Section style={{ marginBottom: 0 }}>
          <Text style={closingNoteStyle}>{closingNote}</Text>
          <Hr style={ruleStyle} />
          <Text style={signOffStyle}>{signOff}</Text>
        </Section>
      </Section>
    </EmailLayout>
  );
}
