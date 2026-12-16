import { UserCog } from "lucide-react";
import Hint from "./Hint";

/** Marks a value that a manager set for the person, as opposed to one they preferred themselves. */
export default function SetByManager() {
  return (
    <Hint label="Set by a manager, not preferred by the employee" className="text-muted-foreground">
      <UserCog className="size-4" aria-hidden="true" />
    </Hint>
  );
}
