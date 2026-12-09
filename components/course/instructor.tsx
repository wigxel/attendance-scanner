"use client";
import { debounce } from "lodash-es";
import Image from "next/image";
import React from "react";
import { Fit } from "@/components/creative/fit";

export function InstructorSection() {
  const headingRef = React.useRef<HTMLSpanElement>(null);
  const [fontSize, setFontSize] = React.useState("");

  React.useLayoutEffect(() => {
    const heading = headingRef.current;
    if (!heading) return;

    const syncFontSize = debounce(() => {
      setFontSize(window.getComputedStyle(heading).fontSize);
    }, 1000);

    syncFontSize();

    const observer = new MutationObserver(syncFontSize);

    observer.observe(heading, {
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  const firstName = "Joseph";
  const lastName = "Owonvwon";

  const instructorBio = (
    <p className="text-muted-foreground text-base xl:text-lg max-w-[40ch] text-pretty">
      {firstName}&nbsp;is a 3D artist and animator with 5+ years of professional
      experience in modeling and animation, including work at Glitch Studio and
      one other international studio. He specializes in character animation,
      visual storytelling, and body mechanics, working daily in Blender, Maya,
      and After Effects. You&apos;ll learn the same workflow he uses on
      professional projects.
    </p>
  );

  return (
    <section
      className="bg-background-lv1 py-20"
      style={{ "--heading-font-size": fontSize } as React.CSSProperties}
    >
      <div className="container hidden lg:grid mx-auto relative grid-cols-12 gap-12 px-4">
        <div className="bg-muted/10 aspect-3/4 col-span-4 relative">
          <Image
            src={"/images/leaders/henry__.webp"}
            fill
            className="object-cover"
            alt={""}
          />
        </div>

        <div className="col-span-12 flex flex-col gap-4 md:col-span-8 justify-between relative">
          <h2 className="font-heading text-4xl font-black tracking-tight md:text-5xl">
            Meet Your Instructor
          </h2>

          <div className="flex flex-col gap-8">
            <div className="mx-12 inset-x-0 absolute top-0">
              <div className="font-heading font-bold invisible">
                <Fit options={{ multiLine: false }}>
                  <span ref={headingRef} className="tracking-tighter">
                    {firstName}&nbsp;&nbsp;&nbsp;&nbsp;{lastName}
                  </span>
                </Fit>
              </div>
            </div>

            <div className="flex gap-8 justify-start items-start *:shrink-0 *:basis-1/2 w-full">
              <p className="font-heading will-change-[font-size] transition-default [font-size:var(--heading-font-size)] font-bold tracking-tighter">
                <span className="tracking-tighter">{firstName}</span>
              </p>

              <div>
                <div className="font-heading will-change-[font-size] transition-default [font-size:var(--heading-font-size)] shrink-0 font-bold tracking-tighter">
                  <span className="tracking-tighter ml-[-0.1ch]">
                    {lastName}
                  </span>
                </div>

                {instructorBio}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto lg:hidden flex flex-col gap-12 px-4">
        <h2 className="font-heading text-4xl font-black tracking-tight md:text-6xl">
          Meet Your Instructor
        </h2>

        <div className="flex flex-col gap-4">
          <Image
            src={"/images/leaders/henry__.webp"}
            width={400}
            height={400}
            className="object-cover aspect-30/32"
            alt={""}
          />

          <div className="font-heading font-semibold">
            <Fit options={{ multiLine: false }}>
              <span ref={headingRef} className="tracking-tighter">
                {firstName} {lastName}
              </span>
            </Fit>
          </div>

          {instructorBio}
        </div>
      </div>
    </section>
  );
}
