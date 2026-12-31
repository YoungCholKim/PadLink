' Runs PadLink without a window and waits, so Task Scheduler can restart it if it crashes.
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName))
WScript.Quit sh.Run("node src\main.js", 0, True)
