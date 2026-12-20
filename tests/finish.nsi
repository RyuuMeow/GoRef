Unicode true
ManifestDPIAware true
RequestExecutionLevel user
!include MUI2.nsh
!include FileFunc.nsh
!include "..\src-tauri\installer.nsh"
Name "GoRef Finish Test"
OutFile "${TEST_EXE}"
Var PassiveMode
Var InstallerArgs
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION Noop
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Desktop shortcut"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION Noop
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!insertmacro GoRefFinishControls
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "${TEST_LANGUAGE}"

Function SkipIfPassive
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
FunctionEnd
Function Noop
FunctionEnd
; Never write registry keys, create shortcuts, or launch GoRef. Return the
; state the actual installer would have used when the Finish button was pressed.
Function GoRefApplyAssociation
  ${If} $GoRefChoice == ${BST_CHECKED}
    SetErrorLevel 41
  ${Else}
    SetErrorLevel 42
  ${EndIf}
FunctionEnd

Section
  ${GetParameters} $InstallerArgs
  ${GetOptions} $InstallerArgs "/P" $0
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}
  !insertmacro NSIS_HOOK_POSTINSTALL
SectionEnd
