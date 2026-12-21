"use client";

import { useMutation, useQuery } from "convex/react";
import { X } from "lucide-react";
import { type ChangeEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/error.helpers";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

type OgImageSectionProps = {
  value?: string;
  onChange: (value: string | undefined) => void;
  title: string;
  description: string;
  url: string;
};

function PreviewImage({
  url,
  className,
}: {
  url?: string;
  className?: string;
}) {
  if (!url) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted text-center text-xs text-muted-foreground",
          className,
        )}
      >
        No OG image
      </div>
    );
  }
  return <img src={url} alt="" className={className} />;
}

function PlatformPreview({
  platform,
  children,
}: {
  platform: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{platform}</p>
      {children}
    </div>
  );
}

export function OgImageSection({
  value,
  onChange,
  title,
  description,
  url,
}: OgImageSectionProps) {
  const generateUploadUrl = useMutation(
    api.eventSignups.generateOgImageUploadUrl,
  );
  const previewUrl = useQuery(
    api.eventSignups.getOgImageUrl,
    value ? { storageId: value as Id<"_storage"> } : "skip",
  );
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file");
      input.value = "";
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("OG image must be 5MB or smaller");
      input.value = "";
      return;
    }

    setUploading(true);
    try {
      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      bitmap.close();
      if (width !== OG_WIDTH || height !== OG_HEIGHT) {
        toast.error(`OG image must be ${OG_WIDTH} × ${OG_HEIGHT}`, {
          description: `Selected image is ${width} × ${height}.`,
        });
        return;
      }

      const uploadUrl = await generateUploadUrl();
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Upload failed");
      const { storageId } = (await response.json()) as { storageId?: string };
      if (!storageId) throw new Error("Upload did not return a file id");
      onChange(storageId);
      toast.success("OG image uploaded");
    } catch (error) {
      toast.error("Could not upload OG image", {
        description: getErrorMessage(error),
      });
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>OG image</CardTitle>
        <CardDescription>
          Must be {OG_WIDTH} × {OG_HEIGHT} px. Shown when the event link is
          shared.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          {value ? (
            previewUrl ? (
              <div className="space-y-2">
                <img
                  src={previewUrl}
                  alt="Event preview"
                  className="aspect-[1200/630] w-full rounded-md border object-cover"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => onChange(undefined)}
                >
                  <X className="size-4" /> Remove OG image
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {previewUrl === null
                  ? "OG image not found. Upload it again."
                  : "Loading image…"}
              </p>
            )
          ) : null}

          <Label htmlFor="og-image-file" className="sr-only">
            Upload OG image
          </Label>
          <Input
            id="og-image-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            disabled={uploading}
          />
          {uploading ? (
            <p className="text-sm text-muted-foreground">Uploading…</p>
          ) : null}
        </div>

        <div className="space-y-4">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Share previews
          </h3>

          <PlatformPreview platform="Slack">
            <div className="border-l-4 border-[#4A154B] pl-3">
              <p className="text-xs font-semibold">InSpace</p>
              <p className="line-clamp-1 text-sm font-semibold">{title}</p>
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {description}
              </p>
              <PreviewImage
                url={previewUrl ?? undefined}
                className="mt-2 aspect-[1.91/1] w-full rounded-md border object-cover"
              />
            </div>
          </PlatformPreview>

          <PlatformPreview platform="Twitter">
            <div className="overflow-hidden rounded-xl border">
              <PreviewImage
                url={previewUrl ?? undefined}
                className="aspect-[1.91/1] w-full object-cover"
              />
              <div className="space-y-0.5 p-3">
                <p className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                  InSpace · {url}
                </p>
                <p className="line-clamp-1 text-sm font-medium">{title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {description}
                </p>
              </div>
            </div>
          </PlatformPreview>

          <PlatformPreview platform="WhatsApp">
            <div className="rounded-lg bg-[#075E54]/10 p-2">
              <div className="flex overflow-hidden rounded-md border bg-card">
                <PreviewImage
                  url={previewUrl ?? undefined}
                  className="aspect-square w-20 shrink-0 object-cover"
                />
                <div className="min-w-0 flex-1 space-y-0.5 p-2">
                  <p className="line-clamp-1 text-sm font-medium">{title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {description}
                  </p>
                  <p className="text-[0.65rem] text-muted-foreground">
                    InSpace
                  </p>
                </div>
              </div>
            </div>
          </PlatformPreview>

          <PlatformPreview platform="Meta">
            <div className="overflow-hidden rounded-md border">
              <PreviewImage
                url={previewUrl ?? undefined}
                className="aspect-[1.91/1] w-full object-cover"
              />
              <div className="space-y-0.5 bg-muted/40 p-3">
                <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
                  InSpace
                </p>
                <p className="line-clamp-1 text-sm font-semibold">{title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {description}
                </p>
              </div>
            </div>
          </PlatformPreview>
        </div>
      </CardContent>
    </Card>
  );
}
