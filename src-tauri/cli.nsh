!macro GoRefInstallCLI
  SetOutPath "$INSTDIR"
  File "${TAURIDIR}\target\goref-cli.exe"
  SetOutPath "$INSTDIR\skills\goref"
  File "${TAURIDIR}\..\skills\goref\SKILL.md"
  SetOutPath "$INSTDIR"
!macroend
!macro GoRefRemoveCLI
  Delete "$INSTDIR\goref-cli.exe"
  Delete "$INSTDIR\skills\goref\SKILL.md"
  RMDir "$INSTDIR\skills\goref"
  RMDir "$INSTDIR\skills"
!macroend
