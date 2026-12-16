!macro studioAssocier EXT CLASSE
  WriteRegStr HKCU "Software\Classes\${CLASSE}" "" "Sauvegarde ClipClap"
  WriteRegStr HKCU "Software\Classes\${CLASSE}\shell\open\command" "" '"$appExe" "%1"'
  WriteRegNone HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${CLASSE}"
  ReadRegStr $0 HKCR ".${EXT}" ""
  ${If} $0 == ""
    WriteRegStr HKCU "Software\Classes\.${EXT}" "" "${CLASSE}"
  ${EndIf}
!macroend

!macro studioRetirer EXT CLASSE
  ReadRegStr $0 HKCU "Software\Classes\.${EXT}" ""
  ${If} $0 == "${CLASSE}"
    DeleteRegValue HKCU "Software\Classes\.${EXT}" ""
  ${EndIf}
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${CLASSE}"
  DeleteRegKey HKCU "Software\Classes\${CLASSE}"
!macroend

!macro customInstall
  !insertmacro studioAssocier studio ClipClap.Film
  !insertmacro studioAssocier clipclap ClipClap.Sauvegarde
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
!macroend
!macro customUnInstall
  !insertmacro studioRetirer studio ClipClap.Film
  !insertmacro studioRetirer clipclap ClipClap.Sauvegarde
!macroend
