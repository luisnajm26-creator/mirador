/** Lo que cambia según dónde corre el panel (la tablet o un navegador de la PC). */
export interface Platform {
  tipo: 'web' | 'android'
  /** Cómo se llama este aparato, para que el agente lo muestre («BTK-W09», «Navegador»). */
  nombre: string
  /** Por dónde llega al agente: en la tablet es el USB (`adb reverse`). */
  via: 'usb' | 'navegador'
  /** Direcciones del agente, en el orden en que se prueban. */
  direcciones(): string[]
  /** Si puede usar datos inventados cuando no hay agente (para diseñar sin la PC). */
  permiteSimulador: boolean
  /** Un toquecito de vibración (en la tablet; en el navegador no hace nada). */
  vibrar(fuerte?: boolean): void
  /** Busca PCs con Mirador en la red (UDP, solo en la tablet). */
  buscarPcs?(): Promise<PcEncontrada[]>
}

export interface PcEncontrada {
  host: string
  puerto: number
  id: string
  nombre: string
}
