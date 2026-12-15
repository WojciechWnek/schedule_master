import Hint from "./Hint";

/** The red mark beside someone's weekly hours when a limit is exceeded; nothing when there is nothing to say. */
export default function HoursWarning({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <Hint label={messages.join("\n")} className="ml-1.5 size-[18px] items-center justify-center bg-destructive align-text-bottom text-[13px] font-bold text-white"><span aria-hidden="true">!</span></Hint>;
}
