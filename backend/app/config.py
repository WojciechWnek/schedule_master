from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://schedule:schedule@db:5432/schedule"
    secret_key: str = "change-me"
    access_token_minutes: int = 60 * 12
    cors_origins: str = "http://localhost:5173"
    max_daily_hours: float = 12
    max_weekly_hours: float = 48
    # Wall-clock hours (in the UTC offset of the requested week) for the auto-scheduler's two shifts.
    shift1_start_hour: int = 6
    shift1_end_hour: int = 14
    shift2_start_hour: int = 14
    shift2_end_hour: int = 22
    seed_manager_email: str = "manager@example.com"
    seed_manager_password: str = "manager123"


settings = Settings()
