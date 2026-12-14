!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
  !include "StrFunc.nsh"
  ${StrRep}

  Var NextBtnHwnd
  Var BaseDirDisplay
  Var AppDataDir
  Var InstallDirInitialized
  Var IsExistingInstall

  ; Page 1: Choose Install Location
  Var InstallDirDialog
  Var InstallDirInput
  Var InstallDirBrowseBtn
  Var InstallDirAppPreview
  Var InstallDirDataPreview
  Var InstallDirStatusLabel

  ; Page 2: Mode Selection (Host / Client)
  Var ModeDialog
  Var ModeHostRadio
  Var ModeClientRadio
  Var SelectedMode

  ; Page 3A: Host Config (Watch Folder + Optional LAN Toggle)
  Var HostConfigDialog
  Var WatchFolderInput
  Var WatchFolderBrowseBtn
  Var HostLanCheckbox
  Var WatchFolderValue
  Var HostLanEnabled

  ; Page 3B: Client Config (Host Server URL)
  Var ClientConfigDialog
  Var ClientHostUrlInput
  Var ClientHostUrlValue

  ; Page 4: Host Initial Admin Account
  Var AdminDialog
  Var AdminUserInput
  Var AdminPassInput
  Var AdminConfirmInput
  Var AdminPassStatusLabel
  Var AdminUsernameValue
  Var AdminPasswordValue
  Var AdminConfirmValue

  ; Page 5: Summary / Resume Before Install
  Var SummaryDialog
!endif

