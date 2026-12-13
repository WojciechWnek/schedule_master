import { useState } from "react";
import { useAuth } from "../auth";
import AuthForm from "../components/AuthForm";
import { PasswordField, TextField } from "../components/Field";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <AuthForm title="Sign in" submitLabel="Sign in" onSubmit={() => login(email, password)} question="Don't have an account?" link={{ to: "/signup", label: "Sign up" }}>
      <TextField label="Email" type="email" autoComplete="username" value={email} onValueChange={setEmail} required autoFocus />
      <PasswordField label="Password" value={password} onValueChange={setPassword} />
    </AuthForm>
  );
}
