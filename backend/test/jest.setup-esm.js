// Precarga de los paquetes ESM de NestJS antes de cada suite de pruebas.
//
// @nestjs/throttler (y otros paquetes del ecosistema) se publican en CommonJS
// y hacen `require('@nestjs/common')`, que en NestJS 12 es solo ESM. Node lo
// resuelve en ejecucion, pero en Jest, si ese require ocurre mientras el grafo
// ESM de la prueba aun se esta enlazando, Jest lo trata como un ciclo de
// require(esm) y falla. Cargar estos modulos aqui garantiza que ya esten
// evaluados cuando los pida un paquete CommonJS.
import 'reflect-metadata';
import '@nestjs/common';
import '@nestjs/core';
