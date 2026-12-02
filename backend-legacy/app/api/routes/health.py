"""Endpoint de salud del servidor."""

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.config import Settings, get_settings

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Respuesta del endpoint de salud."""

    status: str
    service: str
    version: str
    environment: str


@router.get("/health", response_model=HealthResponse, summary="Estado del servidor")
def read_health() -> HealthResponse:
    """Indica que el servidor esta operativo.

    No comprueba la base de datos: responde correctamente aunque PostgreSQL
    no este disponible.
    """
    settings: Settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
    )
