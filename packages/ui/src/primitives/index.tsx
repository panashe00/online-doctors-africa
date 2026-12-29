'use client';
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import {
  Avatar as AvatarR,
  Checkbox as CheckboxR,
  Dialog as DialogR,
  Popover as PopoverR,
  RadioGroup as RadioR,
  Select as SelectR,
  Switch as SwitchR,
  Tabs as TabsR,
  Toast as ToastR,
  Tooltip as TooltipR,
} from 'radix-ui';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '../utils';
import { useUIStrings } from '../strings';

export const buttonVariants = cva(
  'inline-flex min-h-touch items-center justify-center gap-2 rounded-sm px-4 py-2 text-sm font-semibold transition-colors duration-fast focus-visible:outline-focus disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        primary: 'bg-action text-on-action hover:bg-action/90 disabled:border disabled:border-border disabled:bg-surface-muted disabled:text-text-muted',
        secondary: 'border border-border bg-surface text-text hover:bg-surface-muted disabled:bg-surface-muted disabled:text-text-muted',
        ghost: 'text-action hover:bg-surface-muted disabled:text-text-muted',
        danger: 'bg-status-danger text-surface hover:bg-status-danger/90 disabled:border disabled:border-border disabled:bg-surface-muted disabled:text-text-muted',
      },
      size: { default: '', icon: 'min-w-touch px-2' },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  }
);
export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: React.Ref<HTMLButtonElement>;
} & VariantProps<typeof buttonVariants>) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
const inputClass =
  'min-h-touch w-full rounded-sm border border-border bg-surface px-3 py-2 text-base text-text placeholder:text-text-muted disabled:opacity-60 aria-invalid:border-status-danger';
