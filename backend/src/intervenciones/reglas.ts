import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  EstadoIntervencion,
  ResultadoIntervencion,
} from '../generated/prisma/client.js';

/**
 * Reglas de estado de las intervenciones.
 *
 * La base de datos garantiza: fecha_realizada <=> REALIZADA y resultado solo
 * con REALIZADA. El flujo entre estados no estaba definido; se aplica la
 * politica conservadora siguiente (documentada como decision provisional):
 *
 *   PROGRAMADA -> EN_PROCESO | REALIZADA | CANCELADA
 *   EN_PROCESO -> REALIZADA | CANCELADA
 *   REALIZADA  -> (final; solo se puede corregir fechaRealizada o resultado)
 *   CANCELADA  -> (final)
 *
 * Asi nunca se pierde un resultado ya registrado.
 */
export const TRANSICIONES: Record<EstadoIntervencion, EstadoIntervencion[]> = {
  PROGRAMADA: [
    EstadoIntervencion.EN_PROCESO,
    EstadoIntervencion.REALIZADA,
    EstadoIntervencion.CANCELADA,
  ],
  EN_PROCESO: [EstadoIntervencion.REALIZADA, EstadoIntervencion.CANCELADA],
  REALIZADA: [],
  CANCELADA: [],
};

export const ETIQUETA_ESTADO: Record<EstadoIntervencion, string> = {
  PROGRAMADA: 'Programada',
  EN_PROCESO: 'En proceso',
  REALIZADA: 'Realizada',
  CANCELADA: 'Cancelada',
};

export const ETIQUETA_RESULTADO: Record<ResultadoIntervencion, string> = {
  MEJORO: 'Mejoró',
  SIN_CAMBIOS: 'Sin cambios',
  EMPEORO: 'Empeoró',
  NO_DETERMINADO: 'No determinado',
};

export const MENSAJES_INTERVENCIONES = {
  noEncontrada: 'Intervención no encontrada',
  estudianteNoEncontrado: 'Estudiante no encontrado',
  estudianteDeBaja:
    'El estudiante está dado de baja; no se pueden registrar intervenciones nuevas',
  tipoInexistente: 'El tipo de intervención no existe o está inactivo',
  responsableInexistente: 'El responsable indicado no existe o está inactivo',
  unResponsable:
    'Indique exactamente un responsable: un usuario (responsableId) o uno externo (responsableExterno)',
  alertaAjena: 'La alerta indicada no existe o no pertenece al estudiante',
  noEditable:
    'Solo se editan intervenciones PROGRAMADAS o EN PROCESO; para las demás registre un seguimiento',
  sinCambios: 'No se indicó ningún cambio',
  transicionInvalida: (de: EstadoIntervencion, a: EstadoIntervencion) =>
    `No se puede pasar de ${ETIQUETA_ESTADO[de]} a ${ETIQUETA_ESTADO[a]}`,
  fechaRealizadaObligatoria:
    'fechaRealizada es obligatoria al marcar la intervención como REALIZADA',
  fechaRealizadaSoloRealizada:
    'fechaRealizada y resultado solo se indican con estado REALIZADA',
  fechaFutura: 'La fecha no puede ser futura',
  conflicto:
    'La operación entra en conflicto con las reglas de integridad de la intervención; recargue los datos e inténtelo de nuevo',
} as const;

export interface EstadoActual {
  estado: EstadoIntervencion;
  fechaRealizada: string | null;
  resultado: ResultadoIntervencion | null;
}

export interface CambioSolicitado {
  estado: EstadoIntervencion;
  fechaRealizada?: string;
  resultado?: ResultadoIntervencion;
  comentario?: string;
}

export interface CambioValidado {
  estado: EstadoIntervencion;
  fechaRealizada: string | null;
  resultado: ResultadoIntervencion | null;
  /** Texto del seguimiento que deja constancia del cambio. */
  nota: string;
}

/**
 * Valida un cambio de estado y devuelve los valores finales y la nota de
 * seguimiento. `hoy` es 'AAAA-MM-DD'.
 */
export function validarCambioEstado(
  actual: EstadoActual,
  cambio: CambioSolicitado,
  hoy: string,
): CambioValidado {
  const esRealizada = cambio.estado === EstadoIntervencion.REALIZADA;
  if (
    !esRealizada &&
    (cambio.fechaRealizada !== undefined || cambio.resultado !== undefined)
  ) {
    throw new BadRequestException(
      MENSAJES_INTERVENCIONES.fechaRealizadaSoloRealizada,
    );
  }
  if (cambio.fechaRealizada !== undefined && cambio.fechaRealizada > hoy) {
    throw new BadRequestException(MENSAJES_INTERVENCIONES.fechaFutura);
  }

  const partes: string[] = [];
  let resultado: CambioValidado;

  if (actual.estado === cambio.estado) {
    // Unico caso permitido: corregir fecha o resultado de una REALIZADA.
    if (!esRealizada) {
      throw new ConflictException(
        MENSAJES_INTERVENCIONES.transicionInvalida(actual.estado, cambio.estado),
      );
    }
    const fecha = cambio.fechaRealizada ?? actual.fechaRealizada;
    const res =
      cambio.resultado !== undefined ? cambio.resultado : actual.resultado;
    if (fecha === actual.fechaRealizada && res === actual.resultado) {
      throw new ConflictException(MENSAJES_INTERVENCIONES.sinCambios);
    }
    if (fecha !== actual.fechaRealizada)
      partes.push(
        `Fecha de realización corregida: ${actual.fechaRealizada} → ${fecha}.`,
      );
    if (res !== actual.resultado)
      partes.push(
        `Resultado: ${actual.resultado ? ETIQUETA_RESULTADO[actual.resultado] : 'sin registrar'} → ${res ? ETIQUETA_RESULTADO[res] : 'sin registrar'}.`,
      );
    resultado = { estado: cambio.estado, fechaRealizada: fecha, resultado: res, nota: '' };
  } else {
    if (!TRANSICIONES[actual.estado].includes(cambio.estado)) {
      throw new ConflictException(
        MENSAJES_INTERVENCIONES.transicionInvalida(actual.estado, cambio.estado),
      );
    }
    if (esRealizada && cambio.fechaRealizada === undefined) {
      throw new BadRequestException(
        MENSAJES_INTERVENCIONES.fechaRealizadaObligatoria,
      );
    }
    partes.push(
      `Cambio de estado: ${ETIQUETA_ESTADO[actual.estado]} → ${ETIQUETA_ESTADO[cambio.estado]}.`,
    );
    if (esRealizada) {
      partes.push(`Fecha de realización: ${cambio.fechaRealizada}.`);
      if (cambio.resultado)
        partes.push(`Resultado: ${ETIQUETA_RESULTADO[cambio.resultado]}.`);
    }
    resultado = {
      estado: cambio.estado,
      fechaRealizada: esRealizada ? cambio.fechaRealizada! : null,
      resultado: esRealizada ? (cambio.resultado ?? null) : null,
      nota: '',
    };
  }

  if (cambio.comentario) partes.push(`Comentario: ${cambio.comentario}`);
  resultado.nota = partes.join(' ');
  return resultado;
}

/** Comprueba que haya exactamente un responsable. */
export function exigirUnResponsable(
  responsableId: number | null | undefined,
  responsableExterno: string | null | undefined,
): void {
  const usuario = responsableId !== undefined && responsableId !== null;
  const externo = !!responsableExterno?.trim();
  if (usuario === externo) {
    throw new BadRequestException(MENSAJES_INTERVENCIONES.unResponsable);
  }
}
