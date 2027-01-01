; Trình cài Sổ Gọn: bấm đúp là cài cho người dùng hiện tại, không cần quyền quản trị, xong tự mở.
Unicode true
SetCompressor /SOLID /FINAL lzma
SetCompressorDictSize 64
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh

Name "Sổ Gọn"
OutFile "..\phat-hanh\SoGon-CaiDat-${PHIEN_BAN}.exe"
InstallDir "$LOCALAPPDATA\Programs\SoGon"
RequestExecutionLevel user
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "Sổ Gọn ${PHIEN_BAN}"
!define KHOA_GO "Software\Microsoft\Windows\CurrentVersion\Uninstall\SoGon"
!define MUI_ICON "icon\icon.ico"
!define MUI_UNICON "icon\icon.ico"
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Gỡ Sổ Gọn khỏi máy. Sổ kế toán và các bản sao lưu vẫn được giữ lại, cài lại là thấy."
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Vietnamese"

VIProductVersion "${PHIEN_BAN}.0"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "ProductName" "Sổ Gọn"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "FileDescription" "Cài đặt Sổ Gọn"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "FileVersion" "${PHIEN_BAN}"
VIAddVersionKey /LANG=${LANG_VIETNAMESE} "LegalCopyright" "Sổ Gọn"

; Còn cửa sổ đang mở thì nhắc tự đóng, không tắt ép vì có thể đang nhập dở chứng từ
!macro DOI_DONG un
Function ${un}DoiDong
  thuLai:
  ${If} ${FileExists} "$INSTDIR\app\may-tinh\khoi-dong.cjs"
    ExecWait '"$INSTDIR\SoGon.exe" "$INSTDIR\app\may-tinh\khoi-dong.cjs" --thoat' $0
  ${EndIf}
  nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "IMAGENAME eq SoGon.exe" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"SoGon.exe\""`
  Pop $0
  ${If} $0 == 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Sổ Gọn đang mở. Hãy đóng cửa sổ Sổ Gọn, đợi vài giây rồi bấm Thử lại (Retry)." /SD IDCANCEL IDRETRY thuLai
    Quit
  ${EndIf}
FunctionEnd
!macroend
!insertmacro DOI_DONG ""
!insertmacro DOI_DONG "un."

Section
  Call DoiDong
  ; Bản 1.0 (kèm trình duyệt riêng): gỡ chương trình, giữ nguyên sổ
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\so-gon\SoGon.exe"
    ExecWait '"$LOCALAPPDATA\Programs\so-gon\Uninstall Sổ Gọn.exe" /S _?=$LOCALAPPDATA\Programs\so-gon'
    RMDir /r "$LOCALAPPDATA\Programs\so-gon"
  ${EndIf}
  RMDir /r "$INSTDIR\app"
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "..\phat-hanh\.tam\*.*"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "Không chép được file. Hãy đóng Sổ Gọn, khởi động lại máy rồi cài lại. Sổ kế toán không bị ảnh hưởng." /SD IDOK
    Abort
  ${EndIf}
  WriteUninstaller "$INSTDIR\GoCaiDat.exe"
  CreateShortCut "$DESKTOP\Sổ Gọn.lnk" "$INSTDIR\SoGon.exe" '"$INSTDIR\app\may-tinh\khoi-dong.cjs"' "$INSTDIR\SoGon.exe" 0
  CreateShortCut "$SMPROGRAMS\Sổ Gọn.lnk" "$INSTDIR\SoGon.exe" '"$INSTDIR\app\may-tinh\khoi-dong.cjs"' "$INSTDIR\SoGon.exe" 0
  WriteRegStr HKCU "${KHOA_GO}" "DisplayName" "Sổ Gọn"
  WriteRegStr HKCU "${KHOA_GO}" "DisplayVersion" "${PHIEN_BAN}"
  WriteRegStr HKCU "${KHOA_GO}" "Publisher" "Sổ Gọn"
  WriteRegStr HKCU "${KHOA_GO}" "DisplayIcon" "$INSTDIR\SoGon.exe"
  WriteRegStr HKCU "${KHOA_GO}" "UninstallString" '"$INSTDIR\GoCaiDat.exe"'
  WriteRegDWORD HKCU "${KHOA_GO}" "NoModify" 1
  WriteRegDWORD HKCU "${KHOA_GO}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${KHOA_GO}" "EstimatedSize" $0
SectionEnd

Function .onInstSuccess
  ${IfNot} ${Silent}
    Exec '"$INSTDIR\SoGon.exe" "$INSTDIR\app\may-tinh\khoi-dong.cjs"'
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Call un.DoiDong
  Delete "$DESKTOP\Sổ Gọn.lnk"
  Delete "$SMPROGRAMS\Sổ Gọn.lnk"
  RMDir /r "$INSTDIR\app"
  Delete "$INSTDIR\SoGon.exe"
  Delete "$INSTDIR\GoCaiDat.exe"
  RMDir "$INSTDIR"
  ; Chỉ xóa bộ nhớ đệm của cửa sổ, không đụng tới sổ
  RMDir /r "$APPDATA\SoGon\trinh-duyet"
  DeleteRegKey HKCU "${KHOA_GO}"
SectionEnd
