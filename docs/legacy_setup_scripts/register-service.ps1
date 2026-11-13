$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "C:\backend\run-background.vbs"
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName "TomatoBackend" -Action $action -Trigger $trigger -User "SYSTEM" -RunLevel Highest -Force
Start-ScheduledTask -TaskName "TomatoBackend"
Write-Output "REGISTER_SUCCESS"