export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...props} />;
}
export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, 'min-h-24', className)} {...props} />;
}
export function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactElement<{
    id?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }>;
}) {
  const description = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold" htmlFor={id}>
        {label}
      </label>
      {React.cloneElement(children, {
        id,
        'aria-describedby': description,
        'aria-invalid': Boolean(error),
      })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-status-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
export function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxR.Root>) {
  return (
    <CheckboxR.Root
      className={cn(
        'inline-flex min-h-touch min-w-touch items-center justify-center rounded-sm text-action',
        className
      )}
      {...props}
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-sm border border-border bg-surface">
        <CheckboxR.Indicator>
          <Check aria-hidden="true" size={18} />
        </CheckboxR.Indicator>
      </span>
    </CheckboxR.Root>
  );
}
export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchR.Root>) {
  return (
    <SwitchR.Root
      className={cn('group inline-flex min-h-touch w-16 items-center rounded-full', className)}
      {...props}
    >
      <span className="flex h-7 w-16 items-center rounded-full border border-border bg-surface-muted group-data-[state=checked]:bg-action">
        <SwitchR.Thumb className="block h-5 w-5 translate-x-1 rounded-full bg-text-muted transition-transform duration-fast data-[state=checked]:translate-x-9 data-[state=checked]:bg-on-action" />
      </span>
    </SwitchR.Root>
  );
}
export const RadioGroup = {
  Root: RadioR.Root,
  Item: function RadioItem({
    className,
    children,
    ...props
  }: React.ComponentProps<typeof RadioR.Item>) {
    return (
      <RadioR.Item
        className={cn(
          'flex min-h-touch min-w-touch items-center justify-center rounded-full',
          className
        )}
        {...props}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface">
          <RadioR.Indicator className="h-3 w-3 rounded-full bg-action" />
        </span>
        {children}
      </RadioR.Item>
    );
  },
};
const SelectOpenContext = React.createContext(false);
function SelectRoot({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof SelectR.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  return (
    <SelectOpenContext value={open}>
      <SelectR.Root
        {...props}
        open={open}
        onOpenChange={(next) => {
          if (controlledOpen === undefined) setUncontrolledOpen(next);
          onOpenChange?.(next);
        }}
      />
    </SelectOpenContext>
  );
}
export const Select = {
  Root: SelectRoot,
  Value: SelectR.Value,
  Trigger: function SelectTrigger({
    className,
    children,
    tabIndex,
    ...props
  }: React.ComponentProps<typeof SelectR.Trigger>) {
    const open = React.useContext(SelectOpenContext);
    return (
      <SelectR.Trigger
        tabIndex={open ? -1 : tabIndex}
        className={cn(inputClass, 'flex items-center justify-between gap-2 text-left', className)}
        {...props}
      >
        {children}
        <SelectR.Icon>
          <ChevronDown aria-hidden="true" size={18} />
        </SelectR.Icon>
      </SelectR.Trigger>
    );
  },
  Content: function SelectContent({
    className,
    children,
    ...props
  }: React.ComponentProps<typeof SelectR.Content>) {
    return (
      <SelectR.Portal>
        <SelectR.Content
          position="popper"
          className={cn(
            'z-dropdown min-w-[var(--radix-select-trigger-width)] rounded-md border bg-surface p-1 text-text shadow-lg',
            className
          )}
          {...props}
        >
          <SelectR.Viewport>{children}</SelectR.Viewport>
        </SelectR.Content>
      </SelectR.Portal>
    );
  },
  Item: function SelectItem({
    className,
    children,
    ...props
  }: React.ComponentProps<typeof SelectR.Item>) {
    return (
      <SelectR.Item
        className={cn(
          'flex min-h-touch cursor-pointer items-center rounded-sm px-3 text-sm outline-none data-[highlighted]:bg-surface-muted data-[state=checked]:font-semibold',
          className
        )}
        {...props}
      >
        <SelectR.ItemText>{children}</SelectR.ItemText>
      </SelectR.Item>
    );
  },
};
export const Tabs = {
  Root: TabsR.Root,
  List: function TabsList({ className, ...props }: React.ComponentProps<typeof TabsR.List>) {
    return (
      <TabsR.List
        className={cn('inline-flex flex-wrap gap-1 rounded-md bg-surface-muted p-1', className)}
        {...props}
      />
    );
  },
  Trigger: function TabsTrigger({
    className,
    ...props
  }: React.ComponentProps<typeof TabsR.Trigger>) {
    return (
      <TabsR.Trigger
        className={cn(
          'min-h-touch rounded-sm px-3 text-sm font-semibold text-text-muted data-[state=active]:bg-surface data-[state=active]:text-text',
          className
        )}
        {...props}
      />
    );
  },
  Content: TabsR.Content,
};
function DialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogR.Content>) {
  const t = useUIStrings();
  return (
    <DialogR.Portal>
      <DialogR.Overlay className="fixed inset-0 z-overlay bg-text/50" />
      <DialogR.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-dialog max-h-[90vh] w-[90vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-surface p-6 text-text shadow-lg [overscroll-behavior:contain]',
          className
        )}
        {...props}
      >
        {children}
        <DialogR.Close asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2"
            aria-label={t.close}
          >
            <X aria-hidden="true" size={20} />
          </Button>
        </DialogR.Close>
      </DialogR.Content>
    </DialogR.Portal>
  );
}
export const Dialog = {
  Root: DialogR.Root,
  Trigger: DialogR.Trigger,
  Close: DialogR.Close,
  Content: DialogContent,
  Title: function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogR.Title>) {
    return <DialogR.Title className={cn('pr-10 text-xl font-semibold', className)} {...props} />;
  },
  Description: function DialogDescription({
    className,
    ...props
  }: React.ComponentProps<typeof DialogR.Description>) {
    return (
      <DialogR.Description className={cn('mt-2 text-sm text-text-muted', className)} {...props} />
    );
  },
};
export const Drawer = {
  ...Dialog,
  Content: function DrawerContent({
    className,
    children,
    ...props
  }: React.ComponentProps<typeof DialogR.Content>) {
    const t = useUIStrings();
    return (
      <DialogR.Portal>
        <DialogR.Overlay className="fixed inset-0 z-overlay bg-text/50" />
        <DialogR.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-dialog max-h-[90vh] overflow-y-auto rounded-lg border bg-surface p-6 text-text shadow-lg [overscroll-behavior:contain] sm:inset-y-0 sm:left-auto sm:w-96',
            className
          )}
          {...props}
        >
          {children}
          <DialogR.Close asChild>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2"
              aria-label={t.close}
            >
              <X aria-hidden="true" size={20} />
            </Button>
          </DialogR.Close>
        </DialogR.Content>
      </DialogR.Portal>
    );
  },
};
export const Popover = {
  Root: PopoverR.Root,
  Trigger: PopoverR.Trigger,
  Close: PopoverR.Close,
  Content: function PopoverContent({
    className,
    ...props
  }: React.ComponentProps<typeof PopoverR.Content>) {
    return (
      <PopoverR.Portal>
        <PopoverR.Content
          sideOffset={8}
          className={cn(
            'z-dropdown rounded-md border bg-surface p-4 text-text shadow-lg [overscroll-behavior:contain]',
            className
          )}
          {...props}
        />
      </PopoverR.Portal>
    );
  },
};
export const Tooltip = {
  Provider: TooltipR.Provider,
  Root: TooltipR.Root,
  Trigger: TooltipR.Trigger,
  Content: function TooltipContent({
    className,
    ...props
  }: React.ComponentProps<typeof TooltipR.Content>) {
    return (
      <TooltipR.Portal>
        <TooltipR.Content
          sideOffset={8}
          className={cn(
            'z-dropdown rounded-sm bg-text px-3 py-2 text-sm text-surface shadow-sm',
            className
          )}
          {...props}
        />
      </TooltipR.Portal>
    );
  },
};
export const Toast = {
  Provider: ToastR.Provider,
  Root: ToastR.Root,
  Title: ToastR.Title,
  Description: ToastR.Description,
  Close: ToastR.Close,
  Viewport: function ToastViewport({
    className,
    ...props
  }: React.ComponentProps<typeof ToastR.Viewport>) {
    return (
      <ToastR.Viewport
        className={cn(
          'fixed bottom-0 right-0 z-toast flex w-full max-w-sm flex-col gap-2 p-4',
          className
        )}
        {...props}
      />
    );
  },
};
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />;
}
export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-status-neutral-surface px-3 py-1 text-xs font-semibold text-status-neutral',
        className
      )}
      {...props}
    />
  );
}
export const Avatar = {
  Root: function AvatarRoot({ className, ...props }: React.ComponentProps<typeof AvatarR.Root>) {
    return (
      <AvatarR.Root
        className={cn(
          'inline-flex h-10 w-10 overflow-hidden rounded-full border border-brand-accent bg-brand-soft text-on-brand-soft',
          className
        )}
        {...props}
      />
    );
  },
  Image: AvatarR.Image,
  Fallback: function AvatarFallback({
    className,
    ...props
  }: React.ComponentProps<typeof AvatarR.Fallback>) {
    return (
      <AvatarR.Fallback
        className={cn('flex h-full w-full items-center justify-center font-semibold', className)}
        {...props}
      />
    );
  },
};
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div aria-hidden="true" className={cn('rounded-sm bg-surface-muted', className)} {...props} />
  );
}

export function Stack(props: React.HTMLAttributes<HTMLDivElement>) {
  const { className, ...rest } = props;
  return <div className={cn('grid gap-4', className)} {...rest} />;
}
export function Inline(props: React.HTMLAttributes<HTMLDivElement>) {
  const { className, ...rest } = props;
  return <div className={cn('flex flex-wrap items-center gap-2', className)} {...rest} />;
}
