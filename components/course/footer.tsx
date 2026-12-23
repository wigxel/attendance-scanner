import Link from "next/link";
import { ThemeSelect } from "@/components/theme-select";
import { Gutter } from "../layout/gutter";
import { InSpaceLogoAnimation } from "../makers/inspace-logo-animation";

// Course-landing footer: the makers footer's look (animated InSpace logo)
// with the standard public footer's links instead of the membership pitch.
export function CourseFooter() {
  return (
    <>
      <footer id="contact" className="scroll-mt-16 border-t border-border">
        <div className="container mx-auto flex flex-col gap-12 px-4 py-16 md:py-24">
          <nav
            aria-label="Footer"
            className="flex flex-col gap-3 border-t border-border pt-12 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex flex-col gap-3 sm:flex-row sm:gap-4">
              <a href="tel:+2348136943896" className="hover:underline">
                Need Help?{" "}
                <span className="whitespace-nowrap">+ (234) 813 694 3896</span>
              </a>
              <a
                href="mailto:business@inspace.ng"
                className="hover:underline w-fit"
              >
                business@inspace.ng
              </a>
            </span>
            <Link href="/legal/terms" className="hover:underline">
              Terms &amp; Conditions
            </Link>
          </nav>

          <div className="flex flex-col gap-2 font-mono text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Designed &amp; Crafted by{" "}
              <a
                href="https://wigxel.io"
                className="underline underline-offset-4 hover:text-foreground"
                target="_blank"
                rel="noopener"
              >
                Wigxel
              </a>{" "}
              &copy;{" "}
              <span suppressHydrationWarning>{new Date().getFullYear()}</span>{" "}
              InSpace Nexus Limited
            </span>
            <ThemeSelect />
          </div>
        </div>

        <div className="container mx-auto px-4">
          <InSpaceLogoAnimation />
        </div>
      </footer>

      <Gutter
        breakpoints={[
          {
            type: "stretch",
            columns: 12,
            gutter: 20,
            margin: 0,
            maxWidth: 1536,
          },
        ]}
      />
    </>
  );
}
