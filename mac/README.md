<p align="center">
  <img src="../docs/images/hero.png" alt="PadLink 메인 화면, 런치패드, Mac 상태 화면" width="100%">
</p>

<h1 align="center">PadLink for Mac</h1>

<p align="center">
  <b>서랍 속 아이패드를 Mac의 두 번째 화면이자 컨트롤러로.</b><br>
  앱 설치 없이, USB 케이블이나 같은 Wi-Fi로 연결합니다.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-13%2B-2f6fde?style=flat-square" alt="macOS 13 이상">
  <img src="https://img.shields.io/badge/iPad-iOS%209.3.5%20tested-3a4866?style=flat-square" alt="iPad iOS 9.3.5에서 시험">
  <img src="https://img.shields.io/badge/connection-USB%20%7C%20Wi--Fi-2f9e58?style=flat-square" alt="USB, Wi-Fi 연결">
</p>

<p align="center">
  <a href="INSTALL.md"><b>설치하기</b></a> ·
  <a href="docs/manual.md">사용 설명서</a> ·
  <a href="docs/troubleshooting.md">문제 해결</a> ·
  <a href="docs/development.md">개발자 문서</a>
</p>

---

> 이 폴더는 Mac판입니다. Windows판은 [저장소 첫 화면](../README.md)을 보세요. 두 판은 서로의 파일을 쓰지 않습니다.

## 왜 PadLink인가

오래된 아이패드는 화면이 멀쩡해도 최신 앱을 쓸 수 없어 서랍에 들어가기 쉽습니다. PadLink는 아이패드에 이미 있는 Safari만으로 동작합니다.

- **아이패드에 설치할 것이 없습니다.** App Store도, Apple ID도 필요 없습니다.
- **케이블만으로 됩니다.** USB로 쓸 때는 Wi-Fi도 인터넷도 필요 없습니다.
- **꽂으면 이어집니다.** Mac에 로그인하면 자동으로 시작되고, 케이블을 뽑으면 같은 Wi-Fi로 이어집니다.
- **Mac 안에서 끝납니다.** PadLink 계정이나 서버가 없습니다.

## 기능

### 확장 모니터

아이패드가 터치되는 두 번째 Mac 화면이 됩니다. 메신저, 문서, 참고 자료를 옆에 띄워 두기 좋습니다. 가로와 세로를 자동으로 맞추고, 쓰지 않을 때는 시스템 설정에서 모니터가 사라집니다.

### 런치패드

<table>
<tr>
<td width="50%"><img src="../docs/images/launchpad.png" alt="런치패드"></td>
<td width="50%"><img src="../docs/images/ai.png" alt="AI 에이전트 버튼"></td>
</tr>
<tr>
<td valign="top"><b>앱과 단축키를 한 번에</b><br>앱 실행, 단축키, 문구 입력, 여러 동작을 버튼 하나로. 사진, 이모지, 색, 크기를 마음대로 꾸밉니다.</td>
<td valign="top"><b>지금 쓰는 앱에 맞게</b><br>Keynote, PowerPoint, 브라우저 등 앞에 있는 프로그램에 맞는 버튼이 맨 위에 나타납니다. Claude, Antigravity, 터미널에서는 승인과 거절 버튼이 나옵니다.</td>
</tr>
</table>

### 터치패드, Mac 상태, 발표 리모컨

<table>
<tr>
<td width="33%"><img src="../docs/images/touchpad.png" alt="터치패드"></td>
<td width="33%"><img src="../docs/images/status.png" alt="Mac 상태"></td>
<td width="33%"><img src="../docs/images/presenter.png" alt="발표 리모컨"></td>
</tr>
<tr>
<td valign="top"><b>터치패드와 키보드</b><br>여러 손가락 동작, 숫자 키패드, 그리고 아이패드 순정 키보드로 한글까지 바로 입력.</td>
<td valign="top"><b>Mac 상태</b><br>프로세서, 메모리, 배터리, 디스크, 인터넷 속도와 음악 조작.</td>
<td valign="top"><b>발표 리모컨</b><br>Keynote와 PowerPoint의 현재와 다음 슬라이드, 발표자 노트, 목표 시간 타이머.</td>
</tr>
</table>

### 테마와 메인 화면

<img src="../docs/images/themes.png" alt="기본 테마">

기본 테마 10가지에 내 색으로 만든 테마를 더할 수 있습니다. 메인 화면에는 날씨, 할 일, 읽지 않은 메일 수를 골라 표시합니다.

## 빠른 시작

