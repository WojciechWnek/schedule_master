import { AdminChoices, AdminField, capitalize, FormValue } from "../../admin";
import DayPicker from "../../components/DayPicker";
import Dropdown from "../../components/Dropdown";
import { Fieldset, PasswordField, TextField } from "../../components/Field";
import TimeInput from "../../components/TimeInput";
import { Chip } from "../../components/ui/chip";
import { Label } from "../../components/ui/label";

interface Props { field: AdminField; value: FormValue; onChange: (value: FormValue) => void; choices: AdminChoices; creating: boolean }

/** The control for one field of a model. */
export default function AdminInput({ field, value, onChange, choices, creating }: Props) {
  const options = () => (choices[field.ref!] ?? []).map((c) => ({ value: String(c.id), label: c.label }));
  switch (field.kind) {
    case "bool":
      return <div><Chip type="checkbox" checked={value as boolean} onChange={(e) => onChange(e.target.checked)}>{field.label}</Chip></div>;
    case "choice":
      return (
        <Label>{field.label}
          <Dropdown value={value as string} onChange={onChange} options={(field.choices ?? []).map((c) => ({ value: c, label: capitalize(c) }))} />
        </Label>
      );
    case "ref":
      return (
        <Label>{field.label}
          <Dropdown value={value == null ? "" : String(value)} onChange={(v) => onChange(v ? Number(v) : null)}
                    options={[{ value: "", label: field.required ? "Choose…" : "None" }, ...options()]} />
        </Label>
      );
    case "refs":
      return (
        <Fieldset legend={field.label}>
          <Dropdown multiple value={(value as number[]).map(String)} onChange={(ids) => onChange(ids.map(Number))} options={options()}
                    emptyLabel="None" addLabel="Add" doneLabel="Nothing more to add" />
        </Fieldset>
      );
    case "days":
      return <Fieldset legend={field.label}><DayPicker value={value as number[]} onChange={onChange} /></Fieldset>;
    case "time":
      return <Label>{field.label}<TimeInput value={value as string} onChange={onChange} /></Label>;
    case "datetime": {
      const at = value as { date: string; time: string };
      return (
        <div className="grid grid-cols-2 gap-3.5">
          <TextField label={`${field.label} date`} type="date" className="w-full min-w-0" value={at.date} onValueChange={(date) => onChange({ ...at, date })} required />
          <Label>{field.label} time<TimeInput value={at.time} onChange={(time) => onChange({ ...at, time })} /></Label>
        </div>
      );
    }
    case "password":
      // only asked for on a new account; on an existing one, filling it in resets the password
      return <PasswordField label={creating ? field.label : "New password, to reset it"} isNew value={value as string} onValueChange={onChange} required={creating} />;
    default:
      return <TextField label={field.label} type={field.kind} value={value as string} onValueChange={onChange} required={field.required} maxLength={field.max_length ?? undefined} />;
  }
}
