<p align="center"><a href="README.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <strong>한국어</strong></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">Windows용 레퍼런스 보드. 한 캔버스에서 이미지를 배치하고, 원하는 영상 프레임을 찾고, 3D 모델의 조명을 조절하세요.</p>

<p align="center">
  <a href="#install">설치</a> &nbsp;·&nbsp; <a href="#start">빠른 시작</a> &nbsp;·&nbsp; <a href="#shortcuts">단축키</a> &nbsp;·&nbsp; <a href="#build">소스에서 빌드</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef 캔버스 왼쪽에 Inakaya 식당 모델과 손글씨 메모, 색상 팔레트가 보입니다. 오른쪽에는 세 방향에서 본 같은 얼굴 모델이 있고 선택한 모델 위에 3D QuickBar가 열려 있습니다.">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> ／ <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> ／ <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  두 모델 모두 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 라이선스로 제공됩니다. 시점과 조명은 GoRef에서 조정했습니다.</sub>
</p>

<a name="install"></a>

## 설치

GoRef를 실행하려면 **Windows x64**와 **Microsoft Edge WebView2 런타임**이 필요합니다. [GitHub Releases](https://github.com/RyuuMeow/GoRef/releases)에서 원하는 버전을 내려받거나 [소스에서 직접 빌드](#build)하세요.

| 종류 | 파일 | 사용 방법 |
| --- | --- | --- |
| 설치형 | `GoRef_<version>_x64-setup.exe` | 탐색기에서 보드 미리 보기를 확인하고 `.goref` 파일을 두 번 클릭해 엽니다. 설치 마지막 단계에서 파일 연결을 해제할 수 있습니다. |
| 포터블 | `GoRef_<version>_x64-portable.exe` | 실행 파일을 바로 엽니다. 파일을 연결하지 않아도 프로젝트를 실행 파일 위로 끌어 놓으면 열립니다. |

처음에는 Windows 표시 언어를 따릅니다. **설정 → 모양 → 언어**에서 영어, 중국어 번체, 중국어 간체, 일본어, 한국어 중 하나를 선택할 수 있습니다. 지원하지 않는 언어에서는 영어로 표시됩니다.

<a name="start"></a>

## 빠른 시작

### 시점과 조명 비교하기

GLB 파일을 캔버스에 끌어 놓으세요. 모델을 선택하고 <kbd>Ctrl</kbd> + <kbd>D</kbd>를 두 번 누른 다음 세 모델을 나란히 배치하세요. 모델마다 시점과 조명을 따로 조절할 수 있어 위와 같이 정면, 측면, 사선에서 본 모습을 비교할 수 있습니다.

<kbd>Alt</kbd>를 누르고 마우스 왼쪽 버튼으로 드래그하면 회전하고, 가운데 버튼으로는 화면을 이동하며, 오른쪽 버튼으로는 조명을 움직입니다. <kbd>Alt</kbd>를 누른 채 휠을 돌리면 선택한 모델을 확대하거나 축소합니다. 조작을 멈추면 정지 이미지로 표시됩니다.

### 사진과 동영상으로 보드 만들기

1. **자료를 모읍니다.** 파일을 캔버스로 끌어 놓으세요. 이미지, 메모, URL은 <kbd>Ctrl</kbd> + <kbd>V</kbd>로 붙여넣을 수 있습니다.
2. **에셋을 배치합니다.** 빈 곳에서 드래그해 여러 에셋을 선택하세요. 선택 영역 위의 **QuickBar**에서 같은 높이의 행, 격자, 메이슨리 배치를 시도해 보세요. 선택한 항목의 간격만 조절할 수도 있습니다.
3. **프레임을 캡처합니다.** 동영상 위에 마우스를 올리면 재생 막대가 나타납니다. 원하는 장면에서 일시 정지한 다음 동영상이 선택된 상태에서 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>를 누르면 옆에 정지 이미지가 생깁니다.
4. **색상을 살펴봅니다.** 정지 이미지를 선택하고 팔레트 아이콘을 누르세요. 색상 칸을 두 번 클릭하면 색상을 바꿀 수 있습니다. <kbd>Shift</kbd>를 누른 채 두 번 클릭하면 16진수 색상 코드가 복사됩니다.
5. **보드를 저장합니다.** <kbd>Ctrl</kbd> + <kbd>S</kbd>를 누르세요. 마우스 오른쪽 버튼으로 드래그하면 캔버스가 이동하고 휠을 돌리면 포인터를 중심으로 확대하거나 축소합니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-dark.jpg">
  <img src="docs/images/goref-light.jpg" width="100%" alt="GoRef에서 프로젝트 탭 3개를 연 화면. 해안 풍경 보드에 에셋 7개가 선택되어 있고 QuickBar, 동영상 재생 막대, 색상 팔레트가 보입니다.">
</picture>

## 보드 활용하기

- **장면별로 정리하기.** 함께 다룰 에셋은 그룹으로 묶으세요. <kbd>B</kbd>로 **Box**를 배치하고 자료를 끌어 넣은 뒤 두 번 클릭하면 내부 캔버스가 열립니다. <kbd>Alt</kbd> + <kbd>←</kbd>로 이전 화면으로 돌아갑니다.
- **프로젝트 비교하기.** 탭을 다른 모니터로 끌어 분리하고 제목 표시줄을 다시 탭 막대로 끌어 합치세요. 두 창 사이에서 선택 영역을 복사하면 배치, 편집 가능한 텍스트, 3D 시점을 유지한 채 포인터 위치에 붙여넣습니다.
- **그림에 메모하기.** 펜으로 그리거나 화살표와 텍스트를 추가하세요. 맞춤 안내선으로 가장자리, 중심, 간격을 맞출 수 있습니다. 메모도 그림과 함께 확대되거나 축소됩니다.
- **영상과 소리 확인하기.** 캔버스에서 바로 재생하세요. 오디오 재생 중에 파형을 드래그하면 재생 위치가 바뀝니다. <kbd>Alt</kbd>를 누른 채 양 끝 중 한쪽을 드래그하면 구간을 자릅니다. 지원하는 동영상 링크를 붙여넣으면 플레이어가 삽입됩니다.

## 저장과 공유

**설정 → 프로젝트 및 저장**에서 로컬 파일을 저장하는 방식을 선택하세요. 기존 보드에서도 변경할 수 있으며 다음 저장부터 적용됩니다.

| 목적 | 방법 |
| --- | --- |
| 에셋을 프로젝트에 모으기 | 기본값인 **복사**는 로컬 파일을 `.goref`에 포함합니다. 같은 내용은 한 번만 저장합니다. |
| 대용량 자료를 원래 위치에 두기 | **파일 연결**은 경로를 저장합니다. 파일을 옮겼다면 누락된 항목을 마우스 오른쪽 버튼으로 클릭하고 **다시 연결**을 선택하세요. |
| 다른 사람에게 보드 보내기 | **파일 → 공유용 프로젝트 내보내기**를 선택하면 연결한 로컬 파일을 포함한 사본이 만들어집니다. 작업 중인 원본은 그대로 유지됩니다. 온라인 자료는 여전히 인터넷 연결이 필요합니다. |

<details>
<summary><strong>지원 형식, 자르기, 호환성</strong></summary>

- GoRef는 `.goref` 형식을 사용합니다. PureRef의 `.pur` 파일은 열 수 없습니다.
- PNG, JPEG, WebP, GIF, BMP, AVIF 이미지를 지원합니다. 미디어 재생은 Windows와 WebView2에서 사용할 수 있는 코덱에 따라 달라집니다. 일부 사이트는 외부 플레이어에서 재생을 제한합니다.
- 3D 파일을 가져오려면 WebGL 2가 필요합니다. 파일당 최대 256 MiB의 GLB, 리소스가 내장된 glTF, OBJ, STL을 지원합니다. 텍스처는 GLB에 포함하세요. 외부 리소스와 Draco 압축은 지원하지 않습니다.
- 작업 중인 프로젝트를 저장하면 잘라낸 부분을 복원할 수 있습니다. 복사하거나 공유용으로 내보낼 때는 보이는 영역이나 선택한 구간만 남습니다. 자른 모델은 PNG로 변환됩니다. 자른 동영상과 GIF를 복사하거나 내보내려면 `PATH`에 FFmpeg가 있어야 하며, 동영상에는 `libx264`도 필요합니다.

</details>

<a name="shortcuts"></a>

## 단축키

| 키 | 동작 |
| --- | --- |
| <kbd>F</kbd> / <kbd>0</kbd> | 선택 영역 맞추기 / 보드 전체 맞추기 |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | 플로팅 에셋 라이브러리 열기 또는 닫기 |
| <kbd>G</kbd> | 선택한 이미지의 흑백 미리 보기 전환 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | 동영상의 현재 프레임이나 3D 시점을 이미지로 캡처 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | 현재 탭을 별도 창으로 분리하거나 다시 합치기 |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | 모든 보드의 편집 잠금 또는 해제 |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | 집중 모드 전환 |
| <kbd>F1</kbd> | 단축키 안내 열기 |

<a name="build"></a>

## 소스에서 빌드

GoRef는 React, TypeScript, Tauri 2, Rust로 만들었습니다. Windows x64에 Node.js 24, MSVC 도구 체인을 포함한 Rust, Visual Studio 2022 C++ 빌드 도구, WebView2를 설치하세요. 저장소 루트에서 다음 명령으로 데스크톱 앱을 실행합니다.

```powershell
npm ci
npm run tauri -- dev
```

다음 명령으로 단위 테스트를 실행하고 Windows 실행 파일과 NSIS 설치 프로그램을 빌드합니다.

```powershell
npm test
npm run tauri -- build
```

빌드 결과는 `src-tauri/target/release/`에 생성됩니다. 패키징과 서명 검증 절차는 [릴리스 워크플로](.github/workflows/release.yml)를 참고하세요.

## 기여하기

[버그를 신고할 때](https://github.com/RyuuMeow/GoRef/issues)는 GoRef와 Windows 버전, 재현 단계, 예상 결과를 알려 주세요. 번역을 수정하려면 해당 [언어 파일](locales/)에서 영어 키와 자리표시자를 그대로 두고 번역문을 편집하세요.

[사용 안내서(영어)](docs/guide.md) · [변경 기록(영어)](CHANGELOG.md) · [릴리스 가이드(영어)](RELEASING.md) · [미디어 출처(영어)](SAMPLE.md)

GoRef는 [GPL-3.0-only](LICENSE) 라이선스로 배포됩니다. 함께 제공되는 구성 요소는 [타사 고지 사항](public/NOTICE.txt)을 확인하세요.
