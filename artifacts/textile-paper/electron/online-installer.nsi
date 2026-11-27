Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

Name "Textile Paper Builder Online"
OutFile "${OUTPUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Textile Paper Builder Online"
InstallDirRegKey HKCU "Software\TextilePaperBuilderOnline" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Textile Paper Builder Online"
VIAddVersionKey "FileDescription" "Textile Paper Builder Online Setup (Windows 10/11 x64)"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Textile Paper Builder"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Textile Paper Builder Online.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This installer requires 64-bit Windows 10 or 11."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Windows 7/8 are not supported. Windows 10 or 11 is required."
    Abort
  ${EndIf}
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION "This is the ONLINE edition. Internet is required. Close any running Textile Paper Builder Online window before continuing.$\r$\n$\r$\nExisting offline software and its data will not be removed." IDOK +2
  Abort
FunctionEnd

Section "Textile Paper Builder Online"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Textile Paper Builder Online"
  CreateShortcut "$SMPROGRAMS\Textile Paper Builder Online\Textile Paper Builder Online.lnk" "$INSTDIR\Textile Paper Builder Online.exe"
  CreateShortcut "$DESKTOP\Textile Paper Builder Online.lnk" "$INSTDIR\Textile Paper Builder Online.exe"
  WriteRegStr HKCU "Software\TextilePaperBuilderOnline" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "DisplayName" "Textile Paper Builder Online"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "DisplayIcon" "$INSTDIR\Textile Paper Builder Online.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\Textile Paper Builder Online.lnk"
  Delete "$SMPROGRAMS\Textile Paper Builder Online\Textile Paper Builder Online.lnk"
  RMDir "$SMPROGRAMS\Textile Paper Builder Online"
  Delete "$INSTDIR\Textile Paper Builder Online.exe"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\*.txt"
  Delete "$INSTDIR\*.html"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\TextilePaperBuilderOnline"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilderOnline"
  ; Never remove either edition's separate user-data directory.
SectionEnd
