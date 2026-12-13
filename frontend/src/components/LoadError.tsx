import { cn } from "cn";
import { ReactNode } from "react";
import { Button } from "./ui/button";
import { ErrorText, Title } from "./ui/typography";

/** Something didn't load: what happened and, where it makes sense, a way to try again. */
export default function LoadError({ title, message, onRetry, actions, className }: {
  title?: string; message: ReactNode; onRetry?: () => void; actions?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("grid gap-2.5", className)} role="alert">
      {title && <Title>{title}</Title>}
      <ErrorText>{message}</ErrorText>
      {(onRetry || actions) && (
        <div className="flex gap-2">
          {onRetry && <Button type="button" variant="outline" onClick={onRetry}>Try again</Button>}
          {actions}
        </div>
      )}
    </div>
  );
}
