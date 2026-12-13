import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api, getToken, setToken } from "../api";
import { useAuth } from "../auth";
import { PasswordField, TextField } from "../components/Field";
import FormCard from "../components/FormCard";
import { Heading, Note, Title } from "../components/ui/typography";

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

  const submitName = () => { setNameError(""); rename.mutate(); };
  const submitPassword = () => {
    setPwError("");
    if (next !== again) { setPwError("The new passwords don't match."); return; }
    changePassword.mutate();
  };

  return (
    <div className="mx-auto grid max-w-[440px] gap-5">
      <Title>Account</Title>

      <FormCard header={<Heading className="m-0">Profile</Heading>} onSubmit={submitName} error={nameError}
                submitLabel="Save name" busyLabel="Saving…" busy={rename.isPending} disabled={name.trim() === user?.name}>
        <TextField label="Name" value={name} maxLength={120} onValueChange={setName} autoComplete="name" required />
        <TextField label="Email" value={user?.email ?? ""} disabled />
        <Note>Your email is your sign-in and can only be changed by an administrator.</Note>
      </FormCard>

      <FormCard header={<Heading className="m-0">Change password</Heading>} onSubmit={submitPassword} error={pwError}
                submitLabel="Change password" busyLabel="Changing…" busy={changePassword.isPending}>
        <PasswordField label="Current password" value={current} onValueChange={setCurrent} />
        <PasswordField label="New password" isNew value={next} onValueChange={setNext} />
        <PasswordField label="Repeat new password" autoComplete="new-password" minLength={8} value={again} onValueChange={setAgain} />
        <Note>You'll stay signed in here; every other device will be signed out.</Note>
      </FormCard>
    </div>
  );
}
