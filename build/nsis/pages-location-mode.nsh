!macro declareLocationAndModePages
  ; Normalizes input path on stack -> sets $BaseDirDisplay, $INSTDIR, $AppDataDir, $IsExistingInstall
  Function NormalizePathsFromInput
    Exch $R0
    Push $R1
    Push $R2

    ; Strip trailing backslashes
    loopTrimRight:
      StrLen $R1 $R0
      ${If} $R1 > 0
        IntOp $R1 $R1 - 1
        StrCpy $R2 $R0 1 $R1
        ${If} $R2 == "\"
          StrCpy $R0 $R0 $R1
          Goto loopTrimRight
        ${EndIf}
      ${EndIf}

    ${If} $R0 == ""
      StrCpy $BaseDirDisplay ""
      StrCpy $AppDataDir ""
      StrCpy $IsExistingInstall "0"
      Pop $R2
      Pop $R1
      Pop $R0
      Return
    ${EndIf}

    ; Strip trailing "\Inventory Report" if user picked program subfolder
    StrLen $R1 $R0
    ${If} $R1 >= 17
      StrCpy $R2 $R0 "" -17
      ${If} $R2 == "\Inventory Report"
        IntOp $R1 $R1 - 17
        StrCpy $R0 $R0 $R1
      ${EndIf}
    ${EndIf}

    ; Strip trailing backslash again after removing subfolder
    StrLen $R1 $R0
    ${If} $R1 > 0
      IntOp $R1 $R1 - 1
      StrCpy $R2 $R0 1 $R1
      ${If} $R2 == "\"
        StrCpy $R0 $R0 $R1
      ${EndIf}
    ${EndIf}

    ; Append \InventoryReport unless path already ends with \InventoryReport
    StrLen $R1 $R0
    ${If} $R1 >= 16
      StrCpy $R2 $R0 "" -16
      ${If} $R2 == "\InventoryReport"
        StrCpy $BaseDirDisplay "$R0"
      ${Else}
        StrCpy $BaseDirDisplay "$R0\InventoryReport"
      ${EndIf}
    ${Else}
      StrCpy $BaseDirDisplay "$R0\InventoryReport"
    ${EndIf}

    StrCpy $INSTDIR "$BaseDirDisplay\Inventory Report"
    StrCpy $AppDataDir "$BaseDirDisplay\App_data"

    StrCpy $IsExistingInstall "0"
    ${If} ${FileExists} "$AppDataDir\stok.db"
    ${OrIf} ${FileExists} "$AppDataDir\settings.json"
      StrCpy $IsExistingInstall "1"
    ${EndIf}

    Pop $R2
    Pop $R1
    Pop $R0
  FunctionEnd

  ; ==================== PAGE 1: CHOOSE INSTALL LOCATION ====================
  Function RefreshInstallDirPreview
    ${NSD_GetText} $InstallDirInput $0
    GetDlgItem $NextBtnHwnd $HWNDPARENT 1
    ${If} $0 == ""
      ${NSD_SetText} $InstallDirAppPreview "Aplikasi di: -"
      ${NSD_SetText} $InstallDirDataPreview "Data di: -"
      ${NSD_SetText} $InstallDirStatusLabel "Pilih folder tujuan instalasi terlebih dahulu."
      EnableWindow $NextBtnHwnd 0
      Return
    ${EndIf}

    Push $0
    Call NormalizePathsFromInput

    ${If} $BaseDirDisplay == ""
      EnableWindow $NextBtnHwnd 0
      Return
    ${EndIf}

    ${NSD_SetText} $InstallDirAppPreview "Aplikasi di: $INSTDIR"
    ${NSD_SetText} $InstallDirDataPreview "Data di: $AppDataDir"
    ${If} $IsExistingInstall == "1"
      ${NSD_SetText} $InstallDirStatusLabel "Status: Data lama (App_data) terdeteksi. Setup ulang dilewati; database & pengaturan dipertahankan."
    ${Else}
      ${NSD_SetText} $InstallDirStatusLabel "Status: Instalasi baru. Anda akan memilih mode Host/Client pada langkah berikutnya."
    ${EndIf}
    EnableWindow $NextBtnHwnd 1
  FunctionEnd

  Function InstallDirPageCreate
    ${If} $InstallDirInitialized != "1"
      ReadRegStr $R0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${If} $R0 == ""
        ReadRegStr $R0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${EndIf}
      ${If} $R0 == ""
        ReadRegStr $R0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${EndIf}

      ${If} $R0 != ""
        Push $R0
      ${ElseIf} ${FileExists} "$LOCALAPPDATA\Programs\InventoryReport\App_data\stok.db"
      ${OrIf} ${FileExists} "$LOCALAPPDATA\Programs\InventoryReport\App_data\settings.json"
        Push "$LOCALAPPDATA\Programs\InventoryReport"
      ${ElseIf} ${FileExists} "$LOCALAPPDATA\InventoryReport\App_data\stok.db"
      ${OrIf} ${FileExists} "$LOCALAPPDATA\InventoryReport\App_data\settings.json"
        Push "$LOCALAPPDATA\InventoryReport"
      ${ElseIf} ${FileExists} "D:\InventoryReport\App_data\stok.db"
      ${OrIf} ${FileExists} "D:\InventoryReport\App_data\settings.json"
        Push "D:\InventoryReport"
      ${ElseIf} ${FileExists} "C:\InventoryReport\App_data\stok.db"
      ${OrIf} ${FileExists} "C:\InventoryReport\App_data\settings.json"
        Push "C:\InventoryReport"
      ${ElseIf} $INSTDIR != ""
        Push $INSTDIR
      ${Else}
        Push "$LOCALAPPDATA\Programs\InventoryReport"
      ${EndIf}
      Call NormalizePathsFromInput
      StrCpy $InstallDirInitialized "1"
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Choose Install Location" "Choose the folder in which to install Inventory Report."

    nsDialogs::Create 1018
    Pop $InstallDirDialog
    ${If} $InstallDirDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 4u 100% 24u "Setup will install Inventory Report in the following folder. To install in a different folder, click Browse and select another folder. Click Next to continue."
    Pop $0

    ${NSD_CreateGroupBox} 0 34u 100% 42u "Destination Folder"
    Pop $0

    ${NSD_CreateDirRequest} 10u 50u 72% 14u "$BaseDirDisplay\"
    Pop $InstallDirInput
    ${NSD_OnChange} $InstallDirInput InstallDirInputChanged

    ${NSD_CreateBrowseButton} 76% 49u 21% 16u "Browse..."
    Pop $InstallDirBrowseBtn
    ${NSD_OnClick} $InstallDirBrowseBtn InstallDirBrowseClick

    ${NSD_CreateLabel} 0 84u 100% 11u "Aplikasi di: $INSTDIR"
    Pop $InstallDirAppPreview

    ${NSD_CreateLabel} 0 96u 100% 11u "Data di: $AppDataDir"
    Pop $InstallDirDataPreview

    ${NSD_CreateLabel} 0 112u 100% 24u ""
    Pop $InstallDirStatusLabel

    Call RefreshInstallDirPreview
    nsDialogs::Show
  FunctionEnd

  Function InstallDirInputChanged
    Call RefreshInstallDirPreview
  FunctionEnd

  Function InstallDirBrowseClick
    nsDialogs::SelectFolderDialog "Pilih Drive atau Folder Tujuan Instalasi" "$BaseDirDisplay"
    Pop $1
    ${If} $1 != error
      ${If} $1 != ""
        Push $1
        Call NormalizePathsFromInput
        ${NSD_SetText} $InstallDirInput "$BaseDirDisplay\"
        Call RefreshInstallDirPreview
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function InstallDirPageLeave
    ${NSD_GetText} $InstallDirInput $0
    ${If} $0 == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Silakan pilih folder tujuan instalasi terlebih dahulu."
      Abort
    ${EndIf}
    Push $0
    Call NormalizePathsFromInput
    ${If} $BaseDirDisplay == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Path folder instalasi tidak valid."
      Abort
    ${EndIf}
    ${NSD_SetText} $InstallDirInput "$BaseDirDisplay\"
  FunctionEnd

  ; ==================== PAGE 2: MODE SELECTION (HOST / CLIENT) ====================
  Function ModeSelectPageCreate
    ${If} $IsExistingInstall == "1"
      Abort
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Pilih Mode Instalasi" "Tentukan peran komputer ini: PC Host (Pusat Database) atau PC Client (Terhubung ke Host)."

    nsDialogs::Create 1018
    Pop $ModeDialog
    ${If} $ModeDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateRadioButton} 4u 10u 96% 14u "PC Host (Pusat Database SQLite)"
    Pop $ModeHostRadio
    ${NSD_CreateLabel} 18u 26u 90% 28u "Menyimpan database stok.db dan folder pantauan di komputer ini. Dapat mengaktifkan Server LAN agar komputer lain bisa terhubung."
    Pop $0

    ${NSD_CreateRadioButton} 4u 64u 96% 14u "PC Client (Terhubung ke PC Host via LAN)"
    Pop $ModeClientRadio
    ${NSD_CreateLabel} 18u 80u 90% 28u "Tidak menyimpan database lokal dan tidak memantau folder export. Semua data, laporan, dan login terhubung ke PC Host."
    Pop $0

    ${If} $SelectedMode == "client"
      ${NSD_Check} $ModeClientRadio
    ${Else}
      ${NSD_Check} $ModeHostRadio
    ${EndIf}

    nsDialogs::Show
  FunctionEnd

  Function ModeSelectPageLeave
    ${NSD_GetState} $ModeClientRadio $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $SelectedMode "client"
    ${Else}
      StrCpy $SelectedMode "host"
    ${EndIf}
  FunctionEnd
!macroend
