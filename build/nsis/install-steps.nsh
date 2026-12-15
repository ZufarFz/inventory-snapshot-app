!macro runCustomInstallSteps
  CreateDirectory "$INSTDIR\..\App_data"

  nsExec::Exec 'netsh advfirewall firewall delete rule name=all program="$INSTDIR\Inventory Report.exe"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App TCP"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report App UDP"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report App TCP" dir=in action=allow program="$INSTDIR\Inventory Report.exe" protocol=TCP enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report App UDP" dir=in action=allow program="$INSTDIR\Inventory Report.exe" protocol=UDP enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report LAN" dir=in action=allow protocol=TCP localport=3005 profile=any'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Inventory Report LAN Discovery"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Inventory Report LAN Discovery" dir=in action=allow protocol=UDP localport=41234 profile=any'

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
