import { cn } from "cn";
import { CalendarPlus, Download, FileSpreadsheet } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import IconButton from "./IconButton";
import { MENU_ITEM, MENU_LIST } from "./ui/menu";

export type ExportKind = "csv" | "ics";

/** One download icon that opens the export options for the visible week. */
export default function ExportMenu({ busy, onExport }: { busy: boolean; onExport: (kind: ExportKind) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton tooltip="Export this week" aria-label="Export this week" disabled={busy}><Download aria-hidden="true" /></IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={cn(MENU_LIST, "z-30 min-w-[220px]")} align="start" sideOffset={4}>
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => onExport("csv")}>
            <FileSpreadsheet aria-hidden="true" /> Download as CSV
          </DropdownMenu.Item>
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => onExport("ics")}>
            <CalendarPlus aria-hidden="true" /> Add to calendar (.ics)
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
