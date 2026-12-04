import { MENU_FLOTANTE, menuAbiertoAlIniciar } from './menu-lateral';

describe('menuAbiertoAlIniciar', () => {
  function simularPantalla(movil: boolean): jasmine.Spy {
    return spyOn(window, 'matchMedia').and.returnValue({ matches: movil } as MediaQueryList);
  }

  it('abre el menú en escritorio (diseño original)', () => {
    const espia = simularPantalla(false);
    expect(menuAbiertoAlIniciar()).toBeTrue();
    expect(espia).toHaveBeenCalledWith(MENU_FLOTANTE);
  });

  it('lo deja cerrado en pantallas donde el menú flota sobre el contenido', () => {
    simularPantalla(true);
    expect(menuAbiertoAlIniciar()).toBeFalse();
  });
});
