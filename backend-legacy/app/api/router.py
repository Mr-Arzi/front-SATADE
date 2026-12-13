"""Router raiz de la API: agrupa los routers por modulo."""

from fastapi import APIRouter

from app.api.routes import health

api_router = APIRouter()
api_router.include_router(health.router)
