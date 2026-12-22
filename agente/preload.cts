/**
 * Puente de la ventana «Editar el deck». La página (el panel en modo editor) solo ve estas
 * funciones, y el agente revisa en cada una que la pida su propia página (ver editor.ts).
 */
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('miradorEditor', {
  leer: () => ipcRenderer.invoke('deck:leer'),
  guardar: (deck: unknown) => ipcRenderer.invoke('deck:guardar', deck),
  probar: (boton: unknown) => ipcRenderer.invoke('deck:probar', boton),
  elegirPrograma: () => ipcRenderer.invoke('deck:elegir-programa'),
  elegirImagen: () => ipcRenderer.invoke('deck:elegir-imagen'),
  icono: (ruta: string) => ipcRenderer.invoke('deck:icono', ruta),
  sistema: () => ipcRenderer.invoke('deck:sistema'),
  ordenesLeer: () => ipcRenderer.invoke('ordenes:leer'),
  ordenesAgregar: () => ipcRenderer.invoke('ordenes:agregar'),
  ordenesQuitar: (carpeta: string) => ipcRenderer.invoke('ordenes:quitar', carpeta),
  obsLeer: () => ipcRenderer.invoke('obs:leer'),
  obsGuardar: (c: unknown) => ipcRenderer.invoke('obs:guardar', c),
  metrolistLeer: () => ipcRenderer.invoke('metrolist:leer'),
  metrolistGuardar: (c: unknown) => ipcRenderer.invoke('metrolist:guardar', c),
  discordLeer: () => ipcRenderer.invoke('discord:leer'),
  discordGuardar: (c: unknown) => ipcRenderer.invoke('discord:guardar', c),
})
