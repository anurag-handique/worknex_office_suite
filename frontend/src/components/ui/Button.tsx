/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-50 select-none border border-transparent active:scale-[0.98]',
  {
    variants: {
      variant: {
        default: 'bg-blue-600 text-white shadow-sm hover:bg-blue-500 active:bg-blue-700 border-white/10',
        destructive: 'bg-rose-600 text-white shadow-sm hover:bg-rose-500 active:bg-rose-700 border-rose-500/50',
        outline: 'border-line-strong bg-surface hover:bg-elevated hover:text-white text-slate-200',
        secondary: 'bg-elevated text-slate-100 hover:bg-line-strong border-line-strong',
        ghost: 'hover:bg-elevated hover:text-slate-100 text-slate-300',
        link: 'text-blue-400 underline-offset-4 hover:underline',
        glow: 'wnx-brand-gradient text-white shadow-glow hover:brightness-110 border-white/10',
        emerald: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-500 active:bg-emerald-700 border-emerald-500/50',
      },
      size: {
        default: 'h-8 px-3.5 py-1.5',
        sm: 'h-7 px-2.5 text-xs',
        lg: 'h-10 px-5 text-sm font-semibold rounded-xl',
        icon: 'h-8 w-8 p-0',
        'icon-sm': 'h-7 w-7 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
