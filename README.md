# Verilog Wave Button

[English](README.en.md) · [更新记录](CHANGELOG.md) · [三人表决器示例](examples/majority.v)

在 VS Code 里写好一个小型 Verilog 模块，点击魔法棒生成测试文件和中文仿真说明，随后用 Icarus Verilog 编译、VVP 运行、GTKWave 看波形。适合数字逻辑入门练习。扩展在本地运行，无需 API 密钥。

## 安装

1. 准备 VS Code 1.75 或更高版本、[Icarus Verilog](https://steveicarus.github.io/iverilog/) 和 [GTKWave](https://gtkwave.github.io/gtkwave/)。安装包不含这两个外部工具。
2. 将工具所在目录加入 PATH，重启 VS Code，在终端分别运行以下命令，确认都能显示版本。

~~~powershell
iverilog -V
vvp -V
gtkwave --version
~~~

3. 在本仓库的 Releases 页面下载 Assets 下的 .vsix 文件。在 VS Code 按 Ctrl+Shift+X，点扩展面板右上角的「…」，选择「从 VSIX 安装」。
4. 打开可信的本地项目文件夹。只运行自己写的或已检查过的设计与测试代码。

## 第一次仿真

把 [majority.v](examples/majority.v) 放到一个空文件夹，用 VS Code 打开它，点击编辑器右上角的魔法棒。扩展会创建 tb_majority.v，依次输入 000 到 111，每组保持 10 ns。观察 0～80 ns 的 in 和 z。

| 输入 | 000 | 001 | 010 | 011 | 100 | 101 | 110 | 111 |
|---|---|---|---|---|---|---|---|---|
| 输出 | 0 | 0 | 0 | 1 | 0 | 1 | 1 | 1 |

| 编辑器按钮 | 用法 |
|---|---|
| 魔法棒 | 为设计生成基础测试和中文说明。保留已存在的同名测试文件。 |
| 列表 | 勾选同目录中要编译的文件，包含当前文件，选测试模块作为顶层。确认后立即运行并记住组合。 |
| 圆形播放 | 用保存的组合重新仿真。相关已修改文件会自动保存。 |

## 遇到问题时

- 只见水平线时用 GTKWave 的 Zoom Fit 查看全程。10 ns 周期的时钟第一次翻转在 5000 ps。
- 在「输出」面板选「Verilog 一键仿真」查看报错和临时目录。每次运行使用新的目录，关闭查看器后可清理对应的 hdl-wave- 临时目录。
- 自写测试文件建议用简单的相对文件名记录 VCD，并用 $finish 结束。仿真工作目录是临时目录，读取相对路径数据时要留意。编译、运行各有 60 秒超时。

## 适用范围

支持 .v 和 .sv 编辑器入口。自动生成器适合普通 input/output、固定数字位宽和单时钟模块。时钟、复位和使能按名称推断，请检查极性。无时钟时，普通数据输入总宽不超过 10 位会穷举，超过时随机取样 128 轮。多时钟、参数化位宽、复杂协议请自行编写测试文件，再用列表按钮运行。扩展不自动判分。

## 开发

源码入口为 main.js，generate.js 生成测试文件，guide.js 生成中文说明。无需安装运行时 npm 依赖。在仓库根目录执行以下命令启动扩展开发窗口，要求已安装 VS Code 命令行。可用 Python 3 运行 build.py 生成本地 VSIX。

~~~powershell
code --extensionDevelopmentPath="$PWD"
python build.py
~~~

[MIT 许可证](LICENSE) 适用于本仓库代码。外部工具按各自许可证分发。
