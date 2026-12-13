"""Configuracion centralizada del backend de SATADE.

Toda la configuracion se obtiene de variables de entorno (o de un archivo
`.env` local). No se definen credenciales por defecto en el codigo.
"""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Valores de configuracion de la aplicacion."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Metadatos de la aplicacion
    app_name: str = "SATADE API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False

    # Prefijo comun de la API REST
    api_prefix: str = "/api"

    # Origenes autorizados para CORS. Por defecto solo el frontend Angular
    # en desarrollo; nunca se habilita "*".
    cors_origins: list[str] = ["http://localhost:4200"]

    # URL de conexion a PostgreSQL. Es opcional a nivel de configuracion para
    # que la aplicacion pueda importarse y probarse sin base de datos; el
    # modulo de sesion falla de forma explicita si se usa sin definirla.
    database_url: str | None = None

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors_origins(cls, value: object) -> object:
        """Acepta una lista JSON o una cadena separada por comas."""
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                return stripped
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Devuelve la configuracion, cacheada para no releer el entorno."""
    return Settings()
