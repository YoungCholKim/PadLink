# 개발자 문서

[제품 소개](../README.md) · [설치](../INSTALL.md) · [사용 설명서](manual.md) · [문제 해결](troubleshooting.md) · **[개발자 문서](development.md)**

## 동작 원리

```mermaid
flowchart LR
  subgraph PC["Mac"]
    N["PadLink (Node.js)"]
    H["PadHelper<br>가상 모니터, 화면 캡처, 터치"]
    T["PadTool<br>앱, 키, 마우스, Mac 상태"]
    H <--> N
    N <--> T
  end
  subgraph IP["iPad"]
    S["Safari 페이지"]
  end
  N <-- "USB: Safari 웹 인스펙터" --> S
  N <-- "Wi-Fi: WebSocket" --> S
```

- **USB:** Apple의 USB 서비스(usbmuxd → lockdown → webinspector)로 Safari 탭에 페이지를 넣습니다. 아이패드에는 아무것도 설치하지 않습니다.
- **Wi-Fi:** Mac의 47820 포트에서 WebSocket으로 연결합니다. 기기는 등록할 때 받은 키로 자신을 증명합니다.
- **확장 모니터:** 바뀐 부분만 JPEG 조각으로 보내고, 아이패드의 터치를 클릭, 드래그, 스크롤로 바꿔 넣습니다. 가상 모니터(`CGVirtualDisplay`, 비공개 API)는 PadHelper가 살아 있는 동안만 있습니다. 캡처는 ScreenCaptureKit, 입력은 CGEvent, 창은 손쉬운 사용 API를 씁니다.
- **권한:** macOS 권한은 `bin/PadLink.app`(`app.padlink.mac`)에 붙습니다. 이 앱이 node를 실행하고 node가 두 도구를 실행합니다. Apple Development 인증서가 있으면 그것으로 서명해 다시 빌드해도 권한이 유지됩니다. 없으면 임시 서명이라 빌드할 때마다 권한을 다시 켜야 할 수 있습니다.
- **아이패드 페이지:** Safari 9에서 돌아가야 하므로 ES5로만 작성합니다. CSS grid와 CSS 변수도 쓰지 않습니다.

## 빌드와 실행

Swift 컴파일러는 Apple 명령어 라인 개발자 도구의 것을 씁니다. Xcode와 npm 패키지는 필요 없습니다.

```bash
./stop-padlink.command
```
```bash
./build.command
```
```bash
./start-padlink.command
```

| 명령 | 하는 일 |
|---|---|
| `node src/main.js stats` | 초당 화면 수, 크기, 지연 시간을 보며 실행 (PadLink를 끈 뒤) |
| `node src/main.js menu` | 모드 전환. `monitor`, `pad`, `touch`, `stat`, `talk`, `ipad`도 가능 |
| `node src/main.js status` | 연결 상태 |
| `node src/main.js edit` | 편집기 열기 |
| `node src/main.js quit` | 끄기 |

## 소스 구조

```
PadLink
├─ *.command                      setup, check, uninstall, build, start-padlink, stop-padlink, edit-launchpad
├─ config/launchpad.json          내 런치패드 버튼 (launchpad.default.json 은 기본값)
│  images/                        버튼에 넣은 그림, settings.json 은 동작 설정
├─ themes/                        테마 (파일 하나가 테마 하나, my- 로 시작하는 것은 직접 만든 테마)
├─ src
│  ├─ main.js                     시작점: 아이패드 대기, 재연결, 명령 처리
│  ├─ session.js                  연결 하나의 동작: 모드 전환, 화면 흐름 제어, 페이지 복구
│  ├─ usb.js, wifi.js             USB 통신(usbmuxd → lockdown → webinspector), Wi-Fi 통신과 등록
│  ├─ launchpad.js                버튼 설정과 실행
│  ├─ home.js                     날씨, 할 일, 메일
│  ├─ modes.js, themes.js, page.js, log.js
│  ├─ ipad/                       아이패드 화면 (Safari 9, ES5)
│  ├─ editor/                     Mac 브라우저용 런치패드 편집기
│  └─ helper/PadHelper.swift      가상 모니터, 화면 캡처, JPEG, 커서, 터치, 새 창 옮기기
│     helper/PadTool.swift        앱 목록, 아이콘, 키·문구·마우스 입력, 창 배치, Mac 상태, Keynote·PowerPoint 제어, 키체인
│     helper/PadLink.swift        권한을 갖고 node를 실행하는 앱
│     helper/Shared.swift, Private.h, Info.plist
├─ bin/                           빌드 결과
├─ docs/                          사용 설명서, 문제 해결, 이미지
├─ scripts/                       설치와 점검에 쓰는 스크립트
└─ logs/, cache/                  자동 생성 (지워도 됨)
```

## 설정 파일

`config` 폴더의 파일은 `launchpad.default.json`을 빼고 Git에 올라가지 않습니다.

| 파일 | 내용 |
|---|---|
| `launchpad.json` | 런치패드 버튼 |
| `settings.json` | 테마, 새 창을 아이패드로 옮길지 여부, `monitorFast`(Wi-Fi 빠른 모드, 기본 켜짐), `monitorStats`(`true`면 화면 수와 지연 시간을 로그에 기록, 다시 연결할 때 적용) |
| `home.json`, `todo.json` | 메인 화면 설정, 할 일 |
| `wifi.json` | Wi-Fi 포트, 허용한 네트워크, 연결 키. **공유하지 마세요** |
