from pydantic import model_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://schedule:schedule@db:5432/schedule"
    # "dev" (default) allows the placeholder secrets below; any other value refuses to start with them.
    environment: str = "dev"
    secret_key: str = "change-me"
    access_token_minutes: int = 60 * 12
    cors_origins: str = "http://localhost:5173"
    max_shift_query_days: int = 31  # widest from..to window GET /shifts will serve
    max_daily_hours: float = 12
    max_weekly_hours: float = 48
    # Wall-clock hours (in the UTC offset of the requested week) for the auto-scheduler's two shifts.
    # Only used once, by migration 0008, to create the first two shifts. Shifts are now edited in the app (Settings).
    shift1_start_hour: int = 6
    shift1_end_hour: int = 14
    shift2_start_hour: int = 14
    shift2_end_hour: int = 22
    seed_manager_email: str = "manager@example.com"
    seed_manager_password: str = "manager123"
    # Seed demo employees/locations (fixed demo password). Turn off outside local dev.
    seed_demo_data: bool = True
    # Public POST /auth/register (employee accounts only). Set false to let managers create all accounts.
    allow_registration: bool = True
    # Per-client-IP limit on /auth/login and /auth/register (in-memory, per process).
    auth_rate_limit: int = 10
    auth_rate_window_seconds: int = 60

    @model_validator(mode="after")
    def _reject_weak_secrets_outside_dev(self):
        if self.environment.lower() == "dev":
            return self
        problems = []
        if self.secret_key == "change-me" or self.secret_key.startswith("replace-with") or len(self.secret_key) < 32:
            problems.append("SECRET_KEY must be a random string of at least 32 characters")
        if self.seed_manager_password == "manager123":
            problems.append("SEED_MANAGER_PASSWORD must be changed from the default")
        if self.seed_demo_data:
            problems.append("SEED_DEMO_DATA must be false (demo accounts use a fixed password)")
        if problems:
            raise ValueError(f"Unsafe settings for ENVIRONMENT={self.environment}: " + "; ".join(problems))
        return self


settings = Settings()
