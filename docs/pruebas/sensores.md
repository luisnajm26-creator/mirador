# Pruebas: la tarea lee solo el procesador y la gráfica

Con la tarea «Mirador Sensores» activa, la PC se caía con pantalla azul al jugar (CRITICAL_PROCESS_DIED). Con la tarea desactivada desde el 20 de diciembre de 2026, dos días de juego sin caídas. La versión nueva ya no lee el SSD, la RAM, la placa ni los tiempos de cuadro. Sin administrador lee solo la gráfica, igual que en esos dos días; con la tarea se suma el procesador, así que si se cae, el sospechoso es ese.

**No la reactives con el Programador de tareas ni con `Enable-ScheduledTask`**: la tarea corre una copia en `C:\Program Files\Mirador\sensores` que sigue siendo la vieja. El menú de Mirador copia la nueva.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Guarda lo que tengas abierto. Ícono de Mirador → «Actualizar las temperaturas completas… (pide permiso)» y acepta | Al ratito el menú dice «Temperaturas: procesador y gráfica» y ya no ofrece «Actualizar» |
| 2 | Mira la tablet | El procesador muestra °C y W. El SSD, la RAM y los ventiladores de la placa ya no aparecen: es a propósito |
| 3 | Reinicia la PC | La temperatura del procesador vuelve sola |
| 4 | Juega a NieR, Genshin y Dead by Daylight como siempre, 2 o 3 días | Sin caídas. En Juego salen los FPS básicos, sin el 1 % más lento |
| 5 | Si se cae: ícono de Mirador → «Quitar las temperaturas completas…» | Se quita la tarea y queda solo la gráfica |

Para revisar las caídas en PowerShell (sin resultados = ninguna; cambia la fecha por la del día que la activaste):

```powershell
Get-WinEvent -FilterHashtable @{LogName='System'; Id=41,161; StartTime='2026-12-22'} -ErrorAction SilentlyContinue | Format-Table TimeCreated, ProviderName, Id
```
