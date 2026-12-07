import PublicHeader from "@/app/auth/_components/public-header";
import { body, heading, mono } from "@/app/font";
import { Footer } from "@/components/footer";
import { cn } from "@/lib/utils";

type CourseLayoutProps = { children: React.ReactNode };

// Public marketing chrome for the crash-course landing page — the same
// header/footer the legal pages use, without the auth-gated app header.
export default function CourseLayout({ children }: CourseLayoutProps) {
  return (
    <main className={cn(body.variable, heading.variable, mono.variable)}>
      <PublicHeader />
      {children}
      <Footer />
    </main>
  );
}
