import { cn } from '@/lib/utils';
import { Loader2Icon } from 'lucide-react';

function Spinner({ className, ref, ...props }: React.ComponentProps<'svg'>) {
  return (
    <Loader2Icon
      role="status"
      aria-label="Loading"
      className={cn('size-4 animate-spin', className)}
      ref={ref as React.ComponentProps<typeof Loader2Icon>['ref']}
      {...props}
    />
  );
}

export { Spinner };
