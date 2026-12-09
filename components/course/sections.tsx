"use client";
import { debounce } from "lodash-es";
import Image from "next/image";
import React from "react";
import Balancer from "react-wrap-balancer";
import { SeatsLeft } from "@/components/course/seats-left";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import { COURSE } from "@/lib/course-signups";
import { Fit } from "../creative/fit";

const DAYS = [
  {
    day: "Day 1",
    title: "Model the product",
    points: [
      "Blender interface and navigation",
      "Block out the hand fan",
      "Model it clean, ready for animation",
      "Materials and shading basics",
    ],
  },
  {
    day: "Day 2",
    title: "Animate the campaign",
    points: [
      "Lighting and camera for product shots",
      "Animate the campaign animation",
      "AI-assisted textures and concept frames",
      "Render your finished campaign",
    ],
  },
] as const;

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

const LOGISTICS: {
  label: string;
  value: string | React.ReactNode;
  href?: string;
}[] = [
  {
    label: "Dates & time",
    value: (
      <>
        {COURSE.dates} <br /> {COURSE.time}
      </>
    ),
  },
  {
    label: "Venue",
    value: `${COURSE.venue}`,
    href: COURSE.mapUrl,
  },
  {
    label: "Deadline",
    value: "Applications close 15 December, 11:59 pm.",
  },
  {
    label: "Bring",
    value:
      "A laptop with Blender 4.x installed. Can\u2019t install it yourself? Say so on the form — we help on day one.",
  },
  {
    label: "Rendering",
    value:
      "Render on your own machine, or take a turn on our fast render machine on site.",
  },
];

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

