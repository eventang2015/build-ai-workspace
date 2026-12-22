# 单独准备 Python 训练环境

第 088 课开始用这个目录。工作台不加载 PyTorch，Node 的依赖也不依靠 Python 环境。下面的锁定组合是 Windows x64、CPython 3.11 的 64 位版本、CPU。实测的解释器版本为 3.11.9。默认从仓库根目录执行，使用 PowerShell。需要已有的 Python 与 Node 24，无需系统级服务、CUDA 或修改执行策略。

## 首次准备

[venv](https://docs.python.org/3.11/library/venv.html) 把解释器与包隔离在当前练习目录。先检查版本，选一个不与既有环境重名的空路径。直接调用虚拟环境里的 python.exe，无需激活。`$env:PYTHONUTF8` 让重定向的中文输出也使用 UTF-8。下一次打开终端时重新设置两个环境变量和 `$py`。

```powershell
python --version
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
python -m venv .local/learn
$py = (Resolve-Path .local/learn/Scripts/python.exe).Path
$wheels = '.local/wheels311'
& $py -m pip --isolated --disable-pip-version-check download --only-binary=:all: --no-deps --require-hashes --index-url https://download.pytorch.org/whl/cpu -d $wheels -r training/torch-cpu.txt
& $py -m pip --isolated --disable-pip-version-check download --only-binary=:all: --no-deps --require-hashes --index-url https://pypi.org/simple -d $wheels -r training/dependencies.txt
& $py -m pip --isolated --no-cache-dir --disable-pip-version-check install --no-compile --no-index --find-links $wheels --only-binary=:all: --require-hashes -r training/requirements.txt
& $py -m pip --isolated --disable-pip-version-check check
```

前两条 download 分别从 [PyTorch CPU 索引](https://download.pytorch.org/whl/cpu/torch/) 和 [PyPI](https://pypi.org/) 按各自的锁文件下载。采用 [PyTorch 的 CPU 发行方式](https://pytorch.org/get-started/previous-versions/)，这里只装 torch 及教学所需的数值库与依赖。一个 wheel 是一个可安装的发行包。下载时按清单逐个取，安装时同时解析所有依赖。`--no-index` 只从给定目录查找包，`--require-hashes` [校验锁定的摘要](https://pip.pypa.io/en/stable/topics/secure-installs/)。`pip check` 检查依赖关系。随后应当能在第 088 课看到 `2.14.1+cpu cpu`。

## 离线导入

在同一目标平台预先下载。保留这两个锁文件与 [requirements.txt](requirements.txt)，只把 11 个 wheel 放进目标快照下的 `.local/wheels311`。不复制现成的虚拟环境。断网后在空目录内创建虚拟环境，执行上述命令时跳过两条 download。安装器只接受锁定的文件。本例 wheel 合计 147,034,575 字节，解压后的环境还需额外空间。工作台依赖与模型使用 [006](../lessons/006/README.md)、[031](../lessons/031/README.md) 的独立缓存。

| 发行包 | 版本 | wheel 字节 | 包内许可说明摘要 |
|---|---|---:|---|
| filelock | 4.7.0 | 250,968 | MIT |
| fsspec | 2026.9.0 | 221,738 | BSD-3-Clause |
| Jinja2 | 3.1.6 | 134,899 | BSD |
| MarkupSafe | 3.0.4 | 14,328 | BSD-3-Clause |
| mpmath | 1.3.0 | 536,198 | BSD |
| networkx | 3.6.1 | 2,068,504 | BSD-3-Clause |
| numpy | 2.4.6 | 12,608,406 | BSD-3-Clause、0BSD、MIT、Zlib、CC0 等 |
| setuptools | 84.2.1 | 876,263 | MIT |
| sympy | 1.14.0 | 6,299,353 | BSD |
| torch | 2.14.1+cpu | 123,978,347 | Apache-2.0、BSD、BSL、MIT 等，含 LLVM 例外 |
| typing_extensions | 4.16.0 | 45,571 | PSF-2.0 |

具体组件与例外以 wheel 中的许可证、版权文件和元数据为准。课程快照不包含这些二进制包。锁内有平台相关的 wheel 摘要，不能直接拿来给不同系统、架构或 Python 版本安装。提示无匹配版本时先核对 `python -c "import sys,platform;print(sys.version,platform.machine(),sys.maxsize)"`。路径太长可把快照解压到更短的目录。遇到摘要不一致，保留报错并从原来源复核，不删除校验。
