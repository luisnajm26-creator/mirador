// primero: funciones que faltan en la WebView vieja de los Huawei
import './lib/polyfills'
import './anim/tiempo'
import { createRoot } from 'react-dom/client'
import './seda/seda.css'
import './seda/tarjetas.css'
import './seda/musica.css'
import { App } from './app/App'

createRoot(document.getElementById('root')!).render(<App />)
