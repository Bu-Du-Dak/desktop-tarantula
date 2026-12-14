; 설치 방식 고르는 화면("나만 / 모든 사용자")을 없애고 항상 내 계정에만 설치한다.
; 관리자 권한이 필요 없어서 자동 업데이트 때 권한 확인 창이 뜨지 않는다.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
