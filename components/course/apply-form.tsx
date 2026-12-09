"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import dynamic from "next/dynamic";
import React, { useState } from "react";
import { type Control, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { slotCount, useSeatsLeft } from "@/components/course/seats-left";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { track } from "@/lib/analytics";
import { COURSE } from "@/lib/course-signups";
import { getErrorMessage } from "@/lib/error.helpers";
import { isValidPhone } from "@/lib/phone.helpers";

const applyFormSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  phone: z
    .string()
    .trim()
    .refine(isValidPhone, "Enter a valid WhatsApp number, e.g. 0803 000 0000"),
  email: z
    .union([z.literal(""), z.string().email("Enter a valid email address")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  city: z.string().trim().min(2, "Where will you join from?"),
  ageRange: z.enum(["16-17", "18-24", "25-34", "35+"], {
    required_error: "Pick your age range",
    invalid_type_error: "Pick your age range",
  }),
  mode: z.enum(["physical", "virtual"], {
    required_error: "Pick how you'll attend",
    invalid_type_error: "Pick how you'll attend",
  }),
  blenderLevel: z.enum(["none", "basics", "model"], {
    required_error: "Pick your Blender level",
    invalid_type_error: "Pick your Blender level",
  }),
  hasLaptop: z.boolean({
    required_error: "Tell us about your laptop",
    invalid_type_error: "Tell us about your laptop",
  }),
  canInstall: z.boolean({
    required_error: "Tell us if you can install Blender",
    invalid_type_error: "Tell us if you can install Blender",
  }),
  consent: z.boolean().refine((v) => v === true, {
    message:
      "You need to agree before we can contact you. Under 18, tick with a guardian's permission.",
  }),
});

export type ApplyFormValues = z.infer<typeof applyFormSchema>;

const DEFAULT_STATE: ApplyFormValues = {
  name: "",
  phone: "",
  email: "",
  city: "",
  // Forced choices: the applicant must pick, no default opinion.
  ageRange: undefined as unknown as ApplyFormValues["ageRange"],
  mode: undefined as unknown as ApplyFormValues["mode"],
  blenderLevel: undefined as unknown as ApplyFormValues["blenderLevel"],
  hasLaptop: undefined as unknown as ApplyFormValues["hasLaptop"],
  canInstall: undefined as unknown as ApplyFormValues["canInstall"],
  consent: false,
};

const AGE_RANGES = [
  { value: "16-17", label: "16 – 17" },
  { value: "18-24", label: "18 – 24" },
  { value: "25-34", label: "25 – 34" },
  { value: "35+", label: "35 and above" },
] as const;

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
] as const;

type YesNoFieldName = "hasLaptop" | "canInstall";

type YesNoFieldProps = {
  control: Control<ApplyFormValues>;
  name: YesNoFieldName;
  question: string;
};

