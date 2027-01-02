# 개발자 문서

[제품 소개](../README.md) · [설치](../INSTALL.md) · [사용 설명서](manual.md) · [문제 해결](troubleshooting.md) · **[개발자 문서](development.md)**

## 동작 원리

```mermaid
flowchart LR
  subgraph PC["Windows PC"]
    N["PadLink (Node.js)"]
    H["PadHelper.exe<br>화면 캡처, 터치 주입"]
    T["PadTool.exe<br>앱, 키, 마우스, PC 상태"]
    V["가상 모니터 드라이버"]
    V --> H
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
- **Wi-Fi:** PC의 47820 포트에서 WebSocket으로 연결합니다. 기기는 등록할 때 받은 키로 자신을 증명합니다.
- **확장 모니터:** 바뀐 부분만 JPEG 조각으로 보내고, 아이패드의 터치를 Windows 터치 입력으로 되돌려 넣습니다.
- **아이패드 페이지:** Safari 9에서 돌아가야 하므로 ES5로만 작성합니다. CSS grid와 CSS 변수도 쓰지 않습니다.

## 빌드와 실행

C# 컴파일러는 Windows에 들어 있는 것을 쓰므로 따로 설치하지 않습니다. npm 패키지도 쓰지 않습니다.

```powershell
.\stop-padlink.cmd
```
```powershell
.\build.cmd
```
```powershell
.\start-padlink.cmd
```

PadLink가 켜져 있으면 `bin` 폴더의 파일이 사용 중이라 빌드가 실패합니다. 먼저 끄세요.

| 명령 | 하는 일 |
|---|---|
| `node src/main.js stats` | 초당 화면 수, 크기, 지연 시간을 보며 실행 (PadLink를 끈 뒤) |
| `node src/main.js menu` | 모드 전환. `monitor`, `pad`, `touch`, `stat`, `talk`, `timer`, `ipad`(메뉴에는 없음. PadLink가 Safari에서 손을 뗌)도 가능 |
| `node src/main.js status` | 연결 상태 |
| `node src/main.js edit` | 편집기 열기 |
| `node src/main.js quit` | 끄기 |

## 소스 구조

```
PadLink
├─ setup.cmd / check.cmd / uninstall.cmd / build.cmd / start-padlink.cmd / stop-padlink.cmd / edit-launchpad.cmd
├─ config\launchpad.json          내 런치패드 버튼 (launchpad.default.json 은 기본값)
│  images\                       버튼에 넣은 그림, settings.json 은 동작 설정
├─ themes\                        테마 (파일 하나가 테마 하나, my- 로 시작하는 것은 직접 만든 테마)
├─ src
│  ├─ main.js                     시작점: 아이패드 대기, 재연결, 명령 처리(menu, monitor, pad, touch, stat, talk, timer, ipad, edit, status, quit)
│  ├─ session.js                  연결 하나의 동작: 모드 전환, 화면 흐름 제어, 페이지 복구
│  ├─ usb.js                      USB 통신: usbmuxd → lockdown → webinspector
│  ├─ launchpad.js                버튼 설정과 실행
│  ├─ modes.js                    모드 이름 목록
│  ├─ themes.js, page.js          테마 읽기·저장, 아이패드 화면 조립
│  ├─ log.js                      로그
│  ├─ ipad\page.js                아이패드 화면 (Safari 9, ES5), style.css 공통 모양, looks\ 배치 틀 네 가지, icons.json 아이콘
│  │  ipad\modes.js               터치패드, PC 상태, 발표 화면 (page.js 안에 합쳐짐)
│  ├─ editor\                     PC 브라우저용 런치패드 편집기 (server.js, editor.html)
│  └─ helper\PadHelper.cs         화면 캡처, JPEG, 커서, 터치 주입, 모니터 켜고 끄기, 새 창 옮기기
│     helper\PadTool.cs           앱 목록, 아이콘, 앱 실행, 키·문구·마우스 입력, 창 배치, PC 상태, PowerPoint 제어
├─ bin\                           빌드 결과
├─ docs\                          사용 설명서, 문제 해결, 이미지
├─ driver\                        Virtual Display Driver 26.12.3 (설정 파일만 아이패드 해상도로 수정)
├─ scripts\                       설치, 제거, 자동 실행 스크립트
└─ logs\, cache\                  자동 생성 (지워도 됨)
```

## 설정 파일

`config` 폴더의 파일은 `launchpad.default.json`을 빼고 Git에 올라가지 않습니다.

| 파일 | 내용 |
|---|---|
| `launchpad.json` | 런치패드 버튼 |
| `settings.json` | 테마, 새 창을 아이패드로 옮길지 여부, 터치패드 배치 |
| `home.json`, `todo.json` | 메인 화면 설정, 할 일 |
| `wifi.json` | Wi-Fi 포트와 연결 키. **공유하지 마세요** |

## 외부 구성 요소

| 구성 요소 | 라이선스 |
|---|---|
| [Virtual Display Driver](https://github.com/VirtualDrivers/Virtual-Display-Driver) 26.12.3 | MIT ([전문](../driver/LICENSE.txt)). 설정 파일만 아이패드 해상도로 수정 |
