!include "${TAURIDIR}\cli.nsh"
; Apply Explorer integration on Finish, before launching GoRef.
!define GOREF_CLASS "{c7be733b-8e44-474f-9f41-4bfb23da58e1}"
!define GOREF_THUMB "ShellEx\{e357fccd-a995-4576-b01f-234630154e96}"
!define GOREF_ROOT "Software\Classes"
Var GoRefCheck
Var GoRefChoice

; FinishPage.Run and ShowReadme (desktop shortcut) are at 90u and 110u.
!macro GoRefFinishControls
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW GoRefFinishShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE GoRefFinishLeave
  Function GoRefFinishShow
    ${If} $LANGUAGE == 1033
      StrCpy $1 "Associate .goref files and show canvas thumbnails"
    ${Else}
      StrCpy $1 "關聯 .goref 檔案並顯示畫布縮圖"
    ${EndIf}
    ${NSD_CreateCheckbox} 120u 125u 195u 20u "$1"
    Pop $GoRefCheck
    SetCtlColors $GoRefCheck "000000" "FFFFFF"
    ${NSD_SetState} $GoRefCheck $GoRefChoice
  FunctionEnd

  Function GoRefFinishLeave
    ${NSD_GetState} $GoRefCheck $GoRefChoice
    Call GoRefApplyAssociation
  FunctionEnd
!macroend

!macro GoRefRemoveAssociation
  SetRegView 64
  ReadRegStr $0 HKCU "${GOREF_ROOT}\GoRef.Project\shell\open\command" ""
  ${If} $0 == '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref" ""
    ${If} $0 == "GoRef.Project"
      ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref" "GoRef.Project_backup"
      ${If} $0 != ""
      ${AndIf} $0 != "GoRef.Project"
        WriteRegStr HKCU "${GOREF_ROOT}\.goref" "" "$0"
      ${Else}
        DeleteRegValue HKCU "${GOREF_ROOT}\.goref" ""
      ${EndIf}
    ${EndIf}
    DeleteRegValue HKCU "${GOREF_ROOT}\.goref" "GoRef.Project_backup"
    DeleteRegValue HKCU "${GOREF_ROOT}\.goref\OpenWithProgids" "GoRef.Project"
    DeleteRegKey /ifempty HKCU "${GOREF_ROOT}\.goref\OpenWithProgids"
    DeleteRegKey HKCU "${GOREF_ROOT}\GoRef.Project"
  ${EndIf}
  ReadRegStr $0 HKCU "${GOREF_ROOT}\CLSID\${GOREF_CLASS}\InprocServer32" ""
  ${If} $0 == "$INSTDIR\GoRefThumbnail-${VERSION}.dll"
    ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}" ""
    ${If} $0 == "${GOREF_CLASS}"
      ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref" "GoRef.Thumbnail_backup"
      ${If} $0 != ""
        WriteRegStr HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}" "" "$0"
      ${Else}
        DeleteRegValue HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}" ""
        DeleteRegKey /ifempty HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}"
        DeleteRegKey /ifempty HKCU "${GOREF_ROOT}\.goref\ShellEx"
      ${EndIf}
    ${EndIf}
    DeleteRegValue HKCU "${GOREF_ROOT}\.goref" "GoRef.Thumbnail_backup"
    DeleteRegKey HKCU "${GOREF_ROOT}\CLSID\${GOREF_CLASS}"
  ${EndIf}
  DeleteRegKey /ifempty HKCU "${GOREF_ROOT}\.goref"
  Delete /REBOOTOK "$INSTDIR\GoRefThumbnail-${VERSION}.dll"
  ClearErrors
  !insertmacro UPDATEFILEASSOC
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro GoRefInstallCLI
  StrCpy $GoRefChoice ${BST_CHECKED}
  ${GetOptions} $InstallerArgs "/NOASSOC" $0
  ${IfNot} ${Errors}
    StrCpy $GoRefChoice ${BST_UNCHECKED}
  ${EndIf}
  ClearErrors
  ; Non-interactive installs skip the finish page. The updater passes
  ; /NOASSOC if the previous installation did not own the association.
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
    Call GoRefApplyAssociation
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREFINISHPAGE
  !insertmacro GoRefFinishControls
  Function GoRefApplyAssociation
    ${If} $GoRefChoice == "0"
      !insertmacro GoRefRemoveAssociation
    ${Else}
      SetRegView 64
      SetOutPath "$INSTDIR"
      SetOverwrite try
      File "/oname=GoRefThumbnail-${VERSION}.dll" "${TAURIDIR}\thumbnail\target\release\goref_thumbnail.dll"
      SetOverwrite on
      ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref" ""
      ${If} $0 != "GoRef.Project"
        WriteRegStr HKCU "${GOREF_ROOT}\.goref" "GoRef.Project_backup" "$0"
      ${EndIf}
      WriteRegStr HKCU "${GOREF_ROOT}\.goref" "" "GoRef.Project"
      WriteRegStr HKCU "${GOREF_ROOT}\.goref\OpenWithProgids" "GoRef.Project" ""
      WriteRegStr HKCU "${GOREF_ROOT}\GoRef.Project" "" "GoRef 專案"
      WriteRegStr HKCU "${GOREF_ROOT}\GoRef.Project\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
      WriteRegStr HKCU "${GOREF_ROOT}\GoRef.Project\shell" "" "open"
      WriteRegStr HKCU "${GOREF_ROOT}\GoRef.Project\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
      ReadRegStr $0 HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}" ""
      ${If} $0 != "${GOREF_CLASS}"
        WriteRegStr HKCU "${GOREF_ROOT}\.goref" "GoRef.Thumbnail_backup" "$0"
      ${EndIf}
      WriteRegStr HKCU "${GOREF_ROOT}\CLSID\${GOREF_CLASS}" "" "GoRef Thumbnail Provider"
      WriteRegStr HKCU "${GOREF_ROOT}\CLSID\${GOREF_CLASS}\InprocServer32" "" "$INSTDIR\GoRefThumbnail-${VERSION}.dll"
      WriteRegStr HKCU "${GOREF_ROOT}\CLSID\${GOREF_CLASS}\InprocServer32" "ThreadingModel" "Apartment"
      WriteRegStr HKCU "${GOREF_ROOT}\.goref\${GOREF_THUMB}" "" "${GOREF_CLASS}"
      WriteRegStr HKCU "${GOREF_ROOT}\GoRef.Project\${GOREF_THUMB}" "" "${GOREF_CLASS}"
      !insertmacro UPDATEFILEASSOC
    ${EndIf}
  FunctionEnd
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro GoRefRemoveCLI
  ${If} $UpdateMode <> 1
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GoRef"
    ${If} $0 == '"$INSTDIR\${MAINBINARYNAME}.exe"'
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GoRef"
    ${EndIf}
  ${EndIf}
  !insertmacro GoRefRemoveAssociation
  RMDir "$INSTDIR"
!macroend
