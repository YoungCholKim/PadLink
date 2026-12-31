' Runs PadLink without a window and waits, so Task Scheduler can restart it if it crashes.
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))
' the usual place first: right after Node.js was installed, PATH may not know it yet
node = sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If fs.FileExists(node) Then node = """" & node & """" Else node = "node"
WScript.Quit sh.Run(node & " src\main.js", 0, True)
