import * as React from "react";
type BadgeProps = React.HTMLAttributes<HTMLDivElement> & { variant?: "default" | "secondary" | "destructive" | "outline" };
export declare const Badge: React.ForwardRefExoticComponent<BadgeProps & React.RefAttributes<HTMLDivElement>>;
export declare function badgeVariants(options?: { className?: string; variant?: BadgeProps["variant"] }): string;
