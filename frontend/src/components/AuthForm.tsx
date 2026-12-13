import { ReactNode, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";
import FormCard from "./FormCard";
import Logo from "./Logo";
import { Title } from "./ui/typography";

interface Props {
  title: string;
  submitLabel: string;
  onSubmit: () => Promise<unknown>; // a rejection's message is shown in the form
  question: string; // "Don't have an account?"
  link: { to: string; label: string };
  children: ReactNode; // the fields
}

/** The signed-out forms (sign in, sign up). Someone already signed in is sent home. */
export default function AuthForm({ title, submitLabel, onSubmit, question, link, children }: Props) {
  const { user } = useAuth();
  const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;
  const submit = async () => {
    setError("");
    try { await onSubmit(); } catch (err) { setError((err as Error).message); }
  };
  return (
    <FormCard className="mx-auto my-[72px] max-w-[380px]" header={<><Logo /><Title>{title}</Title></>} error={error} submitLabel={submitLabel} onSubmit={() => { void submit(); }}
              footer={<p className="mx-auto text-center text-muted-foreground">{question} <Link to={link.to} className="text-ink underline">{link.label}</Link></p>}>
      {children}
    </FormCard>
  );
}
