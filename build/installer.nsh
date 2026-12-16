; build/installer.nsh —— electron-builder 自定义 NSIS 片段
;
; 修一个实测问题（CHANGELOG「已知问题」第 2 条）：
;   electron-builder 不写 Uninstall\<guid>\InstallLocation，值是空串；
;   于是"已安装状态下重新双击安装包"会走进重装分支，读回空路径交给 System::Call，
;   在 %TEMP%\nsXXXX.tmp\System.dll 里访问违例（0xc0000005，偏移 0x1581），连崩两次，
;   一个文件都没写。全新安装不受影响，所以极易误判成"包坏了"。
;
; 处置：安装结束时把 InstallLocation 补成真实 $INSTDIR。已装过旧版本的机器重装一次
; 就能被这次写入修好；以后重装也不再走空串分支。
!macro customInstall
  WriteRegStr SHCTX "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}" "InstallLocation" "$INSTDIR"
!macroend

!macro customUnInstall
  ; 卸载时清掉，避免残留路径指向已删除目录
  DeleteRegValue SHCTX "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}" "InstallLocation"
!macroend
