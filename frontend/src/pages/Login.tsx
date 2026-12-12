import { cn } from "cn";
import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";
import Logo from "../components/Logo";
import { Button } from "../components/ui/button";
import { card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ErrorText, Title } from "../components/ui/typography";

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try { await login(email, password); } catch (err) { setError((err as Error).message); }
  }

  return (
    <form className={cn(card, "mx-auto my-[72px] grid max-w-[380px] gap-3.5")} onSubmit={submit}>
      <Logo />
      <Title>Sign in</Title>
      <Label>Email<Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Label>
      <Label>Password<Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Label>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <Button>Sign in</Button>
      <p className="mx-auto text-center text-muted-foreground">Don't have an account? <Link to="/signup" className="text-ink underline">Sign up</Link></p>
    </form>
  );
}
