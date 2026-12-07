"use client";

import Balancer from "react-wrap-balancer";
import { SeatsLeftNote } from "@/components/course/seats-left";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

export function Hero() {
  return (
    <section className="bg-background relative overflow-hidden">
      <div className="bg-background-lv1 absolute inset-0" />

      <div className="container mx-auto relative grid items-center grid-cols-12 gap-5 px-4 pt-28 pb-20 md:pt-36">
        <div className="col-span-12 flex flex-col gap-6 md:col-span-6 lg:col-span-5">
          <h1 className="font-heading text-6xl font-black tracking-tighter md:text-6xl">
            <Balancer>Product campaign animation in an AI age</Balancer>
          </h1>

          <p className="text-lg font-thin text-pretty max-w-[40ch]">
            Two days at InSpace HQ. Model and animate a product campaign in
            Blender — from first block-out to a finished render you can post.
          </p>

          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              asChild
              onClick={() => track("course_apply_cta_clicked")}
            >
              <a href="#apply">Apply for a seat</a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#work">See the work</a>
            </Button>
          </div>

          <p className="text-muted-foreground text-sm underline underline-offset-2">
            Applications close 15 December, 2026.
          </p>
          <SeatsLeftNote />
        </div>

        <div className="relative col-span-12 md:col-span-6 lg:col-span-7 md:pl-8">
          <div className="relative mx-auto aspect-3/4 w-full rounded-2xl overflow-hidden md:max-w-lg">
            <video
              className="h-full w-full object-cover"
              src="/images/course/fosa-product-animation.webm"
              poster="/images/course/fosa-fan-detail.jpg"
              autoPlay
              muted
              loop
              playsInline
            />
          </div>
        </div>
      </div>
    </section>
  );
}
