#ifndef AppVersion
  #define AppVersion "0.3.1"
#endif

#define AppName "ChatCore"
#define AppPublisher "ChatCore"
#define AppExeName "ChatCore.exe"

[Setup]
AppId={{8F9D7C11-2A6B-4E51-9D31-6E2F8B7A410C}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
SetupIconFile=..\ChatCore.App\Assets\ChatCore.ico
DefaultDirName={autopf}\ChatCore
DefaultGroupName=ChatCore
DisableProgramGroupPage=yes
OutputDir=..\installer-output
OutputBaseFilename=ChatCoreInstaller-{#AppVersion}
SetupLogging=yes
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
MinVersion=10.0.17763
UninstallDisplayName=ChatCore
UninstallDisplayIcon={app}\{#AppExeName}
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; GroupDescription: "Дополнительные задачи:"; Flags: unchecked

[Files]
Source: "..\publish\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\ChatCore"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\{#AppExeName}"
Name: "{autodesktop}\ChatCore"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\{#AppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExeName}"; Description: "Запустить ChatCore"; Flags: nowait postinstall skipifsilent