export function CurriculumSection() {
  return (
    <section className="py-20">
      <div className="container mx-auto flex flex-col gap-10 px-4">
        <h2 className="font-heading max-w-[26ch] text-4xl font-black tracking-tight md:text-5xl">
          <Balancer>Two days, one finished render</Balancer>
        </h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {DAYS.map((day) => (
            <Card key={day.day}>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <span className="text-muted-foreground text-xs font-medium tracking-widest uppercase">
                    {day.day}
                  </span>
                  <h3 className="font-heading mt-1 text-2xl font-bold tracking-tight">
                    {day.title}
                  </h3>
                </div>

                <ul className="text-muted-foreground flex flex-col gap-2 text-sm">
                  {day.points.map((point) => (
                    <li key={point} className="flex gap-2">
                      <span aria-hidden>—</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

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
            // src={"/images/course/profile.jpg"}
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

const FAQ: ReadonlyArray<readonly [string, string]> = [
  [
    "Will the online sessions be recorded, and can I watch them later?",
    "Yes, both days are recorded. We send the recordings to online attendees after each session, so you can rewatch a step or catch the part you missed.",
  ],
  [
    "What laptop specs do I need to run Blender smoothly?",
    "8 GB of RAM minimum, 16 GB if you have it and about 10 GB of free disk space for Blender and your files. If your machine is slow at rendering, take a turn on our render machine on site.",
  ],
  [
    "Do I get a certificate when I finish?",
    "Not for the crash course. You leave with a finished campaign animation you made yourself, ready for your portfolio. The full paid course comes with a certificate.",
  ],
  [
    "When will I hear back about my application?",
    "Within two days, on WhatsApp. We read every application, then message you about a short chat before your seat is confirmed.",
  ],
  [
    "What happens if I\u2019m confirmed but can\u2019t attend anymore?",
    "Tell us on WhatsApp as soon as you know, so the seat can go to someone on the waiting list. If you\u2019ve paid for an online seat, message us and we\u2019ll sort out the next cohort with you.",
  ],
  [
    "Do I need to know Blender before I come?",
    "No. The course starts from zero, so you can arrive having never opened Blender. If you already use it, day one still tightens your modelling and day two adds the campaign workflow and AI segment you came for.",
  ],
  [
    "Is the crash course really free?",
    "In person, yes — the 20 seats at InSpace HQ cost nothing. An online seat is \u20a63,000. The full course that follows is paid, and attending the crash course gets you a discount on it; we walk you through the details after the two days.",
  ],
  [
    "How do I pay for the online seat?",
    "We send a payment link on WhatsApp once your application is confirmed. Your seat is held as soon as the payment clears, and the session link follows.",
  ],
  [
    "Who can attend?",
    "Anyone 16 or older. Under 18 needs a guardian\u2019s permission, which you confirm on the form. Complete beginners and people with some Blender experience are both welcome.",
  ],
] as const;

export function FaqSection() {
  return (
    <section className="py-20">
      <div className="container mx-auto flex flex-col md:flex-row gap-10 px-4">
        <div className="basis-2/5 flex justify-between items-start flex-col">
          <div className="sticky pb-[20svh] top-[calc(1rem+var(--header-height))] flex flex-col gap-12">
            <h2 className="font-heading text-4xl max-w-md font-black tracking-tight md:text-5xl">
              <Balancer>Answers to your questions</Balancer>
            </h2>

            <p className="text-muted-foreground text-base text-pretty max-w-[40ch]">
              Find clear answers to the questions you&apos;re thinking of and
              what to expect from this course.
            </p>
          </div>

          <div className="border inline-flex justify-start">
            <Image
              src={"/images/leaders/joseph-owonvwon.webp"}
              alt="Support Personnel"
              width={200}
              height={200}
              className="object-cover size-20"
            />

            <div className="px-4 py-2 flex flex-col basis-10/12">
              <p>Still need clarity?</p>
              <p className="text-muted-foreground text-sm max-w-[30ch]">
                Give us a{" "}
                <a
                  href="tel:+2347045565397"
                  className="underline underline-offset-4"
                >
                  Call
                </a>{" "}
                or <br /> send a message on{" "}
                <a
                  href="https://wa.me/2347045565397"
                  className="underline underline-offset-4"
                >
                  WhatsApp
                </a>
              </p>
            </div>
          </div>
        </div>

        <Accordion type="single" collapsible className="w-full basis-2/3">
          {FAQ.map(([question, answer]) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger className="font-heading text-lg font-normal tracking-tight hover:no-underline md:text-xl md:py-6">
                {question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-pretty md:pb-6 text-base">
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

export function LogisticsSection() {
  return (
    <section className="py-20">
      <div className="container mx-auto flex flex-col gap-10 px-4">
        <h2 className="font-heading text-4xl font-black tracking-tight md:text-5xl">
          The details
        </h2>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
          <dl className="flex flex-col gap-x-8 order-1 md:order-2 gap-y-8">
            {LOGISTICS.map((item) => (
              <div
                key={item.label}
                className="flex md:flex-col gap-1 items-start text-sm"
              >
                <dt className="text-muted-foreground min-w-[15ch] text-xs basis-1/3 shrink-0 font-medium uppercase tracking-widest">
                  {item.label}
                </dt>

                <dd className="text-pretty basis-2/3">
                  <div className="lg:max-w-[30ch]">
                    {item.href ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-4"
                      >
                        {item.value}
                      </a>
                    ) : (
                      item.value
                    )}
                  </div>
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid col-span-2 grid-cols-1 order-2 md:order-0 md:grid-cols-2 gap-6">
            <SeatCard
              badge="Free"
              title="In person"
              seats={<SeatsLeft mode="physical" />}
              note="Full two days in the room, with the render machine and hands-on help."
            />
            <SeatCard
              badge={`₦${COURSE.virtualFeeNaira.toLocaleString("en-NG")}`}
              title="Online"
              seats={<SeatsLeft mode="virtual" />}
              note="Join the same two days remotely. We send the payment link on WhatsApp after your application is confirmed."
            />
          </div>
        </div>
      </div>
    </section>
  );
}

type SeatCardProps = {
  badge: string;
  title: string;
  seats: React.ReactNode;
  note: string;
};

function SeatCard({ badge, title, seats, note }: SeatCardProps) {
  return (
    <Card className="p-0">
      <CardContent className="flex flex-1 flex-col gap-2 aspect-3/2 justify-between p-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-2xl font-bold tracking-tight">
              {title}
            </h3>
            <span className="bg-primary text-primary-foreground rounded-full px-3 py-1 text-xs font-semibold">
              {badge}
            </span>
          </div>

          <p className="text-sm font-medium">{seats}</p>
        </div>

        <p className="text-muted-foreground text-sm text-pretty">{note}</p>
      </CardContent>
    </Card>
  );
}