!macro customInit
  StrCpy $InstallDirInitialized "0"
  StrCpy $IsExistingInstall "0"
  StrCpy $SelectedMode "host"
  StrCpy $WatchFolderValue ""
  StrCpy $HostLanEnabled "0"
  StrCpy $ClientHostUrlValue ""
  StrCpy $AdminUsernameValue ""
  StrCpy $AdminPasswordValue ""
  StrCpy $AdminConfirmValue ""

  ; Keep existing/multiUser $INSTDIR unless empty
  ${If} $INSTDIR == ""
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\InventoryReport\Inventory Report"
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  Page custom InstallDirPageCreate InstallDirPageLeave
  Page custom ModeSelectPageCreate ModeSelectPageLeave
  Page custom HostConfigPageCreate HostConfigPageLeave
  Page custom ClientConfigPageCreate ClientConfigPageLeave
  Page custom HostAdminPageCreate HostAdminPageLeave
  Page custom SummaryPageCreate SummaryPageLeave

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

  ; ==================== PAGE 3A: HOST WATCH FOLDER & LAN OPTION ====================
  Function UpdateHostConfigNextButton
    GetDlgItem $NextBtnHwnd $HWNDPARENT 1
    ${NSD_GetText} $WatchFolderInput $0
    ${If} $0 == ""
      EnableWindow $NextBtnHwnd 0
    ${Else}
      EnableWindow $NextBtnHwnd 1
    ${EndIf}
  FunctionEnd

  Function HostConfigPageCreate
    ${If} $IsExistingInstall == "1"
    ${OrIf} $SelectedMode != "host"
      Abort
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Konfigurasi PC Host" "Pilih Folder Pantauan file export dan tentukan apakah akses Server LAN langsung diaktifkan."

    nsDialogs::Create 1018
    Pop $HostConfigDialog
    ${If} $HostConfigDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 4u 100% 22u "Aplikasi di: $INSTDIR$\r$\nData di: $AppDataDir"
    Pop $0

    ${NSD_CreateLabel} 0 34u 100% 12u "Folder Pantauan File Export (.xlsx / .csv) - Wajib Diisi:"
    Pop $0

    ${NSD_CreateDirRequest} 0 48u 76% 14u "$WatchFolderValue"
    Pop $WatchFolderInput
    ${NSD_OnChange} $WatchFolderInput HostWatchInputChanged

    ${NSD_CreateBrowseButton} 78% 47u 22% 16u "Browse..."
    Pop $WatchFolderBrowseBtn
    ${NSD_OnClick} $WatchFolderBrowseBtn HostWatchBrowseClick

    ${NSD_CreateCheckbox} 0 74u 100% 14u "Aktifkan Akses LAN otomatis setelah terpasang (Port 3005)"
    Pop $HostLanCheckbox
    ${If} $HostLanEnabled == "1"
      ${NSD_Check} $HostLanCheckbox
    ${EndIf}

    ${NSD_CreateLabel} 0 92u 100% 28u "Default tidak dicentang (hanya lokal). Anda tetap dapat menyalakan atau mematikan Server LAN kapan saja dari tab Pengaturan setelah login sebagai Admin."
    Pop $0

    Call UpdateHostConfigNextButton
    nsDialogs::Show
  FunctionEnd

  Function HostWatchInputChanged
    Call UpdateHostConfigNextButton
  FunctionEnd

  Function HostWatchBrowseClick
    ${NSD_GetText} $WatchFolderInput $0
    nsDialogs::SelectFolderDialog "Pilih Folder Pantauan Export Toko" "$0"
    Pop $1
    ${If} $1 != error
      ${NSD_SetText} $WatchFolderInput $1
      Call UpdateHostConfigNextButton
    ${EndIf}
  FunctionEnd

  Function HostConfigPageLeave
    ${NSD_GetText} $WatchFolderInput $WatchFolderValue
    ${If} $WatchFolderValue == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Silakan pilih Folder Pantauan terlebih dahulu sebelum melanjutkan."
      Abort
    ${EndIf}
    ${NSD_GetState} $HostLanCheckbox $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $HostLanEnabled "1"
    ${Else}
      StrCpy $HostLanEnabled "0"
    ${EndIf}
  FunctionEnd

  ; ==================== PAGE 3B: CLIENT HOST URL CONFIG ====================
  Function UpdateClientConfigNextButton
    GetDlgItem $NextBtnHwnd $HWNDPARENT 1
    ${NSD_GetText} $ClientHostUrlInput $0
    ${If} $0 == ""
      EnableWindow $NextBtnHwnd 0
    ${Else}
      EnableWindow $NextBtnHwnd 1
    ${EndIf}
  FunctionEnd

  Function ClientConfigPageCreate
    ${If} $IsExistingInstall == "1"
    ${OrIf} $SelectedMode != "client"
      Abort
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Koneksi PC Client ke Host" "Masukkan alamat IP dan port PC Host di jaringan LAN."

    nsDialogs::Create 1018
    Pop $ClientConfigDialog
    ${If} $ClientConfigDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 6u 100% 12u "Alamat Server Host (contoh: 192.168.1.10:3005 atau 192.168.1.10):"
    Pop $0

    ${NSD_CreateText} 0 22u 100% 14u "$ClientHostUrlValue"
    Pop $ClientHostUrlInput
    ${NSD_OnChange} $ClientHostUrlInput ClientUrlInputChanged

    ${NSD_CreateLabel} 0 46u 100% 52u "Catatan Mode Client:$\r$\n- Cukup isi nomor IP dan port (misal 192.168.1.10:3005) tanpa perlu mengetik http://.$\r$\n- Jika hanya mengisi IP tanpa port, port default :3005 akan ditambahkan otomatis.$\r$\n- Folder Pantauan, database lokal, dan setup Admin dilewati (mengikuti PC Host)."
    Pop $0

    Call UpdateClientConfigNextButton
    nsDialogs::Show
  FunctionEnd

  Function ClientUrlInputChanged
    Call UpdateClientConfigNextButton
  FunctionEnd

  Function ClientConfigPageLeave
    ${NSD_GetText} $ClientHostUrlInput $0
    ${If} $0 == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Masukkan alamat IP atau URL Host terlebih dahulu."
      Abort
    ${EndIf}

    ; Trim spaces and trailing slashes
    loopTrimClientUrlRight:
      StrLen $1 $0
      ${If} $1 > 0
        IntOp $1 $1 - 1
        StrCpy $2 $0 1 $1
        ${If} $2 == " "
        ${OrIf} $2 == "/"
          StrCpy $0 $0 $1
          Goto loopTrimClientUrlRight
        ${EndIf}
      ${EndIf}
    loopTrimClientUrlLeft:
      StrCpy $2 $0 1
      ${If} $2 == " "
        StrCpy $0 $0 "" 1
        Goto loopTrimClientUrlLeft
      ${EndIf}

    ${If} $0 == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "Masukkan alamat IP atau URL Host terlebih dahulu."
      Abort
    ${EndIf}

    ; Auto-prepend http:// if scheme is omitted, and append :3005 if port is also omitted
    StrCpy $3 $0 7
    StrCpy $4 $0 8
    ${If} $3 != "http://"
    ${AndIf} $4 != "https://"
      StrCpy $5 "0"
      StrLen $1 $0
      StrCpy $2 0
      ${DoWhile} $2 < $1
        StrCpy $6 $0 1 $2
        ${If} $6 == ":"
          StrCpy $5 "1"
          ${ExitDo}
        ${EndIf}
        IntOp $2 $2 + 1
      ${Loop}

      ${If} $5 == "0"
        StrCpy $0 "http://$0:3005"
      ${Else}
        StrCpy $0 "http://$0"
      ${EndIf}
    ${EndIf}

    StrCpy $ClientHostUrlValue $0
    ${NSD_SetText} $ClientHostUrlInput "$ClientHostUrlValue"
  FunctionEnd

  ; ==================== PAGE 4: HOST ADMIN ACCOUNT SETUP ====================
  Function UpdateAdminFormState
    GetDlgItem $NextBtnHwnd $HWNDPARENT 1
    ${NSD_GetText} $AdminUserInput $0
    ${NSD_GetText} $AdminPassInput $1
    ${NSD_GetText} $AdminConfirmInput $2

    StrLen $3 $0
    StrLen $4 $1

    ${If} $3 < 3
      ${NSD_SetText} $AdminPassStatusLabel "Username minimal 3 karakter."
      EnableWindow $NextBtnHwnd 0
      Return
    ${EndIf}

    ${If} $4 < 4
      ${NSD_SetText} $AdminPassStatusLabel "Password minimal 4 karakter."
      EnableWindow $NextBtnHwnd 0
      Return
    ${EndIf}

    StrCmpS "$1" "$2" adminPassMatch adminPassMismatch
    adminPassMatch:
      ${NSD_SetText} $AdminPassStatusLabel "Akun siap dibuat saat instalasi."
      EnableWindow $NextBtnHwnd 1
      Return
    adminPassMismatch:
      ${NSD_SetText} $AdminPassStatusLabel "Konfirmasi password belum cocok."
      EnableWindow $NextBtnHwnd 0
  FunctionEnd

  Function HostAdminPageCreate
    ${If} $IsExistingInstall == "1"
    ${OrIf} $SelectedMode != "host"
      Abort
    ${EndIf}

    !insertmacro MUI_HEADER_TEXT "Buat Akun Admin Awal" "Akun ini digunakan untuk login pertama kali dan mengelola seluruh pengaturan Host."

    nsDialogs::Create 1018
    Pop $AdminDialog
    ${If} $AdminDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 4u 100% 12u "Username Admin (minimal 3 karakter):"
    Pop $0
    ${NSD_CreateText} 0 18u 100% 14u "$AdminUsernameValue"
    Pop $AdminUserInput
    ${NSD_OnChange} $AdminUserInput AdminFieldChanged

    ${NSD_CreateLabel} 0 38u 100% 12u "Password Admin (minimal 4 karakter):"
    Pop $0
    ${NSD_CreatePassword} 0 52u 100% 14u "$AdminPasswordValue"
    Pop $AdminPassInput
    ${NSD_OnChange} $AdminPassInput AdminFieldChanged

    ${NSD_CreateLabel} 0 72u 100% 12u "Konfirmasi Password:"
    Pop $0
    ${NSD_CreatePassword} 0 86u 100% 14u "$AdminConfirmValue"
    Pop $AdminConfirmInput
    ${NSD_OnChange} $AdminConfirmInput AdminFieldChanged

    ${NSD_CreateLabel} 0 108u 100% 16u ""
    Pop $AdminPassStatusLabel

    Call UpdateAdminFormState
    nsDialogs::Show
  FunctionEnd

  Function AdminFieldChanged
    Call UpdateAdminFormState
  FunctionEnd

  Function HostAdminPageLeave
    ${NSD_GetText} $AdminUserInput $AdminUsernameValue
    ${NSD_GetText} $AdminPassInput $AdminPasswordValue
    ${NSD_GetText} $AdminConfirmInput $AdminConfirmValue

    StrLen $0 $AdminUsernameValue
    StrLen $1 $AdminPasswordValue

    ${If} $0 < 3
      MessageBox MB_OK|MB_ICONEXCLAMATION "Username Admin minimal 3 karakter."
      Abort
    ${EndIf}
    ${If} $1 < 4
      MessageBox MB_OK|MB_ICONEXCLAMATION "Password Admin minimal 4 karakter."
      Abort
    ${EndIf}

    StrCmpS "$AdminPasswordValue" "$AdminConfirmValue" leavePassOk leavePassBad
    leavePassBad:
      MessageBox MB_OK|MB_ICONEXCLAMATION "Password dan Konfirmasi Password tidak cocok."
      Abort
    leavePassOk:
  FunctionEnd

  ; ==================== PAGE 5: RESUME / SUMMARY BEFORE INSTALL ====================
  Function SummaryPageCreate
    !insertmacro MUI_HEADER_TEXT "Ringkasan Pengaturan Instalasi" "Periksa kembali seluruh folder dan pengaturan sebelum menekan tombol Install."

    nsDialogs::Create 1018
    Pop $SummaryDialog
    ${If} $SummaryDialog == error
      Abort
    ${EndIf}

    ${NSD_CreateGroupBox} 0 4u 100% 124u "Rincian Folder dan Konfigurasi"
    Pop $0

    ${If} $IsExistingInstall == "1"
      ${NSD_CreateLabel} 10u 18u 94% 12u "Jenis Instalasi: Update / Install Ulang (Data Lama Dipertahankan)"
      Pop $0
      ${NSD_CreateLabel} 10u 34u 94% 12u "Mode Aplikasi: Mengikuti konfigurasi App_data yang sudah ada"
      Pop $0
      ${NSD_CreateLabel} 10u 50u 94% 18u "Folder Program: $INSTDIR"
      Pop $0
      ${NSD_CreateLabel} 10u 70u 94% 18u "Folder Data: $AppDataDir"
      Pop $0
      ${NSD_CreateLabel} 10u 90u 94% 12u "Database & Akun: Dipertahankan (stok.db dan settings.json tidak diubah)"
      Pop $0
      ${NSD_CreateLabel} 10u 106u 94% 12u "Firewall LAN: Rule TCP 3005 & UDP 41234 (Private/Domain) dipastikan aktif"
      Pop $0
    ${ElseIf} $SelectedMode == "host"
      ${If} $HostLanEnabled == "1"
        StrCpy $1 "Aktif (Port 3005)"
      ${Else}
        StrCpy $1 "Nonaktif (Dapat diaktifkan nanti di Pengaturan)"
      ${EndIf}
      ${NSD_CreateLabel} 10u 18u 94% 12u "Jenis & Mode: Instalasi Baru - PC Host (Pusat Database SQLite)"
      Pop $0
      ${NSD_CreateLabel} 10u 33u 94% 18u "Folder Program: $INSTDIR"
      Pop $0
      ${NSD_CreateLabel} 10u 52u 94% 16u "Folder Data: $AppDataDir"
      Pop $0
      ${NSD_CreateLabel} 10u 70u 94% 18u "Folder Pantauan: $WatchFolderValue"
      Pop $0
      ${NSD_CreateLabel} 10u 90u 94% 12u "Akses Server LAN: $1"
      Pop $0
      ${NSD_CreateLabel} 10u 105u 94% 16u "Akun Admin Awal: $AdminUsernameValue (dienkripsi saat aplikasi pertama berjalan)"
      Pop $0
    ${Else}
      ${NSD_CreateLabel} 10u 18u 94% 12u "Jenis & Mode: Instalasi Baru - PC Client (Terhubung ke Host LAN)"
      Pop $0
      ${NSD_CreateLabel} 10u 34u 94% 18u "Folder Program: $INSTDIR"
      Pop $0
      ${NSD_CreateLabel} 10u 54u 94% 18u "Folder Data: $AppDataDir"
      Pop $0
      ${NSD_CreateLabel} 10u 74u 94% 16u "Alamat Server Host: $ClientHostUrlValue"
      Pop $0
      ${NSD_CreateLabel} 10u 92u 94% 12u "Folder Pantauan: Dilewati (mengikuti PC Host)"
      Pop $0
      ${NSD_CreateLabel} 10u 106u 94% 12u "Firewall & Akun: Rule discovery UDP 41234 aktif; login ke akun Host"
      Pop $0
    ${EndIf}

    nsDialogs::Show
  FunctionEnd

  Function SummaryPageLeave
    ; Ready to proceed to MUI_PAGE_INSTFILES
  FunctionEnd
