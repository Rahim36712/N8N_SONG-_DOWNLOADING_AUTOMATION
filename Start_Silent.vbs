Set WshShell = CreateObject("WScript.Shell")
Set Files = CreateObject("Scripting.FileSystemObject")
Root = Files.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = Root
WshShell.Run """" & Root & "\.venv\Scripts\pythonw.exe"" """ & Root & "\launch_app.py""", 0, False
