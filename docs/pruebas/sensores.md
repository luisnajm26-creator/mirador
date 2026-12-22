# Pruebas: sensores sin tocar de más el disco

Con la tarea «Mirador Sensores» activa, la PC se caía con pantalla azul al jugar (CRITICAL_PROCESS_DIED). Con la tarea desactivada desde el 20 de diciembre de 2026, dos días de juego sin caídas. La prueba señala a la tarea completa, no a una parte: por eso la versión nueva se prueba en dos etapas, y si algo falla se sabe en cuál.

**No la reactives con el Programador de tareas ni con `Enable-ScheduledTask`**: la tarea corre una copia en `C:\Program Files\Mirador\sensores` que sigue siendo la vieja. El menú de Mirador (etapa 2) copia la nueva.

## Etapa 1: sin administrador (tarea desactivada)

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Abre Mirador y espera 4 minutos en el escritorio, sin nada en pantalla completa | En Rendimiento → Temperaturas aparece el SSD (KINGSTON) con sus °C. El procesador no: necesita administrador |
| 2 | Juega a NieR, Genshin y Dead by Daylight como siempre, 2 o 3 días | Sin caídas. Mientras juegas, la temperatura del SSD se queda en la última |
| 3 | Sal del juego y espera unos 8 minutos | La temperatura del SSD vuelve a cambiar |

## Etapa 2: con administrador

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 4 | Ícono de Mirador → «Actualizar las temperaturas completas… (pide permiso)» y acepta | Copia la versión nueva, activa la tarea y la arranca. Vuelve la temperatura del procesador. La RAM y los ventiladores de la placa ya no aparecen: es a propósito |
| 5 | Juega otros 2 o 3 días | Sin caídas |
| 6 | Si se cae: ícono de Mirador → «Quitar las temperaturas completas…» | Se quita la tarea. Lo que queda por sospechar es la lectura del procesador (PawnIO) o los tiempos de cuadro (ETW) |

Para revisar las caídas en PowerShell (sin resultados = ninguna; cambia la fecha por la del inicio de la etapa):

```powershell
Get-WinEvent -FilterHashtable @{LogName='System'; Id=41,161; StartTime='2026-12-22'} -ErrorAction SilentlyContinue | Format-Table TimeCreated, ProviderName, Id
```