!macroend

!macro customInstall
  CreateDirectory "$INSTDIR\..\App_data"

  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report LAN" dir=in action=allow protocol=TCP localport=3005 profile=private,domain'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN Discovery"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report LAN Discovery" dir=in action=allow protocol=UDP localport=41234 profile=private,domain'

  ; Never overwrite existing settings.json or stok.db on update/reinstall
  ${IfNot} ${FileExists} "$INSTDIR\..\App_data\settings.json"
    ${If} $SelectedMode == "client"
      ${StrRep} $R0 "$ClientHostUrlValue" "\" "\\"
      ${StrRep} $R0 "$R0" '"' '\"'

      FileOpen $R1 "$INSTDIR\..\App_data\settings.json" w
      FileWrite $R1 '{$\r$\n'
      FileWrite $R1 '  "watchFolders": [],$\r$\n'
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
      FileWrite $R1 '    "mode": "client",$\r$\n'
      FileWrite $R1 '    "lanEnabled": false,$\r$\n'
      FileWrite $R1 '    "port": 3005,$\r$\n'
      FileWrite $R1 '    "hostUrl": "$R0"$\r$\n'
      FileWrite $R1 '  }$\r$\n'
      FileWrite $R1 '}$\r$\n'
      FileClose $R1
    ${ElseIf} $WatchFolderValue != ""
      ${StrRep} $R0 "$WatchFolderValue" "\" "\\"
      ${StrRep} $R0 "$R0" '"' '\"'
      ${If} $HostLanEnabled == "1"
        StrCpy $R2 "true"
      ${Else}
        StrCpy $R2 "false"
      ${EndIf}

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
      FileWrite $R1 '    "mode": "host",$\r$\n'
      FileWrite $R1 '    "lanEnabled": $R2,$\r$\n'
      FileWrite $R1 '    "port": 3005,$\r$\n'
      FileWrite $R1 '    "hostUrl": ""$\r$\n'
      FileWrite $R1 '  }$\r$\n'
      FileWrite $R1 '}$\r$\n'
      FileClose $R1
    ${EndIf}
  ${EndIf}

  ; One-time Admin bootstrap file consumed & deleted by Electron main process on first Host launch
  ${If} $IsExistingInstall != "1"
  ${AndIf} $SelectedMode == "host"
  ${AndIf} $AdminUsernameValue != ""
  ${AndIf} $AdminPasswordValue != ""
  ${AndIfNot} ${FileExists} "$INSTDIR\..\App_data\stok.db"
    ${StrRep} $R3 "$AdminUsernameValue" "\" "\\"
    ${StrRep} $R3 "$R3" '"' '\"'
    ${StrRep} $R4 "$AdminPasswordValue" "\" "\\"
    ${StrRep} $R4 "$R4" '"' '\"'

    FileOpen $R5 "$INSTDIR\..\App_data\installer-bootstrap.json" w
    FileWrite $R5 '{$\r$\n'
    FileWrite $R5 '  "username": "$R3",$\r$\n'
    FileWrite $R5 '  "password": "$R4"$\r$\n'
    FileWrite $R5 '}$\r$\n'
    FileClose $R5
  ${EndIf}
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN Discovery"'
!macroend
