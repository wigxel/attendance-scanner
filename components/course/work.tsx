"use client";
import Image from "next/image";

const WORK = [
  {
    src: "/images/course/fosa-fan-detail.jpg",
    alt: "A 3D render of an orange FOSA handheld fan on a warm background",
    caption: "FOSA hand fan — hero shot",
  },
  {
    src: "/images/course/fosa-fan-pair.jpg",
    alt: "Two 3D-rendered FOSA handheld fans in green, side by side",
    caption: "Colour variants in one campaign",
  },
  {
    src: "/images/course/learn-at-inspace.jpg",
    alt: "People working on laptops during a session at InSpace HQ",
    caption: "Learn in the room, or online",
  },
] as const;

export function WorkSection() {
  return (
    <section id="work" className="scroll-mt-20 bg-background-lv1 py-20">
      <div className="container mx-auto flex flex-col gap-10 px-4">
        <h2 className="font-heading text-4xl font-black tracking-tight md:text-5xl">
          The work you&apos;ll learn to make
        </h2>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {WORK.map((item) => (
            <figure key={item.src} className="flex flex-col gap-2">
              <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-background">
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  loading="lazy"
                  className="object-cover"
                />
              </div>
              <figcaption className="text-muted-foreground text-xs">
                {item.caption}
              </figcaption>
            </figure>
          ))}
        </div>

        <div className="grid md:grid-cols-3">
          <div></div>
          <div className="text-[1.25rem] leading-8 font-semibold tracking-[-0.01em] md:text-4xl md:leading-10 md:tracking-normal col-span-2 text-muted-foreground">
            <p>
              Over two days, you&apos;ll go from opening Blender to presenting a
              finished campaign animation, and you&apos;ll do it by building,
              not watching. I&apos;ll work you through the hand fan live,
              blocking out the model, shaping the scene, and bringing it to
              life, while you build your own version in your own file, step by
              step. By the end of day two, you&apos;ll have rendered it and have
              a polished animation that&apos;s ready to post.
              <br />
              <br />
              Never touched Blender? You&apos;re in the right place. The course
              starts from zero, and if you can&apos;t install the software
              yourself, we&apos;ll set you up on day one. In person at InSpace
              HQ, you get hands-on help at your seat and a turn on our fast
              render machine. Joining online, you follow the same two days from
              wherever you are. Either way, you leave with real skills and a
              finished piece you made yourself.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
