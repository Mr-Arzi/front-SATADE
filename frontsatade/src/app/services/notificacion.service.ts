import { Injectable, computed, inject, signal } from '@angular/core';

import { AlertaResumen } from '../models';
import { AlertaService } from './alerta.service';

/**
 * Notificaciones del encabezado: las alertas ABIERTAS más recientes del
 * alcance del usuario (GET /alertas?estado=ABIERTA). No hay un módulo de
 * notificaciones en el backend; esto refleja datos reales, no mensajes fijos.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionService {
  private readonly alertaService = inject(AlertaService);

  readonly alertas = signal<AlertaResumen[]>([]);
  readonly total = signal(0);
  readonly cargando = signal(false);
  readonly error = signal(false);
  readonly hayPendientes = computed(() => this.total() > 0);

  /** Vuelve a consultar el backend (al cargar una pantalla o abrir el panel). */
  refrescar(): void {
    this.cargando.set(true);
    this.alertaService.listar({ estado: 'ABIERTA', limit: 5 }).subscribe({
      next: (pagina) => {
        this.alertas.set(pagina.data);
        this.total.set(pagina.meta.total);
        this.error.set(false);
        this.cargando.set(false);
      },
      error: () => {
        // El 401 lo gestiona el interceptor; aquí solo se informa en el panel.
        this.error.set(true);
        this.cargando.set(false);
      },
    });
  }
}
