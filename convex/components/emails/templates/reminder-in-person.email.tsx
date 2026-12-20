import {
  ReminderEmail,
  type ReminderEmailProps,
} from "./components/reminder-email.email";

export const reminderInPersonDefaults: ReminderEmailProps = {
  previewText: "See you tomorrow at InSpace HQ",
  title: "See you tomorrow\nat InSpace HQ",
  detailLabel: "VENUE",
  detailValue:
    "InSpace HQ, 71 Rumuokuta Road, SAMSUNG Plaza,\nMgbuoba, Port Harcourt",
  time: "10:00am – 4:00pm daily",
  seat: "In person — free",
  primaryActionLabel: "Get directions",
  primaryActionHref: "https://inspace.ng/shortlinks/map",
  secondaryActionLabel: "Message us on WhatsApp",
  secondaryActionHref: "https://inspace.ng/shortlinks/whatsapp",
};

export default function ReminderInPersonEmail(props: ReminderEmailProps = {}) {
  return <ReminderEmail {...reminderInPersonDefaults} {...props} />;
}
