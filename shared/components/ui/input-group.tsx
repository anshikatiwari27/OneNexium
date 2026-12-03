import * as React from "react";

import { cn } from "@/shared/lib/utils";

function InputGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        "flex h-11 w-full min-w-0 items-stretch gap-2.5 rounded-full border border-input bg-background px-3.5 text-sm shadow-xs transition-[color,box-shadow]",
        "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

function InputGroupIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="input-group-icon"
      className={cn(
        "flex shrink-0 items-center self-center text-muted-foreground [&_svg]:pointer-events-none [&_svg]:size-[1.125rem] [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function InputGroupSuffix({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group-suffix"
      className={cn("flex shrink-0 items-center self-center", className)}
      {...props}
    />
  );
}

export { InputGroup, InputGroupIcon, InputGroupSuffix };
