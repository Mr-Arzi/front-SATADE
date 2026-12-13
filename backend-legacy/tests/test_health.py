"""Pruebas del endpoint de salud.

Se ejecutan sin PostgreSQL: el endpoint no toca la base de datos.
"""

from fastapi.testclient import TestClient


def test_health_devuelve_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["environment"] == "test"
    assert payload["service"]
    assert payload["version"]


def test_health_permite_el_origen_del_frontend(client: TestClient) -> None:
    response = client.get(
        "/api/health", headers={"Origin": "http://localhost:4200"}
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:4200"


def test_health_rechaza_un_origen_no_autorizado(client: TestClient) -> None:
    response = client.get(
        "/api/health", headers={"Origin": "http://sitio-no-autorizado.test"}
    )

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers
