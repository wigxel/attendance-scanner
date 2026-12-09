import type { Metadata } from "next";
import { ApplySection } from "@/components/course/apply-form";
import { CourseHero } from "@/components/course/hero";
import {
  CurriculumSection,
  FaqSection,
  InstructorSection,
  LogisticsSection,
  WorkSection,
} from "@/components/course/sections";
import { COURSE } from "@/lib/course-signups";

const description =
  "Two days in Port Harcourt. Model and animate a product campaign in Blender, from first block-out to a finished render. 20 in-person seats, free. 100 online seats at ₦3,000. Applications close 15 Dec.";

export const metadata: Metadata = {
  title: `${COURSE.title} — 3D crash course`,
  description,
  openGraph: {
    title: COURSE.title,
    description,
    type: "website",
    images: [{ url: "/images/course/og.jpg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: COURSE.title,
    description,
    images: ["/images/course/og.jpg"],
  },
};

export default function CoursePage() {
  return (
    <div className="flex flex-col gap-0">
      <CourseHero />
      <WorkSection />
      <CurriculumSection />
      <InstructorSection />
      <LogisticsSection />
      <FaqSection />
      <ApplySection />
    </div>
  );
}
