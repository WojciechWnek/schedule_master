import { cn } from "cn";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api, getToken, setToken } from "../api";
import { useAuth } from "../auth";
import { Button } from "../components/ui/button";
import { card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ErrorText, Heading, Note, Title } from "../components/ui/typography";

export default function Account() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [name, setName] = useState(user?.name ?? "");
  const [nameError, setNameError] = useState("");
  const rename = useMutation({
    mutationFn: () => api.updateProfile(name),
    onSuccess: (u) => {
      qc.setQueryData(["me", getToken()], u);
      void qc.invalidateQueries({ queryKey: ["users"] });
      setName(u.name);
      setNameError("");
      toast.success("Name saved.");
    },
    onError: (e: Error) => setNameError(e.message),
  });

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [pwError, setPwError] = useState("");
  const changePassword = useMutation({
    mutationFn: () => api.changePassword(current, next),
    onSuccess: ({ access_token }) => {
      toast.success("Password changed. You were signed out on your other devices.");
      setToken(access_token); // the old token is no longer valid; this one keeps this device signed in
    },
    onError: (e: Error) => setPwError(e.message),
  });

  const submitName = (e: FormEvent) => { e.preventDefault(); setNameError(""); rename.mutate(); };
  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (next !== again) { setPwError("The new passwords don't match."); return; }
    changePassword.mutate();
  };

  return (
    <div className="mx-auto grid max-w-[440px] gap-5">
      <Title>Account</Title>

      <form className={cn(card, "grid gap-3")} onSubmit={submitName}>
        <Heading className="m-0">Profile</Heading>
        <Label>Name<Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Label>
        <Label>Email<Input value={user?.email ?? ""} disabled /></Label>
        <Note>Your email is your sign-in and can only be changed by an administrator.</Note>
        {nameError && <ErrorText role="alert">{nameError}</ErrorText>}
        <Button disabled={rename.isPending || name.trim() === user?.name}>{rename.isPending ? "Saving…" : "Save name"}</Button>
      </form>

      <form className={cn(card, "grid gap-3")} onSubmit={submitPassword}>
        <Heading className="m-0">Change password</Heading>
        <Label>Current password<Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></Label>
        <Label>New password (min 8 characters)<Input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required /></Label>
        <Label>Repeat new password<Input type="password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} required /></Label>
        <Note>You'll stay signed in here; every other device will be signed out.</Note>
        {pwError && <ErrorText role="alert">{pwError}</ErrorText>}
        <Button disabled={changePassword.isPending}>{changePassword.isPending ? "Changing…" : "Change password"}</Button>
      </form>
    </div>
  );
}
