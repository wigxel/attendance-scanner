"use client";
import Balancer from "react-wrap-balancer";
import { Card, CardContent } from "@/components/ui/card";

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
