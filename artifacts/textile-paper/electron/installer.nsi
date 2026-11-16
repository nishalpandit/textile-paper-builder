Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

Name "Textile Paper Builder"
OutFile "${OUTPUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Textile Paper Builder"
InstallDirRegKey HKCU "Software\TextilePaperBuilder" "InstallDir"
RequestExecutionLevel user
SetCompressor zlib
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Textile Paper Builder"
VIAddVersionKey "FileDescription" "Textile Paper Builder Offline Setup"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "Textile Paper Builder"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Textile Paper Builder.exe"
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
    MessageBox MB_ICONSTOP "This installer requires Windows 10 or 11."
    Abort
  ${EndIf}
FunctionEnd

Section "Textile Paper Builder" SEC_MAIN
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Textile Paper Builder"
  CreateShortcut "$SMPROGRAMS\Textile Paper Builder\Textile Paper Builder.lnk" "$INSTDIR\Textile Paper Builder.exe"
  CreateShortcut "$DESKTOP\Textile Paper Builder.lnk" "$INSTDIR\Textile Paper Builder.exe"
  WriteRegStr HKCU "Software\TextilePaperBuilder" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "DisplayName" "Textile Paper Builder"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "DisplayIcon" "$INSTDIR\Textile Paper Builder.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\Textile Paper Builder.lnk"
  Delete "$SMPROGRAMS\Textile Paper Builder\Textile Paper Builder.lnk"
  RMDir "$SMPROGRAMS\Textile Paper Builder"
  Delete "$INSTDIR\Textile Paper Builder.exe"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\TextilePaperBuilder"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TextilePaperBuilder"
  ; Never remove the separate Electron user-data directory containing papers and files.
SectionEnd
