import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import Logo from "../components/Logo";

export default function SignUp() {
  const { user, login } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.register({ name, email, password });
      await login(email, password);
    } catch (err) { setError((err as Error).message); }
  }

  return (
    <form className="card login" onSubmit={submit}>
      <Logo />
      <h1>Sign up</h1>
      <label>Name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
      <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Password (min 8 characters)<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">Create account</button>
      <p className="center">Already have an account? <Link to="/login">Sign in</Link></p>
    </form>
  );
}
