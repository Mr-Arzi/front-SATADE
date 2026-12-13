import { HttpErrorResponse } from '@angular/common/http';

import { mensajeDeError } from './api-error';

const error = (status: number, body: unknown = null) =>
  new HttpErrorResponse({ status, error: body });

describe('mensajeDeError', () => {
  it('usa el mensaje del backend en 400, 404 y 409 (ErrorResponse)', () => {
    expect(
      mensajeDeError(error(409, { message: 'Ya existe un estudiante con esa matrícula' }), 'x')
    ).toBe('Ya existe un estudiante con esa matrícula');
    expect(mensajeDeError(error(400, { message: ['a', 'b'] }), 'x')).toBe('a. b');
    expect(mensajeDeError(error(404, { message: 'Estudiante no encontrado' }), 'x')).toBe(
      'Estudiante no encontrado'
    );
  });

  it('da mensajes propios para sin conexión, 403 y 429', () => {
    expect(mensajeDeError(error(0), 'x')).toContain('No se pudo conectar');
    expect(mensajeDeError(error(403), 'x')).toContain('No tienes permisos');
    expect(mensajeDeError(error(429), 'x')).toContain('Demasiadas solicitudes');
  });

  it('no expone detalles de errores 5xx ni de errores desconocidos', () => {
    expect(mensajeDeError(error(500, { message: 'detalle interno' }), 'Fallo')).toBe('Fallo');
    expect(mensajeDeError(new Error('x'), 'Fallo')).toBe('Fallo');
  });
});
