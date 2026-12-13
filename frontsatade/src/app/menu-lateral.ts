// Estado inicial del menú lateral. En pantallas de hasta 960 px el CSS lo
// convierte en un panel flotante sobre el contenido (con fondo difuminado), así
// que empieza cerrado; en escritorio conserva el diseño original: abierto.
// Debe coincidir con el @media (max-width: 960px) de los estilos de cada pantalla.
export const MENU_FLOTANTE = '(max-width: 960px)';

export function menuAbiertoAlIniciar(): boolean {
  return typeof window === 'undefined' || !window.matchMedia?.(MENU_FLOTANTE).matches;
}
