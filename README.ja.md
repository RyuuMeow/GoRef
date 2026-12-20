<p align="center"><a href="README.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.zh-CN.md">简体中文</a> · <strong>日本語</strong> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">Windows 用のリファレンスボード。画像の配置、動画の確認、3D モデルのライティングをひとつのキャンバスで。</p>

<p align="center">
  <a href="#install">インストール</a> &nbsp;·&nbsp; <a href="#start">クイックスタート</a> &nbsp;·&nbsp; <a href="#shortcuts">ショートカット</a> &nbsp;·&nbsp; <a href="#build">ソースからビルド</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef のキャンバス。左に Inakaya の店舗モデルと手書きのメモ、カラーパレット。右には同じ頭部モデルを 3 方向から見た姿が並び、選択したモデルの上に 3D QuickBar が表示されている。">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> ／ <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> ／ <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  両モデルのライセンスは <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> です。視点とライティングは GoRef で調整しました。</sub>
</p>

<a name="install"></a>

## インストール

GoRef は **Windows x64** で動作し、**Microsoft Edge WebView2 ランタイム** が必要です。[GitHub Releases](https://github.com/RyuuMeow/GoRef/releases) からお好みの形式を選ぶか、[ソースからビルド](#build)してください。

| 形式 | ファイル | 使い方 |
| --- | --- | --- |
| インストーラー版 | `GoRef_<version>_x64-setup.exe` | `.goref` をダブルクリックで開けるようになり、エクスプローラーにボードのサムネイルが表示されます。セットアップの最終画面で関連付けを解除できます。 |
| ポータブル版 | `GoRef_<version>_x64-portable.exe` | 実行ファイルから直接起動します。プロジェクトを実行ファイルにドロップして開くこともできます。ファイルの関連付けは行いません。 |

初期設定では Windows の表示言語を使用します。**設定 → 外観 → 言語** で英語、繁体字中国語、簡体字中国語、日本語、韓国語を選べます。未対応の言語では英語で表示します。

<a name="start"></a>

## クイックスタート

### 視点とライティングを比較する

GLB ファイルをキャンバスにドロップします。モデルを選択し、<kbd>Ctrl</kbd> + <kbd>D</kbd> を 2 回押して、3 つのモデルを並べます。視点と光源は個別に調整できるので、上の例のように正面、横顔、斜めからの見え方を比較できます。

<kbd>Alt</kbd> を押しながら左ドラッグで視点を回転、中ドラッグで平行移動、右ドラッグで光源の向きを調整します。モデルをひとつ選び <kbd>Alt</kbd> とホイールでズームします。操作を終えると静止画プレビューに切り替わります。

### 写真と動画でボードを作る

1. **資料を集める。** ファイルをキャンバスにドロップします。画像、テキスト、URL は <kbd>Ctrl</kbd> + <kbd>V</kbd> で貼り付けられます。
2. **レイアウトを決める。** 余白からドラッグして複数の素材を囲むと、選択範囲の上に **QuickBar** が表示されます。高さをそろえたり、グリッドやメイソンリーに並べたりできます。間隔を変えても選択範囲外の素材は動きません。
3. **動画から静止画を取り出す。** 動画にポインターを合わせると再生バーが表示されます。目的のフレームで一時停止し、動画を選択して <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> を押すと、隣に静止画が追加されます。
4. **配色を調べる。** 静止画を選び、パレットのアイコンから色を抽出します。色見本をダブルクリックすると色を編集でき、<kbd>Shift</kbd> を押しながらダブルクリックすると HEX カラーコードをコピーできます。
5. **保存する。** <kbd>Ctrl</kbd> + <kbd>S</kbd> で保存します。右ドラッグでキャンバスを移動し、ホイールでポインターの位置を中心に拡大・縮小できます。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-dark.jpg">
  <img src="docs/images/goref-light.jpg" width="100%" alt="GoRef で 3 つのプロジェクトを開いた画面。海岸の資料 7 点を選択しており、QuickBar、動画の再生バー、カラーパレットが見える。">
</picture>

## キャンバスの活用

- **資料を整理する。** 関連する素材をグループにまとめられます。<kbd>B</kbd> で **Box** を配置し、素材をドラッグして入れます。ダブルクリックで中のキャンバスを開き、<kbd>Alt</kbd> + <kbd>←</kbd> で元の位置と倍率に戻ります。
- **プロジェクトを見比べる。** タブを別のモニターにドラッグして切り離せます。タイトルバーをメインウィンドウへドラッグすると元に戻ります。両ウィンドウ間での貼り付けでは、ポインターを中心に、相対位置、編集可能なテキスト、3D の視点を維持して素材を配置します。
- **注釈を書き込む。** ペン、矢印、テキストを使えます。スナップガイドで端や中心をそろえ、等間隔に配置できます。注釈もキャンバスと一緒に拡大・縮小します。
- **映像や音を確認する。** キャンバス上で動画を再生できます。音声の再生中に波形をドラッグすると再生位置が変わります。<kbd>Alt</kbd> を押しながら波形の端をドラッグするとトリミングできます。対応サイトの URL を貼り付けるとプレーヤーを埋め込めます。

## 保存と共有

**設定 → プロジェクトと保存** でローカル素材の保存方法を選びます。既存のプロジェクトでも変更でき、次回の保存時に反映されます。

| 目的 | 操作 |
| --- | --- |
| 素材をひとつのファイルにまとめる | 初期設定の **コピー** はローカル素材を `.goref` に埋め込みます。内容が同じファイルは一度だけ保存します。 |
| ディスク上の素材集を使う | **ファイルをリンク** はパスを記録します。ファイルを移動した場合は、欠落した素材を右クリックして **再リンク** を選びます。 |
| ボードを渡す | **ファイル → 共有用プロジェクトを書き出す** で、リンク先のローカル素材を埋め込んだ別のプロジェクトを作成します。作業中のファイルは変わりません。オンライン素材の表示には引き続きネット接続が必要です。 |

<details>
<summary><strong>対応形式、トリミング、互換性</strong></summary>

- GoRef のファイル形式は `.goref` です。PureRef の `.pur` は開けません。
- 画像は PNG、JPEG、WebP、GIF、BMP、AVIF に対応します。音声と動画の再生は Windows と WebView2 のコーデックに依存します。サイト側が埋め込みを制限する場合もあります。
- 3D モデルには WebGL 2 が必要です。GLB、単一ファイルで完結する glTF、OBJ、STL に対応し、上限は 1 ファイル 256 MiB です。テクスチャは GLB に含めてください。外部リソースと Draco 圧縮には対応していません。
- 作業用プロジェクトではトリミングを元に戻せます。コピーや共有用の書き出しには表示範囲または指定区間だけが含まれ、切り抜いたモデルは PNG になります。トリミングした動画や GIF をコピーまたは書き出すには、FFmpeg を `PATH` に追加してください。動画には `libx264` も必要です。

</details>

<a name="shortcuts"></a>

## ショートカット

| キー | 操作 |
| --- | --- |
| <kbd>F</kbd> / <kbd>0</kbd> | 選択範囲に合わせる／すべて表示 |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | 素材ライブラリの表示切り替え |
| <kbd>G</kbd> | 選択画像のグレースケール表示切り替え |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | 動画のフレームまたは 3D の表示を画像として追加 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | 現在のタブを切り離す／メインウィンドウに戻す |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | すべてのボードの編集をロック／解除 |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | 集中モードの切り替え |
| <kbd>F1</kbd> | 操作ガイドを開く |

<a name="build"></a>

## ソースからビルド

GoRef は React、TypeScript、Tauri 2、Rust を使用しています。Windows x64 に Node.js 24、Rust の MSVC ツールチェーン、Visual Studio 2022 の C++ ビルドツール、WebView2 をインストールします。リポジトリのルートで次のコマンドを実行すると、開発用のデスクトップアプリが起動します。

```powershell
npm ci
npm run tauri -- dev
```

単体テストを実行し、Windows 実行ファイルと NSIS インストーラーをビルドするには、次のコマンドを使います。

```powershell
npm test
npm run tauri -- build
```

出力先は `src-tauri/target/release/` です。パッケージングと署名の検証については[リリースワークフロー](.github/workflows/release.yml)をご覧ください。

## 開発への参加

[不具合の報告](https://github.com/RyuuMeow/GoRef/issues)には GoRef と Windows のバージョン、再現手順、期待した結果を添えてください。翻訳を修正する際は、該当する[言語ファイル](locales/)を編集し、英語のキーとプレースホルダーを維持してください。

[操作ガイド（英語）](docs/guide.md) · [変更履歴（英語）](CHANGELOG.md) · [リリース手順（英語）](RELEASING.md) · [素材の出典（英語）](SAMPLE.md)

GoRef のライセンスは [GPL-3.0-only](LICENSE) です。同梱コンポーネントについては[サードパーティのライセンス](public/NOTICE.txt)をご覧ください。
