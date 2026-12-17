// @vitest-environment node

import { isSameDay } from "date-fns";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttendanceCalendar } from "./AttendanceCalendar";

const calendar = vi.hoisted(() => ({
  props: null as Record<string, unknown> | null,
}));
const buttons = vi.hoisted(() => ({ captured: [] as (() => void)[] }));

type MockSpanProps = { children?: React.ReactNode };
type MockButtonProps = { onClick?: () => void };
const { MockSpan, MockButton } = vi.hoisted(() => ({
  MockSpan: ({ children }: MockSpanProps) => <>{children}</>,
  MockButton: ({ onClick }: MockButtonProps) => {
    if (onClick) buttons.captured.push(onClick);
    return null;
  },
}));

vi.mock("convex/react", () => ({ useQuery: vi.fn(() => undefined) }));
vi.mock("@/hooks/auth", () => ({
  useProfile: vi.fn(() => ({ data: undefined, user: undefined })),
}));
vi.mock("motion/react", () => ({
  m: { span: MockSpan },
  motion: { span: MockSpan },
}));
vi.mock("lucide-react", () => ({
  ChevronLeft: () => null,
  ChevronRight: () => null,
}));
vi.mock("@/components/ui/button", () => ({ Button: MockButton }));
vi.mock("@/components/ui/calendar", () => ({
  Calendar: (props: Record<string, unknown>) => {
    calendar.props = props;
    const components = props.components as
      | { Caption?: () => React.ReactNode }
      | undefined;
    return <>{components?.Caption?.()}</>;
  },
}));

const render = () => renderToStaticMarkup(<AttendanceCalendar />);

beforeEach(() => {
  buttons.captured = [];
  vi.clearAllMocks();
});

afterEach(() => {
  buttons.captured = [];
});

describe("AttendanceCalendar", () => {
  it("renders the current month on the server", () => {
    render();

    expect(calendar.props?.month).toBeTruthy();
    expect(isSameDay(calendar.props?.month as Date, new Date())).toBe(true);
  });

  // Regression: the month store used to live at module level, so it was
  // shared across every SSR request. One member navigating to another month
  // left the server rendering that month for the next member, whose client
  // render showed the current month — a hydration failure (React #418).
  it("does not leak a navigated month into a fresh render", () => {
    render();
    // Second captured button is the "next month" chevron.
    const nextMonth = buttons.captured[1];
    nextMonth?.();

    render();

    expect(isSameDay(calendar.props?.month as Date, new Date())).toBe(true);
  });
});
