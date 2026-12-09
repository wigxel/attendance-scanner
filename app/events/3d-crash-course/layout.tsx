import PublicHeader from "@/app/auth/_components/public-header";
import { body, heading, mono } from "@/app/font";
import { CourseFooter } from "@/components/course/footer";
import { cn } from "@/lib/utils";

type CourseLayoutProps = { children: React.ReactNode };

// Public marketing chrome for the crash-course landing page — the makers
// footer's animated InSpace logo with the standard public footer's links.
export default function CourseLayout({ children }: CourseLayoutProps) {
  return (
    <main className={cn(body.variable, heading.variable, mono.variable)}>
      <PublicHeader />
      {children}
      <CourseFooter />
    </main>
  );
}
