import { Column, Img, Row } from "@react-email/components";
import type { CSSProperties } from "react";

const imageStyle: CSSProperties = {
  display: "block",
  width: "100%",
  height: "204px",
  objectFit: "cover",
};

export type PhotoGridImage = {
  src: string;
  alt?: string;
};

export type PhotoGridProps = {
  /** Images rendered side by side in equal-width columns. */
  images: PhotoGridImage[];
  /** Image width in pixels; matches the 3-column Figma layout by default. */
  imageWidth?: number;
  imageHeight?: number;
  gap?: number;
  style?: CSSProperties;
};

export function PhotoGrid({
  images,
  imageWidth = 163,
  imageHeight = 204,
  gap = 12,
  style,
}: PhotoGridProps) {
  if (images.length === 0) return null;

  const columnWidth = `${100 / images.length}%`;

  return (
    <Row style={style}>
      {images.map((image, index) => (
        <Column
          key={image.src}
          style={{
            paddingRight: index < images.length - 1 ? `${gap}px` : undefined,
            width: columnWidth,
          }}
        >
          <Img
            src={image.src}
            alt={image.alt ?? ""}
            width={imageWidth}
            height={imageHeight}
            style={{
              ...imageStyle,
              maxWidth: `${imageWidth}px`,
              height: `${imageHeight}px`,
            }}
          />
        </Column>
      ))}
    </Row>
  );
}
