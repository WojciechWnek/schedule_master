import { UserCog } from "lucide-react";
import Hint from "./Hint";

/** Marks a value that a manager set for the person, as opposed to one they preferred themselves. Takes the text's colour. */
export default function SetByManager() {
  return (
    <Hint label="Set by a manager">
      <UserCog className="size-3" aria-hidden="true" />
    </Hint>
  );
}
