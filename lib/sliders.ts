import { z } from "zod";

export const rangeSchema = z.object({
  min: z.number(),
  max: z.number(),
  step: z.number().positive(),
}).refine(({ min, max, step }) => {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return false;
  const precision = Math.max(decimals(min), decimals(max));
  return step <= (precision <= 100 ? Number(span.toFixed(precision)) : span);
}, {
  message: "Minimum must be below maximum, and step must fit within the range.",
});

export const sliderSchema = z.object({
  min: z.number(),
  max: z.number(),
  step: z.number(),
  value: z.number(),
  initial: z.number(),
}).refine((slider) => rangeSchema.safeParse(slider).success && slider.value >= slider.min && slider.value <= slider.max);

export type SliderRange = z.infer<typeof rangeSchema>;
export type SliderSettings = z.infer<typeof sliderSchema>;

function decimals(value: number) {
  const [coefficient, exponent = "0"] = String(value).split("e");
  return Math.max(0, (coefficient.split(".")[1]?.length ?? 0) - Number(exponent));
}

export function snapValue(value: number, { min, max, step }: SliderRange): number {
  const bounded = Math.min(max, Math.max(min, value));
  const position = (bounded - min) / step;
  const lastPosition = (max - min) / step;
  if (!Number.isFinite(position) || position > Number.MAX_SAFE_INTEGER) return bounded;
  const roundingTolerance = Math.min(1e-8, Number.EPSILON * Math.max(1, lastPosition) * 4);
  const tick = Math.min(Math.round(position), Math.floor(lastPosition + roundingTolerance));
  const snapped = min + tick * step;
  const precision = Math.max(decimals(min), decimals(step));
  return Math.min(max, Math.max(min, precision <= 100 ? Number(snapped.toFixed(precision)) : snapped));
}

export function makeSlider(initial = 1): SliderSettings {
  const range = { min: -10, max: 10, step: 0.1 };
  return { ...range, initial, value: snapValue(initial, range) };
}
