!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!ifndef BUILD_UNINSTALLER
  !include "StrFunc.nsh"
  ${StrRep}
  Var WatchFolderDialog
  Var WatchFolderInput
  Var WatchFolderBrowseBtn
  Var WatchFolderValue
!endif

!macro customInit
  StrCpy $WatchFolderValue ""
  ${If} ${FileExists} "D:\*.*"
    StrCpy $INSTDIR "D:\InventoryReport\App"
  ${Else}
    StrCpy $INSTDIR "$LOCALAPPDATA\InventoryReport\App"
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  Page custom WatchFolderPageCreate WatchFolderPageLeave

  Function NormalizeInstDirToApp
    StrLen $0 $INSTDIR
    IntOp $0 $0 - 1
    StrCpy $1 $INSTDIR 1 $0
    ${If} $1 == "\"
      StrCpy $INSTDIR $INSTDIR $0
    ${EndIf}

    StrCpy $2 $INSTDIR "" -4
    ${If} $2 != "\App"
      StrCpy $3 $INSTDIR "" -16
      ${If} $3 == "\InventoryReport"
        StrCpy $INSTDIR "$INSTDIR\App"
      ${Else}
        StrCpy $INSTDIR "$INSTDIR\InventoryReport\App"
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function WatchFolderPageCreate
    Call NormalizeInstDirToApp

    !insertmacro MUI_HEADER_TEXT "Folder Pantauan File Export" "Pilih folder tempat menyimpan file export stok (.xlsx / .csv) untuk dipantau aplikasi."

    nsDialogs::Create 1018
    Pop $WatchFolderDialog
    ${If} $WatchFolderDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 8u 100% 24u "Aplikasi akan di-install ke: $INSTDIR$\r$\nDatabase lokal disimpan terpisah (aman saat update) di: $INSTDIR\..\App_data"
    Pop $0

    ${NSD_CreateLabel} 0 42u 100% 12u "Folder Pantauan (Watch Folder):"
    Pop $0

    ${NSD_CreateDirRequest} 0 56u 78% 14u "$WatchFolderValue"
    Pop $WatchFolderInput

    ${NSD_CreateBrowseButton} 80% 55u 20% 16u "Browse..."
    Pop $WatchFolderBrowseBtn
    ${NSD_OnClick} $WatchFolderBrowseBtn WatchFolderBrowseClick

    ${NSD_CreateLabel} 0 80u 100% 24u "Catatan: Pengaturan folder pantauan ini bisa dikosongkan sementara atau diubah nanti oleh admin."
    Pop $0

    nsDialogs::Show
  FunctionEnd

  Function WatchFolderBrowseClick
    ${NSD_GetText} $WatchFolderInput $0
    nsDialogs::SelectFolderDialog "Pilih Folder Pantauan Export Toko" "$0"
    Pop $1
    ${If} $1 != error
      ${NSD_SetText} $WatchFolderInput $1
    ${EndIf}
  FunctionEnd

  Function WatchFolderPageLeave
    ${NSD_GetText} $WatchFolderInput $WatchFolderValue
  FunctionEnd
!macroend

!macro customInstall
  CreateDirectory "$INSTDIR\..\App_data"

  ${If} $WatchFolderValue != ""
    ${IfNot} ${FileExists} "$INSTDIR\..\App_data\settings.json"
      ${StrRep} $R0 "$WatchFolderValue" "\" "\\"
      FileOpen $R1 "$INSTDIR\..\App_data\settings.json" w
      FileWrite $R1 '{$\r$\n'
      FileWrite $R1 '  "watchFolders": ["$R0"],$\r$\n'
      FileWrite $R1 '  "backup": {$\r$\n'
      FileWrite $R1 '    "backupFolder": "",$\r$\n'
      FileWrite $R1 '    "autoBackupEnabled": false,$\r$\n'
      FileWrite $R1 '    "intervalDays": 1,$\r$\n'
      FileWrite $R1 '    "scheduleTime": "21:00",$\r$\n'
      FileWrite $R1 '    "scheduleDaysOfWeek": [],$\r$\n'
      FileWrite $R1 '    "runInBackground": true,$\r$\n'
      FileWrite $R1 '    "openAtLogin": false,$\r$\n'
      FileWrite $R1 '    "backupAfterUploadIfDue": true,$\r$\n'
      FileWrite $R1 '    "maxRetentionCount": 10,$\r$\n'
      FileWrite $R1 '    "lastBackupAt": null,$\r$\n'
      FileWrite $R1 '    "lastBackupStatus": null,$\r$\n'
      FileWrite $R1 '    "lastBackupMessage": null$\r$\n'
      FileWrite $R1 '  }$\r$\n'
      FileWrite $R1 '}$\r$\n'
      FileClose $R1
    ${EndIf}
  ${EndIf}
!macroend
