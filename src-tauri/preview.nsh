; Test builds leave the installed application's Explorer associations alone.
!include "${TAURIDIR}\cli.nsh"
!macro NSIS_HOOK_POSTINSTALL
  !insertmacro GoRefInstallCLI
!macroend
!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro GoRefRemoveCLI
!macroend
