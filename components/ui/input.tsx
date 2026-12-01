import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("min-w-0 rounded-control border border-line bg-surface text-ink", className)} {...props} />;
}
