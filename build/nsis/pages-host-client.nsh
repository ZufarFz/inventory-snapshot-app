!macro declareHostAndClientPages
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
!macroend
