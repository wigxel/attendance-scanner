import {
  ReminderEmail,
  type ReminderEmailProps,
} from "./components/reminder-email.email";

export const reminderOnlineDefaults: ReminderEmailProps = {
  previewText: "See you tomorrow online",
  title: "See you tomorrow online",
  detailLabel: "JOINING",
  detailValue:
    "Online — session link sent on WhatsApp before 10:00 tomorrow. If you haven't paid yet, message us now.",
  time: "10:00 – 16:00 daily",
  seat: "Online — NGN 3,000",
  primaryActionLabel: "Message us on WhatsApp",
  primaryActionHref: "https://inspace.ng/shortlinks/whatsapp",
  secondaryActionLabel: "Get the course details",
  secondaryActionHref: "https://inspace.ng/events/3d-crash-course",
};

export default function ReminderOnlineEmail(props: ReminderEmailProps = {}) {
  return <ReminderEmail {...reminderOnlineDefaults} {...props} />;
}
