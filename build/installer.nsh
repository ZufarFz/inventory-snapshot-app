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

!include "nsis\pages-location-mode.nsh"
!include "nsis\pages-host-client.nsh"
!include "nsis\pages-admin-summary.nsh"
!include "nsis\install-steps.nsh"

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

  !insertmacro declareLocationAndModePages
  !insertmacro declareHostAndClientPages
  !insertmacro declareAdminAndSummaryPages
!macroend

!macro customInstall
  !insertmacro runCustomInstallSteps
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App TCP"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App UDP"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN Discovery"'
!macroend
