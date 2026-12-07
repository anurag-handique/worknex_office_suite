; WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
; Proprietary and confidential. See LICENSE.
;
; Custom pages and metadata for the WorkNex Windows setup wizard.
; Page order: Welcome -> License Agreement -> Install for -> Location
;             -> Installing -> Finish (launch app / view release notes)

!macro customHeader
  BrandingText "WorkNex ${VERSION}  |  (c) 2026 Anurag Handique"
!macroend

; ---------------------------------------------------------------------
; Welcome
; ---------------------------------------------------------------------
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Welcome to WorkNex ${VERSION} Setup"
  !define MUI_WELCOMEPAGE_TITLE_3LINES
  !define MUI_WELCOMEPAGE_TEXT "WorkNex brings your working day into one place: attendance, tasks, projects, standups, meetings and leave.$\r$\n$\r$\nThis wizard will install WorkNex ${VERSION} on your computer. Before you continue, please close any open WorkNex windows.$\r$\n$\r$\nDesigned and developed by Anurag Handique.$\r$\nCopyright (c) 2026 Anurag Handique. All rights reserved.$\r$\n$\r$\nClick Next to continue."
  !insertmacro MUI_PAGE_WELCOME
!macroend

; ---------------------------------------------------------------------
; Finish
; ---------------------------------------------------------------------
!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function ShowReleaseNotes
    ExecShell "open" "$INSTDIR\resources\RELEASE_NOTES.txt"
  FunctionEnd

  !define MUI_FINISHPAGE_TITLE "WorkNex ${VERSION} is ready"
  !define MUI_FINISHPAGE_TITLE_3LINES
  !define MUI_FINISHPAGE_TEXT "WorkNex has been installed on your computer.$\r$\n$\r$\nSign in with the email and password your administrator gave you, and allow notifications so you never miss a task or meeting.$\r$\n$\r$\nThank you for choosing WorkNex.$\r$\n- Anurag Handique"
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Launch WorkNex"
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_FINISHPAGE_SHOWREADME ""
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "View release notes"
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "ShowReleaseNotes"
  !define MUI_FINISHPAGE_LINK "Developed by Anurag Handique"
  !define MUI_FINISHPAGE_LINK_LOCATION "https://github.com/anurag-handique"
  !insertmacro MUI_PAGE_FINISH
!macroend

; ---------------------------------------------------------------------
; Uninstall welcome
; ---------------------------------------------------------------------
!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Uninstall WorkNex"
  !define MUI_WELCOMEPAGE_TEXT "This will remove WorkNex ${VERSION} from your computer.$\r$\n$\r$\nYour work data (attendance, tasks, leave and more) is stored in your organisation's workspace and is not affected. Your local settings are kept, so they will be there if you reinstall.$\r$\n$\r$\nPlease close WorkNex before continuing, then click Next."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

; ---------------------------------------------------------------------
; Apps & features entry (Settings > Apps): support links and notes
; ---------------------------------------------------------------------
!macro customInstall
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "URLInfoAbout" "https://github.com/anurag-handique"
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "HelpLink" "https://github.com/anurag-handique"
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "Comments" "WorkNex - Workforce Management, Simplified. Designed and developed by Anurag Handique."
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "Readme" "$INSTDIR\resources\RELEASE_NOTES.txt"
!macroend
