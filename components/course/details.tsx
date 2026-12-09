"use client";
import React from "react";
import { SeatsLeft } from "@/components/course/seats-left";
import { Card, CardContent } from "@/components/ui/card";
import { COURSE } from "@/lib/course-signups";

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
