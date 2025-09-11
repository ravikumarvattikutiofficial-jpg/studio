"use client"

import * as React from "react"
import * as RSliderPrimitive from "@radix-ui/react-slider"

import { cn } from "@/lib/utils"

const Slider = React.forwardRef<
  React.ElementRef<typeof RSliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof RSliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <RSliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center",
      className
    )}
    {...props}
  >
    <RSliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-secondary">
      <RSliderPrimitive.Range className="absolute h-full bg-primary" />
    </RSliderPrimitive.Track>
    <RSliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-background ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50" />
  </RSliderPrimitive.Root>
))
Slider.displayName = RSliderPrimitive.Root.displayName

export { Slider }
