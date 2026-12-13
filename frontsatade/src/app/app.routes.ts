import { Routes } from '@angular/router';

import { Loggin } from './loggin/loggin';
import { authGuard, invitadoGuard } from './guards/auth.guard';
import { Rol } from './models';

// Mismos roles que @Roles() en POST/PATCH /estudiantes del backend.
const GESTION_ESTUDIANTES: Rol[] = ['ADMINISTRADOR', 'COORDINADOR'];

// Las pantallas protegidas se cargan bajo demanda (lazy loading): el login no
// descarga el código del resto de la aplicación.
export const routes: Routes = [
    { path: 'login', component: Loggin, canActivate: [invitadoGuard] },

    // rutas protegidas: requieren sesión iniciada
    { path: 'home', loadComponent: () => import('./home/home').then((m) => m.Home), canActivate: [authGuard] },
    {
        path: 'registrar',
        loadComponent: () => import('./registrarestudiante/registrarestudiante').then((m) => m.Registrarestudiante),
        canActivate: [authGuard],
        data: { roles: GESTION_ESTUDIANTES },
    },
    {
        path: 'registrar/:id',
        loadComponent: () => import('./registrarestudiante/registrarestudiante').then((m) => m.Registrarestudiante),
        canActivate: [authGuard],
        data: { roles: GESTION_ESTUDIANTES },
    },
    { path: 'estudiantes', loadComponent: () => import('./student/student').then((m) => m.Student), canActivate: [authGuard] },
    {
        path: 'perfil-estudiante/:id',
        loadComponent: () => import('./student-profile/student-profile').then((m) => m.StudentProfile),
        canActivate: [authGuard],
    },
    { path: 'alertas', loadComponent: () => import('./alerts/alerts').then((m) => m.Alerts), canActivate: [authGuard] },
    {
        path: 'registro-intervenciones',
        loadComponent: () =>
            import('./registro-intervenciones/registro-intervenciones').then((m) => m.RegistroIntervenciones),
        canActivate: [authGuard],
    },
    { path: 'reportes', loadComponent: () => import('./reportes/reportes').then((m) => m.Reportes), canActivate: [authGuard] },

    //para redirigir
    { path: '', redirectTo: '/login', pathMatch: 'full' },
    // Cualquier otra ruta: inicio (el guard envía al login si no hay sesión).
    { path: '**', redirectTo: '/home' },
];
