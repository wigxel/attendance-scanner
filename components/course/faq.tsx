"use client";
import Image from "next/image";
import Balancer from "react-wrap-balancer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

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