function YesNoField({ control, name, question }: YesNoFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{question}</FormLabel>
          <FormControl>
            <RadioGroup
              onValueChange={(v) => field.onChange(v === "yes")}
              className="flex gap-6"
            >
              {YES_NO.map((option) => (
                <Label
                  key={option.value}
                  className="hover:text-foreground flex items-center gap-2 font-normal"
                >
                  <RadioGroupItem value={option.value} />
                  {option.label}
                </Label>
              ))}
            </RadioGroup>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

const Celebration = dynamic(
  () => import("@/components/course/celebration").then((m) => m.Celebration),
  { ssr: false },
);

function ApplyForm() {
  const [submitted, setSubmitted] = useState(false);
  const apply = useMutation(api.events.apply);
  const seatsLeft = useSeatsLeft();

  const form = useForm<ApplyFormValues>({
    resolver: zodResolver(applyFormSchema),
    defaultValues: DEFAULT_STATE,
  });

  async function onSubmit(values: ApplyFormValues) {
    try {
      const parsed = applyFormSchema.parse(values);
      // `consent` is a form gate, not stored data.
      const application = {
        name: parsed.name,
        phone: parsed.phone,
        email: parsed.email,
        city: parsed.city,
        ageRange: parsed.ageRange,
        mode: parsed.mode,
        blenderLevel: parsed.blenderLevel,
        hasLaptop: parsed.hasLaptop,
        canInstall: parsed.canInstall,
      };
      const result = await apply(application);
      track("course_application_submitted", {
        mode: application.mode,
        blender_level: application.blenderLevel,
        duplicate: result.duplicate,
      });
      setSubmitted(true);
      toast.success("Application received", {
        description: "We'll message you on WhatsApp within two days.",
      });
    } catch (error) {
      toast.error("Could not submit your application", {
        description: getErrorMessage(error),
      });
    }
  }

  if (submitted) {
    return (
      <CardContent className="py-24 flex flex-col gap-8 items-center text-start max-w-md mx-auto">
        <div className="max-w-30 mx-auto">
          <Celebration />
        </div>

        <p className="font-heading text-3xl text-center w-full font-black tracking-tight">
          Application received
        </p>

        <div className="max-w-[40ch] flex flex-col gap-4 text-balance">
          <p className="text-muted-foreground mx-auto">
            We&apos;ll message you on WhatsApp within two days about a short
            chat before your seat is confirmed.
          </p>

          <p className="text-muted-foreground text-base">
            <span className="text-foreground">While you wait:</span>
            <br />
            Install{" "}
            <a
              href="https://www.blender.org/download/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 font-bold text-white"
            >
              Blender
            </a>{" "}
            application on your computer before day one if you can — we help
            anyone who couldn&apos;t.
          </p>
        </div>
      </CardContent>
    );
  }

  return (
    <CardContent className="py-8">
      <div className="max-w-[40ch] flex flex-col gap-6 mb-12">
        <h2 className="font-heading text-4xl font-black tracking-tight">
          Apply for a seat
        </h2>

        <p className="text-muted-foreground text-base md:text-lg mt-3 max-w-md text-balance">
          <span className="text-foreground text-balance">
            We are running low on seats.
          </span>{" "}
          Secure your spot early. You&apos;ll hear from us in 48 hrs.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-8"
        >
          <div className="flex flex-col gap-8">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Ada Wokoma" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>WhatsApp number</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      placeholder="e.g. 0803 000 0000"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel optional>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="Optional, but it helps"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>City</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Port Harcourt" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="ageRange"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Age range</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pick one" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {AGE_RANGES.map((range) => (
                        <SelectItem key={range.value} value={range.value}>
                          {range.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mode"
              render={({ field }) => {
                const optionLabel = (left: number) =>
                  left === 0 ? "full" : `${slotCount(left)} left`;

                const physicalLabel = seatsLeft
                  ? optionLabel(seatsLeft.physical)
                  : slotCount(COURSE.physicalSeats);
                const virtualLabel = seatsLeft
                  ? optionLabel(seatsLeft.virtual)
                  : slotCount(COURSE.virtualSeats);

                return (
                  <FormItem>
                    <FormLabel>How will you attend?</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Pick one" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="physical">
                          In person — free · {physicalLabel}
                        </SelectItem>
                        <SelectItem value="virtual">
                          Online — ₦3,000 · {virtualLabel}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          </div>

          <FormField
            control={form.control}
            name="blenderLevel"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Blender experience</FormLabel>
                <RadioGroup
                  onValueChange={field.onChange}
                  className="flex flex-col gap-3"
                >
                  {[
                    { value: "none", label: "Never opened Blender" },
                    {
                      value: "basics",
                      label: "Can navigate, some basics",
                    },
                    {
                      value: "model",
                      label: "Can do basic modelling",
                    },
                  ].map((option) => (
                    <Label
                      key={option.value}
                      className="hover:text-foreground flex items-center gap-2 font-normal"
                    >
                      <RadioGroupItem value={option.value} />
                      {option.label}
                    </Label>
                  ))}
                </RadioGroup>
                <FormMessage />
              </FormItem>
            )}
          />

          <YesNoField
            control={form.control}
            name="hasLaptop"
            question="Do you have a laptop you can bring to both days?"
          />
          <YesNoField
            control={form.control}
            name="canInstall"
            question="Can you install Blender on it yourself?"
          />

          <FormField
            control={form.control}
            name="consent"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <RadioGroup
                    onValueChange={(v) => field.onChange(v === "agree")}
                    className="flex flex-col gap-3"
                  >
                    <Label className="hover:text-foreground flex items-start gap-2 text-start font-normal">
                      <RadioGroupItem value="agree" />
                      <span className="text-pretty max-w-[40ch]">
                        I&apos;m 16 or older and agree to be contacted about
                        this course. Under 18? Pick this with a guardian&apos;s
                        permission.{" "}
                        <a
                          href="/legal/privacy"
                          className="underline underline-offset-4"
                        >
                          How we handle your data
                        </a>
                        .
                      </span>
                    </Label>
                    <Label className="hover:text-foreground flex items-center gap-2 font-normal">
                      <RadioGroupItem value="decline" />I don&apos;t agree
                    </Label>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            size="lg"
            type="submit"
            disabled={form.formState.isSubmitting}
          >
            <span className="font-semibold! text-sm">
              {form.formState.isSubmitting ? "Sending..." : "Secure a seat"}
            </span>
          </Button>
        </form>
      </Form>
    </CardContent>
  );
}

export function ApplySection() {
  const [closed] = React.useState(() => Date.now() > COURSE.applyDeadline);

  return (
    <section id="apply" className="relative scroll-mt-20 py-20">
      <div className="scanline-container after:z-10 inset-0 absolute" />

      <div className="container mx-auto flex flex-col items-center gap-8 px-2 text-center">
        <Card className="w-full max-w-lg z-20">
          {closed ? (
            <CardContent className="flex flex-col gap-8">
              <p className="font-heading text-3xl font-black tracking-tight">
                Applications closed
              </p>

              <p className="text-muted-foreground mx-auto text-start max-w-[30ch] text-balance">
                Applications for this course is closed, but you can still join
                the community to hear first about the next one, ask questions,
                and get updates on upcoming Blender courses.
              </p>

              <Button
                asChild
                className="mx-auto mt-2"
                onClick={() => track("course_community_clicked")}
              >
                <a
                  href={COURSE.communityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Join the community
                </a>
              </Button>
            </CardContent>
          ) : (
            <ApplyForm />
          )}
        </Card>
      </div>
    </section>
  );
}