1. 이 저장소를 받아 계속 둘 위치에 풀고 `mac` 폴더의 **`setup.command`** 를 더블클릭합니다. macOS가 묻는 권한 두 가지(손쉬운 사용, 화면 녹음)를 켭니다.
2. 아이패드에서 **설정 → Safari → 고급 → 웹 속성**을 켭니다.
3. USB로 연결하고 아이패드에서 **신뢰**를 누릅니다.
4. 아이패드에서 **Safari**를 엽니다. 몇 초 뒤 PadLink 메뉴가 나타납니다.

자세한 과정과 설치 프로그램이 Mac에서 바꾸는 것은 [설치 안내](INSTALL.md)에 있습니다.

## 요구 사항

| | USB | Wi-Fi |
|---|---|---|
| **Mac** | macOS 13 (Ventura) 이상, Apple Silicon 또는 Intel | 같음 |
| **아이패드** | iOS 11 이하 | Safari가 있는 더 새로운 아이패드 |
| **시험한 기기** | Mac에서는 아직 없음 | iPad 시뮬레이터(iPadOS 26) |
| **네트워크** | 필요 없음 | Mac과 같은, 직접 허용한 네트워크 |

> [!NOTE]
> Mac판은 Apple Silicon의 macOS 27과 iPad 시뮬레이터(Wi-Fi)로 시험했습니다. 실제 아이패드의 USB 연결과 Intel Mac, PowerPoint는 아직 시험하지 못했습니다. 원래의 Windows판은 iPad 3세대(iOS 9.3.5)로 시험했습니다. Node.js와 Apple 명령어 라인 개발자 도구가 없으면 설치 프로그램이 물어본 뒤 설치하며, 이때는 인터넷이 필요합니다.

## 개인정보와 보안

| 항목 | 처리 방식 |
|---|---|
| 화면과 입력 | Mac과 아이패드 사이에서만 오갑니다. 키보드로 입력한 글자는 기록하지 않습니다 |
| Wi-Fi 연결 | 등록한 기기만, 직접 허용한 네트워크에서만 받습니다. **내용은 암호화되지 않으므로** 믿을 수 있는 네트워크에서만 쓰세요 |
| 날씨 (켰을 때) | 고른 지역의 좌표를 open-meteo.com으로 보냅니다. 현재 위치를 쓰면 약 1km 단위로 줄인 위치를 openstreetmap.org에도 한 번 보냅니다 |
| 메일 (켰을 때) | 메일 서버에 직접 접속해 읽지 않은 건수만 확인합니다. 비밀번호는 이 Mac의 키체인에만 저장합니다 |
| 내 설정 | `config` 폴더에만 저장하며 Git에 올라가지 않습니다 |

## 알아 둘 점

- 영상이나 게임처럼 화면 전체가 계속 바뀌면 iPad 3세대에서 초당 10~20장 정도로 보입니다. 문서, 메신저, 참고 화면에 알맞습니다.
- 잠금 화면과 암호를 묻는 시스템 창은 macOS 보안 규칙 때문에 조작할 수 없습니다.
- macOS에는 터치 입력이 없어 손가락 동작을 클릭, 드래그, 스크롤로 바꿔 전달합니다.
- 케이블을 꽂은 뒤 Safari나 홈 화면의 PadLink 아이콘은 직접 열어야 합니다.

전체 목록은 [문제 해결](docs/troubleshooting.md#알아-둘-한계)에 있습니다.

## 문서

| 문서 | 내용 |
|---|---|
| [설치 안내](INSTALL.md) | 준비물, 설치, 아이패드 연결, 업데이트, 제거 |
| [사용 설명서](docs/manual.md) | 모든 기능의 사용법, 백업, macOS 재설치 |
| [문제 해결](docs/troubleshooting.md) | 증상별 해결 방법과 한계 |
| [개발자 문서](docs/development.md) | 동작 원리, 빌드, 소스 구조 |

## 라이선스와 고지

이 저장소에는 아직 라이선스를 정하지 않았습니다.

PadLink는 개인이 만든 프로그램이며 Apple, Microsoft를 비롯한 다른 회사와 관련이 없습니다. iPad, Mac, Safari, Keynote는 Apple Inc.의 상표이고, Windows와 PowerPoint는 Microsoft의 상표입니다. 화면 이미지에 나오는 다른 제품 이름과 아이콘의 권리는 각 소유자에게 있습니다. 이미지의 날씨, 할 일, 발표 내용은 예시이며, 이미지는 Windows판에서 찍은 것이라 버튼과 이름이 조금 다릅니다.
