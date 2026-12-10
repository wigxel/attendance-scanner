"use client";

import Balancer from "react-wrap-balancer";
import { SeatsLeftNote } from "@/components/course/seats-left";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

export function CourseHero() {
  return (
    <section className="bg-background relative overflow-hidden">
      <div className="bg-background-lv1 absolute inset-0" />

      <div className="container mx-auto relative grid items-center grid-cols-12 gap-5 px-4 pt-16 pb-20 md:pt-36">
        <div className="relative order-1 col-span-12 md:order-2 md:col-span-6 lg:col-span-7 md:pl-8">
          <div className="relative mx-auto aspect-3/4 w-full rounded-2xl overflow-hidden md:max-w-lg">
            <video
              className="h-full w-full object-cover"
              poster="/images/course/fosa-fan-detail.jpg"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
            >
              <source
                src="/images/course/fosa-product-animation.webm"
                type="video/webm"
              />
              <source
                src="/images/course/fosa-product-animation.mp4"
                type="video/mp4"
              />
            </video>
          </div>
        </div>

        <div className="order-2 col-span-12 flex flex-col gap-6 md:order-1 md:col-span-6 lg:col-span-5">
          <h1 className="font-heading text-[2.5rem] font-black leading-none tracking-[-0.03em] md:text-6xl md:tracking-tighter">
            <Balancer>Product Campaign Animation with AI</Balancer>
          </h1>

          <p className="text-base font-thin leading-5 text-pretty max-w-[40ch] md:text-lg md:leading-7">
            Two days at InSpace HQ. Model and animate a product campaign in
            Blender — from first block-out to a finished render you can post.
          </p>

          <div className="order-3 md:order-none">
            <SeatsLeftNote />
          </div>

          <div className="order-4 flex flex-col gap-3 md:order-none sm:flex-row">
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
        </div>
      </div>
    </section>
  );
}
