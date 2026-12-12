!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!ifndef BUILD_UNINSTALLER
  !include "StrFunc.nsh"
  ${StrRep}
  Var WatchFolderDialog
  Var WatchFolderInput
  Var WatchFolderBrowseBtn
  Var WatchFolderValue
  Var NextBtnHwnd
  Var BaseDirDisplay
!endif

!macro customInit
  StrCpy $WatchFolderValue ""
  ${If} ${FileExists} "D:\*.*"
    StrCpy $INSTDIR "D:\InventoryReport"
  ${Else}
    StrCpy $INSTDIR "$LOCALAPPDATA\InventoryReport"
  ${EndIf}
!macroend

; Allow Next button even if user picks root drive like D:\, then normalize on leave
!define MUI_DIRECTORYPAGE_VERIFYONLEAVE

!macro customPageAfterChangeDir
  Page custom WatchFolderPageCreate WatchFolderPageLeave

  Function NormalizeInstDir
    StrLen $0 $INSTDIR
    ${If} $0 > 0
      IntOp $0 $0 - 1
      StrCpy $1 $INSTDIR 1 $0
      ${If} $1 == "\"
        StrCpy $INSTDIR $INSTDIR $0
      ${EndIf}
    ${EndIf}

    StrCpy $2 $INSTDIR "" -17
    ${If} $2 != "\Inventory Report"
      StrCpy $3 $INSTDIR "" -16
      ${If} $3 == "\InventoryReport"
        StrCpy $BaseDirDisplay "$INSTDIR"
        StrCpy $INSTDIR "$INSTDIR\Inventory Report"
      ${Else}
        StrCpy $BaseDirDisplay "$INSTDIR\InventoryReport"
        StrCpy $INSTDIR "$INSTDIR\InventoryReport\Inventory Report"
      ${EndIf}
    ${Else}
      StrLen $4 $INSTDIR
      IntOp $4 $4 - 17
      StrCpy $BaseDirDisplay $INSTDIR $4
    ${EndIf}
  FunctionEnd

  Function UpdateWatchFolderNextButton
    GetDlgItem $NextBtnHwnd $HWNDPARENT 1
    ${NSD_GetText} $WatchFolderInput $0
    ${If} $0 == ""
      EnableWindow $NextBtnHwnd 0
    ${Else}
      EnableWindow $NextBtnHwnd 1
    ${EndIf}
  FunctionEnd

  Function WatchFolderPageCreate
    Call NormalizeInstDir

    !insertmacro MUI_HEADER_TEXT "Folder Pantauan File Export" "Wajib pilih folder tempat menyimpan file export stok (.xlsx / .csv) untuk dipantau aplikasi."

    nsDialogs::Create 1018
    Pop $WatchFolderDialog
    ${If} $WatchFolderDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 8u 100% 28u "Aplikasi di: $INSTDIR$\r$\nData di: $BaseDirDisplay\App_data"
    Pop $0

    ${NSD_CreateLabel} 0 44u 100% 12u "Folder Pantauan (Wajib Diisi):"
    Pop $0

    ${NSD_CreateDirRequest} 0 58u 78% 14u "$WatchFolderValue"
    Pop $WatchFolderInput
    ${NSD_OnChange} $WatchFolderInput WatchFolderInputChanged

    ${NSD_CreateBrowseButton} 80% 57u 20% 16u "Browse..."
    Pop $WatchFolderBrowseBtn
    ${NSD_OnClick} $WatchFolderBrowseBtn WatchFolderBrowseClick

    ${NSD_CreateLabel} 0 82u 100% 24u "Silakan pilih folder acuan terlebih dahulu untuk melanjutkan instalasi. Folder App_data tidak akan dihapus saat update."
    Pop $0

    Call UpdateWatchFolderNextButton
    nsDialogs::Show
  FunctionEnd

  Function WatchFolderInputChanged
    Call UpdateWatchFolderNextButton
  FunctionEnd

  Function WatchFolderBrowseClick
    ${NSD_GetText} $WatchFolderInput $0
    nsDialogs::SelectFolderDialog "Pilih Folder Pantauan Export Toko" "$0"
    Pop $1
    ${If} $1 != error
      ${NSD_SetText} $WatchFolderInput $1
      Call UpdateWatchFolderNextButton
    ${EndIf}
  FunctionEnd

  Function WatchFolderPageLeave
    ${NSD_GetText} $WatchFolderInput $WatchFolderValue
    ${If} $WatchFolderValue == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Silakan pilih folder pantauan terlebih dahulu sebelum melanjutkan."
      Abort
    ${EndIf}
  FunctionEnd
!macroend

!macro customInstall
  CreateDirectory "$INSTDIR\..\App_data"

  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report LAN" dir=in action=allow protocol=TCP localport=3005 profile=private,domain'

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
      FileWrite $R1 '  },$\r$\n'
      FileWrite $R1 '  "server": {$\r$\n'
      FileWrite $R1 '    "mode": null,$\r$\n'
      FileWrite $R1 '    "lanEnabled": false,$\r$\n'
      FileWrite $R1 '    "port": 3005$\r$\n'
      FileWrite $R1 '  }$\r$\n'
      FileWrite $R1 '}$\r$\n'
      FileClose $R1
    ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN"'
!macroend
