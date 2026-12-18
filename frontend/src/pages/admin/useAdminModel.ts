import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../admin";

/** The description of one model, and the options of its reference fields. */
export function useAdminModel(name: string) {
  const models = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models });
  const choices = useQuery({ queryKey: ["admin", "choices"], queryFn: adminApi.choices });
  const model = models.data?.find((m) => m.name === name);
  const error = models.error?.message ?? choices.error?.message ?? (models.data && !model ? "There is no such data." : undefined);
  return { model: choices.data ? model : undefined, choices: choices.data ?? {}, error };
}
