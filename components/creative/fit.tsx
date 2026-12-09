"use client";

import { Slot } from "@radix-ui/react-slot";
import fitty from "fitty";
import { useEffect, useRef } from "react";

type ChangeEvent = {
  fontSize: string;
};

interface FitProps {
  children: React.ReactNode;
  options?: {
    minSize?: number;
    maxSize?: number;
    multiLine?: boolean;
    observeMutations?: MutationObserverInit;
  };
  onChange?: (event: ChangeEvent) => void;
}

export function Fit({ children, options, onChange }: FitProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.classList.remove("invisible");

      let observer: MutationObserver | undefined;

      if (onChange) {
        observer = new MutationObserver((mutations) => {
          mutations.forEach((mutation) => {
            if (
              mutation.type === "attributes" &&
              mutation.attributeName === "style"
            ) {
              const target = mutation.target as HTMLElement;
              onChange?.({ fontSize: target.style.fontSize });
            }
          });
        });

        observer.observe(ref.current, {
          attributes: true,
          attributeFilter: ["style"],
        });
      }

      const instance = fitty(ref.current, options);

      return () => {
        observer?.disconnect();
        instance.unsubscribe();
      };
    }
  }, [options, onChange]);

  return (
    <Slot ref={ref} className="invisible">
      {children}
    </Slot>
  );
}
