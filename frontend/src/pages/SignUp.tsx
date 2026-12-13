import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import AuthForm from "../components/AuthForm";
import { PasswordField, TextField } from "../components/Field";

export default function SignUp() {
  const { login } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const submit = async () => {
    await api.register({ name, email, password });
    await login(email, password);
  };

  return (
    <AuthForm title="Sign up" submitLabel="Create account" onSubmit={submit} question="Already have an account?" link={{ to: "/login", label: "Sign in" }}>
      <TextField label="Name" autoComplete="name" value={name} onValueChange={setName} required autoFocus />
      <TextField label="Email" type="email" autoComplete="username" value={email} onValueChange={setEmail} required />
      <PasswordField label="Password" isNew value={password} onValueChange={setPassword} />
    </AuthForm>
  );
}
