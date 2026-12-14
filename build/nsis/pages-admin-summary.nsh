!macro declareAdminAndSummaryPages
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
