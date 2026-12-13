"""Punto de entrada de la aplicacion FastAPI de SATADE."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings


def create_app() -> FastAPI:
    """Construye y configura la aplicacion FastAPI.

    No abre conexiones a la base de datos: la importacion de este modulo es
    segura sin PostgreSQL disponible.
    """
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        debug=settings.debug,
        description=(
            "API REST de SATADE, sistema de apoyo al seguimiento academico y "
            "la prevencion de la desercion escolar en educacion superior."
        ),
    )

    # CORS restringido a los origenes declarados en la configuracion.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(api_router, prefix=settings.api_prefix)

    return app


app = create_app()
