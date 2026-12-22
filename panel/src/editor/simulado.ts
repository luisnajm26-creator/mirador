/**
 * Un puente de mentira para diseñar el editor en el navegador, sin el agente (solo en desarrollo,
 * con `?simulador#editor`). Guarda en memoria y «prueba» siempre bien.
 */
import type { Deck } from '../../../shared/protocolo'

export function puenteSimulado() {
  const id = () => crypto.randomUUID()
  let deck: Deck = {
    columnas: 5,
    filas: 3,
    paginas: [
      {
        id: id(),
        nombre: 'Principal',
        botones: [
          { id: id(), nombre: 'Bajar volumen', accion: { tipo: 'volumen', accion: 'bajar' } },
          { id: id(), nombre: 'Silenciar', accion: { tipo: 'volumen', accion: 'silenciar' } },
          { id: id(), nombre: 'Subir volumen', accion: { tipo: 'volumen', accion: 'subir' } },
          { id: id(), nombre: 'Micrófono', accion: { tipo: 'microfono' }, color: '#ef4d5a' },
          { id: id(), nombre: 'Escritorio', accion: { tipo: 'atajo', teclas: ['win', 'd'] } },
          { id: id(), nombre: 'Captura', accion: { tipo: 'atajo', teclas: ['win', 'shift', 's'] }, color: '#8d6bff' },
          { id: id(), nombre: 'Explorador', accion: { tipo: 'app', ruta: 'C:\\Windows\\explorer.exe' }, color: '#f0a020' },
          { id: id(), nombre: 'YouTube', accion: { tipo: 'web', url: 'https://www.youtube.com' }, color: '#ef4d5a' },
          { id: id(), nombre: 'Bloquear PC', accion: { tipo: 'comando', comando: 'rundll32.exe user32.dll,LockWorkStation' }, color: '#22b07d' },
          {
            id: id(),
            nombre: 'Modo gamer',
            color: '#8d6bff',
            accion: {
              tipo: 'modo',
              modo: {
                abrir: [{ ruta: 'C:\\Program Files (x86)\\Steam\\steam.exe', nombre: 'Steam' }],
                cerrar: [{ proceso: 'Teams', nombre: 'Microsoft Teams' }],
                salida: { id: 'b', nombre: 'Auriculares (inalámbricos)' },
                volumen: 60,
                noMolestar: true,
                energia: { guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', nombre: 'Alto rendimiento' },
              },
            },
          },
          ...Array(5).fill(null),
        ],
      },
    ],
  }
  let obs = { activo: true, puerto: 4455, hayContrasena: true, automatica: true, estado: { conectado: true, repeticion: true, grabando: false } }
  let discord = { activo: false, id: '', haySecreto: false, estado: { conectado: false, motivo: 'Sin configurar', silenciado: false, ensordecido: false, canal: null } }
  let metrolist = { activo: false, puerto: 8765, hayLlave: false, estado: { conectado: false, motivo: 'Sin configurar', gusta: false } }
  let carpetas = ['C:\\Proyectos\\Mirador']
  return {
    ordenesLeer: async () => carpetas,
    ordenesAgregar: async () => (carpetas = [...new Set([...carpetas, 'C:\\Proyectos\\Demo'])]),
    ordenesQuitar: async (c: string) => (carpetas = carpetas.filter(x => x !== c)),
    leer: async () => structuredClone(deck),
    guardar: async (d: Deck) => {
      deck = d
      return true
    },
    probar: async () => ({ ok: true }),
    elegirPrograma: async () => null,
    elegirImagen: async () => null,
    icono: async () => null,
    obsLeer: async () => obs,
    metrolistLeer: async () => metrolist,
    metrolistGuardar: async (c: { activo: boolean; puerto: number; llave?: string }) => (metrolist = { ...metrolist, activo: c.activo, puerto: c.puerto, hayLlave: metrolist.hayLlave || !!c.llave }),
    discordLeer: async () => discord,
    discordGuardar: async (c: { activo: boolean; id: string; secreto?: string }) => {
      discord = { ...discord, activo: c.activo, id: c.id, haySecreto: discord.haySecreto || !!c.secreto }
      return discord
    },
    obsGuardar: async (c: { activo: boolean; puerto: number; contrasena?: string | null; automatica: boolean }) => {
      obs = { ...obs, activo: c.activo, puerto: c.puerto, automatica: c.automatica, hayContrasena: c.contrasena === undefined ? obs.hayContrasena : !!c.contrasena }
      return obs
    },
    sistema: async () => ({
      salidas: [
        { id: 'a', nombre: 'Altavoces (Realtek Audio)', predeterminada: true },
        { id: 'b', nombre: 'Auriculares (inalámbricos)', predeterminada: false },
      ],
      planes: [
        { guid: '381b4222-f694-41f0-9685-ff5bb260df2e', nombre: 'Equilibrado', activo: true },
        { guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', nombre: 'Alto rendimiento', activo: false },
      ],
      apps: [
        { proceso: 'Teams', nombre: 'Microsoft Teams' },
        { proceso: 'Discord', nombre: 'Discord' },
        { proceso: 'steam', nombre: 'Steam' },
      ],
      brillo: 80,
      volumen: 40,
    }),
  }
}
