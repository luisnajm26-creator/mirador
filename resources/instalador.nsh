; Lo propio de Mirador en el instalador (NSIS, lo arma electron-builder; ver "build" en package.json).
; Sin acentos: NSIS lee este archivo como ANSI.

; El programa de sensores puede estar corriendo con administrador (la tarea "Mirador Sensores") y
; tener tomados sus archivos; el instalador, sin administrador, no puede cerrarlo ni reemplazarlos.
; Este archivo le pide que se cierre solo (ver sensores/Program.cs). Despues, el agente vuelve a
; correr la tarea.
!macro mirador_cerrarSensores
  ${If} ${FileExists} "$INSTDIR\resources\programas\sensores\MiradorSensores.exe"
    FileOpen $0 "$INSTDIR\resources\programas\sensores\salir-sensores" w
    FileClose $0
    Sleep 2500
  ${EndIf}
!macroend

; Al instalar encima (actualizar)
!macro customInit
  !insertmacro mirador_cerrarSensores
!macroend

; Al desinstalar (tambien corre durante una actualizacion: ahi solo se cierran los sensores)
!macro customUnInstall
  !insertmacro mirador_cerrarSensores
  ${ifNot} ${isUpdated}
    ; quitar los hooks de Claude Code y el inicio con Windows (ver "--desinstalar" en agente/main.ts)
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --desinstalar'
  ${endIf}
!macroend
