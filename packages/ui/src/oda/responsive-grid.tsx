import * as React from 'react';
import { cn } from '../utils';

export function ResponsiveGrid<T extends React.ElementType = 'div'>({
  as,
  children,
  className,
  ...props
}: { as?: T; children: React.ReactNode; className?: string } & Omit<
  React.ComponentPropsWithoutRef<T>,
  'as' | 'children' | 'className'
>) {
  const Component = as ?? 'div';
  return (
    <Component className={cn('grid min-w-0 gap-3 sm:grid-cols-2', className)} {...props}>
      {children}
    </Component>
  );
}
