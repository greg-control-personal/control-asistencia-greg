' Inicia el sistema sin mostrar ventanas.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """" & dir & "\iniciar.bat""", 0, False
