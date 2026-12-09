"use client";

import type { DotLottie as DotLottieInstance } from "@lottiefiles/dotlottie-react";
import confetti from "canvas-confetti";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// ~100KB WASM player, only fetched when the success card actually shows.
const DotLottie = dynamic(
  () => import("@lottiefiles/dotlottie-react").then((m) => m.DotLottieReact),
  { ssr: false },
);

// "Success" by Shihab Shaharia on LottieFiles (Lottie Simple License).
// The file is a square 1000×1000 canvas with the badge centered, so at 72px
// it sits symmetric above the heading without crowding it.
const ANIMATION = { src: "/images/course/success.lottie", size: 48 };

const BRAND_COLORS = ["#f4522f", "#16a34a", "#2563eb", "#ffffff"];

function celebrate(): () => void {
  confetti({
    particleCount: 120,
    spread: 80,
    origin: { y: 0.6 },
    colors: BRAND_COLORS,
    disableForReducedMotion: true,
  });

  const timer = setTimeout(() => {
    for (const x of [0, 1]) {
      confetti({
        particleCount: 50,
        angle: x === 0 ? 60 : 120,
        spread: 60,
        startVelocity: 55,
        origin: { x, y: 0.8 },
        colors: BRAND_COLORS,
        disableForReducedMotion: true,
      });
    }
  }, 300);

  return () => clearTimeout(timer);
}

// Media query as an external store: server snapshot says "reduced" so the
// card renders nothing until hydration proves motion is allowed.
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const reducedSnapshot = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Success tick + confetti for the application-received card. Renders nothing
 * on the server and for reduced-motion users. The tick plays to its parked
 * frame and the confetti pops when that playback completes.
 */
export function Celebration() {
  const reducedMotion = useSyncExternalStore(
    subscribeReduced,
    reducedSnapshot,
    () => true,
  );
  const motionAllowed = !reducedMotion;
  const [lottie, setLottie] = useState<DotLottieInstance | null>(null);
  // celebrate() returns a timer cleanup; keep it clearable on unmount.
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!lottie) return;

    const onComplete = () => {
      cleanupRef.current = celebrate();
    };
    lottie.addEventListener("complete", onComplete);
    return () => lottie.removeEventListener("complete", onComplete);
  }, [lottie]);

  useEffect(
    () => () => {
      cleanupRef.current?.();
    },
    [],
  );

  if (!motionAllowed) return null;

  return (
    <DotLottie
      src={ANIMATION.src}
      autoplay
      loop={false}
      dotLottieRefCallback={setLottie}
      // The file runs 90 frames: tick pops in (0–25), holds (25–70), then
      // pops back out and vanishes (70–89). Stop at the end of the hold so
      // the card keeps the parked tick instead of ending on an empty frame.
      segment={[0, 70]}
      style={{ width: ANIMATION.size, height: ANIMATION.size }}
      className="mx-auto"
    />
  );
}
