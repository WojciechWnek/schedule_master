import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api, getToken, setToken } from "../api";
import { useAuth } from "../auth";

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
    <div className="account">
      <h1>Account</h1>

      <form className="card" onSubmit={submitName}>
        <h2>Profile</h2>
        <label>Name<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
        <label>Email<input value={user?.email ?? ""} disabled /></label>
        <p className="note">Your email is your sign-in and can only be changed by an administrator.</p>
        {nameError && <p className="error" role="alert">{nameError}</p>}
        <button className="primary" disabled={rename.isPending || name.trim() === user?.name}>{rename.isPending ? "Saving…" : "Save name"}</button>
      </form>

      <form className="card" onSubmit={submitPassword}>
        <h2>Change password</h2>
        <label>Current password<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></label>
        <label>New password (min 8 characters)<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required /></label>
        <label>Repeat new password<input type="password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
        <p className="note">You'll stay signed in here; every other device will be signed out.</p>
        {pwError && <p className="error" role="alert">{pwError}</p>}
        <button className="primary" disabled={changePassword.isPending}>{changePassword.isPending ? "Changing…" : "Change password"}</button>
      </form>
    </div>
  );
}
