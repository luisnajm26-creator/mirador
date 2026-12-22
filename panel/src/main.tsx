// primero: funciones que faltan en la WebView vieja de los Huawei
import './lib/polyfills'
import './anim/tiempo'
import { createRoot } from 'react-dom/client'
import './seda/seda.css'
import './seda/marco.css'
import './seda/tarjetas.css'
import './seda/inicio.css'
import './seda/musica.css'
import './seda/deck.css'
import './seda/editor.css'
import './seda/avisos.css'
import './seda/vincular.css'
import './seda/ia.css'
import './seda/pantalla.css'
import './seda/juego.css'
import './seda/temporada.css'
import { App } from './app/App'
import { Editor } from './editor/Editor'
import { puenteSimulado } from './editor/simulado'

// En la ventana «Editar el deck» de la PC, el agente pone un puente (window.miradorEditor) y abre
// #editor. En desarrollo también se puede ver con ?simulador#editor (con un deck de prueba).
if (location.hash === '#editor' && !window.miradorEditor && import.meta.env.DEV && location.search.includes('simulador')) {
  window.miradorEditor = puenteSimulado()
}
const esEditor = location.hash === '#editor' && !!window.miradorEditor
document.documentElement.classList.toggle('modo-editor', esEditor)

createRoot(document.getElementById('root')!).render(esEditor ? <Editor /> : <App />)
