export interface ImageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getContainedImageBounds(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): ImageBounds {
  if (
    [sourceWidth, sourceHeight, targetWidth, targetHeight].some(
      (dimension) => !Number.isFinite(dimension) || dimension <= 0,
    )
  ) {
    throw new Error('Image dimensions must be positive finite numbers.');
  }

  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    x: (targetWidth - width) / 2,
    y: (targetHeight - height) / 2,
    width,
    height,
  };
}
