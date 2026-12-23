# Verilog Wave Button

[简体中文](README.md) · [Example](examples/majority.v) · [MIT](LICENSE)

Generate a basic testbench, run Icarus Verilog and VVP, and open GTKWave from VS Code. The commands and simulation guide are in Chinese. No cloud service is required.

## Install

Use VS Code 1.75+ with [Icarus Verilog](https://steveicarus.github.io/iverilog/) and [GTKWave](https://gtkwave.github.io/gtkwave/) on PATH. Restart VS Code and check `iverilog -V`, `vvp -V` and `gtkwave --version`. Download the VSIX under Releases → Assets. In Extensions, select … → Install from VSIX. Only run trusted local projects.

## Try it

Open examples/majority.v and click the wand. It creates tb_majority.v, shows the test plan and runs the example. With inputs 000 through 111 at 10 ns intervals, z should read 0, 0, 0, 1, 0, 1, 1, 1. Use Zoom Fit if the time range is too narrow.

The list button selects sources in the same folder and a simulation top, then runs and remembers the selection. The circular play button repeats the run. Selected dirty files are saved automatically. Existing testbenches are preserved.

## Scope

The generator handles simple fixed-width ports and at most one clock. Check inferred reset polarity and timing. Unclocked data inputs up to 10 bits are enumerated. Wider inputs are sampled. No automatic grading is performed. For complex designs write your own testbench. Use a simple VCD filename and finish the simulation within 60 seconds. Each run uses a fresh temporary directory shown in the output channel.

## Development

Run `python build.py` with Python 3 to package the extension. No runtime npm dependencies are required. The external tools are distributed separately under their respective licenses.
