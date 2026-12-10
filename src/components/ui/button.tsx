import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[color,background-color,border-color] duration-150 ease-out focus-visible:ring-0 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/30',
        outline:
          'border border-border bg-transparent hover:bg-overlay/40 hover:text-foreground active:bg-overlay',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-overlay/40 hover:text-foreground active:bg-overlay',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      // Under a finger every size is a 44px target. The two smallest keep
      // their look and widen the area that answers instead.
      size: {
        default: 'min-h-9 px-4 py-2 has-[>svg]:px-3 pointer-coarse:min-h-11',
        xs: "relative min-h-6 gap-1 px-2 py-0.5 text-xs has-[>svg]:px-1.5 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-2.5 [&_svg:not([class*='size-'])]:size-3",
        sm: 'min-h-8 gap-1.5 px-3 py-1 has-[>svg]:px-2.5 pointer-coarse:min-h-11',
        lg: 'min-h-10 px-6 py-2 has-[>svg]:px-4 pointer-coarse:min-h-11',
        icon: 'size-9 pointer-coarse:size-11',
        'icon-xs':
          "relative size-6 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-8 pointer-coarse:size-11',
        'icon-lg': 'size-10 pointer-coarse:size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
