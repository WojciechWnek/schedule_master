import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export const useLocations = () => useQuery({ queryKey: ["locations"], queryFn: api.locations });
