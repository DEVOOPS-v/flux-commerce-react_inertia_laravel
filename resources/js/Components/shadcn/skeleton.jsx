// Adapted from the official shadcn/ui new-york registry (MIT).
import { cn } from "@/lib/utils";
function Skeleton({ className, ...props }) {
    return (
        <div
            className={cn("animate-pulse rounded-md bg-primary/10", className)}
            {...props}
        />
    );
}
export { Skeleton };
